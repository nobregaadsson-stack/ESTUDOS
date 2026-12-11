"use server";
import { revalidatePath } from "next/cache";
import { prisma, json } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { registrarResposta } from "@/lib/estudo";
import { rotuloCompleto } from "@/lib/legis-parser";
import { wordDiff, findLoose, type DiffOp } from "@/lib/text";
import type { Alteracao as Alt } from "@/lib/types";

export type Correcao = {
  correta: boolean; gabarito: string; respostaDada: string;
  fundamento: { rotulo: string; diploma: string; slug: string; texto: string; artigoId: string; trechoIni: number | null; trechoFim: number | null } | null;
  trecho: string | null; alteracoes: (Alt & { diff: DiffOp[] })[]; pegadinha: string | null; comentario: string | null;
  origem: string; banca: string | null; concurso: string | null; ano: number | null; fonte: string | null;
  alternativas: { letra: string; texto: string; correta: boolean; explicacao: string | null }[];
  jurisprudencias: { id: string; titulo: string; tribunal: string; numero: string | null }[];
  historico: { total: number; acertos: number };
};

export async function responder(questaoId: string, resposta: string, tempoSeg: number, modo: string, simuladoId?: string): Promise<Correcao> {
  const user = await requireUser();
  const q = await prisma.questao.findUniqueOrThrow({
    where: { id: questaoId },
    include: {
      alternativas: { orderBy: { letra: "asc" } }, banca: true, concurso: true,
      fundamento: { include: { diploma: { select: { apelido: true, nome: true, slug: true } } } },
      jurisprudencias: { include: { jurisprudencia: { select: { id: true, titulo: true, tribunal: true, numero: true } } } },
    },
  });
  const gabarito = q.tipo === "CE" ? q.gabaritoCE ?? "" : q.alternativas.find((a) => a.correta)?.letra ?? "";
  const correta = resposta === gabarito;
  await registrarResposta({ userId: user.id, questaoId, resposta, correta, tempoSeg: Math.max(1, Math.round(tempoSeg)), modo, simuladoId });
  const f = q.fundamento;
  const pos = f && q.fundamentoTrecho ? findLoose(f.texto, q.fundamentoTrecho) : null;
  const hist = await prisma.resposta.groupBy({ by: ["correta"], where: { userId: user.id, questaoId }, _count: true });
  revalidatePath("/");
  return {
    correta, gabarito, respostaDada: resposta,
    fundamento: f ? { rotulo: rotuloCompleto(f.chave), diploma: f.diploma.apelido ?? f.diploma.nome, slug: f.diploma.slug, texto: f.texto, artigoId: f.tipo === "ARTIGO" ? f.id : f.artigoId ?? f.id, trechoIni: pos?.[0] ?? null, trechoFim: pos?.[1] ?? null } : null,
    trecho: q.fundamentoTrecho,
    alteracoes: json<Alt[]>(q.alteracoesJson, []).map((a) => ({ ...a, diff: wordDiff(a.original, a.alterado) })),
    pegadinha: q.pegadinha, comentario: q.comentario, origem: q.origem, banca: q.banca?.nome ?? null,
    concurso: q.concurso ? `${q.concurso.orgao} — ${q.concurso.cargo}` : null, ano: q.ano, fonte: q.fonte,
    alternativas: q.alternativas.map((a) => ({ letra: a.letra, texto: a.texto, correta: a.correta, explicacao: a.explicacao })),
    jurisprudencias: q.jurisprudencias.map((j) => j.jurisprudencia),
    historico: { total: hist.reduce((s, h) => s + h._count, 0), acertos: hist.find((h) => h.correta)?._count ?? 0 },
  };
}

export async function toggleFavorito(tipo: string, refId: string) {
  const user = await requireUser();
  const ex = await prisma.favorito.findUnique({ where: { userId_tipo_refId: { userId: user.id, tipo, refId } } });
  if (ex) await prisma.favorito.delete({ where: { id: ex.id } });
  else await prisma.favorito.create({ data: { userId: user.id, tipo, refId } });
  return !ex;
}

export async function listarCadernos() {
  const user = await requireUser();
  return prisma.caderno.findMany({ where: { userId: user.id }, select: { id: true, nome: true }, orderBy: { nome: "asc" } });
}

export async function adicionarAoCaderno(cadernoId: string | null, questaoId: string, novoNome?: string) {
  const user = await requireUser();
  let id = cadernoId;
  if (!id && novoNome?.trim()) id = (await prisma.caderno.create({ data: { userId: user.id, nome: novoNome.trim() } })).id;
  if (!id) return { ok: false };
  const cad = await prisma.caderno.findFirst({ where: { id, userId: user.id } });
  if (!cad) return { ok: false };
  await prisma.cadernoQuestao.upsert({ where: { cadernoId_questaoId: { cadernoId: id, questaoId } }, create: { cadernoId: id, questaoId }, update: {} });
  revalidatePath("/cadernos");
  return { ok: true, nome: cad.nome };
}

export async function comentarQuestao(questaoId: string, texto: string) {
  const user = await requireUser();
  if (texto.trim().length < 3) return null;
  const c = await prisma.comentario.create({ data: { questaoId, userId: user.id, texto: texto.trim().slice(0, 2000), oficial: user.role !== "STUDENT" }, include: { user: { select: { nickname: true, name: true } } } });
  return { id: c.id, texto: c.texto, autor: c.user.nickname ?? c.user.name.split(" ")[0], oficial: c.oficial, data: c.createdAt.toISOString() };
}

export async function listarComentarios(questaoId: string) {
  await requireUser();
  const cs = await prisma.comentario.findMany({ where: { questaoId }, include: { user: { select: { nickname: true, name: true } } }, orderBy: [{ oficial: "desc" }, { createdAt: "asc" }] });
  return cs.map((c) => ({ id: c.id, texto: c.texto, autor: c.user.nickname ?? c.user.name.split(" ")[0], oficial: c.oficial, data: c.createdAt.toISOString() }));
}
