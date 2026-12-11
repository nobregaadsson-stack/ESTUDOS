import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader, Empty } from "@/components/ui";
import { resumo } from "@/lib/text";

async function remover(fd: FormData) {
  "use server";
  const u = await requireUser();
  const cadernoId = String(fd.get("cadernoId"));
  if (await prisma.caderno.findFirst({ where: { id: cadernoId, userId: u.id } })) await prisma.cadernoQuestao.delete({ where: { cadernoId_questaoId: { cadernoId, questaoId: String(fd.get("questaoId")) } } });
  revalidatePath(`/cadernos/${cadernoId}`);
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser();
  const c = await prisma.caderno.findFirst({ where: { id, userId: u.id }, include: { questoes: { include: { questao: { include: { diploma: true, banca: true } } }, orderBy: { addedAt: "desc" } } } });
  if (!c) notFound();
  return (
    <div className="space-y-6">
      <PageHeader title={`📒 ${c.nome}`} subtitle={c.descricao} crumbs={[{ href: "/cadernos", label: "Meus cadernos" }]} actions={<Link href={`/questoes?caderno=${c.id}`} className="btn btn-primary">Resolver caderno</Link>} />
      {c.questoes.length === 0 ? <Empty title="Caderno vazio">Adicione questões pelo botão “Adicionar ao caderno”.</Empty> : (
        <div className="card-flat overflow-x-auto"><table className="table"><thead><tr><th>Questão</th><th>Diploma</th><th>Banca</th><th></th></tr></thead><tbody>
          {c.questoes.map(({ questao: q }) => (
            <tr key={q.id}><td>{resumo(q.assertiva ?? q.enunciado, 140)}</td><td>{q.diploma?.apelido}</td><td>{q.banca?.sigla ?? "—"}</td>
              <td><form action={remover}><input type="hidden" name="cadernoId" value={c.id} /><input type="hidden" name="questaoId" value={q.id} /><button className="btn btn-sm btn-ghost">Remover</button></form></td></tr>
          ))}
        </tbody></table></div>
      )}
    </div>
  );
}
