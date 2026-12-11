import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { WHERE_PRINCIPAIS, diplomasPrincipais } from "@/lib/diplomas";
import { PageHeader } from "@/components/ui";
import { rotuloLei } from "@/lib/rotulo-lei";

export const metadata = { title: "Vade Mecum de Questões" };

export default async function Page() {
  await requireUser();
  const diplomas = await prisma.diploma.findMany({
    where: WHERE_PRINCIPAIS, orderBy: [{ ordem: "asc" }, { nome: "asc" }],
    include: { _count: { select: { questoes: { where: { status: "PUBLICADA" } }, dispositivos: { where: { tipo: "ARTIGO" } } } }, disciplina: { select: { ordem: true } } },
  });
  const grupos = new Map<string, typeof diplomas>();
  diplomas.sort((a, b) => a.disciplina.ordem - b.disciplina.ordem).forEach((d) => { const k = d.categoria ?? "Outros"; grupos.set(k, [...(grupos.get(k) ?? []), d]); });
  return (
    <div className="space-y-6">
      <PageHeader title="Vade Mecum de Questões" subtitle="Escolha um diploma legal e navegue até o artigo, parágrafo, inciso ou alínea para resolver as questões vinculadas."
        actions={<><Link href="/legislacao#acervo" className="btn">Buscar outra lei</Link><Link href="/questoes" className="btn btn-primary">Todas as questões</Link><Link href="/cadernos" className="btn">Meus cadernos</Link></>} />
      {[...grupos].map(([cat, ds]) => (
        <section key={cat} className="space-y-2">
          <h2 className="text-sm font-semibold uppercase tracking-wide muted">{cat}</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ds.map((d) => (
              <Link key={d.id} href={`/vade-mecum/${d.slug}`} className="card block hover:border-[var(--accent)]">
                <div className="font-medium">{rotuloLei(d)}</div>
                <div className="text-xs muted">{d.nome}</div>
                <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                  <span className="badge">{d._count.dispositivos} artigo(s) importado(s)</span>
                  <span className={`badge ${d._count.questoes ? "badge-blue" : ""}`}>{d._count.questoes} questão(ões)</span>
                  {!d._count.dispositivos && <span className="badge badge-outline">Texto não importado</span>}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
