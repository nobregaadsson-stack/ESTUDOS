import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { incidencia, raioXCargo } from "@/lib/stats";
import { PageHeader, Empty, Section } from "@/components/ui";
import { CARREIRAS, classificarIncidencia } from "@/lib/constants";
import { rotuloLei } from "@/lib/rotulo-lei";

export const metadata = { title: "Raio-X da Lei Seca" };

export default async function Page({ searchParams }: { searchParams: Promise<{ cargo?: string; lei?: string; banca?: string; carreira?: string; ineditas?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const [diplomas, bancas, concursos, cargos] = await Promise.all([
    prisma.diploma.findMany({ where: { OR: [{ destaque: true, dispositivos: { some: {} } }, { questoes: { some: {} } }] }, select: { id: true, slug: true, apelido: true, nome: true, ementa: true } }),
    prisma.banca.findMany({ orderBy: { sigla: "asc" } }),
    prisma.concurso.findMany({ orderBy: [{ ano: "desc" }, { orgao: "asc" }, { cargo: "asc" }] }),
    prisma.questao.groupBy({ by: ["cargo"], where: { status: "PUBLICADA", cargo: { not: null } }, _count: true }),
  ]);
  // Mesma organização da aba Concursos: cargos agrupados por carreira, na ordem do sistema, com contagem.
  const carreiraDoCargo = (c: string) => /policial penal|pol[ií]cia penal/i.test(c) ? "POLICIAL_PENAL" : /delegado/i.test(c) ? "DELEGADO" : /escriv/i.test(c) ? "ESCRIVAO" : /investigador|agente/i.test(c) ? "AGENTE" : /perito|papiloscop/i.test(c) ? "PERITO" : "OUTRA";
  const gruposCargo = Object.keys(CARREIRAS).map((k) => ({ k, itens: cargos.filter((c) => carreiraDoCargo(c.cargo!) === k).sort((a, b) => a.cargo!.localeCompare(b.cargo!, "pt-BR")) })).filter((g) => g.itens.length);
  const carreirasUsadas = new Set(concursos.map((c) => c.carreira));
  const dip = diplomas.find((d) => d.slug === sp.lei);
  const inc = await incidencia({ cargo: sp.cargo, diplomaId: dip?.id, bancaId: sp.banca, carreira: sp.carreira, incluirIneditas: !!sp.ineditas });
  const rx = await raioXCargo(user.id, { cargo: sp.cargo, bancaId: sp.banca, incluirIneditas: !!sp.ineditas });
  const fmt = (d: Date | null) => (d ? d.toLocaleDateString("pt-BR") : "—");
  const ids = [...inc.porArtigo.keys()];
  const arts = await prisma.dispositivo.findMany({ where: { id: { in: ids } }, select: { id: true, rotulo: true, rubrica: true, parentId: true, parent: { select: { rotulo: true, rubrica: true } }, diploma: { select: { slug: true, apelido: true } } } });
  const ranking = arts.map((a) => ({ ...a, inc: inc.porArtigo.get(a.id)! })).sort((a, b) => b.inc.total - a.inc.total);
  const max = ranking[0]?.inc.total ?? 0;
  const qs = (o: Record<string, string | undefined>) => new URLSearchParams(Object.entries({ ...sp, ...o }).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div className="space-y-6">
      <PageHeader title="Raio-X da Lei Seca" subtitle="Quais disciplinas, assuntos e dispositivos aparecem mais nas questões cadastradas — filtre por cargo, diploma, banca e carreira." />
      <form className="card grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5" method="get">
        <div><label className="label">Cargo</label><select name="cargo" defaultValue={sp.cargo ?? ""} className="select"><option value="">Todos</option>{gruposCargo.map((g) => <optgroup key={g.k} label={`${CARREIRAS[g.k]} (${g.itens.reduce((n, c) => n + c._count, 0)})`}>{g.itens.map((c) => <option key={c.cargo!} value={c.cargo!}>{c.cargo} ({c._count})</option>)}</optgroup>)}</select></div>
        <div><label className="label">Diploma</label><select name="lei" defaultValue={sp.lei ?? ""} className="select"><option value="">Todos</option>{diplomas.map((d) => <option key={d.id} value={d.slug}>{rotuloLei(d)}</option>)}</select></div>
        <div><label className="label">Banca</label><select name="banca" defaultValue={sp.banca ?? ""} className="select"><option value="">Todas</option>{bancas.map((b) => <option key={b.id} value={b.id}>{b.sigla}</option>)}</select></div>
        <div><label className="label">Carreira</label><select name="carreira" defaultValue={sp.carreira ?? ""} className="select"><option value="">Todas</option>{Object.entries(CARREIRAS).filter(([k]) => carreirasUsadas.has(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div className="flex flex-col justify-end gap-2"><label className="flex items-center gap-2 text-xs"><input type="checkbox" name="ineditas" value="1" defaultChecked={!!sp.ineditas} /> Incluir inéditas/IA</label><button className="btn btn-primary">Aplicar</button></div>
      </form>

      <div className="card text-sm">
        <strong>Base da análise:</strong> {inc.totalQuestoes} questão(ões) {inc.origens.length === 1 ? "aplicadas em concurso" : "(aplicadas + inéditas/IA da plataforma)"}{inc.periodo ? `, período ${inc.periodo}` : ""}.
        {" "}A ausência de questões cadastradas <strong>não</strong> significa ausência de cobrança em provas reais.
        {!sp.ineditas && inc.totalQuestoes === 0 && <> Ainda não há questões de concurso cadastradas com esses filtros. <Link className="link" href={`?${qs({ ineditas: "1" })}`}>Ver com as questões inéditas da plataforma</Link> ou importe questões licenciadas no painel administrativo.</>}
      </div>


      <Section title={`Disciplinas mais cobradas${sp.cargo ? ` — ${sp.cargo}` : ""}`}>
        {rx.disciplinas.length === 0 ? <Empty title="Sem questões para os filtros escolhidos" /> : (
          <div className="space-y-2">
            <p className="text-sm muted">
              Relevância = participação da disciplina (ou do assunto) nas {rx.total} questão(ões) cadastradas com estes filtros; não é estatística oficial da banca.
              {rx.desempenhoGeral !== null && <> Seu desempenho nelas: <strong>{rx.desempenhoGeral}%</strong> em {rx.respostas} resposta(s).</>}
            </p>
            {rx.disciplinas.map((d, i) => (
              <details key={d.id} className="card-flat" open={i === 0}>
                <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3">
                  <span className="w-6 tabular-nums faint">{i + 1}.</span>
                  <strong className="min-w-40 flex-1">{d.nome}</strong>
                  <span className="w-48"><span className="block h-2 rounded" style={{ background: "var(--border)" }}><span className="block h-2 rounded" style={{ width: `${Math.max(2, d.relGeral)}%`, background: "var(--accent)" }} /></span></span>
                  <span className="w-28 text-sm tabular-nums">Relevância {d.relGeral.toFixed(1).replace(".", ",")}%</span>
                  <span className="w-32 text-sm tabular-nums">{d.acc === null ? <span className="faint">Sem respostas</span> : <>Meu desempenho {d.acc}%</>}</span>
                  <span className="text-xs faint">{d.questoes} questão(ões)</span>
                </summary>
                <div className="overflow-x-auto border-t px-4 pb-3" style={{ borderColor: "var(--border)" }}>
                  <table className="table">
                    <thead><tr><th>Assunto</th><th>Relevância na disciplina</th><th>Relevância geral</th><th>Meu desempenho</th><th>Último estudo</th><th></th></tr></thead>
                    <tbody>{d.assuntos.map((a) => (
                      <tr key={a.nome}>
                        <td>{a.nome}</td>
                        <td className="tabular-nums">{a.relDisc.toFixed(1).replace(".", ",")}%</td>
                        <td className="tabular-nums">{a.relGeral.toFixed(1).replace(".", ",")}%</td>
                        <td className="tabular-nums">{a.acc === null ? "—" : `${a.acc}% em ${a.resp} resposta(s)`}</td>
                        <td className="text-xs">{fmt(a.ultimo)}</td>
                        <td><Link className="link text-xs" href={`/questoes?${new URLSearchParams({ disciplina: d.id, ...(sp.cargo ? { cargo: sp.cargo } : {}), ...(a.slug ? { lei: a.slug } : {}) }).toString()}`}>praticar</Link></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              </details>
            ))}
          </div>
        )}
      </Section>

      <h2 className="pt-2 text-lg font-semibold">Dispositivos mais cobrados</h2>

      {ranking.length === 0 ? <Empty title="Sem dados para os filtros escolhidos" /> : (
        <>
          <Section title="Artigos mais cobrados">
            <div className="card-flat overflow-x-auto">
              <table className="table">
                <thead><tr><th>#</th><th>Dispositivo</th><th>Questões</th><th>Bancas</th><th>Concursos</th><th>Prioridade</th><th></th></tr></thead>
                <tbody>{ranking.slice(0, 30).map((r, i) => {
                  const c = classificarIncidencia(r.inc.total, max);
                  return (
                    <tr key={r.id}><td className="tabular-nums">{i + 1}</td><td><strong>{r.rotulo}</strong>{r.rubrica ? ` – ${r.rubrica}` : ""} <span className="faint">({r.diploma.apelido})</span></td><td className="tabular-nums">{r.inc.total}</td>
                      <td className="text-xs">{Object.entries(r.inc.porBanca).sort((a, b) => b[1] - a[1]).map(([b, n]) => `${b} ${Math.round((n / r.inc.total) * 100)}%`).join(" · ")}</td>
                      <td className="text-xs">{r.inc.concursos.size || "—"}</td><td><span className={`badge ${c.cls}`}>{c.label}</span></td>
                      <td><Link href={`/vade-mecum/${r.diploma.slug}/${r.id}`} className="link text-xs">questões</Link></td></tr>
                  );
                })}</tbody>
              </table>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
