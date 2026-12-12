"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { diaKey } from "@/lib/dates";
import { aplicarOperacao, calcular, ATIVIDADES_ESTUDO, type DadosSessao, type Operacao, type Sessao } from "@/lib/cronometro";
import { sessaoAberta, serializar } from "@/lib/cronometro-server";

export type RespostaCronometro = { sessao: Sessao | null; agora: number; erro?: string };

const responder = async (userId: string, erro?: string): Promise<RespostaCronometro> => ({ sessao: await sessaoAberta(userId), agora: Date.now(), erro });

// Só grava o que foi enviado; valida disciplina, categoria e tamanho dos textos.
async function limpar(userId: string, d: DadosSessao) {
  const texto = (v: string | null | undefined, max: number) => (v === undefined ? undefined : v?.trim().slice(0, max) || null);
  const out: DadosSessao = {
    assunto: texto(d.assunto, 200),
    observacao: texto(d.observacao, 2000),
    atividade: d.atividade === undefined ? undefined : d.atividade && d.atividade in ATIVIDADES_ESTUDO ? d.atividade : null,
    disciplinaId: d.disciplinaId === undefined ? undefined : d.disciplinaId && (await prisma.disciplina.findUnique({ where: { id: d.disciplinaId }, select: { id: true } })) ? d.disciplinaId : null,
    atividadeId: d.atividadeId === undefined ? undefined : d.atividadeId && (await prisma.atividade.findFirst({ where: { id: d.atividadeId, cronograma: { userId } }, select: { id: true } })) ? d.atividadeId : null,
  };
  return out;
}

export async function estadoCronometro(): Promise<RespostaCronometro> {
  const u = await requireUser();
  return responder(u.id);
}

export async function iniciarSessao(dados: DadosSessao): Promise<RespostaCronometro> {
  const u = await requireUser();
  const d = await limpar(u.id, dados);
  try {
    await prisma.sessaoEstudo.create({ data: { ...d, userId: u.id, ativaKey: u.id, iniciadaEm: new Date() } });
  } catch (e) {
    if ((e as { code?: string }).code !== "P2002") throw e;
    return responder(u.id, "Já existe um cronômetro aberto (talvez em outra aba ou aparelho).");
  }
  return responder(u.id);
}

/**
 * Pausar, retomar ou finalizar. "em" é o instante do clique (usado quando a ação ficou na fila por falta de
 * conexão); nunca pode estar no futuro nem antes do último evento da sessão.
 */
export async function operarSessao(id: string, op: Operacao, em?: number): Promise<RespostaCronometro> {
  const u = await requireUser();
  const agora = Date.now();
  const quando = Math.min(Number.isFinite(em) ? em! : agora, agora);
  // Repete se outra aba alterar a sessão entre a leitura e a gravação.
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const linha = await prisma.sessaoEstudo.findFirst({ where: { id, userId: u.id, ativaKey: u.id } });
    if (!linha) break;
    const atual = serializar(linha);
    const nova = aplicarOperacao(atual, op, quando);
    if (nova === atual) break;
    const t = nova.finalizadaEm ? calcular(nova, nova.finalizadaEm) : null;
    const r = await prisma.sessaoEstudo.updateMany({
      where: { id, userId: u.id, updatedAt: linha.updatedAt },
      data: {
        status: nova.status, pausasJson: JSON.stringify(nova.pausas), finalizadaEm: nova.finalizadaEm ? new Date(nova.finalizadaEm) : null,
        ...(t ? { totalSeg: t.total, pausadoSeg: t.pausado, liquidoSeg: t.liquido } : {}),
      },
    });
    if (r.count) break;
  }
  return responder(u.id);
}

export async function atualizarSessao(id: string, dados: DadosSessao): Promise<RespostaCronometro> {
  const u = await requireUser();
  await prisma.sessaoEstudo.updateMany({ where: { id, userId: u.id, ativaKey: u.id }, data: await limpar(u.id, dados) });
  return responder(u.id);
}

// Mantém o total do dia (sequência de dias, ranking) em sincronia com as sessões salvas.
async function somarNoDia(userId: string, dia: string, minutos: number) {
  const atual = await prisma.estatisticaDiaria.findUnique({ where: { userId_dia: { userId, dia } } });
  await prisma.estatisticaDiaria.upsert({
    where: { userId_dia: { userId, dia } },
    create: { userId, dia, minutos: Math.max(0, minutos) },
    update: { minutos: Math.max(0, (atual?.minutos ?? 0) + minutos) },
  });
}

const revalidar = () => { revalidatePath("/"); revalidatePath("/cronometro", "layout"); };

export async function salvarSessao(id: string, dados: DadosSessao): Promise<RespostaCronometro> {
  const u = await requireUser();
  const d = await limpar(u.id, dados);
  // A condição de status garante que um clique duplo (ou duas abas) salve uma única vez.
  const r = await prisma.sessaoEstudo.updateMany({ where: { id, userId: u.id, status: "FINALIZADO" }, data: { ...d, status: "SALVA", ativaKey: null } });
  if (r.count) {
    const s = await prisma.sessaoEstudo.findUniqueOrThrow({ where: { id } });
    await somarNoDia(u.id, diaKey(s.iniciadaEm), s.liquidoSeg / 60);
    if (s.atividadeId) await prisma.atividade.updateMany({ where: { id: s.atividadeId, status: "PENDENTE", cronograma: { userId: u.id } }, data: { status: "EM_ANDAMENTO" } });
    revalidar();
  }
  return responder(u.id);
}

export async function descartarSessao(id: string): Promise<RespostaCronometro> {
  const u = await requireUser();
  await prisma.sessaoEstudo.deleteMany({ where: { id, userId: u.id, ativaKey: u.id } });
  return responder(u.id);
}

export async function editarSessaoSalva(id: string, dados: DadosSessao) {
  const u = await requireUser();
  const { atividadeId: _ignorado, ...d } = await limpar(u.id, dados);
  void _ignorado;
  await prisma.sessaoEstudo.updateMany({ where: { id, userId: u.id, status: "SALVA" }, data: d });
  revalidar();
}

export async function excluirSessaoSalva(id: string) {
  const u = await requireUser();
  const s = await prisma.sessaoEstudo.findFirst({ where: { id, userId: u.id, status: "SALVA" } });
  if (!s) return;
  const r = await prisma.sessaoEstudo.deleteMany({ where: { id, userId: u.id } });
  if (r.count) await somarNoDia(u.id, diaKey(s.iniciadaEm), -s.liquidoSeg / 60);
  revalidar();
}

export async function salvarMetas(metas: { dia: number; semana: number; mes: number }) {
  const u = await requireUser();
  const min = (v: number, max: number) => Math.min(max, Math.max(0, Math.round(Number(v) || 0)));
  const semanaMin = min(metas.semana, 7 * 1440), mesMin = min(metas.mes, 31 * 1440);
  await prisma.user.update({ where: { id: u.id }, data: { metaMinutosDia: min(metas.dia, 1440) } });
  await prisma.metaEstudo.upsert({ where: { userId: u.id }, create: { userId: u.id, semanaMin, mesMin }, update: { semanaMin, mesMin } });
  revalidar();
}

export async function temasDaDisciplina(disciplinaId: string): Promise<string[]> {
  await requireUser();
  const t = await prisma.tema.findMany({ where: { disciplinaId }, select: { nome: true }, orderBy: { nome: "asc" }, take: 300 });
  return t.map((x) => x.nome);
}
