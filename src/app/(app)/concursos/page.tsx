import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CARREIRAS } from "@/lib/constants";
import { PageHeader, Section, Empty } from "@/components/ui";
import { ConcursoForm } from "@/components/concurso-form";

export const metadata = { title: "Concursos" };

export default async function Page({ searchParams }: { searchParams: Promise<{ carreira?: string; ano?: string; novo?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const [cs, bancas, perfil, porCarreira, anos] = await Promise.all([
    prisma.concurso.findMany({ where: { ...(sp.carreira ? { carreira: sp.carreira } : {}), ...(sp.ano ? { ano: Number(sp.ano) } : {}) }, include: { banca: true, _count: { select: { questoes: true } } }, orderBy: [{ ano: "desc" }, { orgao: "asc" }, { cargo: "asc" }] }),
    prisma.banca.findMany({ orderBy: { sigla: "asc" } }),
    prisma.perfilEstudo.findUnique({ where: { userId: u.id } }),
    prisma.concurso.groupBy({ by: ["carreira"], _count: true }),
    prisma.concurso.findMany({ where: { ano: { not: null } }, select: { ano: true }, distinct: ["ano"], orderBy: { ano: "desc" } }),
  ]);
  const qtd = new Map(porCarreira.map((x) => [x.carreira, x._count]));
  const ordem = Object.keys(CARREIRAS);
  const carreiras = ordem.filter((k) => qtd.has(k));
  return (
    <div className="space-y-6">
      <PageHeader title="Concursos" subtitle="Cadastre o concurso, importe o edital em PDF, revise as disciplinas e leis extraídas e gere um cronograma a partir dele." actions={<Link href="?novo=1#novo" className="btn btn-primary">Cadastrar concurso</Link>} />
      <form className="flex flex-wrap gap-2">
        <select name="carreira" defaultValue={sp.carreira ?? ""} className="input w-auto"><option value="">Todas as carreiras</option>{carreiras.map((k) => <option key={k} value={k}>{CARREIRAS[k]} ({qtd.get(k)})</option>)}</select>
        <select name="ano" defaultValue={sp.ano ?? ""} className="input w-auto"><option value="">Todos os anos</option>{anos.map((a) => <option key={a.ano} value={a.ano!}>{a.ano}</option>)}</select>
        <button className="btn">Filtrar</button>
      </form>
      {cs.length === 0 ? <Empty title="Nenhum concurso cadastrado">Cadastre o concurso que você vai prestar para importar o edital.</Empty> : (
        <div className="card-flat overflow-x-auto"><table className="table">
          <thead><tr><th>Concurso</th><th>Carreira</th><th>Banca</th><th>Ano da prova</th><th className="text-right">Questões na base</th></tr></thead>
          <tbody>{cs.map((c) => (
            <tr key={c.id}>
              <td><Link className="link" href={`/concursos/${c.id}`}>{c.orgao} — {c.cargo}</Link>{perfil?.concursoId === c.id && <span className="badge badge-green ml-2">Meu concurso</span>}</td>
              <td>{CARREIRAS[c.carreira] ?? c.carreira}</td><td>{c.banca?.sigla ?? "—"}</td><td className="tabular-nums">{c.ano ?? (c.dataProva ? c.dataProva.getFullYear() : "—")}</td>
              <td className="text-right tabular-nums">{c._count.questoes}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      {sp.novo && <Section title="Cadastrar concurso" id="novo"><ConcursoForm bancas={bancas} /></Section>}
    </div>
  );
}
