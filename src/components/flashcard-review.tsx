"use client";
import { useEffect, useState, useTransition } from "react";
import { BookOpenText, Flag, PartyPopper, Star } from "lucide-react";
import Link from "next/link";
import { avaliarCartao, marcarCartao } from "@/app/actions/flashcards";
import type { Nota } from "@/lib/srs";

export type CartaoFila = { id: string; frente: string; verso: string; fundamento: string | null; deck: string | null; ref: string | null; refHref: string | null; novo: boolean; favorito: boolean; dificil: boolean; previa: Record<Nota, string> };

const NOTAS: [Nota, string, string][] = [[1, "Errei", "var(--bad)"], [2, "Difícil", "var(--warn)"], [3, "Bom", "var(--accent)"], [4, "Fácil", "var(--good)"]];

export function RevisaoFlashcards({ fila }: { fila: CartaoFila[] }) {
  const [i, setI] = useState(0);
  const [virado, setVirado] = useState(false);
  const [feitos, setFeitos] = useState({ total: 0, acertos: 0 });
  const [repetir, setRepetir] = useState<CartaoFila[]>([]);
  const [pending, start] = useTransition();
  const lista = [...fila, ...repetir];
  const c = lista[i];
  const [fav, setFav] = useState(false), [dif, setDif] = useState(false);
  useEffect(() => { if (c) { setFav(c.favorito); setDif(c.dificil); } }, [c]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!c || pending) return;
      if (e.key === " ") { e.preventDefault(); setVirado(true); }
      if (virado && ["1", "2", "3", "4"].includes(e.key)) avaliar(Number(e.key) as Nota);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });
  if (!c) return (
    <div className="card py-12 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-full" style={{ background: "color-mix(in srgb, var(--good) 14%, transparent)", color: "var(--good)" }}><PartyPopper size={26} /></div>
      <div className="mt-2 text-lg font-semibold">Fila de revisão concluída</div>
      <p className="text-sm muted">{feitos.total} cartão(ões) revisado(s) · {feitos.acertos} lembrados (Bom/Fácil).</p>
      <Link href="/flashcards" className="btn mt-4">Voltar aos baralhos</Link>
    </div>
  );
  const avaliar = (n: Nota) => start(async () => {
    await avaliarCartao(c.id, n);
    setFeitos((f) => ({ total: f.total + 1, acertos: f.acertos + (n >= 3 ? 1 : 0) }));
    if (n === 1) setRepetir((r) => [...r, { ...c, novo: false }]); // volta ao fim da fila da sessão
    setVirado(false);
    setI((x) => x + 1);
  });
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between text-sm muted"><span>Cartão {i + 1} de {lista.length}</span><span>{c.deck}{c.novo && <span className="badge badge-blue ml-2">novo</span>}</span></div>
      <div className="card min-h-64 cursor-pointer space-y-4 text-center" onClick={() => setVirado(true)}>
        <div className="label">Frente</div>
        <p className="law text-xl">{c.frente}</p>
        {virado ? (
          <div className="space-y-2 border-t pt-4" style={{ borderColor: "var(--border)" }}>
            <div className="label">Verso</div>
            <p className="law whitespace-pre-wrap text-lg">{c.verso}</p>
            {c.fundamento && <p className="text-sm muted">{c.fundamento}</p>}
            {c.ref && (c.refHref ? <Link href={c.refHref} className="link text-sm" onClick={(e) => e.stopPropagation()}><BookOpenText size={14} className="mr-1 inline" />{c.ref}</Link> : <p className="text-sm">{c.ref}</p>)}
          </div>
        ) : <p className="pt-6 text-sm faint">Clique ou pressione espaço para ver a resposta</p>}
      </div>
      {virado && (
        <div className="grid grid-cols-4 gap-2">
          {NOTAS.map(([n, l, cor]) => (
            <button key={n} className="btn flex-col !py-2" disabled={pending} onClick={() => avaliar(n)} style={{ borderColor: cor }}>
              <span className="font-semibold" style={{ color: cor }}>{l}</span><span className="text-[11px] faint">{c.previa[n]}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex justify-center gap-2 text-sm">
        <button className="btn btn-sm btn-ghost" onClick={async () => { await marcarCartao(c.id, "favorito", !fav); setFav(!fav); }}><Star size={14} fill={fav ? "currentColor" : "none"} style={{ color: fav ? "var(--warn)" : undefined }} />{fav ? "Favorito" : "Favoritar"}</button>
        <button className="btn btn-sm btn-ghost" onClick={async () => { await marcarCartao(c.id, "dificil", !dif); setDif(!dif); }}><Flag size={14} fill={dif ? "currentColor" : "none"} style={{ color: dif ? "var(--bad)" : undefined }} />{dif ? "Marcado como difícil" : "Marcar como difícil"}</button>
      </div>
      <p className="text-center text-xs faint">Atalhos: espaço = virar · 1 Errei · 2 Difícil · 3 Bom · 4 Fácil</p>
    </div>
  );
}
