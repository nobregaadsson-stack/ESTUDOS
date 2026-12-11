import Link from "next/link";
import { Pencil } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDias, diaKey, fmtData, fmtDiaSemana, fmtMin, inicioDoDia, inicioSemana } from "@/lib/dates";
import { ABREV_SEMANA, COR_TIPO, dataDeKey, gradeDoMes, somaMeses } from "@/lib/cronograma-ui";
import { PageHeader, Progress, Section, Stat, Tabs, pct } from "@/components/ui";
import { TIPOS_ATIVIDADE } from "@/lib/constants";
import { AtividadeIcon } from "@/components/icons";
import { AtividadeLinha } from "@/components/cronograma-atividade";
import { adicionarAtividade, editarCronograma, excluirCronograma, reprogramar } from "@/app/actions/cronogramas";

const PENDENTES = ["PENDENTE", "EM_ANDAMENTO", "NAO_REALIZADA"];
type Sp = { semana?: string; visao?: string; mes?: string; dia?: string };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Sp> }) {
  const { id } = await params;
  const sp = await searchParams;
  const u = await requireUser();
  const c = await prisma.cronograma.findFirst({ where: { id, userId: u.id }, include: { concurso: true } });
  if (!c) notFound();
  const hoje = inicioDoDia();
  const visao = sp.visao === "mes" || sp.visao === "pendencias" ? sp.visao : "semana";
  const off = Number(sp.semana ?? 0) || 0;
  const mesOff = Number(sp.mes ?? 0) || 0;
  const ini = addDias(inicioSemana(), off * 7), fim = addDias(ini, 7);
  const mesRef = somaMeses(hoje, mesOff);
  const grade = gradeDoMes(mesRef);
  const diaSel = dataDeKey(sp.dia) ?? (mesOff === 0 ? hoje : grade.primeiro);

  const incl = { diploma: { select: { slug: true } }, disciplina: { select: { nome: true } } } as const;
  const [porStatus, porDisc, porTipo, atrasadas, desviadas, ultima, previstasAteHoje] = await Promise.all([
    prisma.atividade.groupBy({ by: ["status"], where: { cronogramaId: id }, _count: true, _sum: { minutos: true } }),
    prisma.atividade.groupBy({ by: ["disciplinaId", "status"], where: { cronogramaId: id, status: { not: "REPROGRAMADA" }, disciplinaId: { not: null } }, _count: true }),
    prisma.atividade.groupBy({ by: ["tipo", "status"], where: { cronogramaId: id, status: { not: "REPROGRAMADA" } }, _sum: { minutos: true }, _count: true }),
    prisma.atividade.count({ where: { cronogramaId: id, data: { lt: hoje }, status: { in: PENDENTES } } }),
    prisma.atividade.count({ where: { cronogramaId: id, reprogramadaDeId: { not: null } } }),
    prisma.atividade.findFirst({ where: { cronogramaId: id }, orderBy: { data: "desc" }, select: { data: true } }),
    prisma.atividade.count({ where: { cronogramaId: id, data: { lt: addDias(hoje, 1) }, status: { not: "REPROGRAMADA" } } }),
  ]);
  const disciplinas = await prisma.disciplina.findMany({ where: { id: { in: [...new Set(porDisc.map((d) => d.disciplinaId!))] } } });
  const todasDisc = await prisma.disciplina.findMany({ orderBy: { ordem: "asc" }, select: { id: true, nome: true } });
  const n = (s: string) => porStatus.find((p) => p.status === s)?._count ?? 0;
  const min = (s: string) => porStatus.find((p) => p.status === s)?._sum.minutos ?? 0;
  const total = porStatus.reduce((a, b) => a + b._count, 0) - n("REPROGRAMADA");
  const feitas = n("CONCLUIDA");
  const minTotal = porStatus.filter((p) => p.status !== "REPROGRAMADA").reduce((s, p) => s + (p._sum.minutos ?? 0), 0);
  const diasProva = c.dataProva ? Math.ceil((c.dataProva.getTime() - hoje.getTime()) / 86400000) : null;
  const cumprimento = previstasAteHoje ? Math.min(1, feitas / previstasAteHoje) : 0;
  const diasAteFim = ultima ? Math.max(0, Math.ceil((ultima.data.getTime() - hoje.getTime()) / 86400000)) : 0;
  const diaFimPlano = ultima?.data ?? null;
  const base = (o: Record<string, string>) => "?" + new URLSearchParams({ visao, ...o }).toString();

  // dados da visão atual
  const semana = visao === "semana" ? await prisma.atividade.findMany({ where: { cronogramaId: id, data: { gte: ini, lt: fim } }, include: incl, orderBy: [{ data: "asc" }, { createdAt: "asc" }] }) : [];
  const mesAts = visao === "mes" ? await prisma.atividade.findMany({ where: { cronogramaId: id, data: { gte: grade.dias[0].data, lt: addDias(grade.dias[grade.dias.length - 1].data, 1) }, status: { not: "REPROGRAMADA" } }, include: incl, orderBy: [{ data: "asc" }, { createdAt: "asc" }] }) : [];
  const pend = visao === "pendencias" ? await prisma.atividade.findMany({ where: { cronogramaId: id, status: { in: PENDENTES }, data: { lt: addDias(hoje, 15) } }, include: incl, orderBy: [{ data: "asc" }, { createdAt: "asc" }], take: 200 }) : [];
  const idsRepro = semana.filter((a) => a.status === "REPROGRAMADA").map((a) => a.id);
  const reprogramadasPara = new Map((idsRepro.length ? await prisma.atividade.findMany({ where: { reprogramadaDeId: { in: idsRepro } }, select: { reprogramadaDeId: true, data: true } }) : []).map((a) => [a.reprogramadaDeId!, a.data]));
  const dias = Array.from({ length: 7 }, (_, i) => addDias(ini, i));
  const minTipoTotal = porTipo.reduce((s, t) => s + (t._sum.minutos ?? 0), 0) || 1;
  const tipos = [...new Set(porTipo.map((t) => t.tipo))].map((t) => ({ tipo: t, min: porTipo.filter((x) => x.tipo === t).reduce((s, x) => s + (x._sum.minutos ?? 0), 0), feito: porTipo.filter((x) => x.tipo === t && x.status === "CONCLUIDA").reduce((s, x) => s + (x._sum.minutos ?? 0), 0) })).sort((a, b) => b.min - a.min);

  return (
    <div className="space-y-8">
      <PageHeader title={c.nome} crumbs={[{ href: "/cronogramas", label: "Cronogramas" }]}
        subtitle={`${c.tipo === "RETA_FINAL" ? "Reta Final" : "Projeto extensivo"} · ${fmtData(c.dataInicio)} a ${fmtData(diaFimPlano)} · ${c.horasDia}h/dia${c.concurso ? ` · ${c.concurso.orgao} — ${c.concurso.cargo}` : ""}`}
        actions={<>
          {atrasadas > 0 && <form action={reprogramar}><input type="hidden" name="id" value={c.id} /><button className="btn btn-primary">Reorganizar {atrasadas} pendência(s)</button></form>}
          <a href={`/cronogramas/${c.id}/ics`} className="btn" title="Baixar arquivo .ics para Google Agenda, Apple Calendar ou Outlook">Exportar .ics</a>
          <form action={excluirCronograma}><input type="hidden" name="id" value={c.id} /><button className="btn btn-danger">Excluir</button></form>
        </>} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Progresso" value={pct(total ? feitas / total : 0)} hint={<Progress value={feitas} max={total || 1} />} />
        <Stat label="Horas concluídas" value={fmtMin(min("CONCLUIDA"))} hint={`de ${fmtMin(minTotal)} planejadas`} />
        <Stat label="Cumprimento até hoje" value={pct(cumprimento)} tone={cumprimento >= 0.8 ? "good" : cumprimento >= 0.5 ? "warn" : "bad"} hint={atrasadas ? `${atrasadas} pendência(s) vencida(s)` : "Em dia"} />
        <Stat label={diasProva !== null ? "Dias até a prova" : "Término do plano"} value={diasProva !== null ? Math.max(0, diasProva) : `${diasAteFim} dias`} hint={diasProva !== null && diaFimPlano ? `plano termina em ${fmtData(diaFimPlano, { day: "2-digit", month: "2-digit" })}` : `${desviadas} atividade(s) fora da data original`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Progresso por disciplina">
          <div className="card space-y-3">
            {disciplinas.length === 0 && <p className="text-sm muted">Sem disciplinas vinculadas.</p>}
            {disciplinas.map((d) => {
              const t = porDisc.filter((x) => x.disciplinaId === d.id).reduce((a, b) => a + b._count, 0);
              const f = porDisc.filter((x) => x.disciplinaId === d.id && x.status === "CONCLUIDA").reduce((a, b) => a + b._count, 0);
              return <div key={d.id} className="space-y-1"><div className="flex justify-between text-sm"><span>{d.nome}</span><span className="tabular-nums muted">{f}/{t}</span></div><Progress value={f} max={t || 1} /></div>;
            })}
          </div>
        </Section>
        <Section title="Tempo por tipo de atividade">
          <div className="card space-y-3">
            {tipos.map((t) => (
              <div key={t.tipo} className="space-y-1">
                <div className="flex justify-between text-sm"><span className="inline-flex items-center gap-1.5"><AtividadeIcon tipo={t.tipo} size={14} className="muted" />{TIPOS_ATIVIDADE[t.tipo]?.label ?? t.tipo}</span><span className="tabular-nums muted">{fmtMin(t.feito)} / {fmtMin(t.min)} · {Math.round((t.min / minTipoTotal) * 100)}%</span></div>
                <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }}>
                  <div className="h-full" style={{ width: `${(t.min / minTipoTotal) * 100}%`, background: `color-mix(in srgb, ${COR_TIPO[t.tipo] ?? "var(--accent)"} 35%, transparent)` }}>
                    <div className="h-full" style={{ width: `${t.min ? (t.feito / t.min) * 100 : 0}%`, background: COR_TIPO[t.tipo] ?? "var(--accent)" }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Section>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <details className="card">
          <summary className="cursor-pointer text-sm font-semibold">＋ Adicionar atividade ao cronograma</summary>
          <form action={adicionarAtividade} className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <input type="hidden" name="cronogramaId" value={c.id} />
            <label className="col-span-2"><span className="label">Título</span><input name="titulo" className="input" required maxLength={160} placeholder="Ex.: Revisar prisões cautelares" /></label>
            <label><span className="label">Tipo</span><select name="tipo" className="select">{Object.entries(TIPOS_ATIVIDADE).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            <label><span className="label">Disciplina</span><select name="disciplinaId" className="select"><option value="">—</option>{todasDisc.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></label>
            <label><span className="label">Dia</span><input type="date" name="data" className="input" defaultValue={diaKey()} required /></label>
            <label><span className="label">Duração (min)</span><input type="number" name="minutos" min={5} max={480} defaultValue={30} className="input" /></label>
            <label><span className="label">Meta (questões, cartões…)</span><input type="number" name="meta" min={0} defaultValue={0} className="input" /></label>
            <div className="flex items-end"><button className="btn btn-primary w-full">Adicionar</button></div>
          </form>
        </details>
        <details className="card">
          <summary className="cursor-pointer text-sm font-semibold"><Pencil size={14} className="mr-1.5 inline" />Editar projeto</summary>
          <form action={editarCronograma} className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <input type="hidden" name="id" value={c.id} />
            <label className="col-span-2"><span className="label">Nome</span><input name="nome" className="input" defaultValue={c.nome} required maxLength={120} /></label>
            <label><span className="label">Data da prova</span><input type="date" name="dataProva" className="input" defaultValue={c.dataProva ? diaKey(c.dataProva) : ""} /></label>
            <label><span className="label">Horas por dia</span><input type="number" step="0.5" min={0.5} max={16} name="horasDia" className="input" defaultValue={c.horasDia} /></label>
            <div className="col-span-2"><button className="btn w-full">Salvar alterações</button></div>
          </form>
        </details>
      </div>

      <Section title="Agenda">
        <Tabs active={visao} items={[
          { key: "semana", label: "Semana", href: "?visao=semana" },
          { key: "mes", label: "Mês", href: "?visao=mes" },
          { key: "pendencias", label: `Pendências${atrasadas ? ` (${atrasadas})` : ""}`, href: "?visao=pendencias" },
        ]} />

        {visao === "semana" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">{fmtData(ini, { day: "2-digit", month: "2-digit" })} a {fmtData(addDias(fim, -1), { day: "2-digit", month: "2-digit" })}</div>
              <div className="flex gap-1"><Link className="btn btn-sm" href={base({ semana: String(off - 1) })}>← Anterior</Link><Link className="btn btn-sm" href={base({ semana: "0" })}>Esta semana</Link><Link className="btn btn-sm" href={base({ semana: String(off + 1) })}>Próxima →</Link></div>
            </div>
            <div className="space-y-3">
              {dias.map((d) => {
                const ats = semana.filter((a) => diaKey(a.data) === diaKey(d));
                const ehHoje = diaKey(d) === diaKey();
                const vivas = ats.filter((a) => a.status !== "REPROGRAMADA");
                const minDia = vivas.reduce((s, a) => s + a.minutos, 0);
                const feitoDia = vivas.filter((a) => a.status === "CONCLUIDA").reduce((s, a) => s + a.minutos, 0);
                return (
                  <div key={diaKey(d)} className="card-flat overflow-visible" style={ehHoje ? { borderColor: "var(--accent)" } : undefined}>
                    <div className="flex items-center justify-between gap-3 border-b px-4 py-2 text-sm" style={{ borderColor: "var(--border)" }}>
                      <span className="inline-block font-semibold first-letter:uppercase">{fmtDiaSemana(d)} {ehHoje && <span className="badge badge-blue">Hoje</span>}</span>
                      <span className="flex items-center gap-3 muted">{vivas.length ? <><span>{fmtMin(feitoDia)} / {fmtMin(minDia)}</span><span className="w-24"><Progress value={feitoDia} max={minDia || 1} /></span></> : "Sem estudo previsto"}</span>
                    </div>
                    {ats.length > 0 && <ul className="divide-y" style={{ borderColor: "var(--border)" }}>{ats.map((a) => <AtividadeLinha key={a.id} a={a} hoje={hoje} movidaPara={reprogramadasPara.get(a.id)} mostrarDisciplina />)}</ul>}
                  </div>
                );
              })}
            </div>
          </>
        )}

        {visao === "mes" && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold first-letter:uppercase">{new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", month: "long", year: "numeric" }).format(grade.primeiro)}</div>
              <div className="flex gap-1"><Link className="btn btn-sm" href={base({ mes: String(mesOff - 1) })}>← Anterior</Link><Link className="btn btn-sm" href={base({ mes: "0" })}>Este mês</Link><Link className="btn btn-sm" href={base({ mes: String(mesOff + 1) })}>Próximo →</Link></div>
            </div>
            <div className="card-flat p-2">
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase muted">{[1, 2, 3, 4, 5, 6, 0].map((i) => <div key={i}>{ABREV_SEMANA[i]}</div>)}</div>
              <div className="mt-1 grid grid-cols-7 gap-1">
                {grade.dias.map((g) => {
                  const ats = mesAts.filter((a) => diaKey(a.data) === g.key);
                  const feitas = ats.filter((a) => a.status === "CONCLUIDA").length;
                  const venc = ats.some((a) => PENDENTES.includes(a.status) && g.data < hoje);
                  const sel = g.key === diaKey(diaSel);
                  const tiposDia = [...new Set(ats.map((a) => a.tipo))].slice(0, 5);
                  return (
                    <Link key={g.key} href={base({ mes: String(mesOff), dia: g.key })} className="block min-h-16 rounded-md border p-1.5 text-xs hover:opacity-90" style={{ borderColor: sel ? "var(--accent)" : "var(--border)", background: g.doMes ? "var(--surface)" : "var(--surface-2)", opacity: g.doMes ? 1 : 0.55, outline: g.key === diaKey() ? "2px solid var(--accent)" : undefined, outlineOffset: -2 }}>
                      <div className="flex items-center justify-between"><span className="font-semibold tabular-nums">{Number(g.key.slice(8))}</span>{venc && <span title="Pendências vencidas" style={{ color: "var(--bad)" }}>●</span>}</div>
                      {ats.length > 0 && <div className="mt-1 text-[11px] muted tabular-nums">{feitas}/{ats.length}</div>}
                      <div className="mt-1 flex gap-0.5">{tiposDia.map((t) => <span key={t} className="h-1.5 w-1.5 rounded-full" style={{ background: COR_TIPO[t] }} />)}</div>
                    </Link>
                  );
                })}
              </div>
            </div>
            <div className="card-flat overflow-visible">
              <div className="border-b px-4 py-2 text-sm font-semibold first-letter:uppercase" style={{ borderColor: "var(--border)" }}>{fmtDiaSemana(diaSel)}</div>
              {(() => {
                const ats = mesAts.filter((a) => diaKey(a.data) === diaKey(diaSel));
                return ats.length ? <ul className="divide-y" style={{ borderColor: "var(--border)" }}>{ats.map((a) => <AtividadeLinha key={a.id} a={a} hoje={hoje} mostrarDisciplina />)}</ul> : <div className="px-4 py-3 text-sm muted">Sem atividades neste dia.</div>;
              })()}
            </div>
          </>
        )}

        {visao === "pendencias" && (
          <div className="card-flat overflow-visible">
            {pend.length === 0 ? <div className="px-4 py-6 text-center text-sm muted">Tudo em dia: nenhuma pendência vencida ou prevista para os próximos 14 dias.</div> : (
              <>
                <div className="border-b px-4 py-2 text-xs muted" style={{ borderColor: "var(--border)" }}>{pend.length} atividade(s) pendente(s): vencidas e previstas até {fmtData(addDias(hoje, 14), { day: "2-digit", month: "2-digit" })}.</div>
                <ul className="divide-y" style={{ borderColor: "var(--border)" }}>{pend.map((a) => <AtividadeLinha key={a.id} a={a} hoje={hoje} mostrarDisciplina />)}</ul>
              </>
            )}
          </div>
        )}
      </Section>
    </div>
  );
}
