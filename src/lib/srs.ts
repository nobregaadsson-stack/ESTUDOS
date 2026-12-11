// Repetição espaçada — SM-2 adaptado a 4 notas (Errei / Difícil / Bom / Fácil).
export type Nota = 1 | 2 | 3 | 4;
export type EstadoCartao = {
  intervalo: number; // dias
  facilidade: number;
  repeticoes: number;
  lapsos: number;
  estado: string;
};

const MIN = 1 / (24 * 60);

export function agendar(s: EstadoCartao, nota: Nota, agora = new Date()): EstadoCartao & { due: Date } {
  let { intervalo, facilidade, repeticoes, lapsos } = s;
  let estado = s.estado;
  if (nota === 1) {
    lapsos += s.repeticoes > 0 ? 1 : 0;
    repeticoes = 0;
    facilidade = Math.max(1.3, facilidade - 0.2);
    intervalo = 10 * MIN; // revê em 10 minutos
    estado = s.estado === "REVISAO" ? "REAPRENDENDO" : "APRENDENDO";
  } else if (nota === 2) {
    facilidade = Math.max(1.3, facilidade - 0.15);
    intervalo = repeticoes === 0 ? 1 : Math.max(1, intervalo * 1.2);
    repeticoes += 1;
    estado = "REVISAO";
  } else if (nota === 3) {
    intervalo = repeticoes === 0 ? 1 : repeticoes === 1 ? 3 : Math.max(intervalo + 1, intervalo * facilidade);
    repeticoes += 1;
    estado = "REVISAO";
  } else {
    facilidade = facilidade + 0.15;
    intervalo = repeticoes === 0 ? 4 : Math.max(intervalo + 2, intervalo * facilidade * 1.3);
    repeticoes += 1;
    estado = "REVISAO";
  }
  intervalo = Math.min(intervalo, 365);
  const due = new Date(agora.getTime() + intervalo * 86400000);
  return { intervalo, facilidade, repeticoes, lapsos, estado, due };
}

export function previaIntervalos(s: EstadoCartao): Record<Nota, string> {
  const fmt = (d: number) => (d < 1 / 24 ? `${Math.round(d * 1440)} min` : d < 1 ? `${Math.round(d * 24)} h` : d < 30 ? `${Math.round(d)} d` : `${(d / 30).toFixed(1)} m`);
  return {
    1: fmt(agendar(s, 1).intervalo),
    2: fmt(agendar(s, 2).intervalo),
    3: fmt(agendar(s, 3).intervalo),
    4: fmt(agendar(s, 4).intervalo),
  };
}
