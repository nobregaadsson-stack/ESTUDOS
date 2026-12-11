import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDias, diaKey, fmtMin, inicioDoDia, inicioSemana, fmtData } from "@/lib/dates";
import { evolucao, recomendacoes } from "@/lib/stats";
import { sequenciaDias } from "@/lib/estudo";
import { PageHeader, Progress, Section, Stat, pct } from "@/components/ui";
import { QuestoesPorDia } from "@/components/charts";
import { TIPOS_ATIVIDADE, STATUS_ATIVIDADE, linkAtividade } from "@/lib/constants";

export const metadata = { title: "Painel de estudos" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  const hoje = inicioDoDia();
  const [stHoje, totais, atividades, cardsDue, cardsNovos, revisoesHoje, revisoesAtrasadas, ultimaLeitura, seq, evo, recs, cron] = await Promise.all([
    prisma.estatisticaDiaria.findUnique({ where: { userId_dia: { userId: user.id, dia: diaKey() } } }),
    prisma.estatisticaDiaria.aggregate({ where: { userId: user.id }, _sum: { questoes: true, acertos: true, minutos: true, artigos: true } }),
    prisma.atividade.findMany({ where: { cronograma: { userId: user.id, ativo: true }, data: { gte: hoje, lt: addDias(hoje, 1) } }, include: { disciplina: true, diploma: { select: { slug: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.cardState.count({ where: { userId: user.id, due: { lte: new Date() } } }),
    prisma.flashcard.count({ where: { OR: [{ ownerId: null, status: "PUBLICADA" }, { ownerId: user.id }], states: { none: { userId: user.id } } } }),
    prisma.revisaoProgramada.count({ where: { userId: user.id, concluidaEm: null, dueDate: { gte: hoje, lt: addDias(hoje, 1) } } }),
    prisma.revisaoProgramada.count({ where: { userId: user.id, concluidaEm: null, dueDate: { lt: hoje } } }),
    prisma.leituraProgresso.findFirst({ where: { userId: user.id }, orderBy: { ultimaEm: "desc" }, include: { dispositivo: { select: { id: true, rotulo: true, rubrica: true, diploma: { select: { slug: true, apelido: true } } } } } }),
    sequenciaDias(user.id),
    evolucao(user.id, 30),
    recomendacoes(user.id),
    prisma.cronograma.findFirst({ where: { userId: user.id, ativo: true }, include: { _count: { select: { atividades: true } } }, orderBy: { createdAt: "desc" } }),
  ]);
  const concluidasCron = cron ? await prisma.atividade.count({ where: { cronogramaId: cron.id, status: "CONCLUIDA" } }) : 0;
  const semana = await prisma.estatisticaDiaria.aggregate({ where: { userId: user.id, dia: { gte: diaKey(inicioSemana()) } }, _sum: { questoes: true, acertos: true, minutos: true } });

  const qHoje = stHoje?.questoes ?? 0, minHoje = stHoje?.minutos ?? 0, artHoje = stHoje?.artigos ?? 0;
  const metaQ = atividades.filter((a) => a.tipo === "QUESTOES").reduce((s, a) => s + a.meta, 0) || user.metaQuestoesDia;
  const metaA = atividades.filter((a) => a.tipo === "LEITURA").reduce((s, a) => s + a.meta, 0) || user.metaArtigosDia;
  const cumprimento = atividades.length ? atividades.filter((a) => a.status === "CONCLUIDA").length / atividades.length
    : (Math.min(1, qHoje / metaQ) + Math.min(1, minHoje / user.metaMinutosDia) + Math.min(1, artHoje / metaA)) / 3;
  const tq = totais._sum.questoes ?? 0, ta = totais._sum.acertos ?? 0;

  return (
    <div className="space-y-8">
      {sp.erro === "permissao" && <p className="rounded-lg px-3 py-2 text-sm badge-red">Você não tem permissão para acessar aquela área.</p>}
      <PageHeader title={`Olá, ${user.nickname ?? user.name.split(" ")[0]}`} subtitle={`${fmtData(new Date(), { weekday: "long", day: "2-digit", month: "long" })} · ${seq > 0 ? `🔥 ${seq} dia(s) seguidos de estudo` : "Comece hoje uma nova sequência"}`}
        actions={<><Link href={ultimaLeitura ? `/legislacao/${ultimaLeitura.dispositivo.diploma.slug}#${ultimaLeitura.dispositivo.id}` : "/legislacao"} className="btn btn-primary">▶ Continuar estudo</Link><Link href="/questoes" className="btn">Resolver questões</Link></>} />

      <Section title="Resumo do dia">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Meta de questões" value={`${qHoje}/${metaQ}`} hint={<Progress value={qHoje} max={metaQ} />} />
          <Stat label="Artigos previstos" value={`${artHoje}/${metaA}`} hint={<Progress value={artHoje} max={metaA} />} />
          <Stat label="Tempo de estudo hoje" value={fmtMin(minHoje)} hint={`Meta: ${fmtMin(user.metaMinutosDia)}`} />
          <Stat label="Cumprimento das metas" value={pct(cumprimento)} hint={<Progress value={cumprimento * 100} />} />
          <Stat label="Flashcards para revisar" value={cardsDue} hint={`${cardsNovos} cartões novos disponíveis`} />
          <Stat label="Revisões do dia" value={revisoesHoje} hint="Ciclos de 24h / 7d / 30d" />
          <Stat label="Revisões atrasadas" value={revisoesAtrasadas} tone={revisoesAtrasadas ? "bad" : undefined} hint={revisoesAtrasadas ? <Link href="/cronogramas" className="link">Ver revisões</Link> : "Em dia"} />
        </div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Atividades de hoje" actions={<Link href={cron ? `/cronogramas/${cron.id}` : "/cronogramas"} className="link text-sm">{cron ? "Abrir cronograma" : "Criar cronograma"}</Link>}>
            {atividades.length === 0 ? (
              <div className="card text-sm muted">{cron ? "Nenhuma atividade prevista para hoje." : "Você ainda não tem um cronograma. Crie um para receber metas diárias automáticas."}</div>
            ) : (
              <div className="card-flat divide-y" style={{ borderColor: "var(--border)" }}>
                {atividades.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3" style={{ borderColor: "var(--border)" }}>
                    <span aria-hidden>{TIPOS_ATIVIDADE[a.tipo]?.icon}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{a.titulo}</div>
                      <div className="text-xs faint">{a.disciplina?.nome} · {a.minutos} min{a.meta ? ` · ${a.progresso}/${a.meta}` : ""}</div>
                    </div>
                    <span className={`badge ${STATUS_ATIVIDADE[a.status].cls}`}>{STATUS_ATIVIDADE[a.status].label}</span>
                    <Link href={linkAtividade(a)} className="btn btn-sm">Fazer</Link>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Evolução — últimos 30 dias">
            <div className="card">{tq ? <QuestoesPorDia data={evo} /> : <p className="py-8 text-center text-sm muted">Resolva questões para acompanhar sua evolução.</p>}</div>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Recomendações">
            {recs.length === 0 ? <div className="card text-sm muted">Resolva algumas questões e leia artigos: as recomendações são calculadas a partir do seu desempenho real.</div> : (
              <div className="space-y-2">{recs.map((r, i) => (
                <Link key={i} href={r.href} className="card block text-sm hover:border-[var(--accent)]"><span className="mr-1">💡</span>{r.texto}</Link>
              ))}</div>
            )}
          </Section>
          <Section title="Atalhos">
            <div className="grid grid-cols-2 gap-2 text-sm">
              {[["/questoes?modo=nao-respondidas", "Questões pendentes"], ["/cronogramas", "Revisões do dia"], ["/cadernos", "Meus cadernos"], [cron ? `/cronogramas/${cron.id}` : "/cronogramas", "Meu cronograma"], ["/estatisticas", "Estatísticas"], ["/flashcards/revisar", "Revisar flashcards"], ["/simulados/novo", "Novo simulado"]].map(([h, l]) => (
                <Link key={l} href={h} className="card !p-3 hover:border-[var(--accent)]">{l}</Link>
              ))}
            </div>
          </Section>
        </div>
      </div>

      <Section title="Progresso geral">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          <Stat label="Cronograma" value={cron ? pct(concluidasCron / Math.max(1, cron._count.atividades)) : "—"} />
          <Stat label="Questões" value={tq} />
          <Stat label="Acertos" value={pct(tq ? ta / tq : null)} tone="good" />
          <Stat label="Erros" value={pct(tq ? (tq - ta) / tq : null)} tone="bad" />
          <Stat label="Horas de estudo" value={((totais._sum.minutos ?? 0) / 60).toFixed(1)} />
          <Stat label="Semana" value={`${semana._sum.questoes ?? 0} q.`} hint={`${fmtMin(semana._sum.minutos ?? 0)} · ${pct((semana._sum.questoes ?? 0) ? (semana._sum.acertos ?? 0) / (semana._sum.questoes ?? 1) : null)}`} />
        </div>
      </Section>
    </div>
  );
}

