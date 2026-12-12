import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtData, inicioDoDia, inicioMes, inicioSemana } from "@/lib/dates";
import { ATIVIDADES_ESTUDO, fmtHoras } from "@/lib/cronometro";
import { metasDe } from "@/lib/cronometro-server";
import { PageHeader, Section } from "@/components/ui";
import { AbasCronometro } from "@/components/cronometro/abas";
import { PainelCronometro } from "@/components/cronometro/painel";
import { Metas } from "@/components/cronometro/metas";

export const metadata = { title: "Cronômetro" };

export default async function Page() {
  const u = await requireUser();
  const inicios = { dia: inicioDoDia().getTime(), semana: inicioSemana().getTime(), mes: inicioMes().getTime() };
  const [metas, salvas, hoje] = await Promise.all([
    metasDe(u.id, u.metaMinutosDia),
    prisma.sessaoEstudo.findMany({ where: { userId: u.id, status: "SALVA", iniciadaEm: { gte: new Date(Math.min(inicios.semana, inicios.mes)) } }, select: { iniciadaEm: true, liquidoSeg: true } }),
    prisma.sessaoEstudo.findMany({ where: { userId: u.id, status: "SALVA", iniciadaEm: { gte: inicioDoDia() } }, include: { disciplina: true }, orderBy: { iniciadaEm: "desc" } }),
  ]);
  const soma = (de: number) => salvas.filter((s) => s.iniciadaEm.getTime() >= de).reduce((t, s) => t + s.liquidoSeg, 0);
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Cronômetro de estudos" subtitle="Conta só o tempo em que o estudo está em andamento; as pausas ficam de fora." />
      <AbasCronometro ativa="cronometro" />
      <PainelCronometro />
      <Metas metas={metas} inicios={inicios} salvo={{ dia: soma(inicios.dia), semana: soma(inicios.semana), mes: soma(inicios.mes) }} />
      <Section title="Sessões de hoje" actions={<Link href="/cronometro/historico" className="link text-sm">Ver histórico</Link>}>
        {hoje.length === 0 ? <div className="card text-sm muted">Nenhuma sessão salva hoje.</div> : (
          <ul className="card-flat divide-y" style={{ borderColor: "var(--border)" }}>
            {hoje.map((s) => (
              <li key={s.id}>
                <Link href={`/cronometro/historico/${s.id}`} className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition-colors hover:bg-[var(--surface-2)]">
                  <span className="min-w-0"><span className="font-semibold">{s.disciplina?.nome ?? "Sem disciplina"}</span><span className="block truncate text-xs faint">{fmtData(s.iniciadaEm, { hour: "2-digit", minute: "2-digit" })} · {s.atividade ? ATIVIDADES_ESTUDO[s.atividade] : "Atividade não informada"}{s.assunto ? ` · ${s.assunto}` : ""}</span></span>
                  <span className="shrink-0 font-bold tabular-nums">{fmtHoras(s.liquidoSeg)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
