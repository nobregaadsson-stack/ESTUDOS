import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDias, fmtMin, inicioDoDia } from "@/lib/dates";
import { desempenho, evolucao, evolucaoMensal, type Agg } from "@/lib/stats";
import { sequenciaDias } from "@/lib/estudo";
import { DESEMPENHO } from "@/lib/constants";
import { PageHeader, Section, Stat, Tabs, Empty, pct } from "@/components/ui";
import { QuestoesPorDia, LinhaSerie, BarrasV } from "@/components/charts";

export const metadata = { title: "Histórico e estatísticas" };

const DIMS = { disciplina: "Disciplina", diploma: "Lei", tema: "Assunto", banca: "Banca" } as const;
const PERIODOS = { "7": "7 dias", "30": "30 dias", "90": "90 dias", tudo: "Todo o histórico" } as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ dim?: string; periodo?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const dim = (sp.dim && sp.dim in DIMS ? sp.dim : "disciplina") as keyof typeof DIMS;
  const periodo = (sp.periodo && sp.periodo in PERIODOS ? sp.periodo : "tudo") as keyof typeof PERIODOS;
  const desde = periodo === "tudo" ? undefined : addDias(inicioDoDia(), -(Number(periodo) - 1));
  const [d, evo30, evo90, mensal, seq, totDia, flash] = await Promise.all([
    desempenho(u.id, desde), evolucao(u.id, 30), evolucao(u.id, 91), evolucaoMensal(u.id), sequenciaDias(u.id),
    prisma.estatisticaDiaria.aggregate({ where: { userId: u.id }, _sum: { minutos: true, artigos: true, flashcards: true } }),
    prisma.reviewLog.groupBy({ by: ["nota"], where: { userId: u.id }, _count: true }),
  ]);
  const semanal: { semana: string; questoes: number; acertos: number }[] = [];
  for (let i = 0; i < evo90.length; i += 7) {
    const fatia = evo90.slice(i, i + 7);
    semanal.push({ semana: fatia[0].dia, questoes: fatia.reduce((s, x) => s + x.questoes, 0), acertos: fatia.reduce((s, x) => s + x.acertos, 0) });
  }
  const MIN_AMOSTRA = 5;
  const discs = [...(d.disciplina as Agg[])];
  const elegiveis = discs.filter((x) => x.total >= MIN_AMOSTRA);
  const rank = (elegiveis.length >= 2 ? elegiveis : discs).sort((a, b) => b.acc - a.acc || b.total - a.total);
  const nTop = Math.min(3, Math.ceil(rank.length / 2));
  const melhores = rank.slice(0, nTop);
  const piores = [...rank.slice(nTop)].reverse().slice(0, 3);
  const insights = gerarInsights(d);
  const linhas = d[dim] as Agg[];
  const base = (o: Record<string, string>) => "?" + new URLSearchParams({ dim, periodo, ...o }).toString();

  return (
    <div className="space-y-8">
      <PageHeader title="Histórico e estatísticas" subtitle="Tudo calculado a partir das suas respostas, leituras e revisões registradas." />
      <Tabs active={periodo} items={Object.entries(PERIODOS).map(([k, l]) => ({ key: k, label: l, href: base({ periodo: k }) }))} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Questões resolvidas" value={d.total} hint={`${d.acertos} acertos`} />
        <Stat label="Aproveitamento" value={pct(d.total ? d.acc : null)} tone={!d.total ? undefined : d.acc >= 0.75 ? "good" : d.acc >= 0.55 ? "warn" : "bad"} />
        <Stat label="Tempo médio por questão" value={d.tempoMedio ? `${Math.round(d.tempoMedio)} s` : "—"} />
        <Stat label="Sequência atual" value={`${seq} dia(s)`} hint={`${fmtMin(totDia._sum.minutos ?? 0)} estudados no total`} />
        <Stat label="Artigos lidos (total)" value={totDia._sum.artigos ?? 0} />
        <Stat label="Flashcards revisados" value={totDia._sum.flashcards ?? 0} hint={flash.length ? `${pct((flash.filter((f) => f.nota >= 3).reduce((s, f) => s + f._count, 0)) / flash.reduce((s, f) => s + f._count, 0))} lembrados` : undefined} />
      </div>

      {d.total === 0 ? <Empty title="Sem respostas no período" action={<Link href="/questoes" className="btn btn-primary">Resolver questões</Link>}>As estatísticas aparecem conforme você resolve questões.</Empty> : (
        <>
          <Section title="Disciplinas com maior e menor rendimento">
            <div className="grid gap-4 md:grid-cols-2">
              {([["Maior rendimento", melhores, "good"], ["Menor rendimento", piores, "bad"]] as const).map(([titulo, lista, tom]) => (
                <div key={titulo} className="card-flat overflow-x-auto">
                  <div className="px-4 pt-3 text-sm font-semibold">{tom === "good" ? "▲" : "▼"} {titulo}</div>
                  <table className="table">
                    <thead><tr><th>Disciplina</th><th className="text-right">Questões</th><th className="text-right">Aproveitamento</th><th></th></tr></thead>
                    <tbody>
                      {lista.length === 0 && <tr><td colSpan={4} className="muted">Resolva questões de mais de uma disciplina para comparar.</td></tr>}
                      {lista.map((l) => { const p = DESEMPENHO(l.acc, l.total); return (
                        <tr key={l.key}>
                          <td>{l.label}{l.total < MIN_AMOSTRA && <span className="ml-1 text-[11px] faint">amostra pequena</span>}</td>
                          <td className="text-right tabular-nums">{l.acertos}/{l.total}</td>
                          <td className="text-right"><span className={`badge ${p.cls}`}>{pct(l.acc)}</span></td>
                          <td><Link className="link text-xs" href={`/questoes?disciplina=${l.key}&modo=${tom === "bad" ? "erros" : "revisao"}`}>{tom === "bad" ? "revisar erros" : "praticar"}</Link></td>
                        </tr>
                      ); })}
                    </tbody>
                  </table>
                </div>
              ))}
            </div>
            <p className="text-xs faint">Considera as disciplinas com pelo menos {MIN_AMOSTRA} questões respondidas no período selecionado; com menos, a comparação é marcada como amostra pequena.</p>
          </Section>

          <Section title="Mapa de desempenho">
            <Tabs active={dim} items={Object.entries(DIMS).map(([k, l]) => ({ key: k, label: l, href: base({ dim: k }) }))} />
            <div className="flex flex-wrap gap-2 text-xs"><span className="badge perf-green">≥ 75% Domínio satisfatório</span><span className="badge perf-yellow">55–74% Necessita revisão</span><span className="badge perf-red">&lt; 55% Dificuldade significativa</span></div>
            <div className="card-flat overflow-x-auto">
              <table className="table">
                <thead><tr><th>{DIMS[dim]}</th><th className="text-right">Questões</th><th className="text-right">Acertos</th><th className="text-right">%</th><th className="text-right">Tempo médio</th><th>Situação</th></tr></thead>
                <tbody>
                  {linhas.length === 0 && <tr><td colSpan={6} className="muted">Nenhum dado para esta dimensão.</td></tr>}
                  {linhas.map((l) => { const p = DESEMPENHO(l.acc, l.total); return (
                    <tr key={l.key}>
                      <td>{dim === "diploma" && l.extra ? <Link className="link" href={`/vade-mecum/${l.extra}`}>{l.label}</Link> : l.label}</td>
                      <td className="text-right tabular-nums">{l.total}</td><td className="text-right tabular-nums">{l.acertos}</td>
                      <td className="text-right tabular-nums">{pct(l.acc)}</td><td className="text-right tabular-nums">{l.tempoMedio ? `${Math.round(l.tempoMedio)} s` : "—"}</td>
                      <td><span className={`badge ${p.cls}`}>{p.label}</span>{l.total < 5 && <span className="ml-1 text-[11px] faint">amostra pequena</span>}</td>
                    </tr>
                  ); })}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="Padrões identificados">
            {insights.length === 0 ? <div className="card text-sm muted">Ainda não há respostas suficientes para identificar padrões com segurança (mínimo de 10 por comparação).</div> : (
              <ul className="card space-y-2 text-sm">{insights.map((i, k) => <li key={k}>• {i}</li>)}</ul>
            )}
          </Section>
        </>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Questões por dia (últimos 30 dias)"><div className="card"><QuestoesPorDia data={evo30} /></div></Section>
        <Section title="Aproveitamento diário (últimos 30 dias)"><div className="card"><LinhaSerie data={evo30.filter((e) => e.acc !== null)} x="dia" y="acc" sufixo="%" dominio={[0, 100]} /></div></Section>
        <Section title="Questões por semana (últimas 13 semanas)"><div className="card"><BarrasV data={semanal.map((s) => ({ nome: s.semana, valor: s.questoes }))} /></div></Section>
        <Section title="Aproveitamento mensal"><div className="card">{mensal.length ? <LinhaSerie data={mensal.filter((m) => m.acc !== null)} x="mes" y="acc" sufixo="%" dominio={[0, 100]} /> : <p className="text-sm muted">Sem dados.</p>}</div></Section>
      </div>

    </div>
  );
}

// Padrões extraídos exclusivamente das respostas do aluno; só reporta com amostra mínima.
function gerarInsights(d: Awaited<ReturnType<typeof desempenho>>) {
  const out: string[] = [];
  const MIN = 10;
  const rs = d.respostas;
  const hora = (dt: Date) => Number(new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }).format(dt));
  const faixa = (h: number) => (h < 12 ? "manhã" : h < 18 ? "tarde" : "noite");
  const porFaixa = new Map<string, { n: number; c: number }>();
  rs.forEach((r) => { const f = faixa(hora(r.createdAt)); const a = porFaixa.get(f) ?? { n: 0, c: 0 }; a.n++; if (r.correta) a.c++; porFaixa.set(f, a); });
  const fx = [...porFaixa].filter(([, v]) => v.n >= MIN).map(([k, v]) => ({ k, acc: v.c / v.n }));
  if (fx.length >= 2) {
    fx.sort((a, b) => b.acc - a.acc);
    const dif = fx[0].acc - fx[fx.length - 1].acc;
    if (dif >= 0.1) out.push(`Seu aproveitamento é maior pela ${fx[0].k} (${pct(fx[0].acc)}) do que pela ${fx[fx.length - 1].k} (${pct(fx[fx.length - 1].acc)}).`);
  }
  const comTempo = rs.filter((r) => r.tempoSeg);
  if (comTempo.length >= MIN * 2) {
    const med = [...comTempo].map((r) => r.tempoSeg!).sort((a, b) => a - b)[Math.floor(comTempo.length / 2)];
    const rap = comTempo.filter((r) => r.tempoSeg! < med), len = comTempo.filter((r) => r.tempoSeg! >= med);
    const ar = rap.filter((r) => r.correta).length / rap.length, al = len.filter((r) => r.correta).length / len.length;
    if (rap.length >= MIN && len.length >= MIN && Math.abs(ar - al) >= 0.1)
      out.push(ar < al ? `Nas questões respondidas em menos de ${med}s você acerta ${pct(ar)}, contra ${pct(al)} quando leva mais tempo: pode estar respondendo com pressa.` : `Você acerta mais nas respostas rápidas (${pct(ar)}) do que nas demoradas (${pct(al)}): hesitação costuma indicar dúvida real sobre o dispositivo.`);
  }
  const porQ = new Map<string, boolean[]>();
  rs.forEach((r) => porQ.set(r.questaoId, [...(porQ.get(r.questaoId) ?? []), r.correta]));
  const reincidentes = [...porQ.values()].filter((v) => v.filter((x) => !x).length >= 2).length;
  if (reincidentes > 0) out.push(`${reincidentes} questão(ões) foram erradas duas vezes ou mais. Use o modo “Somente erros” para revisá-las.`);
  const ruins = d.artigo.filter((a) => a.total >= 3 && a.acc < 0.55).slice(0, 3);
  if (ruins.length) out.push(`Artigos com erro recorrente: ${ruins.map((a) => `${a.label.split(" — ")[0]} (${pct(a.acc)} em ${a.total})`).join("; ")}.`);
  const dif3 = d.dificuldade.find((x) => x.key === "3"), dif1 = d.dificuldade.find((x) => x.key === "1");
  if (dif3 && dif1 && dif3.total >= MIN && dif1.total >= MIN && dif1.acc - dif3.acc >= 0.25) out.push(`A queda entre questões fáceis (${pct(dif1.acc)}) e difíceis (${pct(dif3.acc)}) é acentuada: priorize detalhes literais e exceções.`);
  return out;
}
