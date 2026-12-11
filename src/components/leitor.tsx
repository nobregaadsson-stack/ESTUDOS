"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Eraser, Highlighter, Star, StickyNote } from "lucide-react";
import { useRouter } from "next/navigation";
import { marcarLido, salvarAnotacao, excluirAnotacao, salvarDestaque, limparDestaques } from "@/app/actions/legislacao";
import { toggleFavorito } from "@/app/actions/questoes";

// Marca o artigo como lido quando permanece visível por alguns segundos.
export function LeituraTracker({ lidos }: { lidos: string[] }) {
  const lidosRef = useRef(new Set(lidos));
  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const id = (e.target as HTMLElement).dataset.artigo!;
        if (lidosRef.current.has(id)) continue;
        if (e.isIntersecting && e.intersectionRatio > 0.35) {
          if (!timers.has(id)) timers.set(id, setTimeout(() => {
            lidosRef.current.add(id);
            marcarLido(id);
            document.querySelector(`[data-lido-badge="${id}"]`)?.classList.remove("hidden");
          }, 7000));
        } else { clearTimeout(timers.get(id)); timers.delete(id); }
      }
    }, { threshold: [0, 0.35, 0.7] });
    document.querySelectorAll("[data-artigo]").forEach((el) => io.observe(el));
    return () => { io.disconnect(); timers.forEach(clearTimeout); };
  }, []);
  return null;
}

// Marca-texto: selecione um trecho dentro de um dispositivo para destacá-lo.
export function MarcaTexto({ slug }: { slug: string }) {
  const [pos, setPos] = useState<{ x: number; y: number; disp: string; texto: string } | null>(null);
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    const onUp = () => {
      const sel = window.getSelection();
      const txt = sel?.toString().trim() ?? "";
      if (!sel || !txt || sel.rangeCount === 0) return setPos(null);
      const node = sel.anchorNode?.parentElement?.closest("p[id]") as HTMLElement | null;
      const node2 = sel.focusNode?.parentElement?.closest("p[id]") as HTMLElement | null;
      if (!node || node !== node2 || !node.closest(".law")) return setPos(null);
      const r = sel.getRangeAt(0).getBoundingClientRect();
      setPos({ x: r.left + r.width / 2, y: r.top + window.scrollY - 40, disp: node.id, texto: txt });
    };
    document.addEventListener("mouseup", onUp);
    document.addEventListener("touchend", onUp);
    return () => { document.removeEventListener("mouseup", onUp); document.removeEventListener("touchend", onUp); };
  }, []);
  if (!pos) return null;
  return (
    <button className="btn btn-primary btn-sm no-print absolute z-40 shadow-lg" style={{ left: pos.x - 50, top: pos.y }} disabled={pending}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => start(async () => { await salvarDestaque(pos.disp, pos.texto, slug); setPos(null); window.getSelection()?.removeAllRanges(); router.refresh(); })}>
      <Highlighter size={15} />Destacar
    </button>
  );
}

type Nota = { id: string; texto: string; dispositivoId: string; rotulo: string };

export function AcoesArtigo({ artigoId, slug, favorito, lido, notas, dispositivos, temDestaque, abrirNotas }: {
  artigoId: string; slug: string; favorito: boolean; lido: boolean; notas: Nota[]; dispositivos: { id: string; rotulo: string }[]; temDestaque: boolean; abrirNotas?: boolean;
}) {
  const [fav, setFav] = useState(favorito);
  const [isLido, setLido] = useState(lido);
  const [aberto, setAberto] = useState(!!abrirNotas && notas.length > 0);
  const [lista, setLista] = useState(notas);
  const [txt, setTxt] = useState("");
  const [alvo, setAlvo] = useState(artigoId);
  const router = useRouter();
  return (
    <div className="no-print font-sans">
      <div className="flex flex-wrap items-center gap-1 text-xs">
        <button className="btn btn-sm btn-ghost" onClick={async () => setFav(await toggleFavorito("DISPOSITIVO", artigoId))} title="Favoritar artigo"><Star size={15} fill={fav ? "currentColor" : "none"} style={{ color: fav ? "var(--warn)" : undefined }} /></button>
        <button className="btn btn-sm btn-ghost" onClick={async () => { await marcarLido(artigoId); setLido(true); }} title="Registrar leitura">{isLido ? <><Check size={14} />Lido</> : "Marcar como lido"}</button>
        <span data-lido-badge={artigoId} className={`badge badge-green ${isLido ? "hidden" : "hidden"}`}>lido</span>
        <button className="btn btn-sm btn-ghost" onClick={() => setAberto(!aberto)}><StickyNote size={15} />Anotações{lista.length ? ` (${lista.length})` : ""}</button>
        {temDestaque && <button className="btn btn-sm btn-ghost" title="Remover meus destaques deste artigo" onClick={async () => { for (const d of dispositivos) await limparDestaques(d.id, slug); router.refresh(); }}><Eraser size={15} />Limpar marca-texto</button>}
      </div>
      {aberto && (
        <div className="mt-2 space-y-2 rounded-lg p-3" style={{ background: "var(--surface-2)" }}>
          {lista.map((n) => (
            <div key={n.id} className="flex items-start gap-2 text-sm">
              <span className="badge">{n.rotulo}</span><p className="flex-1 whitespace-pre-wrap">{n.texto}</p>
              <button className="text-xs faint hover:underline" onClick={async () => { await excluirAnotacao(n.id); setLista(lista.filter((x) => x.id !== n.id)); }}>excluir</button>
            </div>
          ))}
          <div className="flex flex-col gap-2 sm:flex-row">
            <select className="select sm:w-40" value={alvo} onChange={(e) => setAlvo(e.target.value)}>{dispositivos.map((d) => <option key={d.id} value={d.id}>{d.rotulo}</option>)}</select>
            <textarea className="textarea" rows={2} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Sua anotação fica vinculada a este dispositivo…" />
            <button className="btn btn-sm" disabled={!txt.trim()} onClick={async () => {
              const a = await salvarAnotacao(alvo, txt);
              if (a) { setLista([...lista, { id: a.id, texto: a.texto, dispositivoId: alvo, rotulo: dispositivos.find((d) => d.id === alvo)?.rotulo ?? "" }]); setTxt(""); }
            }}>Salvar</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function BotaoImprimir({ label = "Imprimir / salvar PDF" }: { label?: string }) {
  return <button className="btn no-print" onClick={() => window.print()}>{label}</button>;
}
