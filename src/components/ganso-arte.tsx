// Ilustrações originais do projeto: o mesmo ganso em cena diferente para cada desafio/conquista.
import type { ReactNode } from "react";

export type TemaGanso = "alvo" | "trofeu" | "fogo" | "foguete" | "medalha" | "formatura" | "leitura" | "revisao" | "festa";

const BORDA = "#b4bac3";
const BICO = "#ff6a13";
const PE = "#fb7a45";
const TINTA = "#1c2336";

const FUNDO: Record<TemaGanso, string> = {
  alvo: "#e5484d", trofeu: "#e0a10b", fogo: "#ff7a1a", foguete: "#6e56cf",
  medalha: "#12a594", formatura: "#3b5bdb", leitura: "#2f9e44", revisao: "#0c8fd1", festa: "#e0457b",
};

/** Objeto na cena; "movimento" é a classe de animação definida em globals.css. */
const Cena = ({ movimento, children }: { movimento: string; children: ReactNode }) => <g className={`ganso-obj ${movimento}`}>{children}</g>;

const OBJETOS: Record<TemaGanso, ReactNode> = {
  alvo: (
    <Cena movimento="ganso-pulsa">
      <circle cx="97" cy="84" r="17" fill="#e5484d" /><circle cx="97" cy="84" r="11.5" fill="#fff" /><circle cx="97" cy="84" r="6" fill="#e5484d" />
      <path d="M97 84 114 65" stroke={TINTA} strokeWidth="2.6" strokeLinecap="round" /><path d="M110 62.5 117 62 116.5 69Z" fill={BICO} />
    </Cena>
  ),
  trofeu: (
    <Cena movimento="ganso-flutua">
      <path d="M86 68h24v7c0 9-5 15-12 15s-12-6-12-15Z" fill="#f5b81c" />
      <path d="M86 71h-5c0 7 3 10 8 10M110 71h5c0 7-3 10-8 10" stroke="#f5b81c" strokeWidth="3" fill="none" />
      <path d="M95 89h6v9h-6z" fill="#d99a06" /><rect x="88" y="97" width="20" height="7" rx="2" fill={TINTA} />
      <path d="m98 72 1.8 3.8 4.2.5-3.1 2.9.8 4.1-3.7-2.1-3.7 2.1.8-4.1-3.1-2.9 4.2-.5Z" fill="#fff" />
    </Cena>
  ),
  fogo: (
    <Cena movimento="ganso-chama">
      <path d="M99 56c3 11 16 17 16 33 0 11-8 18-17 18s-17-7-17-18c0-8 4-12 8-18 1 5 3 7 5 8-2-9 1-16 5-23Z" fill="#ff7a1a" />
      <path d="M98 82c2 6 8 9 8 16 0 5-4 8-8 8s-8-3-8-8c0-7 6-10 8-16Z" fill="#ffd43b" />
    </Cena>
  ),
  foguete: (
    <Cena movimento="ganso-sobe">
      <path d="M99 56c9 8 11 20 9 34H90c-2-14 0-26 9-34Z" fill="#f1f3f5" stroke={BORDA} strokeWidth="2" />
      <circle cx="99" cy="73" r="5" fill="#6e56cf" />
      <path d="m90 82-8 12 9-2ZM108 82l8 12-9-2Z" fill="#e5484d" />
      <path d="M93 92h12l-6 16Z" fill="#ffb020" />
    </Cena>
  ),
  medalha: (
    <Cena movimento="ganso-balanca">
      <path d="M60 62 70 86M84 64 74 86" stroke="#12a594" strokeWidth="6" strokeLinecap="round" />
      <circle cx="72" cy="91" r="11" fill="#f5b81c" /><circle cx="72" cy="91" r="7" fill="#ffd966" />
      <path d="m67.5 91 3 3 6-6" stroke="#a86f00" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Cena>
  ),
  formatura: (
    <Cena movimento="ganso-flutua">
      <path d="M60 24v8c0 3 6 6 13 6s13-3 13-6v-8Z" fill={TINTA} />
      <path d="M73 9 101 19 73 29 45 19Z" fill="#2b3556" />
      <path d="M94 21.5V36" stroke="#f5b81c" strokeWidth="2.4" /><circle cx="94" cy="38" r="3.4" fill="#f5b81c" />
    </Cena>
  ),
  leitura: (
    <Cena movimento="ganso-flutua">
      <path d="M62 82c10-5 19-4 25 2 6-6 15-7 25-2v26c-10-4-19-3-25 2-6-5-15-6-25-2Z" fill="#2f9e44" />
      <path d="M66 85c8-3 15-2 19 2v18c-5-3-12-4-19-2ZM108 85c-8-3-15-2-19 2v18c5-3 12-4 19-2Z" fill="#fff" />
      <path d="M70 91h11M70 97h11M93 91h11M93 97h11" stroke={BORDA} strokeWidth="1.8" strokeLinecap="round" />
      <g fill="none" stroke={TINTA} strokeWidth="2"><circle cx="78" cy="34" r="6.5" /><path d="M71.5 33 61 30" /></g>
    </Cena>
  ),
  festa: (
    <Cena movimento="ganso-flutua">
      <path d="M62 24 74 4l9 22Z" fill="#e0457b" /><path d="m67 16 12 2M71 9l6 2" stroke="#fff" strokeWidth="2" strokeLinecap="round" /><circle cx="74" cy="4" r="3.5" fill="#f5b81c" />
      <g strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="m96 62 6-6M106 80h8M98 96l7 5" stroke="#f5b81c" /><path d="m110 58 3 4M90 76l6-2M112 96l-2 7" stroke="#0c8fd1" /><path d="m104 70 5-3M92 88l5 2M24 40l5 5" stroke="#e0457b" />
        <path d="m18 58 7-1M38 24l2 7" stroke="#2f9e44" />
      </g>
    </Cena>
  ),
  revisao: (
    <Cena movimento="ganso-gira">
      <g fill="none" stroke="#0c8fd1" strokeWidth="5" strokeLinecap="round">
        <path d="M86 82a13 13 0 0 1 22-6" /><path d="M110 90a13 13 0 0 1-22 6" />
      </g>
      <path d="m113 70-.5 12-11-4ZM83 102l.5-12 11 4Z" fill="#0c8fd1" />
    </Cena>
  ),
};

