import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma, json } from "@/lib/db";
import { fmtData, fmtMin } from "@/lib/dates";
import { PageHeader, Empty, Section, pct } from "@/components/ui";
import { LinhaSerie } from "@/components/charts";
import { excluirSimulado } from "@/app/actions/simulados";

export const metadata = { title: "Simulados" };

export default async function Page() {
  const u = await requireUser();
  const sims = await prisma.simulado.findMany({ where: { userId: u.id }, orderBy: { inicio: "desc" } });
  const fin = sims.filter((s) => s.status === "FINALIZADO").reverse();
  return (
    <div className="space-y-8">
      <PageHeader title="Simulados" subtitle="Provas cronometradas montadas a partir das questões publicadas na base, com correção por disciplina e assunto." actions={<Link href="/simulados/novo" className="btn btn-primary">Novo simulado</Link>} />
      {fin.length > 1 && <Section title="Evolução"><div className="card"><LinhaSerie data={fin.map((s, k) => ({ x: `${k + 1}º`, Aproveitamento: Math.round((s.nota ?? 0) * 100) }))} x="x" y="Aproveitamento" sufixo="%" dominio={[0, 100]} /></div></Section>}
      {sims.length === 0 ? <Empty title="Nenhum simulado realizado" action={<Link href="/simulados/novo" className="btn btn-primary">Montar simulado</Link>}>Escolha lei, disciplina, banca, assunto e quantidade de questões.</Empty> : (
        <div className="card-flat overflow-x-auto">
          <table className="table">
            <thead><tr><th>Simulado</th><th>Data</th><th className="text-right">Questões</th><th className="text-right">Tempo</th><th className="text-right">Aproveitamento</th><th></th></tr></thead>
            <tbody>
              {sims.map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/simulados/${s.id}`} className="link">{s.titulo}</Link></td>
                  <td>{fmtData(s.inicio)}</td>
                  <td className="text-right tabular-nums">{json<string[]>(s.questaoIds, []).length}</td>
                  <td className="text-right tabular-nums">{fmtMin(s.tempoUsadoSeg / 60)}</td>
                  <td className="text-right tabular-nums">{s.status === "FINALIZADO" ? pct(s.nota) : <span className="badge badge-blue">Em andamento</span>}</td>
                  <td className="text-right">{s.status === "EM_ANDAMENTO" && <form action={excluirSimulado}><input type="hidden" name="id" value={s.id} /><button className="btn btn-sm btn-ghost">Descartar</button></form>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
