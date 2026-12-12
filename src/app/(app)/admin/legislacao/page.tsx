import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { interpretarReferencia } from "@/lib/diplomas";
import { fmtData } from "@/lib/dates";
import { PageHeader, Section } from "@/components/ui";
import { criarDiploma } from "@/app/actions/admin";
import { rotuloLei } from "@/lib/rotulo-lei";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const ref = q ? interpretarReferencia(q) : null;
  const filtro: Prisma.DiplomaWhereInput = q
    ? (ref ? { OR: [{ numero: { startsWith: `${ref.numero}/` } }, { numero: { contains: Number(ref.numero).toLocaleString("pt-BR") + "/" } }] } : { OR: [{ nome: { contains: q, mode: "insensitive" as const } }, { apelido: { contains: q, mode: "insensitive" as const } }, { ementa: { contains: q, mode: "insensitive" as const } }, { slug: q }] })
    : { OR: [{ destaque: true }, { versoes: { some: { status: "PENDENTE" } } }] };
  const [dips, disciplinas, totalAcervo] = await Promise.all([
    prisma.diploma.findMany({ where: filtro, take: 100, include: { disciplina: true, versoes: { select: { status: true, numero: true } }, _count: { select: { dispositivos: true } } }, orderBy: [{ disciplinaId: "asc" }, { ordem: "asc" }, { ano: "desc" }] }),
    prisma.disciplina.findMany({ orderBy: { ordem: "asc" } }),
    prisma.diploma.count(),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Legislação" subtitle="Importe o texto consolidado, compare com a versão publicada e aprove. Dispositivos existentes mantêm seus vínculos; os que saem do texto são marcados como revogados." />
      <form className="flex gap-2"><input name="q" defaultValue={q} className="input" placeholder="Número (8.112/1990), nome ou slug" /><button className="btn">Buscar</button></form>
      <p className="text-sm muted">{q ? `Resultados para “${q}” (até 100).` : `Mostrando os diplomas principais e os que têm versão pendente — ${totalAcervo.toLocaleString("pt-BR")} diplomas no total. Use a busca para os demais.`} Importação em lote do acervo federal: <code>npm run leis:importar -- &lt;pasta do repositório ctresb/leis&gt;</code>.</p>
      <div className="card-flat overflow-x-auto"><table className="table">
        <thead><tr><th>Diploma</th><th>Disciplina</th><th className="text-right">Dispositivos</th><th>Versão publicada</th><th>Texto de referência</th><th>Pendências</th></tr></thead>
        <tbody>{dips.map((d) => { const pub = d.versoes.filter((v) => v.status === "PUBLICADA").map((v) => v.numero); const pend = d.versoes.filter((v) => v.status === "PENDENTE").length; return (
          <tr key={d.id}><td><Link className="link" href={`/admin/legislacao/${d.id}`}>{rotuloLei(d)}</Link></td><td>{d.disciplina.nome}</td><td className="text-right tabular-nums">{d._count.dispositivos}</td>
            <td>{pub.length ? `v${Math.max(...pub)}` : "—"}</td><td>{fmtData(d.textoAtualizadoEm)}</td><td>{pend ? <span className="badge badge-amber">{pend} pendente(s)</span> : "—"}</td></tr>
        ); })}</tbody>
      </table></div>
      <Section title="Cadastrar diploma">
        <form action={criarDiploma} className="card grid gap-3 md:grid-cols-3">
          <label className="space-y-1 md:col-span-2"><span className="label">Nome oficial</span><input name="nome" className="input" required /></label>
          <label className="space-y-1"><span className="label">Apelido</span><input name="apelido" className="input" placeholder="Ex.: Lei 11.343/06" /></label>
          <label className="space-y-1"><span className="label">Número</span><input name="numero" className="input" placeholder="11.343/2006" /></label>
          <label className="space-y-1"><span className="label">Tipo</span><select name="tipo" className="input">{["LEI", "LEI_COMPLEMENTAR", "CODIGO", "DECRETO", "ESTATUTO", "CONSTITUICAO", "OUTRO"].map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="space-y-1"><span className="label">Disciplina</span><select name="disciplinaId" className="input" required>{disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></label>
          <label className="space-y-1"><span className="label">Categoria do catálogo</span><input name="categoria" className="input" /></label>
          <label className="space-y-1"><span className="label">Fonte oficial (URL)</span><input name="fonteUrl" className="input" /></label>
          <label className="space-y-1"><span className="label">Slug (opcional)</span><input name="slug" className="input" /></label>
          <div className="md:col-span-3"><button className="btn btn-primary">Cadastrar</button></div>
        </form>
      </Section>
    </div>
  );
}
