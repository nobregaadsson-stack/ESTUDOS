import Link from "next/link";
import { PenLine, ScrollText, TriangleAlert } from "lucide-react";
import { prisma } from "@/lib/db";
import { fmtData } from "@/lib/dates";
import { PageHeader, Stat, Section } from "@/components/ui";
import { rotuloLei } from "@/lib/rotulo-lei";

export const metadata = { title: "Painel administrativo" };

export default async function Page() {
  const [usuarios, questoes, pendQ, iaPend, desat, versoesPend, juris, jurisNaoVig, logs] = await Promise.all([
    prisma.user.count(), prisma.questao.count({ where: { status: "PUBLICADA" } }), prisma.questao.count({ where: { status: "PENDENTE_REVISAO" } }),
    prisma.questao.count({ where: { status: "PENDENTE_REVISAO", origem: "IA" } }), prisma.questao.count({ where: { OR: [{ status: "DESATUALIZADA" }, { versaoAfetadaId: { not: null } }] } }),
    prisma.diplomaVersao.findMany({ where: { status: "PENDENTE" }, include: { diploma: true } }), prisma.jurisprudencia.count(), prisma.jurisprudencia.count({ where: { situacao: { not: "VIGENTE" } } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 10, include: { user: { select: { name: true } } } }),
  ]);
  return (
    <div className="space-y-8">
      <PageHeader title="Painel administrativo" subtitle="Gestão de conteúdo, revisão editorial e atualização legislativa. Nenhuma alteração legislativa é publicada sem aprovação." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Usuários" value={usuarios} />
        <Stat label="Questões publicadas" value={questoes} />
        <Stat label="Questões pendentes" value={pendQ} hint={`${iaPend} geradas por IA`} tone={pendQ ? "warn" : undefined} />
        <Stat label="Afetadas por alteração legal" value={desat} tone={desat ? "bad" : undefined} />
        <Stat label="Julgados/súmulas" value={juris} hint={`${jurisNaoVig} não vigentes`} />
      </div>
      <Section title="Pendências">
        <ul className="card space-y-2 text-sm">
          {versoesPend.map((v) => <li key={v.id} className="flex items-center gap-1.5"><ScrollText size={14} className="muted" />Versão {v.numero} de <Link className="link" href={`/admin/legislacao/${v.diplomaId}?versao=${v.id}`}>{rotuloLei(v.diploma)}</Link> aguardando aprovação</li>)}
          {pendQ > 0 && <li className="flex items-center gap-1.5"><PenLine size={14} className="muted" /><Link className="link" href="/admin/questoes?status=PENDENTE_REVISAO">{pendQ} questão(ões) aguardando revisão</Link></li>}
          {desat > 0 && <li className="flex items-center gap-1.5"><TriangleAlert size={14} style={{ color: "var(--warn)" }} /><Link className="link" href="/admin/questoes?status=AFETADAS">{desat} questão(ões) vinculadas a dispositivos alterados</Link></li>}
          {!versoesPend.length && !pendQ && !desat && <li className="muted">Nenhuma pendência.</li>}
        </ul>
      </Section>
      <Section title="Atividade recente" actions={<Link className="link text-sm" href="/admin/auditoria">Ver auditoria</Link>}>
        <div className="card-flat overflow-x-auto"><table className="table"><tbody>{logs.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{fmtData(l.createdAt, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</td><td>{l.user?.name ?? "—"}</td><td>{l.acao}</td><td>{l.entidade}</td></tr>)}</tbody></table></div>
      </Section>
    </div>
  );
}
