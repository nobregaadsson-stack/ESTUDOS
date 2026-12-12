import "server-only";
import type { SessaoEstudo } from "@prisma/client";
import { prisma, json } from "./db";
import { addDias, diaKey, inicioDoDia, inicioMes, inicioSemana } from "./dates";
import { calcular, type Pausa, type Sessao, type StatusSessao } from "./cronometro";

export function serializar(s: SessaoEstudo): Sessao {
  return {
    id: s.id, status: s.status as StatusSessao, iniciadaEm: s.iniciadaEm.getTime(), finalizadaEm: s.finalizadaEm?.getTime() ?? null,
    pausas: json<Pausa[]>(s.pausasJson, []), disciplinaId: s.disciplinaId, assunto: s.assunto, atividade: s.atividade,
    observacao: s.observacao, atividadeId: s.atividadeId,
  };
}

export async function sessaoAberta(userId: string): Promise<Sessao | null> {
  const s = await prisma.sessaoEstudo.findUnique({ where: { ativaKey: userId } });
  return s ? serializar(s) : null;
}

/** Tempo líquido (segundos) hoje, na semana e no mês, somando sessões salvas e a que está aberta. */
export async function tempoLiquido(userId: string) {
  const hoje = inicioDoDia(), semana = inicioSemana(), mes = inicioMes();
  const desde = semana < mes ? semana : mes;
  const [salvas, aberta] = await Promise.all([
    prisma.sessaoEstudo.findMany({ where: { userId, status: "SALVA", iniciadaEm: { gte: desde } }, select: { iniciadaEm: true, liquidoSeg: true } }),
    sessaoAberta(userId),
  ]);
  const itens = [...salvas.map((s) => ({ em: s.iniciadaEm, seg: s.liquidoSeg })), ...(aberta ? [{ em: new Date(aberta.iniciadaEm), seg: calcular(aberta, Date.now()).liquido }] : [])];
  const soma = (de: Date) => itens.filter((i) => i.em >= de && i.em < addDias(hoje, 1)).reduce((t, i) => t + i.seg, 0);
  return { hoje: soma(hoje), semana: soma(semana), mes: soma(mes), dia: diaKey() };
}

export async function metasDe(userId: string, metaMinutosDia: number) {
  const m = await prisma.metaEstudo.findUnique({ where: { userId } });
  return { dia: metaMinutosDia, semana: m?.semanaMin ?? 0, mes: m?.mesMin ?? 0 };
}
