import Link from "next/link";
import { NotebookPen } from "lucide-react";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader, Empty } from "@/components/ui";

export const metadata = { title: "Meus cadernos" };

async function criar(fd: FormData) {
  "use server";
  const u = await requireUser();
  const nome = String(fd.get("nome") ?? "").trim();
  if (nome) await prisma.caderno.create({ data: { userId: u.id, nome, descricao: String(fd.get("descricao") ?? "") || null } });
  revalidatePath("/cadernos");
}
async function excluir(fd: FormData) {
  "use server";
  const u = await requireUser();
  await prisma.caderno.deleteMany({ where: { id: String(fd.get("id")), userId: u.id } });
  revalidatePath("/cadernos");
}

export default async function Page() {
  const u = await requireUser();
  const cads = await prisma.caderno.findMany({ where: { userId: u.id }, include: { _count: { select: { questoes: true } } }, orderBy: { createdAt: "desc" } });
  return (
    <div className="space-y-6">
      <PageHeader title="Meus cadernos" subtitle="Organize questões em cadernos personalizados (ex.: pegadinhas de uma banca, artigos importantes, questões erradas)." crumbs={[{ href: "/vade-mecum", label: "Vade Mecum" }]} />
      <form action={criar} className="card grid gap-3 sm:grid-cols-[1fr_2fr_auto]">
        <input name="nome" required className="input" placeholder="Nome do caderno" />
        <input name="descricao" className="input" placeholder="Descrição (opcional)" />
        <button className="btn btn-primary">Criar caderno</button>
      </form>
      {cads.length === 0 ? <Empty title="Nenhum caderno ainda">Crie um caderno aqui ou use “Adicionar ao caderno” em qualquer questão.</Empty> : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cads.map((c) => (
            <div key={c.id} className="card space-y-2">
              <Link href={`/cadernos/${c.id}`} className="inline-flex items-center gap-1.5 font-medium hover:underline"><NotebookPen size={15} className="muted" />{c.nome}</Link>
              {c.descricao && <p className="text-sm muted">{c.descricao}</p>}
              <div className="flex items-center gap-2"><span className="badge">{c._count.questoes} questão(ões)</span>
                <Link href={`/questoes?caderno=${c.id}`} className="btn btn-sm ml-auto">Resolver</Link>
                <form action={excluir}><input type="hidden" name="id" value={c.id} /><button className="btn btn-sm btn-ghost btn-danger" title="Excluir caderno">Excluir</button></form>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
