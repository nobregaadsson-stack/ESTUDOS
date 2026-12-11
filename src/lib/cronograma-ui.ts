// Apoio visual da aba Cronogramas: cores por tipo de atividade e utilidades de calendário.
import { addDias, diaDaSemana, diaKey, inicioDoDia } from "./dates";

export const COR_TIPO: Record<string, string> = {
  LEITURA: "#3b82f6", QUESTOES: "#10b981", MAPA: "#a855f7", FLASHCARDS: "#f59e0b", JURISPRUDENCIA: "#6366f1", REVISAO: "#ef4444", SIMULADO: "#0ea5e9",
};

export const ABREV_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** Data (meia-noite de Brasília) a partir de "YYYY-MM-DD"; null se inválida. */
export function dataDeKey(s: string | null | undefined): Date | null {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Grade do mês (semanas começando na segunda), com os dias de preenchimento do mês anterior/seguinte. */
export function gradeDoMes(mesRef: Date) {
  const primeiro = new Date(`${diaKey(mesRef).slice(0, 7)}-01T00:00:00-03:00`);
  const wd = diaDaSemana(primeiro);
  const ini = addDias(primeiro, -((wd + 6) % 7));
  const mesKey = diaKey(primeiro).slice(0, 7);
  const dias: { data: Date; key: string; doMes: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const data = addDias(ini, i);
    dias.push({ data, key: diaKey(data), doMes: diaKey(data).startsWith(mesKey) });
  }
  const semanas = dias.length && !dias.slice(35).some((d) => d.doMes) ? 5 : 6;
  return { primeiro, dias: dias.slice(0, semanas * 7), mesKey };
}

export function somaMeses(d: Date, n: number): Date {
  const [a, m] = diaKey(d).slice(0, 7).split("-").map(Number);
  const t = a * 12 + (m - 1) + n;
  return new Date(`${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}-01T00:00:00-03:00`);
}

export const hojeInicio = () => inicioDoDia();
