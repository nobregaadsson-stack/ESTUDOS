import Link from "next/link";
import { ListOrdered, Shuffle, CircleX, RotateCcw, Sparkles, Timer, SlidersHorizontal } from "lucide-react";

const ICONE: Record<string, typeof ListOrdered> = { sequencial: ListOrdered, aleatorio: Shuffle, erros: CircleX, revisao: RotateCcw, "nao-respondidas": Sparkles };
import type { FiltrosQuestao } from "@/lib/questoes";
import type { opcoesFiltro } from "@/lib/questoes";

export const MODOS: [string, string, string][] = [
  ["sequencial", "Sequencial", "Na ordem dos artigos"],
  ["aleatorio", "Aleatório", "Ordem sorteada"],
  ["erros", "Modo de erros", "Só as que você errou por último"],
  ["revisao", "Revisão", "Já respondidas, priorizando as mais difíceis para você"],
  ["nao-respondidas", "Não respondidas", "Questões inéditas para você"],
];

export function FiltrosQuestoes({ f, op, base = "/questoes" }: { f: FiltrosQuestao; op: Awaited<ReturnType<typeof opcoesFiltro>>; base?: string }) {
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams(Object.entries({ ...f, ...extra }).filter(([, v]) => v) as [string, string][]);
    return `${base}?${p.toString()}`;
  };
  const modo = f.modo ?? "sequencial";
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="segmented">
          {MODOS.map(([k, l, d]) => { const I = ICONE[k]; return <Link key={k} href={qs({ modo: k })} title={d} aria-current={modo === k ? "page" : undefined} className={modo === k ? "on" : ""}><I size={14} />{l}</Link>; })}
        </div>
        <Link href="/simulados/novo" className="btn btn-soft btn-sm"><Timer size={14} />Modo simulado</Link>
      </div>
      <form method="get" action={base} className="card grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
        <div className="col-span-full -mb-1 flex items-center gap-2 text-sm font-semibold"><SlidersHorizontal size={15} className="muted" />Filtros</div>
        <input type="hidden" name="modo" value={modo} />
        {f.artigo && <input type="hidden" name="artigo" value={f.artigo} />}
        {f.caderno && <input type="hidden" name="caderno" value={f.caderno} />}
        <Sel name="disciplina" label="Disciplina" v={f.disciplina} opts={op.disciplinas.map((d) => [d.id, d.nome])} />
        <Sel name="banca" label="Banca" v={f.banca} opts={[["sem", "Sem banca (inéditas/IA)"], ...op.bancas.map((b) => [b.id, b.sigla] as [string, string])]} />
        <Sel name="ano" label="Ano" v={f.ano} opts={op.anos.map((a) => [String(a), String(a)])} />
        <Sel name="concurso" label="Concurso" v={f.concurso} opts={op.concursos.map((c) => [c.id, `${c.orgao} — ${c.cargo}${c.ano ? ` (${c.ano})` : ""}`])} />
        <Sel name="cargo" label="Cargo" v={f.cargo} opts={op.cargos.map((c) => [c, c])} />
        <Sel name="tipo" label="Modalidade" v={f.tipo} opts={[["ME", "Múltipla escolha"], ["CE", "Certo ou errado"]]} />
        <Sel name="situacao" label="Situação" v={f.situacao} opts={[["certas", "Acertei"], ["erradas", "Errei"], ["nao-respondidas", "Não respondidas"], ["resolvidas", "Já resolvidas"]]} />
        <Sel name="origem" label="Origem" v={f.origem} opts={[["CONCURSO", "Aplicadas em concurso"], ["INEDITA", "Inéditas (plataforma)"], ["IA", "Geradas por IA"]]} />
        <div className="grid grid-cols-2 gap-2"><div><label className="label">Art. de</label><input name="de" defaultValue={f.de} className="input" inputMode="numeric" /></div><div><label className="label">até</label><input name="ate" defaultValue={f.ate} className="input" inputMode="numeric" /></div></div>
        <div><label className="label">Texto</label><input name="q" defaultValue={f.q} className="input" placeholder="palavra-chave" /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="favoritas" value="1" defaultChecked={!!f.favoritas} /> Favoritas</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="comentadas" value="1" defaultChecked={!!f.comentadas} /> Com comentários</label>
        <div className="col-span-2 flex items-end gap-2 md:col-span-2 lg:col-span-4 lg:justify-end">
          <Link href={`${base}?modo=${modo}${f.artigo ? `&artigo=${f.artigo}` : ""}${f.caderno ? `&caderno=${f.caderno}` : ""}`} className="btn">Limpar</Link>
          <button className="btn btn-primary">Filtrar</button>
        </div>
      </form>
    </div>
  );
}

function Sel({ name, label, v, opts }: { name: string; label: string; v?: string; opts: [string, string][] }) {
  return (
    <div>
      <label className="label" htmlFor={`f-${name}`}>{label}</label>
      <select id={`f-${name}`} name={name} defaultValue={v ?? ""} className="select">
        <option value="">Todos</option>
        {opts.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
      </select>
    </div>
  );
}
