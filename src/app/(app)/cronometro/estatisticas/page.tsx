import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDias, diaKey, inicioDoDia, inicioMes, inicioSemana, fmtData } from "@/lib/dates";
import { ATIVIDADES_ESTUDO, fmtHoras } from "@/lib/cronometro";
import { PageHeader, Section, Stat, Tabs, Empty } from "@/components/ui";
import { AbasCronometro } from "@/components/cronometro/abas";

export const metadata = { title: "Estatísticas de tempo" };

const PERIODOS = { dia: "Hoje", semana: "Semana", mes: "Mês", tudo: "Tudo", personalizado: "Personalizado" } as const;
const dataValida = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? new Date(`${s}T00:00:00-03:00`) : null);

/** Barras horizontais de uma só série, com o valor escrito ao lado. */
function Distribuicao({ itens }: { itens: [string, number][] }) {
  const total = itens.reduce((t, [, v]) => t + v, 0), maior = Math.max(1, ...itens.map(([, v]) => v));
  if (!total) return <div className="card text-sm muted">Sem tempo registrado no período.</div>;
  return (
    <ul className="card space-y-3">
      {itens.map(([nome, seg]) => (
        <li key={nome} className="space-y-1">
          <div className="flex justify-between gap-3 text-sm"><span>{nome}</span><span className="shrink-0 tabular-nums"><strong>{fmtHoras(seg)}</strong> <span className="faint">· {Math.round((seg / total) * 100)}%</span></span></div>
          <div className="h-2.5 overflow-hidden rounded-full" style={{ background: "var(--surface-3)" }}><div className="bar-grow h-full rounded-full" style={{ width: `${Math.max(1, (seg / maior) * 100)}%`, background: "var(--series-1)" }} /></div>
        </li>
      ))}
    </ul>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ periodo?: string; de?: string; ate?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const periodo = (sp.periodo && sp.periodo in PERIODOS ? sp.periodo : "semana") as keyof typeof PERIODOS;
  // Só sessões salvas e sempre o tempo líquido. Uma sessão que cruza a meia-noite conta no dia em que começou.
  const todas = await prisma.sessaoEstudo.findMany({ where: { userId: u.id, status: "SALVA" }, select: { iniciadaEm: true, liquidoSeg: true, atividade: true, disciplina: { select: { nome: true } } }, orderBy: { iniciadaEm: "asc" } });
  const hoje = inicioDoDia();
  const somar = (l: typeof todas) => l.reduce((t, s) => t + s.liquidoSeg, 0);
  const desde = (d: Date) => todas.filter((s) => s.iniciadaEm >= d);

  const primeiro = todas[0] ? inicioDoDia(todas[0].iniciadaEm) : hoje;
  const de = periodo === "dia" ? hoje : periodo === "semana" ? inicioSemana() : periodo === "mes" ? inicioMes() : periodo === "tudo" ? primeiro : dataValida(sp.de) ?? primeiro;
  const ate = periodo === "personalizado" ? dataValida(sp.ate) ?? hoje : hoje;
  const sel = todas.filter((s) => s.iniciadaEm >= de && s.iniciadaEm < addDias(ate, 1));
  const dias = Math.max(1, Math.round((Math.min(ate.getTime(), hoje.getTime()) - de.getTime()) / 86400000) + 1);
  const total = somar(sel);
  const agrupar = (chave: (s: (typeof todas)[number]) => string) => {
    const m = new Map<string, number>();
    sel.forEach((s) => m.set(chave(s), (m.get(chave(s)) ?? 0) + s.liquidoSeg));
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const url = (p: string) => `/cronometro/estatisticas?periodo=${p}`;

  return (
    <div className="space-y-8">
      <PageHeader title="Estatísticas de tempo" subtitle="Calculadas somente com o tempo líquido das sessões salvas no cronômetro." />
      <AbasCronometro ativa="estatisticas" />
      {todas.length === 0 ? <Empty title="Nenhuma sessão salva ainda">Salve a primeira sessão no cronômetro para ver seus números.</Empty> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Estudado hoje" value={fmtHoras(somar(desde(hoje)))} />
            <Stat label="Nesta semana" value={fmtHoras(somar(desde(inicioSemana())))} />
            <Stat label="Neste mês" value={fmtHoras(somar(desde(inicioMes())))} />
            <Stat label="Total acumulado" value={fmtHoras(somar(todas))} hint={`desde ${fmtData(primeiro)}`} />
          </div>
          <Section title="Por período">
            <Tabs active={periodo} items={Object.entries(PERIODOS).map(([k, l]) => ({ key: k, label: l, href: url(k) }))} />
            {periodo === "personalizado" && (
              <form method="get" className="card flex flex-wrap items-end gap-3">
                <input type="hidden" name="periodo" value="personalizado" />
                <label><span className="label">De</span><input type="date" name="de" className="input" defaultValue={diaKey(de)} /></label>
                <label><span className="label">Até</span><input type="date" name="ate" className="input" defaultValue={diaKey(ate)} /></label>
                <button className="btn btn-primary">Aplicar</button>
              </form>
            )}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Stat label="No período" value={fmtHoras(total)} />
              <Stat label="Média diária" value={fmtHoras(total / dias)} hint={`em ${dias} dia(s)`} />
              <Stat label="Média semanal" value={fmtHoras(total / Math.max(1, dias / 7))} />
              <Stat label="Sessões" value={sel.length} />
              <Stat label="Maior sessão" value={fmtHoras(Math.max(0, ...sel.map((s) => s.liquidoSeg)))} />
            </div>
          </Section>
          <div className="grid gap-6 lg:grid-cols-2">
            <Section title="Por disciplina"><Distribuicao itens={agrupar((s) => s.disciplina?.nome ?? "Não informada")} /></Section>
            <Section title="Por atividade"><Distribuicao itens={agrupar((s) => (s.atividade ? ATIVIDADES_ESTUDO[s.atividade] ?? s.atividade : "Não informada"))} /></Section>
          </div>
        </>
      )}
    </div>
  );
}
