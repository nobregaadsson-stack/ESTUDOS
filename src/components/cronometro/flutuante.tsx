"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Maximize2, Minus, Pause, Play, Square, WifiOff } from "lucide-react";
import { fmtRelogio } from "@/lib/cronometro";
import { useCronometro } from "./provider";
import { PontoStatus, ROTULO_STATUS } from "./status";

const CHAVE = "concursos:cron-mini";

/** Cronômetro flutuante: aparece em qualquer página enquanto houver uma sessão aberta. */
export function Flutuante() {
  const { sessao, tempos, disciplinas, operar, abrirResumo, pendentes } = useCronometro();
  const path = usePathname();
  const [mini, setMini] = useState(true);
  useEffect(() => {
    const salvo = localStorage.getItem(CHAVE);
    setMini(salvo === null ? window.innerWidth < 640 : salvo === "1");
  }, []);
  // na própria página do cronômetro o contador grande já está visível
  if (!sessao || path === "/cronometro") return null;
  const alternar = (v: boolean) => { setMini(v); localStorage.setItem(CHAVE, v ? "1" : "0"); };
  const disciplina = disciplinas.find((d) => d.id === sessao.disciplinaId)?.nome ?? "Sem disciplina";
  const relogio = fmtRelogio(tempos.liquido);

  return (
    <>
      <div className="h-16" aria-hidden />
      <div className="fixed bottom-4 right-4 z-30 print:hidden">
        {mini ? (
          <button type="button" onClick={() => alternar(false)} className="menu-pop flex items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-bold tabular-nums" style={{ background: "var(--surface)", borderColor: "var(--border-strong)", boxShadow: "var(--shadow-lg)" }} aria-label={`Cronômetro ${ROTULO_STATUS[sessao.status]}: ${relogio}. Expandir`}>
            <PontoStatus status={sessao.status} />{relogio}
          </button>
        ) : (
          <section className="menu-pop w-64 rounded-2xl border p-3.5" style={{ background: "var(--surface)", borderColor: "var(--border-strong)", boxShadow: "var(--shadow-lg)" }} aria-label="Cronômetro de estudo">
            <div className="flex items-center gap-2 text-xs font-semibold muted">
              <PontoStatus status={sessao.status} />{ROTULO_STATUS[sessao.status]}
              {pendentes > 0 && <WifiOff size={13} aria-label="Aguardando conexão" style={{ color: "var(--warn)" }} />}
              <Link href="/cronometro" className="btn btn-ghost btn-icon ml-auto" title="Abrir o cronômetro" aria-label="Abrir o cronômetro"><Maximize2 size={14} /></Link>
              <button type="button" className="btn btn-ghost btn-icon" onClick={() => alternar(true)} title="Minimizar" aria-label="Minimizar"><Minus size={14} /></button>
            </div>
            <div className="text-3xl font-bold tabular-nums tracking-tight">{relogio}</div>
            <div className="truncate text-xs faint">{disciplina}</div>
            <div className="mt-3 flex gap-2">
              {sessao.status === "FINALIZADO" ? (
                <button type="button" className="btn btn-primary btn-sm flex-1 justify-center" onClick={abrirResumo}>Salvar sessão</button>
              ) : (
                <>
                  {sessao.status === "EM_ANDAMENTO"
                    ? <button type="button" className="btn btn-sm flex-1 justify-center" onClick={() => operar("pausar")}><Pause size={14} />Pausar</button>
                    : <button type="button" className="btn btn-primary btn-sm flex-1 justify-center" onClick={() => operar("retomar")}><Play size={14} />Retomar</button>}
                  <button type="button" className="btn btn-sm flex-1 justify-center" onClick={() => operar("finalizar")}><Square size={12} />Finalizar</button>
                </>
              )}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
