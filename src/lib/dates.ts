// Datas no fuso de Brasília (o "dia de estudo" do aluno).
const TZ = "America/Sao_Paulo";

export function diaKey(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function inicioDoDia(d = new Date()): Date {
  // meia-noite de Brasília (UTC-3, sem horário de verão desde 2019)
  return new Date(`${diaKey(d)}T00:00:00-03:00`);
}

export function addDias(d: Date, n: number): Date { return new Date(d.getTime() + n * 86400000); }

export function fmtData(d: Date | string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "2-digit", year: "numeric" }) {
  if (!d) return "—";
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, ...opts }).format(new Date(d));
}

export function fmtDiaSemana(d: Date) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "long", day: "2-digit", month: "2-digit" }).format(d);
}

export function diaDaSemana(d: Date): number {
  return new Date(`${diaKey(d)}T12:00:00-03:00`).getUTCDay();
}

export function inicioSemana(d = new Date()) {
  const ini = inicioDoDia(d);
  const wd = diaDaSemana(d);
  return addDias(ini, -((wd + 6) % 7)); // segunda-feira
}

export function inicioMes(d = new Date()) {
  const k = diaKey(d).slice(0, 7);
  return new Date(`${k}-01T00:00:00-03:00`);
}

export function fmtMin(min: number) {
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
}
