"use client";
import { useEffect, useState } from "react";
import { X } from "lucide-react";

const CORES = [
  ["red", "Exceções e pegadinhas", "var(--hl-red-b)"],
  ["blue", "Expressões importantes", "var(--hl-blue-b)"],
  ["gold", "Prazos e números", "var(--hl-gold-b)"],
  ["green", "Requisitos e regras", "var(--hl-green-b)"],
  ["auto", "Marcação automática", "var(--text-3)"],
] as const;

/** Liga/desliga cada tipo de destaque individualmente (preferência guardada no navegador). */
export function ControleDestaques({ alvoId }: { alvoId: string }) {
  const [ocultos, setOcultos] = useState<string[]>([]);
  useEffect(() => { try { setOcultos(JSON.parse(localStorage.getItem("lei:destaques-ocultos") ?? "[]")); } catch {} }, []);
  useEffect(() => {
    const el = document.getElementById(alvoId);
    if (!el) return;
    CORES.forEach(([k]) => el.classList.toggle(`hide-${k}`, ocultos.includes(k)));
    localStorage.setItem("lei:destaques-ocultos", JSON.stringify(ocultos));
  }, [ocultos, alvoId]);
  const alternar = (k: string) => setOcultos((o) => (o.includes(k) ? o.filter((x) => x !== k) : [...o, k]));
  return (
    <div className="no-print flex flex-wrap items-center gap-2 text-xs">
      <span className="muted">Mostrar:</span>
      {CORES.map(([k, rot, cor]) => {
        const on = !ocultos.includes(k);
        return (
          <button key={k} type="button" onClick={() => alternar(k)} aria-pressed={on} className="chip" style={{ opacity: on ? 1 : 0.5 }} title={on ? "Clique para ocultar" : "Clique para mostrar"}>
            <span className="dot" style={{ background: cor }} /> {rot}
          </button>
        );
      })}
    </div>
  );
}

type Historico = {
  expressao: string; dispositivo: string; total: number; bancas: Record<string, number>; aproveitamento: number | null; tentativas: number; anos: number[];
  itens: { id: string; origem: string; banca: string | null; ano: number | null; concurso: string | null; texto: string; gabarito: string | null; motivo: string; alteracoes: { original: string; alterado: string; explicacao: string }[]; comentario: string | null; pegadinha: string | null; acertou: number | null; tentativas: number }[];
};

/** Clique numa expressão destacada → painel com as questões que exploraram aquele trecho. */
export function HistoricoCobranca({ slug }: { slug: string }) {
  const [h, setH] = useState<Historico | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    async function abrir(el: HTMLElement) {
      const [d, ini, fim] = (el.dataset.hist ?? "").split("|");
      setCarregando(true); setErro(null); setH(null);
      try {
        const r = await fetch(`/legislacao/${slug}/historico?d=${d}&ini=${ini}&fim=${fim}`);
        if (!r.ok) throw new Error();
        setH(await r.json());
      } catch { setErro("Não foi possível carregar o histórico."); }
      setCarregando(false);
    }
    const onClick = (e: MouseEvent) => {
      if (window.getSelection()?.toString().trim()) return;
      const el = (e.target as HTMLElement).closest?.("mark[data-hist]") as HTMLElement | null;
      if (el) abrir(el);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setH(null); setErro(null); setCarregando(false); }
      if (e.key === "Enter") { const el = (e.target as HTMLElement).closest?.("mark[data-hist]") as HTMLElement | null; if (el) abrir(el); }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("click", onClick); document.removeEventListener("keydown", onKey); };
  }, [slug]);

  if (!h && !carregando && !erro) return null;
  const fechar = () => { setH(null); setErro(null); setCarregando(false); };
  return (
    <aside className="no-print fixed inset-y-0 right-0 z-50 w-full max-w-md overflow-y-auto border-l p-4 font-sans text-sm shadow-2xl" style={{ background: "var(--surface)", borderColor: "var(--border)" }} aria-label="Histórico de cobrança">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold muted">Histórico de cobrança</div>
          {h && <div className="mt-1 text-base font-semibold">“{h.expressao.length > 90 ? h.expressao.slice(0, 90) + "…" : h.expressao}”</div>}
          {h && <div className="text-xs muted">{h.dispositivo}</div>}
        </div>
        <button className="btn btn-sm btn-ghost" onClick={fechar} aria-label="Fechar"><X size={16} /></button>
      </div>
      {carregando && <p className="muted">Buscando questões…</p>}
      {erro && <p style={{ color: "var(--bad)" }}>{erro}</p>}
      {h && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="card-flat p-2"><div className="text-lg font-semibold">{h.total}</div><div className="text-xs muted">questões</div></div>
            <div className="card-flat p-2"><div className="text-lg font-semibold">{Object.keys(h.bancas).length || "—"}</div><div className="text-xs muted">bancas</div></div>
            <div className="card-flat p-2"><div className="text-lg font-semibold">{h.aproveitamento === null ? "—" : `${Math.round(h.aproveitamento * 100)}%`}</div><div className="text-xs muted">seu acerto</div></div>
          </div>
          {h.total > 0 && <p className="text-xs muted">{Object.entries(h.bancas).sort((a, b) => b[1] - a[1]).map(([b, n]) => `${b} (${n})`).join(" · ")}{h.anos.length ? ` · provas de ${h.anos[0]}${h.anos.length > 1 ? ` a ${h.anos[h.anos.length - 1]}` : ""}` : ""}</p>}
          {h.total === 0 && <p className="muted">Nenhuma questão publicada na base explorou este trecho até agora. Os destaques marcados como “detecção automática” vêm do próprio texto da lei, não de estatística de provas.</p>}
          {h.itens.map((q) => (
            <article key={q.id} className="card-flat space-y-2 p-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className={`badge ${q.origem === "CONCURSO" ? "badge-blue" : "badge-gray"}`}>{q.origem === "CONCURSO" ? "Concurso" : q.origem === "IA" ? "Inédita (IA)" : "Inédita"}</span>
                {q.banca && <span className="badge">{q.banca}</span>}{q.ano && <span className="badge">{q.ano}</span>}
                <span className="faint">{q.motivo}</span>
                {q.acertou !== null && <span className="ml-auto" style={{ color: q.acertou >= 0.5 ? "var(--good)" : "var(--bad)" }}>você: {Math.round(q.acertou * 100)}%</span>}
              </div>
              {q.concurso && <div className="text-xs faint">{q.concurso}</div>}
              <p>{q.texto}</p>
              {q.gabarito && <p className="text-xs"><strong>Gabarito:</strong> {q.gabarito}</p>}
              {q.alteracoes.map((a, i) => (
                <p key={i} className="rounded p-2 text-xs" style={{ background: "var(--surface-2)" }}>
                  <span className="hl-blue">{a.original}</span> → <span className="hl-red">{a.alterado}</span>{a.explicacao && <><br />{a.explicacao}</>}
                </p>
              ))}
              {q.pegadinha && <p className="text-xs"><strong>Pegadinha:</strong> {q.pegadinha}</p>}
              {q.comentario && <p className="text-xs muted">{q.comentario}</p>}
            </article>
          ))}
        </div>
      )}
    </aside>
  );
}
