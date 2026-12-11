import { prisma } from "@/lib/db";
import { fmtData } from "@/lib/dates";
import { PageHeader } from "@/components/ui";

export default async function Page({ searchParams }: { searchParams: Promise<{ entidade?: string }> }) {
  const sp = await searchParams;
  const [logs, entidades] = await Promise.all([
    prisma.auditLog.findMany({ where: sp.entidade ? { entidade: sp.entidade } : {}, orderBy: { createdAt: "desc" }, take: 300, include: { user: { select: { name: true, email: true } } } }),
    prisma.auditLog.findMany({ select: { entidade: true }, distinct: ["entidade"] }),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader title="Auditoria" subtitle="Registro das ações administrativas e de conteúdo (últimas 300)." />
      <form className="flex gap-2"><select name="entidade" defaultValue={sp.entidade ?? ""} className="input w-auto"><option value="">Todas as entidades</option>{entidades.map((e) => <option key={e.entidade}>{e.entidade}</option>)}</select><button className="btn">Filtrar</button></form>
      <div className="card-flat overflow-x-auto"><table className="table">
        <thead><tr><th>Quando</th><th>Usuário</th><th>Ação</th><th>Entidade</th><th>Detalhes</th></tr></thead>
        <tbody>{logs.map((l) => <tr key={l.id}><td className="whitespace-nowrap">{fmtData(l.createdAt, { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" })}</td><td>{l.user?.name ?? "—"}</td><td>{l.acao}</td><td>{l.entidade}{l.entidadeId ? <span className="faint"> {l.entidadeId.slice(-6)}</span> : null}</td><td className="max-w-sm truncate text-xs">{l.detalhes ?? ""}</td></tr>)}</tbody>
      </table></div>
    </div>
  );
}
