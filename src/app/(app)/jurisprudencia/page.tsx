import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader, Empty } from "@/components/ui";
import { fmtData, addDias } from "@/lib/dates";
import { normalize } from "@/lib/text";

export const metadata = { title: "Decorando a Jurisprudência" };
const TIPOS: Record<string, string> = { SUMULA_VINCULANTE: "Súmula Vinculante", SUMULA: "Súmula", JULGADO: "Julgado" };
const SIT: Record<string, string> = { VIGENTE: "badge-green", SUPERADA: "badge-red", CANCELADA: "badge-red", ALTERADA: "badge-amber", DISTINGUIDA: "badge-amber" };

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const revisados = new Set((await prisma.estudoLog.findMany({ where: { userId: u.id, tipo: "JURISPRUDENCIA" }, select: { refId: true } })).map((r) => r.refId));
  const where: Prisma.JurisprudenciaWhereInput = {};
  if (sp.tribunal) where.tribunal = sp.tribunal;
  if (sp.tipo) where.tipo = sp.tipo;
  if (sp.disciplina) where.disciplinaId = sp.disciplina;
  if (sp.q) where.busca = { contains: normalize(sp.q) };
  if (sp.filtro === "recente") where.dataJulgamento = { gte: addDias(new Date(), -730) };
  if (sp.filtro === "consolidada") where.tipo = { in: ["SUMULA", "SUMULA_VINCULANTE"] };
  if (sp.filtro === "rg") where.repercussaoGeral = true;
  if (sp.filtro === "repetitivo") where.repetitivo = true;
  if (sp.filtro === "cobrados") where.questoes = { some: {} };
  if (sp.filtro === "nao-revisados") where.id = { notIn: [...revisados].filter(Boolean) as string[] };
  const [itens, discs] = await Promise.all([
    prisma.jurisprudencia.findMany({ where, include: { disciplina: true, _count: { select: { questoes: true } }, dispositivos: { include: { dispositivo: { select: { rotulo: true, chave: true, diploma: { select: { apelido: true } } } } } } }, orderBy: [{ tribunal: "asc" }, { tipo: "desc" }, { dataJulgamento: "desc" }] }),
    prisma.disciplina.findMany({ where: { jurisprudencias: { some: {} } }, orderBy: { ordem: "asc" } }),
  ]);
  const f = (k: string, v: string) => `?${new URLSearchParams({ ...(sp as Record<string, string>), [k]: v })}`;
  return (
    <div className="space-y-6">
      <PageHeader title="Decorando a Jurisprudência" subtitle="Súmulas e julgados do STF e do STJ, com data de referência, situação e dispositivos relacionados." />
      <div className="flex flex-wrap gap-1">{[["", "Todos"], ["recente", "Recentes"], ["consolidada", "Consolidada (súmulas)"], ["rg", "Repercussão geral"], ["repetitivo", "Repetitivos"], ["cobrados", "Já cobrados"], ["nao-revisados", "Não revisados"]].map(([k, l]) => <Link key={k} href={f("filtro", k)} className={`tab ${(sp.filtro ?? "") === k ? "tab-active" : ""}`}>{l}</Link>)}</div>
      <form className="card grid grid-cols-2 gap-3 md:grid-cols-5" method="get">
        {sp.filtro && <input type="hidden" name="filtro" value={sp.filtro} />}
        <div><label className="label">Tribunal</label><select name="tribunal" defaultValue={sp.tribunal ?? ""} className="select"><option value="">Todos</option><option>STF</option><option>STJ</option></select></div>
        <div><label className="label">Tipo</label><select name="tipo" defaultValue={sp.tipo ?? ""} className="select"><option value="">Todos</option>{Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
        <div><label className="label">Disciplina</label><select name="disciplina" defaultValue={sp.disciplina ?? ""} className="select"><option value="">Todas</option>{discs.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></div>
        <div><label className="label">Assunto / texto</label><input name="q" defaultValue={sp.q} className="input" /></div>
        <div className="flex items-end"><button className="btn btn-primary w-full">Filtrar</button></div>
      </form>
      {itens.length === 0 ? <Empty title="Nada encontrado" /> : (
        <div className="grid gap-3 md:grid-cols-2">
          {itens.map((j) => (
            <Link key={j.id} href={`/jurisprudencia/${j.id}`} className="card block space-y-2 hover:border-[var(--accent)]">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="badge badge-blue">{j.tribunal}</span><span className="badge">{TIPOS[j.tipo]} {j.tipo !== "JULGADO" ? j.numero : ""}</span>
                {j.repercussaoGeral && <span className="badge badge-purple">RG {j.temaNumero ? `Tema ${j.temaNumero}` : ""}</span>}
                <span className={`badge ${SIT[j.situacao]}`}>{j.situacao.toLowerCase()}</span>
                {j._count.questoes > 0 && <span className="badge badge-amber">cobrado em {j._count.questoes} questão(ões)</span>}
                {revisados.has(j.id) && <span className="badge badge-green">revisado</span>}
              </div>
              <div className="font-medium">{j.titulo}</div>
              {j.situacao !== "VIGENTE" && <p className="rounded px-2 py-1 text-xs badge-red"><TriangleAlert size={12} className="mr-1 inline" />Entendimento {j.situacao.toLowerCase()} — não representa a posição atual do tribunal.{j.situacaoNota ? ` ${j.situacaoNota}` : ""}</p>}
              <p className="text-sm muted">{j.resumo}</p>
              <div className="text-xs faint">{j.disciplina.nome} · {j.tipo === "JULGADO" ? `j. ${fmtData(j.dataJulgamento)}` : `aprovação ${fmtData(j.dataJulgamento)}`} · referência {fmtData(j.dataReferencia)}{j.dispositivos.length ? ` · ${j.dispositivos.map((d) => `${d.dispositivo.diploma.apelido} ${d.dispositivo.rotulo}`).join(", ")}` : ""}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
