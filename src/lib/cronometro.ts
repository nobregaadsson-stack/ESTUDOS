// Regras do cronômetro de estudos, usadas no servidor e no navegador.
// O tempo nunca é contado por "tiques": é sempre calculado a partir dos horários de início, pausas e fim.

export const ATIVIDADES_ESTUDO: Record<string, string> = {
  TEORIA: "Estudo teórico",
  LEI_SECA: "Leitura da lei seca",
  QUESTOES: "Resolução de questões",
  REVISAO: "Revisão",
  JURISPRUDENCIA: "Jurisprudência",
  DOUTRINA: "Doutrina",
  MAPAS: "Mapas mentais",
  FLASHCARDS: "Flashcards",
  SIMULADOS: "Simulados",
  OUTROS: "Outros",
};

// Tipo de atividade do cronograma → categoria do cronômetro.
export const ATIVIDADE_DO_CRONOGRAMA: Record<string, string> = {
  LEITURA: "LEI_SECA", QUESTOES: "QUESTOES", MAPA: "MAPAS", FLASHCARDS: "FLASHCARDS",
  JURISPRUDENCIA: "JURISPRUDENCIA", REVISAO: "REVISAO", SIMULADO: "SIMULADOS",
};

export type Pausa = { de: number; ate: number | null };
export type StatusSessao = "EM_ANDAMENTO" | "PAUSADO" | "FINALIZADO";
export type Operacao = "pausar" | "retomar" | "finalizar";
export type DadosSessao = {
  disciplinaId?: string | null; assunto?: string | null; atividade?: string | null;
  observacao?: string | null; atividadeId?: string | null;
};
export type Sessao = {
  id: string; status: StatusSessao; iniciadaEm: number; finalizadaEm: number | null; pausas: Pausa[];
  disciplinaId: string | null; assunto: string | null; atividade: string | null; observacao: string | null; atividadeId: string | null;
};

type Tempos = Pick<Sessao, "iniciadaEm" | "finalizadaEm" | "pausas">;

/** Tempo total, pausado e líquido (segundos) no instante "agora" (ms). */
export function calcular(s: Tempos, agora: number) {
  const fim = s.finalizadaEm ?? agora;
  const totalMs = Math.max(0, fim - s.iniciadaEm);
  const pausadoMs = s.pausas.reduce((t, p) => t + Math.max(0, (p.ate ?? fim) - p.de), 0);
  const total = Math.floor(totalMs / 1000);
  const liquido = Math.max(0, Math.floor((totalMs - pausadoMs) / 1000));
  return { total, liquido, pausado: total - liquido };
}

/** Aplica pausar/retomar/finalizar no instante "em". Operação que não cabe no estado atual devolve a mesma sessão. */
export function aplicarOperacao(s: Sessao, op: Operacao, em: number): Sessao {
  // o instante nunca pode ser anterior ao último evento registrado
  const ultimo = Math.max(s.iniciadaEm, s.finalizadaEm ?? 0, ...s.pausas.map((p) => p.ate ?? p.de));
  const t = Math.max(em, ultimo);
  const fechar = (ps: Pausa[]) => ps.map((p) => (p.ate === null ? { de: p.de, ate: t } : p));
  if (op === "pausar" && s.status === "EM_ANDAMENTO") return { ...s, status: "PAUSADO", pausas: [...s.pausas, { de: t, ate: null }] };
  if (op === "retomar" && s.status === "PAUSADO") return { ...s, status: "EM_ANDAMENTO", pausas: fechar(s.pausas) };
  if (op === "finalizar" && s.status !== "FINALIZADO") return { ...s, status: "FINALIZADO", pausas: fechar(s.pausas), finalizadaEm: t };
  return s;
}

const dois = (n: number) => String(n).padStart(2, "0");

/** HH:MM:SS */
export function fmtRelogio(seg: number) {
  const s = Math.max(0, Math.floor(seg));
  return `${dois(Math.floor(s / 3600))}:${dois(Math.floor((s % 3600) / 60))}:${dois(s % 60)}`;
}

/** 01h30min (ou "45 s" para menos de um minuto). */
export function fmtHoras(seg: number) {
  const s = Math.max(0, Math.floor(seg));
  if (s > 0 && s < 60) return `${s} s`;
  return `${dois(Math.floor(s / 3600))}h${dois(Math.floor((s % 3600) / 60))}min`;
}
