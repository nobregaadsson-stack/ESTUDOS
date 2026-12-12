import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma, json } from "@/lib/db";
import { fmtData } from "@/lib/dates";
import { fmtHoras, type Pausa } from "@/lib/cronometro";
import { PageHeader, Section } from "@/components/ui";
import { EditarSessao } from "@/components/cronometro/editar-sessao";

export const metadata = { title: "Sessão de estudo" };

const quando = (d: Date | number) => fmtData(new Date(d), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const hora = (d: number) => fmtData(new Date(d), { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser();
  const s = await prisma.sessaoEstudo.findFirst({ where: { id, userId: u.id, status: "SALVA" } });
  if (!s) notFound();
  const pausas = json<Pausa[]>(s.pausasJson, []);
  const linhas: [string, string][] = [
    ["Início", quando(s.iniciadaEm)], ["Fim", s.finalizadaEm ? quando(s.finalizadaEm) : "—"],
    ["Tempo total transcorrido", fmtHoras(s.totalSeg)], ["Tempo pausado", fmtHoras(s.pausadoSeg)], ["Tempo líquido de estudo", fmtHoras(s.liquidoSeg)],
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Sessão de estudo" crumbs={[{ href: "/cronometro", label: "Cronômetro" }, { href: "/cronometro/historico", label: "Histórico de Estudos" }]} />
      <dl className="card space-y-2 text-sm">
        {linhas.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="muted">{k}</dt><dd className="text-right font-semibold tabular-nums">{v}</dd></div>)}
      </dl>
      {pausas.length > 0 && (
        <Section title={`Pausas (${pausas.length})`}>
          <ul className="card space-y-1 text-sm tabular-nums">{pausas.map((p, i) => <li key={i} className="flex justify-between"><span>{hora(p.de)} → {p.ate ? hora(p.ate) : "—"}</span><span className="faint">{p.ate ? fmtHoras((p.ate - p.de) / 1000) : ""}</span></li>)}</ul>
        </Section>
      )}
      <Section title="Informações e observações">
        <div className="card"><EditarSessao id={s.id} inicial={{ disciplinaId: s.disciplinaId, assunto: s.assunto, atividade: s.atividade, observacao: s.observacao }} /></div>
      </Section>
    </div>
  );
}
