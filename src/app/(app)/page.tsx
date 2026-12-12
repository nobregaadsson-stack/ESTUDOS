import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDias, diaKey, fmtMin, inicioDoDia, inicioSemana, fmtData } from "@/lib/dates";
import { evolucao, recomendacoes } from "@/lib/stats";
import { sequenciaDias } from "@/lib/estudo";
import { tempoLiquido } from "@/lib/cronometro-server";
import { Progress, Section, Stat, pct } from "@/components/ui";
import { Flame, Play, ListChecks, BookOpenText, Clock3, Target, Layers, RotateCcw, AlertTriangle, Lightbulb, ArrowRight, NotebookPen, CalendarDays, ChartLine, Timer, ScrollText, type LucideIcon } from "lucide-react";
import { QuestoesPorDia } from "@/components/charts";
import { STATUS_ATIVIDADE, linkAtividade } from "@/lib/constants";
import { AtividadeTile } from "@/components/icons";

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

  // Tempo de estudo = tempo líquido do cronômetro (mesma conta das metas e do histórico).
  const tempo = await tempoLiquido(user.id).catch(() => ({ hoje: 0 }));
  const metaMin = user.metaMinutosDia; // 0 = sem meta de tempo
  const qHoje = stHoje?.questoes ?? 0, minHoje = tempo.hoje / 60, artHoje = stHoje?.artigos ?? 0;
  const metaQ = atividades.filter((a) => a.tipo === "QUESTOES").reduce((s, a) => s + a.meta, 0) || user.metaQuestoesDia;
  const metaA = atividades.filter((a) => a.tipo === "LEITURA").reduce((s, a) => s + a.meta, 0) || user.metaArtigosDia;
  const cumprimento = atividades.length ? atividades.filter((a) => a.status === "CONCLUIDA").length / atividades.length
    : (Math.min(1, qHoje / metaQ) + Math.min(1, artHoje / metaA) + (metaMin ? Math.min(1, minHoje / metaMin) : 0)) / (metaMin ? 3 : 2);
  const tq = totais._sum.questoes ?? 0, ta = totais._sum.acertos ?? 0;

  const nome = user.nickname ?? user.name.split(" ")[0];
  const continuar = ultimaLeitura ? `/legislacao/${ultimaLeitura.dispositivo.diploma.slug}#${ultimaLeitura.dispositivo.id}` : "/legislacao";
  const atalhos: [string, string, LucideIcon][] = [
    ["/questoes?modo=nao-respondidas", "Questões inéditas", ListChecks], ["/flashcards/revisar", "Revisar flashcards", Layers],
    ["/simulados/novo", "Novo simulado", Timer], [cron ? `/cronogramas/${cron.id}` : "/cronogramas", "Meu cronograma", CalendarDays],
    ["/cronometro", "Cronômetro", Clock3], ["/cadernos", "Meus cadernos", NotebookPen], ["/estatisticas", "Estatísticas", ChartLine],
  ];

  return (
    <div className="space-y-9">
      {sp.erro === "permissao" && <p className="rounded-lg px-3 py-2 text-sm badge-red">Você não tem permissão para acessar aquela área.</p>}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="relative overflow-hidden rounded-[18px] p-6 text-white sm:p-7 lg:col-span-3" style={{ background: "linear-gradient(135deg, #18264a 0%, #101828 60%)", boxShadow: "var(--shadow)", border: "1px solid rgba(255,255,255,.06)" }}>
          <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full opacity-40 blur-2xl" style={{ background: "radial-gradient(circle, var(--accent), transparent 65%)" }} aria-hidden />
          <div className="relative">
            <p className="text-sm font-medium text-white/60 first-letter:uppercase">{fmtData(new Date(), { weekday: "long", day: "2-digit", month: "long" })}</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight">Olá, {nome}</h1>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-sm font-medium text-white/85">
              <Flame size={15} className="text-[#ffb27a]" aria-hidden />{seq > 0 ? `${seq} ${seq === 1 ? "dia seguido" : "dias seguidos"} de estudo` : "Comece hoje uma nova sequência"}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Link href={continuar} className="btn btn-primary"><Play size={15} fill="currentColor" />Continuar estudo</Link>
              <Link href="/questoes" className="btn border-white/15 bg-white/10 text-white hover:border-white/25 hover:bg-white/15">Resolver questões</Link>
            </div>
          </div>
        </div>

        <div className="card card-hover flex flex-col lg:col-span-2">
          <div className="eyebrow flex items-center gap-1.5"><BookOpenText size={14} aria-hidden />Continue de onde parou</div>
          {ultimaLeitura ? (
            <Link href={continuar} className="group mt-3 flex flex-1 flex-col">
              <span className="text-xs font-semibold" style={{ color: "var(--accent)" }}>{ultimaLeitura.dispositivo.diploma.apelido ?? ultimaLeitura.dispositivo.diploma.slug}</span>
              <span className="mt-0.5 text-lg font-bold leading-snug">{ultimaLeitura.dispositivo.rotulo}</span>
              {ultimaLeitura.dispositivo.rubrica && <span className="mt-0.5 line-clamp-2 text-sm muted">{ultimaLeitura.dispositivo.rubrica}</span>}
              <span className="mt-auto inline-flex items-center gap-1 pt-4 text-sm font-semibold link">Retomar leitura<ArrowRight size={15} className="transition-transform duration-200 group-hover:translate-x-1" /></span>
            </Link>
          ) : (
            <div className="mt-3 flex flex-1 flex-col text-sm muted">Você ainda não começou nenhuma leitura.<Link href="/legislacao" className="link mt-auto inline-flex items-center gap-1 pt-4">Abrir a legislação<ArrowRight size={15} /></Link></div>
          )}
        </div>
      </div>

      <Section title="Resumo do dia">
        <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat icon={<ListChecks size={15} />} label="Meta de questões" value={`${qHoje}/${metaQ}`} hint={<Progress value={qHoje} max={metaQ} />} />
          <Stat icon={<ScrollText size={15} />} label="Artigos previstos" value={`${artHoje}/${metaA}`} hint={<Progress value={artHoje} max={metaA} tone="var(--series-1)" />} />
          <Stat icon={<Clock3 size={15} />} label="Tempo de estudo hoje" value={fmtMin(minHoje)} hint={metaMin ? <Progress value={minHoje} max={metaMin} tone="var(--series-3)" /> : <Link href="/cronometro" className="link">Definir meta</Link>} />
          <Stat icon={<Target size={15} />} label="Cumprimento das metas" value={pct(cumprimento)} hint={<Progress value={cumprimento * 100} tone="var(--good)" />} />
        </div>
        <div className="stagger grid gap-3 sm:grid-cols-3">
          <MiniCard href="/flashcards/revisar" icon={Layers} titulo="Flashcards para revisar" valor={cardsDue} detalhe={`${cardsNovos} novos disponíveis`} />
          <MiniCard href="/cronogramas" icon={RotateCcw} titulo="Revisões do dia" valor={revisoesHoje} detalhe="Ciclos de 24h, 7 e 30 dias" />
          <MiniCard href="/cronogramas" icon={AlertTriangle} titulo="Revisões atrasadas" valor={revisoesAtrasadas} detalhe={revisoesAtrasadas ? "Ver revisões pendentes" : "Tudo em dia"} alerta={revisoesAtrasadas > 0} />
        </div>
      </Section>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Section title="Atividades de hoje" actions={<Link href={cron ? `/cronogramas/${cron.id}` : "/cronogramas"} className="link inline-flex items-center gap-1 text-sm">{cron ? "Abrir cronograma" : "Criar cronograma"}<ArrowRight size={14} /></Link>}>
            {atividades.length === 0 ? (
              <div className="card flex items-center gap-4 text-sm muted">
                <span className="icon-tile" style={{ background: "var(--ink-soft)", color: "var(--ink)" }}><CalendarDays size={18} /></span>
                {cron ? "Nenhuma atividade prevista para hoje." : "Você ainda não tem um cronograma. Crie um para receber metas diárias automáticas."}
              </div>
            ) : (
              <div className="card-flat stagger divide-y overflow-hidden" style={{ borderColor: "var(--border)" }}>
                {atividades.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--surface-2)]" style={{ borderColor: "var(--border)" }}>
                    <AtividadeTile tipo={a.tipo} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">{a.titulo}</div>
                      <div className="text-xs faint">{a.disciplina?.nome} · {a.minutos} min{a.meta ? ` · ${a.progresso}/${a.meta}` : ""}</div>
                    </div>
                    <span className={`badge ${STATUS_ATIVIDADE[a.status].cls}`}>{STATUS_ATIVIDADE[a.status].label}</span>
                    <Link href={linkAtividade(a)} className="btn btn-sm">Fazer</Link>
                  </div>
                ))}
              </div>
            )}
          </Section>

          <Section title="Evolução nos últimos 30 dias">
            <div className="card">{tq ? <QuestoesPorDia data={evo} /> : <p className="py-8 text-center text-sm muted">Resolva questões para acompanhar sua evolução.</p>}</div>
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Recomendações">
            {recs.length === 0 ? <div className="card text-sm muted">Resolva algumas questões e leia artigos: as recomendações são calculadas a partir do seu desempenho real.</div> : (
              <div className="stagger space-y-2">{recs.map((r, i) => (
                <Link key={i} href={r.href} className="card card-hover group flex gap-3 !p-4 text-sm">
                  <span className="icon-tile !h-8 !w-8" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Lightbulb size={16} /></span>
                  <span className="flex-1">{r.texto}</span>
                  <ArrowRight size={15} className="mt-0.5 shrink-0 faint transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              ))}</div>
            )}
          </Section>
          <Section title="Atalhos">
            <div className="stagger grid grid-cols-2 gap-2 text-sm">
              {atalhos.map(([h, l, Icon]) => (
                <Link key={l} href={h} className="card card-hover group flex flex-col gap-2.5 !p-3.5">
                  <Icon size={18} className="transition-colors" style={{ color: "var(--ink)" }} />
                  <span className="font-semibold leading-tight">{l}</span>
                </Link>
              ))}
            </div>
          </Section>
        </div>
      </div>

      <Section title="Progresso geral">
        <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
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


function MiniCard({ href, icon: Icon, titulo, valor, detalhe, alerta }: { href: string; icon: LucideIcon; titulo: string; valor: number; detalhe: string; alerta?: boolean }) {
  const cor = alerta ? "var(--bad)" : "var(--ink)";
  return (
    <Link href={href} className="card card-hover group flex items-center gap-4 !p-4">
      <span className="icon-tile" style={{ background: alerta ? "color-mix(in srgb, var(--bad) 12%, transparent)" : "var(--ink-soft)", color: cor }}><Icon size={19} /></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium muted">{titulo}</span>
        <span className="block text-xs faint">{detalhe}</span>
      </span>
      <span className="text-2xl font-bold tabular-nums" style={{ color: alerta ? "var(--bad)" : undefined }}>{valor}</span>
    </Link>
  );
}
