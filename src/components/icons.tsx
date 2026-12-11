import { BookOpenText, PenLine, Network, Layers, Gavel, RotateCcw, Timer, CircleDot, type LucideIcon, type LucideProps } from "lucide-react";

// Ícones de traço por tipo de atividade (o emoji fica só na exportação .ics, que é texto puro).
const ATIVIDADE: Record<string, LucideIcon> = {
  LEITURA: BookOpenText, QUESTOES: PenLine, MAPA: Network, FLASHCARDS: Layers, JURISPRUDENCIA: Gavel, REVISAO: RotateCcw, SIMULADO: Timer,
};
const COR: Record<string, string> = {
  LEITURA: "var(--series-1)", QUESTOES: "var(--accent)", MAPA: "#7c5cff", FLASHCARDS: "var(--series-3)", JURISPRUDENCIA: "var(--ink)", REVISAO: "var(--warn)", SIMULADO: "var(--bad)",
};

export function AtividadeIcon({ tipo, ...p }: { tipo: string } & LucideProps) {
  const I = ATIVIDADE[tipo] ?? CircleDot;
  return <I size={16} aria-hidden {...p} />;
}

export function AtividadeTile({ tipo, size = 36 }: { tipo: string; size?: number }) {
  const cor = COR[tipo] ?? "var(--text-2)";
  return (
    <span className="icon-tile" style={{ width: size, height: size, borderRadius: size / 3, background: `color-mix(in srgb, ${cor} 13%, transparent)`, color: cor }} aria-hidden>
      <AtividadeIcon tipo={tipo} size={Math.round(size * 0.47)} />
    </span>
  );
}
