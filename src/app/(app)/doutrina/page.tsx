import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma, json } from "@/lib/db";
import { PageHeader, Empty } from "@/components/ui";
import { findLoose, normalize } from "@/lib/text";
import { ORIGEM_QUESTAO } from "@/lib/constants";

export const metadata = { title: "Doutrina das Bancas" };

function Destacado({ texto, destaques }: { texto: string; destaques: string[] }) {
  const ranges = destaques.map((d) => findLoose(texto, d)).filter(Boolean).sort((a, b) => a![0] - b![0]) as [number, number][];
  const out: React.ReactNode[] = []; let pos = 0;
  ranges.forEach(([i, f], k) => { if (i < pos) return; out.push(texto.slice(pos, i)); out.push(<mark key={k} className="hl-gold">{texto.slice(i, f)}</mark>); pos = f; });
  out.push(texto.slice(pos));
  return <>{out}</>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ disciplina?: string; banca?: string; q?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const where: Prisma.DoutrinaWhereInput = {};
  if (sp.disciplina) where.disciplinaId = sp.disciplina;
  if (sp.banca) where.bancaId = sp.banca;
  if (sp.q) where.busca = { contains: normalize(sp.q) };
  const [itens, discs, bancas] = await Promise.all([
    prisma.doutrina.findMany({ where, include: { disciplina: true, banca: true, concurso: true }, orderBy: [{ disciplinaId: "asc" }, { assunto: "asc" }] }),
    prisma.disciplina.findMany({ where: { doutrinas: { some: {} } } }), prisma.banca.findMany({ orderBy: { sigla: "asc" } }),
  ]);
  const grupos = new Map<string, typeof itens>();
  itens.forEach((d) => grupos.set(d.disciplina.nome, [...(grupos.get(d.disciplina.nome) ?? []), d]));
  return (
    <div className="space-y-6">
      <PageHeader title="Doutrina das Bancas" subtitle="Conceitos doutrinários organizados por disciplina e assunto, com expressões-chave destacadas para memorização." />
      <form className="card grid grid-cols-2 gap-3 md:grid-cols-4" method="get">
        <div><label className="label">Disciplina</label><select name="disciplina" defaultValue={sp.disciplina ?? ""} className="select"><option value="">Todas</option>{discs.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></div>
        <div><label className="label">Banca</label><select name="banca" defaultValue={sp.banca ?? ""} className="select"><option value="">Todas</option>{bancas.map((b) => <option key={b.id} value={b.id}>{b.sigla}</option>)}</select></div>
        <div><label className="label">Assunto</label><input name="q" defaultValue={sp.q} className="input" /></div>
        <div className="flex items-end"><button className="btn btn-primary w-full">Filtrar</button></div>
      </form>
      {itens.length === 0 ? <Empty title="Nenhum registro" /> : [...grupos].map(([disc, ds]) => (
        <section key={disc} className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide muted">{disc}</h2>
          {ds.map((d) => (
            <article key={d.id} className="card space-y-2">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold">{d.assunto}</h3><span className={`badge ${ORIGEM_QUESTAO[d.origem]?.cls ?? ""}`}>{d.origem === "CONCURSO" ? "Cobrado em prova" : "Conteúdo da plataforma"}</span>{d.banca && <span className="badge">{d.banca.sigla}</span>}{d.ano && <span className="badge">{d.ano}</span>}{d.concurso && <span className="badge">{d.concurso.orgao} — {d.concurso.cargo}</span>}</div>
              <p className="law"><Destacado texto={d.conceito} destaques={json<string[]>(d.destaques, [])} /></p>
              {d.assertiva && <div className="rounded-lg p-3 text-sm" style={{ background: "var(--surface-2)" }}><strong>Assertiva:</strong> {d.assertiva}{d.gabarito && <> — <strong>{d.gabarito === "C" ? "CERTO" : "ERRADO"}</strong></>}{d.entendimentoBanca && <p className="mt-1">Entendimento da banca: {d.entendimentoBanca}</p>}</div>}
              {d.comentario && <p className="text-sm muted">{d.comentario}</p>}
              <p className="text-xs faint">Referência: {d.referencia ?? "não identificada — redação própria da plataforma"}</p>
            </article>
          ))}
        </section>
      ))}
    </div>
  );
}
