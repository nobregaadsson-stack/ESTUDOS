"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Maximize, Play } from "lucide-react";
import { useRouter } from "next/navigation";
import { registrarTempoEstudo } from "@/app/actions/cronogramas";

type Opcao = { id: string; titulo: string };
type Estado = { inicio: number | null; acumulado: number; atividadeId: string };
const CHAVE = "concursos:cronometro";

const fmt = (seg: number) => {
  const s = Math.max(0, Math.floor(seg));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return `${h ? h + ":" : ""}${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`;
};

/** Cronômetro de estudo com modo foco em tela cheia. O estado fica no navegador, então sobrevive a recarregamentos. */
export function CronogramaTimer({ atividades }: { atividades: Opcao[] }) {
  const router = useRouter();
  const [pend, start] = useTransition();
  const [est, setEst] = useState<Estado>({ inicio: null, acumulado: 0, atividadeId: "" });
  const [agora, setAgora] = useState(Date.now());
  const [foco, setFoco] = useState(false);
  const [pronto, setPronto] = useState(false);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);

  useEffect(() => {
    try { const r = localStorage.getItem(CHAVE); if (r) setEst(JSON.parse(r)); } catch {}
    setPronto(true);
  }, []);
  useEffect(() => { if (pronto) localStorage.setItem(CHAVE, JSON.stringify(est)); }, [est, pronto]);
  useEffect(() => { if (est.inicio === null) return; const t = setInterval(() => setAgora(Date.now()), 1000); return () => clearInterval(t); }, [est.inicio]);

  const seg = Math.max(0, est.acumulado + (est.inicio ? Math.floor((agora - est.inicio) / 1000) : 0));
  const rodando = est.inicio !== null;

  useEffect(() => {
    if (!foco) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") sair(); };
    window.addEventListener("keydown", esc);
    document.documentElement.requestFullscreen?.().catch(() => {});
    (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen").then((w) => { wake.current = w; }).catch(() => {});
    return () => { window.removeEventListener("keydown", esc); wake.current?.release().catch(() => {}); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, [foco]); // eslint-disable-line react-hooks/exhaustive-deps

  function sair() { setFoco(false); }
  function iniciar() { const t = Date.now(); setAgora(t); setEst((e) => ({ ...e, inicio: t })); }
  function pausar() { setEst((e) => ({ ...e, acumulado: e.acumulado + (e.inicio ? Math.floor((Date.now() - e.inicio) / 1000) : 0), inicio: null })); }
  function encerrar() {
    const total = est.acumulado + (est.inicio ? Math.floor((Date.now() - est.inicio) / 1000) : 0);
    const atividadeId = est.atividadeId || null;
    setEst({ inicio: null, acumulado: 0, atividadeId: est.atividadeId });
    setFoco(false);
    start(async () => { await registrarTempoEstudo(total / 60, atividadeId); router.refresh(); });
  }

  const alvo = atividades.find((a) => a.id === est.atividadeId)?.titulo;
  const controles = (grande = false) => (
    <div className={`flex flex-wrap items-center gap-2 ${grande ? "justify-center" : ""}`}>
      {rodando ? <button type="button" className={`btn ${grande ? "btn-lg" : "btn-sm"}`} onClick={pausar}>⏸ Pausar</button> : <button type="button" className={`btn btn-primary ${grande ? "btn-lg" : "btn-sm"}`} onClick={iniciar}><Play size={grande ? 18 : 13} fill="currentColor" />{seg ? "Continuar" : "Iniciar"}</button>}
      {seg > 0 && <button type="button" className={`btn ${grande ? "btn-lg" : "btn-sm"}`} onClick={encerrar} disabled={pend}>⏹ Encerrar e registrar</button>}
    </div>
  );

  return (
    <>
      <div className="card flex flex-wrap items-center gap-4" style={{ padding: "0.9rem 1.1rem" }}>
        <div>
          <div className="text-xs font-semibold muted">Cronômetro de estudo</div>
          <div className="text-3xl font-semibold tabular-nums" style={{ letterSpacing: "0.02em" }} aria-live="off">{pronto ? fmt(seg) : "00:00"}</div>
        </div>
        <div className="min-w-[12rem] flex-1">
          <select className="select" value={est.atividadeId} onChange={(e) => setEst((s) => ({ ...s, atividadeId: e.target.value }))} aria-label="Atividade em estudo">
            <option value="">Estudo livre (sem atividade)</option>
            {atividades.map((a) => <option key={a.id} value={a.id}>{a.titulo.slice(0, 70)}</option>)}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {controles()}
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => setFoco(true)} title="Tela cheia, sem distrações"><Maximize size={14} />Modo foco</button>
        </div>
      </div>

      {foco && (
        <div role="dialog" aria-label="Modo foco" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 p-6 text-center" style={{ background: "var(--bg, #0b1220)", color: "var(--text, #fff)" }}>
          <div className="text-sm uppercase tracking-widest muted">{alvo ?? "Estudo livre"}</div>
          <div className="font-semibold tabular-nums" style={{ fontSize: "clamp(4rem, 18vw, 11rem)", lineHeight: 1 }}>{fmt(seg)}</div>
          {controles(true)}
          <button type="button" className="btn btn-ghost" onClick={sair}>Minimizar (Esc)</button>
        </div>
      )}
    </>
  );
}
