"use client";
import Link from "next/link";
import { BookOpenText, Maximize, Printer } from "lucide-react";
import { useRef, useState } from "react";
import type { NoMapa } from "@/lib/types";

const CORES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "#7c5cff", "var(--warn)", "var(--good)"];

function No({ n, nivel, cor, links }: { n: NoMapa; nivel: number; cor: string; links: Record<string, string> }) {
  const [aberto, setAberto] = useState(true);
  const href = n.ref ? links[n.ref] : undefined;
  return (
    <li className="relative">
      <div className="flex items-center gap-2 py-1">
        <span className={`rounded-lg border px-3 py-1.5 ${nivel === 0 ? "text-base font-semibold" : "text-sm"}`} style={{ borderColor: cor, background: nivel === 0 ? cor : nivel === 1 ? `color-mix(in srgb, ${cor} 14%, var(--surface))` : "var(--surface)", color: nivel === 0 ? "#fff" : undefined }}>
          {n.c?.length ? <button onClick={() => setAberto(!aberto)} className="mr-1 text-xs opacity-70" aria-label={aberto ? "Recolher" : "Expandir"}>{aberto ? "▾" : "▸"}</button> : null}
          {n.t}
          {href && <Link href={href} className="ml-2 text-xs link" title="Abrir dispositivo"><BookOpenText size={13} className="inline" /></Link>}
        </span>
      </div>
      {aberto && n.c?.length ? (
        <ul className="ml-6 border-l pl-4" style={{ borderColor: cor }}>
          {n.c.map((f, i) => <No key={i} n={f} nivel={nivel + 1} cor={nivel === 0 ? CORES[i % CORES.length] : cor} links={links} />)}
        </ul>
      ) : null}
    </li>
  );
}

export function MapaViewer({ arvore, links, titulo, permiteDownload }: { arvore: NoMapa; links: Record<string, string>; titulo: string; permiteDownload: boolean }) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const baixar = () => {
    const linhas: string[] = [];
    const walk = (n: NoMapa, d: number) => { linhas.push(`${"  ".repeat(d)}- ${n.t}`); n.c?.forEach((c) => walk(c, d + 1)); };
    walk(arvore, 0);
    const url = URL.createObjectURL(new Blob([`# ${titulo}\n\n${linhas.join("\n")}\n`], { type: "text/markdown" }));
    const a = document.createElement("a"); a.href = url; a.download = `${titulo}.md`; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-2">
      <div className="no-print flex flex-wrap gap-2">
        <button className="btn btn-sm" onClick={() => setZoom((z) => Math.min(2.5, z + 0.15))}>＋ Ampliar</button>
        <button className="btn btn-sm" onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))}>－ Reduzir</button>
        <button className="btn btn-sm" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>Centralizar</button>
        <button className="btn btn-sm" onClick={() => box.current?.requestFullscreen?.()}><Maximize size={14} />Tela cheia</button>
        <button className="btn btn-sm" onClick={() => window.print()}><Printer size={14} />Imprimir</button>
        {permiteDownload && <button className="btn btn-sm" onClick={baixar}>⬇ Baixar (texto)</button>}
        <span className="self-center text-xs faint">Arraste para mover · {Math.round(zoom * 100)}%</span>
      </div>
      <div ref={box} className="card relative h-[70vh] cursor-grab overflow-hidden active:cursor-grabbing" style={{ touchAction: "none" }}
        onPointerDown={(e) => { drag.current = { x: e.clientX - pan.x, y: e.clientY - pan.y }; }}
        onPointerMove={(e) => { if (drag.current) setPan({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y }); }}
        onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}
        onWheel={(e) => { if (e.ctrlKey) { e.preventDefault(); setZoom((z) => Math.min(2.5, Math.max(0.4, z - e.deltaY * 0.001))); } }}>
        <div style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "0 0" }} className="w-max p-4">
          <ul><No n={arvore} nivel={0} cor="var(--accent)" links={links} /></ul>
        </div>
      </div>
    </div>
  );
}
