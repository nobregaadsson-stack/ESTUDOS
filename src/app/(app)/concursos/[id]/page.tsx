import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser, isStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { diaKey, fmtData } from "@/lib/dates";
import { CARREIRAS } from "@/lib/constants";
import { PageHeader, Section } from "@/components/ui";
import { EditalUpload } from "@/components/edital-upload";
import { ConcursoForm } from "@/components/concurso-form";
import { definirMeuConcurso, excluirConcurso } from "@/app/actions/concursos";
import { rotuloLei } from "@/lib/rotulo-lei";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ editar?: string; confirmado?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const u = await requireUser();
  const c = await prisma.concurso.findUnique({ where: { id }, include: { banca: true, editais: { orderBy: { createdAt: "desc" }, include: { disciplinas: { include: { disciplina: true } }, leis: { include: { diploma: true } } } }, _count: { select: { questoes: true } } } });
  if (!c) notFound();
  const [perfil, bancas] = await Promise.all([prisma.perfilEstudo.findUnique({ where: { userId: u.id } }), prisma.banca.findMany({ orderBy: { sigla: "asc" } })]);
  const confirmado = c.editais.find((e) => e.status === "CONFIRMADO");
  const staff = isStaff(u);
  return (
    <div className="space-y-6">
      <PageHeader title={`${c.orgao} — ${c.cargo}`} crumbs={[{ href: "/concursos", label: "Concursos" }]}
        subtitle={[CARREIRAS[c.carreira], c.banca?.nome, c.ano, c.uf, c.vagas ? `${c.vagas} vagas` : null, c.dataProva ? `prova em ${fmtData(c.dataProva)}` : null].filter(Boolean).join(" · ")}
        actions={<>
          {perfil?.concursoId === c.id ? <span className="badge badge-green">Meu concurso</span> : <form action={definirMeuConcurso}><input type="hidden" name="id" value={c.id} /><button className="btn">Definir como meu concurso</button></form>}
          {confirmado && <Link className="btn btn-primary" href={`/cronogramas?edital=${confirmado.id}`}>Gerar cronograma do edital</Link>}
          {staff && <Link className="btn" href="?editar=1">Editar</Link>}
          {staff && <form action={excluirConcurso}><input type="hidden" name="id" value={c.id} /><button className="btn btn-danger">Excluir</button></form>}
        </>} />
      {sp.confirmado && <p className="rounded-lg px-3 py-2 text-sm badge-green">Edital confirmado. Agora você pode gerar um cronograma baseado nele.</p>}
      {sp.editar && staff && <ConcursoForm bancas={bancas} c={{ ...c, dataEdital: c.dataEdital ? diaKey(c.dataEdital) : undefined, dataProva: c.dataProva ? diaKey(c.dataProva) : undefined }} />}
      {c.observacoes && <p className="text-sm muted">{c.observacoes}</p>}
      <p className="text-sm muted">{c._count.questoes} questão(ões) deste concurso cadastradas na base. {c._count.questoes > 0 && <Link className="link" href={`/questoes?concurso=${c.id}`}>Resolver</Link>}</p>

      {confirmado && (
        <Section title="Edital confirmado">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="card"><div className="mb-2 font-semibold">Disciplinas</div><ul className="space-y-1 text-sm">{confirmado.disciplinas.map((d) => <li key={d.id}>{d.disciplina.nome} · peso {d.peso}{d.numQuestoes ? ` · ${d.numQuestoes} questões` : ""}</li>)}</ul></div>
            <div className="card"><div className="mb-2 font-semibold">Leis</div><ul className="space-y-1 text-sm">{confirmado.leis.map((l) => <li key={l.id}><Link className="link" href={`/legislacao/${l.diploma.slug}`}>{rotuloLei(l.diploma)}</Link>{l.artigos ? ` — arts. ${l.artigos}` : " — integral"}</li>)}</ul></div>
          </div>
        </Section>
      )}

      <Section title="Importar edital (PDF)"><EditalUpload concursoId={c.id} /></Section>

      {c.editais.length > 0 && (
        <Section title="Editais importados">
          <div className="card-flat overflow-x-auto"><table className="table">
            <thead><tr><th>Importado em</th><th>Situação</th><th></th></tr></thead>
            <tbody>{c.editais.map((e) => (
              <tr key={e.id}><td>{fmtData(e.createdAt)}</td><td><span className={`badge ${e.status === "CONFIRMADO" ? "badge-green" : "badge-amber"}`}>{e.status === "CONFIRMADO" ? "Confirmado" : "Aguardando revisão"}</span></td>
                <td className="text-right space-x-2"><Link className="link text-sm" href={`/concursos/${c.id}/edital/${e.id}`}>Revisar</Link>{e.arquivoUrl && <a className="link text-sm" href={`/api/arquivos/${e.id}`} target="_blank" rel="noopener">PDF</a>}</td></tr>
            ))}</tbody>
          </table></div>
        </Section>
      )}
    </div>
  );
}