export function GansoArte({ tema, size = 72, apagado = false }: { tema: TemaGanso; size?: number; apagado?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden className="shrink-0" style={apagado ? { filter: "grayscale(1)", opacity: 0.45 } : undefined}>
      <circle cx="60" cy="60" r="60" fill={FUNDO[tema]} opacity=".14" />
      <ellipse cx="55" cy="111" rx="34" ry="4" fill="#000" opacity=".12" />
      <g className={apagado ? undefined : "ganso-corpo"}>
        <path d="M45 98v11h-7M62 98v11h9" stroke={PE} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* contorno primeiro, preenchimento depois: esconde as emendas entre corpo, pescoço e cabeça */}
        <g fill="none" stroke={BORDA} strokeLinecap="round">
          <path d="M22 70c6 6 12 8 20 8 12 0 30 2 34 12 3 12-12 16-28 16-20 0-30-14-26-36Z" strokeWidth="6" />
          <path d="M62 88c10-10-6-24 8-50" strokeWidth="24" />
          <circle cx="73" cy="37" r="17" strokeWidth="6" />
        </g>
        <g fill="#fff">
          <path d="M22 70c6 6 12 8 20 8 12 0 30 2 34 12 3 12-12 16-28 16-20 0-30-14-26-36Z" />
          <path d="M62 88c10-10-6-24 8-50" stroke="#fff" strokeWidth="19" fill="none" strokeLinecap="round" />
          <circle cx="73" cy="37" r="17" />
        </g>
        <path d="M32 87c8-6 22-6 30 0-6 9-22 11-30 0Z" fill="#e3e7ec" />
        <path d="M86 30c9 1 18 6 19 10 1 3-9 6-18 6-3-4-4-11-1-16Z" fill={BICO} />
        <circle cx="78" cy="33" r="3.2" fill={TINTA} /><circle cx="79" cy="31.8" r="1" fill="#fff" />
      </g>
      {OBJETOS[tema]}
    </svg>
  );
}
