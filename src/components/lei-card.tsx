import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";

const CORES = ["var(--accent)", "var(--series-1)", "var(--series-3)", "#7c5cff", "var(--warn)", "#e0457b", "var(--ink)"];
// Cor por posição do grupo na página (a ordem dos grupos segue a ordem das disciplinas, então é estável).
export function corCategoria(i: number) {
  return CORES[i % CORES.length];
}

function sigla(titulo: string, apelido?: string | null) {
  if (apelido && apelido.length <= 6) return apelido;
  const m = titulo.match(/\b(\d{1,2}\.?\d{3})\b/);
  if (m) return m[1].replace(".", "").slice(0, 5);
  return titulo.split(/\s+/).filter((w) => /^[A-ZÀ-Ú]/.test(w)).slice(0, 2).map((w) => w[0]).join("") || "§";
}

export function LeiCard({ href, titulo, subtitulo, apelido, cor, children, acao = "Abrir" }: { href: string; titulo: string; subtitulo?: string | null; apelido?: string | null; cor: string; children?: ReactNode; acao?: string }) {
  return (
    <Link href={href} className="card card-hover group relative flex flex-col gap-3 overflow-hidden !pl-5">
      <span className="absolute inset-y-0 left-0 w-1" style={{ background: cor }} aria-hidden />
      <div className="flex items-start gap-3">
        <span className="icon-tile text-[11px] font-extrabold tracking-tight" style={{ background: `color-mix(in srgb, ${cor} 13%, transparent)`, color: cor }} aria-hidden>{sigla(titulo, apelido)}</span>
        <div className="min-w-0 flex-1">
          <div className="font-semibold leading-snug">{titulo}</div>
          {subtitulo && <div className="mt-0.5 line-clamp-2 text-xs faint">{subtitulo}</div>}
        </div>
      </div>
      {children}
      <span className="mt-auto inline-flex items-center gap-1 text-sm font-semibold link">{acao}<ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-1" /></span>
    </Link>
  );
}

export function GrupoTitulo({ titulo, cor, n }: { titulo: string; cor: string; n?: number }) {
  return (
    <h2 className="flex items-center gap-2 text-[15px] font-bold tracking-tight">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: cor }} aria-hidden />{titulo}{n !== undefined && <span className="badge">{n}</span>}
    </h2>
  );
}
