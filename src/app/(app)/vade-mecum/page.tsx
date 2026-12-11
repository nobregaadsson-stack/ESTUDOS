import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { WHERE_PRINCIPAIS, diplomasPrincipais } from "@/lib/diplomas";
import { PageHeader } from "@/components/ui";
import { rotuloLei } from "@/lib/rotulo-lei";
import { LeiCard, GrupoTitulo, corCategoria } from "@/components/lei-card";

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
    <div className="space-y-8">
      <PageHeader title="Vade Mecum de Questões" subtitle="Escolha um diploma legal e navegue até o artigo, parágrafo, inciso ou alínea para resolver as questões vinculadas."
        actions={<><Link href="/legislacao#acervo" className="btn">Buscar outra lei</Link><Link href="/questoes" className="btn btn-primary">Todas as questões</Link><Link href="/cadernos" className="btn">Meus cadernos</Link></>} />
      {[...grupos].map(([cat, ds], gi) => { const cor = corCategoria(gi); return (
        <section key={cat} className="space-y-3">
          <GrupoTitulo titulo={cat} cor={cor} n={ds.length} />
          <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ds.map((d) => (
              <LeiCard key={d.id} href={`/vade-mecum/${d.slug}`} titulo={rotuloLei(d)} subtitulo={d.nome} apelido={d.apelido} cor={cor} acao="Resolver questões">
                <div className="flex gap-5 text-sm">
                  <div><div className="text-lg font-bold tabular-nums">{d._count.questoes}</div><div className="text-[11px] faint">questões</div></div>
                  <div><div className="text-lg font-bold tabular-nums">{d._count.dispositivos}</div><div className="text-[11px] faint">artigos</div></div>
                  {!d._count.dispositivos && <span className="badge badge-outline self-center">Texto não importado</span>}
                </div>
              </LeiCard>
            ))}
          </div>
        </section>
      ); })}
    </div>
  );
}
