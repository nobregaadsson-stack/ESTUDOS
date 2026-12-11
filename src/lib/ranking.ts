import "server-only";
import { prisma } from "./db";
import { diaKey, inicioDoDia, inicioMes, inicioSemana, addDias } from "./dates";

export const PERIODOS_RANKING = {
  DIARIO: { label: "Hoje", minimo: 10 },
  SEMANAL: { label: "Semana", minimo: 30 },
  MENSAL: { label: "Mês", minimo: 100 },
  GERAL: { label: "Geral", minimo: 200 },
} as const;
export type PeriodoRanking = keyof typeof PERIODOS_RANKING;

export function inicioPeriodo(p: PeriodoRanking, ref = new Date()) {
  return p === "DIARIO" ? inicioDoDia(ref) : p === "SEMANAL" ? inicioSemana(ref) : p === "MENSAL" ? inicioMes(ref) : new Date("2000-01-01T00:00:00-03:00");
}

export const apelido = (u: { nickname: string | null; id: string }) => u.nickname ?? `Estudante ${u.id.slice(-4).toUpperCase()}`;

// Pontos = questões × aproveitamento² × 10 — volume conta, mas acertar pesa mais que resolver muito.
export async function calcularRanking(p: PeriodoRanking, ref = new Date(), fim?: Date) {
  const ini = inicioPeriodo(p, ref);
  const where = { dia: { gte: diaKey(ini), ...(fim ? { lt: diaKey(fim) } : {}) }, user: { showInRanking: true, ativo: true } };
  const g = await prisma.estatisticaDiaria.groupBy({ by: ["userId"], where, _sum: { questoes: true, acertos: true, minutos: true } });
  const users = new Map((await prisma.user.findMany({ where: { id: { in: g.map((x) => x.userId) } }, select: { id: true, nickname: true } })).map((u) => [u.id, u]));
  const min = PERIODOS_RANKING[p].minimo;
  return g
    .map((x) => {
      const q = x._sum.questoes ?? 0, a = x._sum.acertos ?? 0, acc = q ? a / q : 0;
      return { userId: x.userId, nome: apelido(users.get(x.userId) ?? { nickname: null, id: x.userId }), questoes: q, acertos: a, acc, minutos: x._sum.minutos ?? 0, pontos: Math.round(q * acc * acc * 10), elegivel: q >= min };
    })
    .sort((a, b) => Number(b.elegivel) - Number(a.elegivel) || b.pontos - a.pontos || b.acc - a.acc)
    .map((x, i) => ({ ...x, posicao: x.elegivel ? i + 1 : null }));
}

export async function salvarSnapshot(p: PeriodoRanking, linhas: Awaited<ReturnType<typeof calcularRanking>>) {
  const inicio = inicioPeriodo(p);
  for (const l of linhas.filter((x) => x.posicao)) {
    await prisma.rankingSnapshot.upsert({
      where: { userId_periodo_inicio: { userId: l.userId, periodo: p, inicio } },
      create: { userId: l.userId, periodo: p, inicio, pontos: l.pontos, posicao: l.posicao!, detalhes: JSON.stringify({ q: l.questoes, a: l.acertos }) },
      update: { pontos: l.pontos, posicao: l.posicao!, detalhes: JSON.stringify({ q: l.questoes, a: l.acertos }) },
    });
  }
}

export function mesAnterior() { return inicioMes(addDias(inicioMes(), -1)); }
