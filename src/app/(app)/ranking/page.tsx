import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { fmtData, fmtMin, inicioMes } from "@/lib/dates";
import { calcularRanking, salvarSnapshot, mesAnterior, PERIODOS_RANKING, type PeriodoRanking } from "@/lib/ranking";
import { PageHeader, Section, Tabs, pct } from "@/components/ui";

export const metadata = { title: "Ranking e pódio" };

export default async function Page({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const p = (sp.p && sp.p in PERIODOS_RANKING ? sp.p : "SEMANAL") as PeriodoRanking;
  const [linhas, podioAnt, podioAtual] = await Promise.all([calcularRanking(p), calcularRanking("MENSAL", mesAnterior(), inicioMes()), calcularRanking("MENSAL")]);
  await salvarSnapshot(p, linhas);
  const eu = linhas.find((l) => l.userId === u.id);
  const min = PERIODOS_RANKING[p].minimo;

  return (
    <div className="space-y-8">
      <PageHeader title="Ranking e pódio" subtitle={<>Pontuação = questões × aproveitamento² × 10: acertar pesa mais do que apenas resolver muito. Mínimo de {min} questões no período para entrar no ranking. Apenas apelidos são exibidos — <Link className="link" href="/configuracoes">altere o seu ou oculte-se</Link>.</>} />
      {!u.showInRanking && <p className="rounded-lg px-3 py-2 text-sm badge-amber">Você optou por não aparecer no ranking. Seus dados não são exibidos aos demais.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        <Podio titulo={`Pódio de ${fmtData(mesAnterior(), { month: "long", year: "numeric" })}`} linhas={podioAnt} />
        <Podio titulo={`Parcial de ${fmtData(new Date(), { month: "long", year: "numeric" })}`} linhas={podioAtual} />
      </div>

      <Section title="Classificação">
        <Tabs active={p} items={Object.entries(PERIODOS_RANKING).map(([k, v]) => ({ key: k, label: v.label, href: `?p=${k}` }))} />
        {eu && <div className="card text-sm">Sua posição: <b>{eu.posicao ? `${eu.posicao}º` : `fora do ranking (faltam ${min - eu.questoes} questões)`}</b> · {eu.pontos} pontos · {eu.questoes} questões · {pct(eu.acc)}</div>}
        <div className="card-flat overflow-x-auto">
          <table className="table">
            <thead><tr><th>#</th><th>Apelido</th><th className="text-right">Pontos</th><th className="text-right">Questões</th><th className="text-right">Aproveitamento</th><th className="text-right">Tempo</th></tr></thead>
            <tbody>
              {linhas.filter((l) => l.posicao).length === 0 && <tr><td colSpan={6} className="muted">Ninguém atingiu o mínimo de {min} questões neste período ainda.</td></tr>}
              {linhas.filter((l) => l.posicao).slice(0, 100).map((l) => (
                <tr key={l.userId} style={l.userId === u.id ? { background: "var(--accent-soft)" } : undefined}>
                  <td className="tabular-nums"><Posicao n={l.posicao!} /></td>
                  <td>{l.nome}{l.userId === u.id && " (você)"}</td>
                  <td className="text-right tabular-nums font-semibold">{l.pontos}</td>
                  <td className="text-right tabular-nums">{l.questoes}</td>
                  <td className="text-right tabular-nums">{pct(l.acc)}</td>
                  <td className="text-right tabular-nums">{fmtMin(l.minutos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  );
}

function Podio({ titulo, linhas }: { titulo: string; linhas: Awaited<ReturnType<typeof calcularRanking>> }) {
  const top = linhas.filter((l) => l.posicao).slice(0, 3);
  return (
    <div className="card">
      <div className="mb-3 text-sm font-semibold first-letter:uppercase">{titulo}</div>
      {top.length === 0 ? <p className="text-sm muted">Sem participantes com o mínimo de {PERIODOS_RANKING.MENSAL.minimo} questões.</p> : (
        <ol className="space-y-2">{top.map((l) => (
          <li key={l.userId} className="flex items-center justify-between text-sm"><span className="inline-flex items-center gap-2"><Posicao n={l.posicao!} />{l.nome}</span><span className="tabular-nums muted">{l.pontos} pts · {pct(l.acc)}</span></li>
        ))}</ol>
      )}
    </div>
  );
}

function Posicao({ n }: { n: number }) {
  const cores = ["#d4a017", "#9aa3b2", "#b9733f"];
  if (n > 3) return <span className="inline-block w-6 text-center tabular-nums muted">{n}</span>;
  return <span className="grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: cores[n - 1] }} aria-label={`${n}º lugar`}>{n}</span>;
}
