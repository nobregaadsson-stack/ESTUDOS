"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { fmtHoras } from "@/lib/cronometro";
import { salvarMetas } from "@/app/actions/cronometro";
import { Progress } from "@/components/ui";
import { useCronometro } from "./provider";

type Valores = { dia: number; semana: number; mes: number };
const PERIODOS = [["dia", "Meta diária", "hoje"], ["semana", "Meta semanal", "nesta semana"], ["mes", "Meta mensal", "neste mês"]] as const;

/** Barras de progresso (com a sessão aberta contando ao vivo) e edição das metas. */
export function Metas({ metas, salvo, inicios }: { metas: Valores; salvo: Valores; inicios: Valores }) {
  const { sessao, tempos } = useCronometro();
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [pendente, iniciarTransicao] = useTransition();
  const aoVivo = (k: keyof Valores) => salvo[k] + (sessao && sessao.iniciadaEm >= inicios[k] ? tempos.liquido : 0);
  const gravar = (v: Valores) => iniciarTransicao(async () => { await salvarMetas(v); setEditando(false); router.refresh(); });

  return (
    <section className="card space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">Metas de tempo</h2>
        <button type="button" className="btn btn-sm" onClick={() => setEditando(!editando)}>{editando ? "Cancelar" : "Alterar metas"}</button>
      </div>
      {!editando ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {PERIODOS.map(([k, titulo, quando]) => {
            const meta = metas[k] * 60, feito = aoVivo(k), pct = meta ? Math.round((feito / meta) * 100) : 0;
            return (
              <div key={k} className="space-y-1.5">
                <div className="flex justify-between text-xs"><span className="font-semibold muted">{titulo}</span><span className="font-bold tabular-nums">{meta ? `${pct}%` : "sem meta"}</span></div>
                <Progress value={meta ? feito : 0} max={meta || 1} tone={meta && pct >= 100 ? "var(--good)" : "var(--accent)"} />
                <div className="text-xs faint">{fmtHoras(feito)} {quando}{meta ? ` de ${fmtHoras(meta)}` : ""}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <form className="space-y-3" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const min = (k: string) => Number(f.get(`${k}-h`) || 0) * 60 + Number(f.get(`${k}-m`) || 0);
          gravar({ dia: min("dia"), semana: min("semana"), mes: min("mes") });
        }}>
          {PERIODOS.map(([k, titulo]) => (
            <div key={k} className="flex flex-wrap items-end gap-2">
              <span className="w-32 pb-2 text-sm font-semibold">{titulo}</span>
              <label className="w-24"><span className="label">Horas</span><input name={`${k}-h`} type="number" min={0} className="input" defaultValue={Math.floor(metas[k] / 60)} /></label>
              <label className="w-24"><span className="label">Minutos</span><input name={`${k}-m`} type="number" min={0} max={59} className="input" defaultValue={metas[k] % 60} /></label>
              {metas[k] > 0 && <button type="button" className="btn btn-sm btn-ghost btn-danger mb-1" disabled={pendente} onClick={() => gravar({ ...metas, [k]: 0 })}><Trash2 size={14} />Excluir</button>}
            </div>
          ))}
          <button className="btn btn-primary" disabled={pendente}>Salvar metas</button>
          <p className="text-xs faint">Zero significa sem meta. A meta diária é a mesma do painel inicial.</p>
        </form>
      )}
    </section>
  );
}
