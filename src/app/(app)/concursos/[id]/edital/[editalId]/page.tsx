import { notFound } from "next/navigation";
import { requireUser, isStaff } from "@/lib/auth";
import { diplomasPrincipais } from "@/lib/diplomas";
import { prisma, json } from "@/lib/db";
import { diaKey } from "@/lib/dates";
import type { PropostaEdital } from "@/lib/edital";
import { PageHeader, Section } from "@/components/ui";
import { confirmarEdital } from "@/app/actions/concursos";

export default async function Page({ params }: { params: Promise<{ id: string; editalId: string }> }) {
  const { id, editalId } = await params;
  const u = await requireUser();
  const ed = await prisma.edital.findFirst({ where: { id: editalId, concursoId: id }, include: { concurso: true, disciplinas: true, leis: true } });
  if (!ed) notFound();
  const podeEditar = ed.createdById === u.id || isStaff(u);
  const p = json<PropostaEdital>(ed.extracaoJson, { metodo: "HEURISTICA", orgao: "", cargo: "", banca: "", dataProva: "", disciplinas: [], leis: [], avisos: [] });
  const idsEdital = [...ed.leis.map((l) => l.diplomaId), ...p.leis.map((l) => l.diplomaId).filter((x): x is string => !!x)];
  const [disciplinas, diplomas] = await Promise.all([prisma.disciplina.findMany({ orderBy: { ordem: "asc" } }), diplomasPrincipais(idsEdital)]);
  // valores atuais: se já confirmado, usa o que foi gravado; senão, a proposta
  const discSel = new Map(ed.status === "CONFIRMADO" ? ed.disciplinas.map((d) => [d.disciplinaId, { peso: d.peso, nq: d.numQuestoes, ct: d.conteudo ?? "" }]) : p.disciplinas.filter((d) => d.disciplinaId).map((d) => [d.disciplinaId!, { peso: d.peso, nq: d.numQuestoes, ct: d.conteudo }]));
  const leiSel = new Map(ed.status === "CONFIRMADO" ? ed.leis.map((l) => [l.diplomaId, l.artigos ?? ""]) : p.leis.filter((l) => l.diplomaId).map((l) => [l.diplomaId!, l.artigos]));
  const naoCasadas = { disc: p.disciplinas.filter((d) => !d.disciplinaId), leis: p.leis.filter((l) => !l.diplomaId) };

  return (
    <div className="space-y-6">
      <PageHeader title="Revisão do edital" crumbs={[{ href: "/concursos", label: "Concursos" }, { href: `/concursos/${id}`, label: `${ed.concurso.orgao} — ${ed.concurso.cargo}` }]}
        subtitle={`Extração automática por padrões de texto. Nada é aplicado sem a sua confirmação.`} />
      {p.avisos.map((a, i) => <p key={i} className="rounded-lg px-3 py-2 text-sm badge-amber">{a}</p>)}
      <div className="card grid gap-2 text-sm md:grid-cols-4">
        <div><span className="muted">Órgão extraído:</span> {p.orgao || "—"}</div><div><span className="muted">Cargo:</span> {p.cargo || "—"}</div><div><span className="muted">Banca:</span> {p.banca || "—"}</div><div><span className="muted">Data da prova:</span> {p.dataProva || "—"}</div>
      </div>
      {(naoCasadas.disc.length > 0 || naoCasadas.leis.length > 0) && (
        <div className="card text-sm">
          <div className="font-semibold">Itens citados no edital sem correspondência na base</div>
          <p className="muted">Ficam registrados aqui para conferência; podem ser cadastrados pela equipe no painel administrativo.</p>
          <ul className="mt-2 list-disc pl-5">{naoCasadas.disc.map((d, i) => <li key={`d${i}`}>Disciplina: {d.nome}</li>)}{naoCasadas.leis.map((l, i) => <li key={`l${i}`}>Lei: {l.citacao}{l.artigos ? ` (arts. ${l.artigos})` : ""}</li>)}</ul>
        </div>
      )}
      <form action={confirmarEdital} className="space-y-6">
        <input type="hidden" name="editalId" value={ed.id} />
        <label className="block max-w-xs space-y-1"><span className="label">Data da prova</span><input type="date" name="dataProva" className="input" defaultValue={p.dataProva || (ed.concurso.dataProva ? diaKey(ed.concurso.dataProva) : "")} /></label>
        <Section title="Disciplinas">
          <div className="card-flat overflow-x-auto"><table className="table">
            <thead><tr><th></th><th>Disciplina</th><th>Peso</th><th>Nº de questões</th><th>Conteúdo programático</th></tr></thead>
            <tbody>{disciplinas.map((d) => { const v = discSel.get(d.id); return (
              <tr key={d.id}><td><input type="checkbox" name="disc" value={d.id} defaultChecked={!!v} /></td><td>{d.nome}</td>
                <td><input name={`peso_${d.id}`} type="number" step={0.5} min={0.5} className="input w-20" defaultValue={v?.peso ?? 1} /></td>
                <td><input name={`nq_${d.id}`} type="number" min={0} className="input w-20" defaultValue={v?.nq ?? ""} /></td>
                <td><input name={`ct_${d.id}`} className="input" defaultValue={v?.ct ?? ""} /></td></tr>
            ); })}</tbody>
          </table></div>
        </Section>
        <Section title="Leis do conteúdo programático">
          <div className="card-flat overflow-x-auto"><table className="table">
            <thead><tr><th></th><th>Lei</th><th>Artigos (vazio = integral)</th></tr></thead>
            <tbody>{diplomas.map((d) => (
              <tr key={d.id}><td><input type="checkbox" name="lei" value={d.id} defaultChecked={leiSel.has(d.id)} /></td><td>{d.apelido ? `${d.apelido} — ` : ""}{d.nome}</td>
                <td><input name={`art_${d.id}`} className="input" placeholder="Ex.: 121-129; 155-157" defaultValue={leiSel.get(d.id) ?? ""} /></td></tr>
            ))}</tbody>
          </table></div>
          <label className="block space-y-1"><span className="label">Outras leis do edital (uma por linha: número/ano, ex.: “Lei 8.112/1990”, “LC 101/2000”, “DL 3.689/1941”; opcional “: arts. 1-50”)</span>
            <textarea name="outrasLeis" rows={3} className="input" placeholder={"Lei 8.112/1990\nLC 101/2000: 1-30"} /></label>
        </Section>
        {podeEditar ? <button className="btn btn-primary">Confirmar edital</button> : <p className="text-sm muted">Somente quem importou o edital ou a equipe pode confirmá-lo.</p>}
      </form>
      {ed.textoExtraido && <details className="card"><summary className="cursor-pointer text-sm font-semibold">Texto extraído do PDF</summary><pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap text-xs">{ed.textoExtraido.slice(0, 60000)}</pre></details>}
    </div>
  );
}
