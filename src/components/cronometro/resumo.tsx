"use client";
import { useEffect } from "react";
import { fmtHoras } from "@/lib/cronometro";
import { useCronometro } from "./provider";
import { CamposSessao } from "./campos";

/** Tela "Sessão finalizada": completar informações, salvar ou descartar. */
export function Resumo({ onFechar }: { onFechar: () => void }) {
  const { sessao, tempos, disciplinas, atualizar, salvar, descartar, ocupado, aviso } = useCronometro();
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onFechar(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onFechar]);
  if (!sessao) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4 sm:items-center" style={{ background: "rgba(8,12,22,.6)" }}>
      <div role="dialog" aria-modal="true" aria-label="Sessão finalizada" className="card menu-pop w-full max-w-md space-y-4" style={{ boxShadow: "var(--shadow-lg)" }}>
        <h2 className="text-lg font-bold">Sessão finalizada</h2>
        <dl className="space-y-1 text-sm">
          <div className="flex justify-between"><dt className="muted">Tempo total transcorrido</dt><dd className="tabular-nums">{fmtHoras(tempos.total)}</dd></div>
          <div className="flex justify-between"><dt className="muted">Tempo pausado</dt><dd className="tabular-nums">{fmtHoras(tempos.pausado)}</dd></div>
          <div className="flex justify-between border-t pt-2 text-base font-bold" style={{ borderColor: "var(--border)" }}><dt>Tempo líquido de estudo</dt><dd className="tabular-nums">{fmtHoras(tempos.liquido)}</dd></div>
        </dl>
        <CamposSessao valores={sessao} disciplinas={disciplinas} onMudar={atualizar} />
        {aviso && <p className="rounded-lg px-3 py-2 text-xs badge-amber">{aviso}</p>}
        <div className="flex flex-wrap items-center gap-2">
          {/* os campos já são gravados ao sair deles; salvar apenas conclui a sessão */}
          <button type="button" className="btn btn-primary" disabled={ocupado} onClick={() => salvar({})}>Salvar sessão</button>
          <button type="button" className="btn btn-danger" disabled={ocupado} onClick={() => { if (confirm("Descartar esta sessão? O tempo não será registrado.")) descartar(); }}>Descartar sessão</button>
          <button type="button" className="btn btn-ghost ml-auto" onClick={onFechar}>Depois</button>
        </div>
      </div>
    </div>
  );
}
