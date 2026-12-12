import Link from "next/link";
import { Check, ChevronsRight, Ellipsis, Undo2 } from "lucide-react";
import { MenuDetalhes } from "@/components/menu-detalhes";
import { BotaoCronometrar } from "@/components/cronometro/botao-cronometrar";
import { ATIVIDADE_DO_CRONOGRAMA } from "@/lib/cronometro";
import { fmtData } from "@/lib/dates";
import { TIPOS_ATIVIDADE, STATUS_ATIVIDADE, linkAtividade } from "@/lib/constants";
import { AtividadeTile } from "@/components/icons";
import { COR_TIPO } from "@/lib/cronograma-ui";
import { adiarAtividade, definirStatusAtividade, excluirAtividade, moverAtividade, registrarProgresso } from "@/app/actions/cronogramas";

type Item = {
  id: string; tipo: string; titulo: string; status: string; minutos: number; meta: number; progresso: number; data: Date; dataOriginal: Date;
  reprogramadaDeId: string | null; disciplinaId: string | null; artigoIni: number | null; artigoFim: number | null;
  diploma: { slug: string } | null; disciplina?: { nome: string } | null;
};

const oculto = (name: string, value: string | number) => <input type="hidden" name={name} value={value} />;

/** Linha de atividade com ações rápidas (concluir/adiar) e menu para mover, registrar progresso, pular e excluir. */
export function AtividadeLinha({ a, hoje, movidaPara, mostrarDisciplina = false }: { a: Item; hoje: Date; movidaPara?: Date; mostrarDisciplina?: boolean }) {
  const s = STATUS_ATIVIDADE[a.status] ?? STATUS_ATIVIDADE.PENDENTE;
  const repro = a.status === "REPROGRAMADA";
  const feita = a.status === "CONCLUIDA";
  const vencida = !repro && !feita && a.data < hoje;
  const cor = COR_TIPO[a.tipo] ?? "var(--accent)";
  return (
    <li className={`group flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm transition-colors hover:bg-[var(--surface-2)] ${repro ? "opacity-60" : ""}`} style={{ borderLeft: `3px solid ${repro ? "var(--border)" : cor}` }}>
      <AtividadeTile tipo={a.tipo} size={32} />
      <div className="min-w-0 flex-1">
        {repro ? <span className="line-through">{a.titulo}</span> : <Link href={linkAtividade({ ...a, id: a.id })} className={`hover:underline ${feita ? "line-through opacity-70" : ""}`}>{a.titulo}</Link>}
        <div className="text-xs faint">
          {TIPOS_ATIVIDADE[a.tipo]?.label} · {a.minutos} min{mostrarDisciplina && a.disciplina ? ` · ${a.disciplina.nome}` : ""}
          {a.meta ? ` · ${a.progresso}/${a.meta}` : ""}
          {vencida && <span style={{ color: "var(--bad)" }}> · venceu em {fmtData(a.data, { day: "2-digit", month: "2-digit" })}</span>}
          {a.reprogramadaDeId && ` · reprogramada (original ${fmtData(a.dataOriginal, { day: "2-digit", month: "2-digit" })})`}
          {repro && movidaPara && ` · movida para ${fmtData(movidaPara, { day: "2-digit", month: "2-digit" })}`}
        </div>
        {a.meta > 0 && !repro && <div className="mt-1 h-1 w-40 max-w-full overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}><div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.round((a.progresso / a.meta) * 100))}%`, background: cor }} /></div>}
      </div>
      <span className={`badge ${s.cls}`}>{s.label}</span>
      {!repro && (
        <div className="flex items-center gap-1">
          {!feita && <BotaoCronometrar dados={{ atividadeId: a.id, disciplinaId: a.disciplinaId, atividade: ATIVIDADE_DO_CRONOGRAMA[a.tipo] ?? null, assunto: a.titulo }} />}
          {!feita && <form action={definirStatusAtividade}>{oculto("id", a.id)}{oculto("status", "CONCLUIDA")}<button className="btn btn-sm" title="Marcar como concluída" aria-label="Marcar como concluída"><Check size={14} strokeWidth={2.5} /></button></form>}
          {feita && <form action={definirStatusAtividade}>{oculto("id", a.id)}{oculto("status", "PENDENTE")}<button className="btn btn-sm btn-ghost" title="Desfazer conclusão" aria-label="Desfazer conclusão"><Undo2 size={14} /></button></form>}
          {!feita && <form action={adiarAtividade}>{oculto("id", a.id)}{oculto("dias", 1)}<button className="btn btn-sm btn-ghost" title="Adiar para amanhã" aria-label="Adiar para amanhã"><ChevronsRight size={14} />1d</button></form>}
          <MenuDetalhes rotulo={<Ellipsis size={16} />} ariaLabel="Mais ações">
            <div className="card menu-pop absolute right-0 z-20 mt-1 w-72 space-y-3 text-xs" style={{ padding: "0.75rem", boxShadow: "var(--shadow-lg)" }}>
              {!feita && (
                <form action={moverAtividade} className="flex items-end gap-2">
                  {oculto("id", a.id)}
                  <label className="flex-1"><span className="label">Mover para o dia</span><input type="date" name="data" className="input" defaultValue={a.data.toISOString().slice(0, 10)} required /></label>
                  <button className="btn btn-sm">Mover</button>
                </form>
              )}
              {a.meta > 0 && !feita && (
                <form action={registrarProgresso} className="flex items-end gap-2">
                  {oculto("id", a.id)}
                  <label className="flex-1"><span className="label">Progresso (de {a.meta})</span><input type="number" name="progresso" min={0} max={a.meta} defaultValue={a.progresso} className="input" /></label>
                  <button className="btn btn-sm">Salvar</button>
                </form>
              )}
              <div className="flex flex-wrap gap-2">
                {!feita && a.status !== "NAO_REALIZADA" && <form action={definirStatusAtividade}>{oculto("id", a.id)}{oculto("status", "NAO_REALIZADA")}<button className="btn btn-sm">Pular (não realizada)</button></form>}
                <form action={excluirAtividade}>{oculto("id", a.id)}<button className="btn btn-sm btn-danger">Excluir</button></form>
              </div>
            </div>
          </MenuDetalhes>
        </div>
      )}
    </li>
  );
}
