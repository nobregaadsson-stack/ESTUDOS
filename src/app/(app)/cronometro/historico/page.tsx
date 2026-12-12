import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDias, fmtData } from "@/lib/dates";
import { ATIVIDADES_ESTUDO, fmtHoras } from "@/lib/cronometro";
import { PageHeader, Empty } from "@/components/ui";
import { AbasCronometro } from "@/components/cronometro/abas";

export const metadata = { title: "Histórico de Estudos" };

type Filtros = { q?: string; de?: string; ate?: string; disciplina?: string; atividade?: string; limite?: string };
const dataValida = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? new Date(`${s}T00:00:00-03:00`) : null);

export default async function Page({ searchParams }: { searchParams: Promise<Filtros> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const de = dataValida(sp.de), ate = dataValida(sp.ate);
  const q = sp.q?.trim();
  const where: Prisma.SessaoEstudoWhereInput = {
    userId: u.id, status: "SALVA",
    ...(de || ate ? { iniciadaEm: { ...(de ? { gte: de } : {}), ...(ate ? { lt: addDias(ate, 1) } : {}) } } : {}),
    ...(sp.disciplina ? { disciplinaId: sp.disciplina } : {}),
    ...(sp.atividade ? { atividade: sp.atividade } : {}),
    ...(q ? { OR: [{ assunto: { contains: q, mode: "insensitive" } }, { observacao: { contains: q, mode: "insensitive" } }, { disciplina: { nome: { contains: q, mode: "insensitive" } } }] } : {}),
  };
  const limite = Math.min(1000, Number(sp.limite) || 50);
  const [itens, resumo, disciplinas] = await Promise.all([
    prisma.sessaoEstudo.findMany({ where, include: { disciplina: true }, orderBy: { iniciadaEm: "desc" }, take: limite }),
    prisma.sessaoEstudo.aggregate({ where, _sum: { liquidoSeg: true }, _count: true }),
    prisma.disciplina.findMany({ orderBy: { ordem: "asc" } }),
  ]);
  const mais = new URLSearchParams(Object.entries({ ...sp, limite: String(limite + 50) }).filter(([, v]) => v) as [string, string][]);
  return (
    <div className="space-y-6">
      <PageHeader title="Histórico de Estudos" subtitle="Todas as sessões salvas no cronômetro, da mais recente para a mais antiga." />
      <AbasCronometro ativa="historico" />
      <form method="get" className="card grid grid-cols-2 gap-3 lg:grid-cols-5">
        <label className="col-span-2 lg:col-span-1"><span className="label">Pesquisar</span><input name="q" defaultValue={sp.q} className="input" placeholder="assunto, observação…" /></label>
        <label><span className="label">De</span><input type="date" name="de" defaultValue={sp.de} className="input" /></label>
        <label><span className="label">Até</span><input type="date" name="ate" defaultValue={sp.ate} className="input" /></label>
        <label><span className="label">Disciplina</span><select name="disciplina" defaultValue={sp.disciplina ?? ""} className="select"><option value="">Todas</option>{disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></label>
        <label><span className="label">Atividade</span><select name="atividade" defaultValue={sp.atividade ?? ""} className="select"><option value="">Todas</option>{Object.entries(ATIVIDADES_ESTUDO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <div className="col-span-2 flex justify-end gap-2 lg:col-span-5"><Link href="/cronometro/historico" className="btn">Limpar</Link><button className="btn btn-primary">Filtrar</button></div>
      </form>
      <p className="text-sm muted">{resumo._count} sessão(ões) · {fmtHoras(resumo._sum.liquidoSeg ?? 0)} líquidos{resumo._count > itens.length ? ` · exibindo ${itens.length}` : ""}.</p>
      {itens.length === 0 ? <Empty title="Nenhuma sessão encontrada" action={<Link href="/cronometro" className="btn btn-primary">Abrir o cronômetro</Link>}>Sessões aparecem aqui depois de finalizadas e salvas.</Empty> : (
        <div className="card-flat overflow-x-auto">
          <table className="table">
            <thead><tr><th>Data</th><th>Disciplina</th><th>Atividade</th><th className="text-right">Tempo líquido</th><th><span className="sr-only">Ações</span></th></tr></thead>
            <tbody>{itens.map((s) => (
              <tr key={s.id}>
                <td className="whitespace-nowrap tabular-nums">{fmtData(s.iniciadaEm)}</td>
                <td>{s.disciplina?.nome ?? <span className="faint">Não informada</span>}{s.assunto && <span className="block text-xs faint">{s.assunto}</span>}</td>
                <td>{s.atividade ? ATIVIDADES_ESTUDO[s.atividade] : <span className="faint">Não informada</span>}</td>
                <td className="whitespace-nowrap text-right font-semibold tabular-nums">{fmtHoras(s.liquidoSeg)}</td>
                <td className="text-right"><Link href={`/cronometro/historico/${s.id}`} className="link text-sm">Detalhes</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {resumo._count > itens.length && <div className="text-center"><Link className="btn" href={`/cronometro/historico?${mais}`}>Carregar mais</Link></div>}
    </div>
  );
}
