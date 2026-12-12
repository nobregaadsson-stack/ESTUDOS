import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtData } from "@/lib/dates";
import { ROLES } from "@/lib/constants";
import { PageHeader } from "@/components/ui";
import { alterarPapel, alternarAtivo } from "@/app/actions/admin";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireRole("ADMIN");
  const sp = await searchParams;
  const us = await prisma.user.findMany({ where: sp.q ? { OR: [{ email: { contains: sp.q, mode: "insensitive" } }, { name: { contains: sp.q, mode: "insensitive" } }, { nickname: { contains: sp.q, mode: "insensitive" } }] } : {}, orderBy: { createdAt: "desc" }, take: 200, include: { _count: { select: { respostas: true } } } });
  return (
    <div className="space-y-4">
      <PageHeader title="Usuários e permissões" />
      <form className="flex gap-2"><input name="q" defaultValue={sp.q} className="input" placeholder="Nome, e-mail ou apelido" /><button className="btn">Buscar</button></form>
      <div className="card-flat overflow-x-auto"><table className="table">
        <thead><tr><th>Nome</th><th>E-mail</th><th>Cadastro</th><th className="text-right">Respostas</th><th>Papel</th><th>Situação</th></tr></thead>
        <tbody>{us.map((u) => (
          <tr key={u.id}><td>{u.name}{u.nickname ? <span className="faint"> ({u.nickname})</span> : null}</td><td>{u.email}</td><td>{fmtData(u.createdAt)}</td><td className="text-right tabular-nums">{u._count.respostas}</td>
            <td>{u.id === me.id ? ROLES[u.role as keyof typeof ROLES] : <form action={alterarPapel} className="flex gap-1"><input type="hidden" name="id" value={u.id} /><select name="role" defaultValue={u.role} className="input w-auto">{Object.entries(ROLES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select><button className="btn btn-sm">Salvar</button></form>}</td>
            <td>{u.id === me.id ? "Você" : <form action={alternarAtivo}><input type="hidden" name="id" value={u.id} /><button className={`btn btn-sm ${u.ativo ? "" : "btn-primary"}`}>{u.ativo ? "Desativar" : "Reativar"}</button></form>}</td></tr>
        ))}</tbody>
      </table></div>
    </div>
  );
}
