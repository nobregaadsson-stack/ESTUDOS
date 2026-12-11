import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { CATEGORIAS_TABELA } from "@/lib/constants";
import { PageHeader } from "@/components/ui";
import { TabelasClient } from "@/components/tabelas-client";
import { rotuloLei } from "@/lib/rotulo-lei";

export const metadata = { title: "Prazos e números" };

export default async function Page() {
  const u = await requireUser();
  const [itens, favs] = await Promise.all([
    prisma.tabelaItem.findMany({ include: { diploma: true, disciplina: true, dispositivo: { select: { id: true, artigoId: true } } }, orderBy: [{ disciplina: { ordem: "asc" } }, { diplomaId: "asc" }, { createdAt: "asc" }] }),
    prisma.favorito.findMany({ where: { userId: u.id, tipo: "TABELA" }, select: { refId: true } }),
  ]);
  const fav = new Set(favs.map((f) => f.refId));
  return (
    <div className="space-y-6">
      <PageHeader title="Prazos e números" subtitle="Prazos, penas, idades, frações e quóruns — sempre com o dispositivo legal que fundamenta cada informação." />
      <TabelasClient itens={itens.map((i) => ({
        id: i.id, categoria: i.categoria, categoriaLabel: CATEGORIAS_TABELA[i.categoria] ?? i.categoria, assunto: i.assunto, valor: i.valor, referencia: i.referencia,
        diploma: rotuloLei(i.diploma), disciplina: i.disciplina.nome, favorito: fav.has(i.id),
        href: i.dispositivo ? `/legislacao/${i.diploma.slug}#${i.dispositivo.artigoId ?? i.dispositivo.id}` : null,
      }))} />
    </div>
  );
}
