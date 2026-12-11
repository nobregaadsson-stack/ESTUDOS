import "server-only";
import { prisma } from "./db";
import { addDias, diaKey } from "./dates";

export const TIPOS_DESAFIO: Record<string, { label: string; unidade: string; diaria: boolean }> = {
  DIAS_CONSECUTIVOS: { label: "Dias consecutivos lendo a lei", unidade: "dias seguidos", diaria: false },
  QUESTOES_DIARIAS: { label: "Questões por dia", unidade: "dias cumpridos", diaria: true },
  ARTIGOS_DIARIOS: { label: "Artigos por dia", unidade: "dias cumpridos", diaria: true },
  QUESTOES_TOTAL: { label: "Total de questões", unidade: "questões", diaria: false },
  REVISAO: { label: "Revisões programadas concluídas", unidade: "revisões", diaria: false },
};

type Part = { id: string; userId: string; inicio: Date; fim: Date; status: string; desafio: { tipo: string; meta: number; metaDiaria: number | null; disciplinaId: string | null } };

// Progresso calculado a partir do histórico real (EstatisticaDiaria, Resposta, RevisaoProgramada).
export async function progresso(p: Part): Promise<number> {
  const d = p.desafio;
  const fimEf = p.fim < new Date() ? p.fim : new Date();
  if (d.tipo === "QUESTOES_TOTAL") {
    return prisma.resposta.count({ where: { userId: p.userId, createdAt: { gte: p.inicio, lte: fimEf }, ...(d.disciplinaId ? { questao: { disciplinaId: d.disciplinaId } } : {}) } });
  }
  if (d.tipo === "REVISAO") {
    return prisma.revisaoProgramada.count({ where: { userId: p.userId, concluidaEm: { gte: p.inicio, lte: fimEf } } });
  }
  const dias = await prisma.estatisticaDiaria.findMany({ where: { userId: p.userId, dia: { gte: diaKey(p.inicio), lte: diaKey(fimEf) } } });
  const mapa = new Map(dias.map((x) => [x.dia, x]));
  if (d.tipo === "QUESTOES_DIARIAS") return dias.filter((x) => x.questoes >= (d.metaDiaria ?? 1)).length;
  if (d.tipo === "ARTIGOS_DIARIOS") return dias.filter((x) => x.artigos >= (d.metaDiaria ?? 1)).length;
  // DIAS_CONSECUTIVOS: maior sequência de dias com leitura dentro do período
  let melhor = 0, atual = 0;
  for (let dt = p.inicio; diaKey(dt) <= diaKey(fimEf); dt = addDias(dt, 1)) {
    if ((mapa.get(diaKey(dt))?.artigos ?? 0) > 0) { atual++; melhor = Math.max(melhor, atual); } else atual = 0;
  }
  return melhor;
}

export async function atualizarParticipacao(p: Part & { desafio: Part["desafio"] & { titulo: string } }) {
  const prog = await progresso(p);
  if (p.status !== "ATIVO") return prog;
  if (prog >= p.desafio.meta) {
    await prisma.desafioParticipacao.update({ where: { id: p.id }, data: { status: "CONCLUIDO", concluidoEm: new Date() } });
    await prisma.notificacao.create({ data: { userId: p.userId, tipo: "DESAFIO", titulo: "Desafio concluído!", mensagem: `Você concluiu “${p.desafio.titulo}”. O certificado está disponível.`, link: `/desafios/certificado/${p.id}` } });
  } else if (p.fim < new Date()) {
    await prisma.desafioParticipacao.update({ where: { id: p.id }, data: { status: "EXPIRADO" } });
  }
  return prog;
}
