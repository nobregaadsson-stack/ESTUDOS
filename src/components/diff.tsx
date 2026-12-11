import type { DiffOp } from "@/lib/text";

const limpa = (s: string) => s.replace(/\s+([,.;:)!?])/g, "$1").replace(/\(\s+/g, "(");
const semEspacoAntes = (s: string) => /^[,.;:)!?]/.test(s);

// Renderiza um diff de palavras com espaçamento natural (sem espaço antes de pontuação).
export function DiffTexto({ ops, legendas }: { ops: DiffOp[]; legendas?: { del?: string; ins?: string } }) {
  return (
    <>
      {ops.map((o, i) => {
        const t = limpa(o.text);
        const prev = i > 0 ? ops[i - 1].text : "";
        const esp = i > 0 && !semEspacoAntes(t) && !/\($/.test(prev) ? " " : "";
        if (o.op === "eq") return <span key={i}>{esp}{t}</span>;
        if (o.op === "del") return <span key={i}>{esp}<del className="diff-del" title={legendas?.del}>{t}</del></span>;
        return <span key={i}>{esp}<ins className="diff-ins" title={legendas?.ins}>{t}</ins></span>;
      })}
    </>
  );
}
