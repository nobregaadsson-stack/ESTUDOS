"use client";
import { useEffect, useState } from "react";
import { Maximize, Pause, Play, Square } from "lucide-react";
import { fmtHoras, fmtRelogio, type DadosSessao } from "@/lib/cronometro";
import { useCronometro } from "./provider";
import { CamposSessao } from "./campos";
import { PontoStatus, ROTULO_STATUS } from "./status";

const RASCUNHO = "concursos:cron-rascunho";

export function PainelCronometro() {
  const { sessao, tempos, disciplinas, iniciar, operar, atualizar, abrirResumo, ocupado, aviso } = useCronometro();
  const [rascunho, setRascunho] = useState<DadosSessao>({});
  const [foco, setFoco] = useState(false);
  useEffect(() => { try { setRascunho(JSON.parse(localStorage.getItem(RASCUNHO) ?? "{}")); } catch {} }, []);
  const editarRascunho = (d: DadosSessao) => setRascunho((r) => { const n = { ...r, ...d }; localStorage.setItem(RASCUNHO, JSON.stringify(n)); return n; });

  useEffect(() => {
    if (!foco) return;
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setFoco(false); };
    window.addEventListener("keydown", esc);
    document.documentElement.requestFullscreen?.().catch(() => {});
    let trava: { release: () => Promise<void> } | null = null;
    (navigator as unknown as { wakeLock?: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen").then((w) => { trava = w; }).catch(() => {});
    return () => { window.removeEventListener("keydown", esc); trava?.release().catch(() => {}); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  }, [foco]);

  const status = sessao?.status ?? "INATIVO";
  const disciplina = disciplinas.find((d) => d.id === sessao?.disciplinaId)?.nome;

  const controles = (
    <div className="flex flex-wrap justify-center gap-3">
      {status === "INATIVO" && <button type="button" className="btn btn-primary btn-lg" disabled={ocupado} onClick={async () => { if (await iniciar(rascunho)) editarRascunho({ assunto: null, observacao: null }); }}><Play size={18} fill="currentColor" />Iniciar estudo</button>}
      {status === "EM_ANDAMENTO" && <button type="button" className="btn btn-lg" onClick={() => operar("pausar")}><Pause size={18} />Pausar</button>}
      {status === "PAUSADO" && <button type="button" className="btn btn-primary btn-lg" onClick={() => operar("retomar")}><Play size={18} fill="currentColor" />Retomar</button>}
      {(status === "EM_ANDAMENTO" || status === "PAUSADO") && <button type="button" className="btn btn-lg" onClick={() => operar("finalizar")}><Square size={15} />Finalizar</button>}
      {status === "FINALIZADO" && <button type="button" className="btn btn-primary btn-lg" onClick={abrirResumo}>Ver resumo e salvar</button>}
    </div>
  );

  return (
    <div className="space-y-4">
      <section className="card space-y-5 !py-8 text-center" aria-label="Cronômetro">
        <div className="flex items-center justify-center gap-2 text-sm font-semibold muted" role="status"><PontoStatus status={status} />{ROTULO_STATUS[status]}</div>
        <div className="font-extrabold tabular-nums tracking-tight" style={{ fontSize: "clamp(3.2rem, 13vw, 6.5rem)", lineHeight: 1 }}>{fmtRelogio(tempos.liquido)}</div>
        {sessao && (
          <div className="text-sm muted">
            {disciplina ?? "Sem disciplina"}{sessao.assunto ? ` · ${sessao.assunto}` : ""}
            {tempos.pausado > 0 && <span className="faint"> · pausado {fmtHoras(tempos.pausado)}</span>}
          </div>
        )}
        {controles}
        {sessao && status !== "FINALIZADO" && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFoco(true)}><Maximize size={14} />Modo foco</button>}
        {aviso && <p className="mx-auto max-w-md rounded-lg px-3 py-2 text-xs badge-amber">{aviso}</p>}
      </section>

      <section className="card space-y-3">
        <div>
          <h2 className="font-bold">{sessao ? "Sobre esta sessão" : "Preparar a sessão"}</h2>
          <p className="text-xs faint">Todos os campos são opcionais: você pode iniciar agora e completar depois.</p>
        </div>
        <CamposSessao key={sessao?.id ?? "rascunho"} valores={sessao ?? rascunho} disciplinas={disciplinas} onMudar={sessao ? atualizar : editarRascunho} />
      </section>

      {foco && (
        <div role="dialog" aria-label="Modo foco" className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-8 p-6 text-center" style={{ background: "var(--bg)" }}>
          <div className="text-sm font-semibold muted">{disciplina ?? "Estudo livre"}</div>
          <div className="font-extrabold tabular-nums" style={{ fontSize: "clamp(4rem, 18vw, 11rem)", lineHeight: 1 }}>{fmtRelogio(tempos.liquido)}</div>
          {controles}
          <button type="button" className="btn btn-ghost" onClick={() => setFoco(false)}>Sair do modo foco (Esc)</button>
        </div>
      )}
    </div>
  );
}
