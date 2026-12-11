import Link from "next/link";
import { Star } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma, json } from "@/lib/db";
import { rotuloCompleto } from "@/lib/legis-parser";
import { fmtData, fmtMin } from "@/lib/dates";
import { DESEMPENHO } from "@/lib/constants";
import { PageHeader, Section, Stat, pct } from "@/components/ui";
import { LinhaSerie } from "@/components/charts";
import { SimuladoRunner, type QSim } from "@/components/simulado-runner";
import { rotuloLei } from "@/lib/rotulo-lei";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser();
  const s = await prisma.simulado.findFirst({ where: { id, userId: u.id } });
  if (!s) notFound();
  const ids = json<string[]>(s.questaoIds, []);
  const raw = await prisma.questao.findMany({
    where: { id: { in: ids } },
    include: { alternativas: { orderBy: { letra: "asc" } }, disciplina: true, fundamento: { include: { diploma: { select: { slug: true, apelido: true, nome: true } } } }, temas: { include: { tema: true } } },
  });
  const porId = new Map(raw.map((q) => [q.id, q]));
  const qs = ids.map((x) => porId.get(x)).filter((q): q is NonNullable<typeof q> => !!q);
  const ref = (q: (typeof qs)[number]) => (q.fundamento ? `${rotuloCompleto(q.fundamento.chave)} — ${rotuloLei(q.fundamento.diploma)}` : null);

  if (s.status === "EM_ANDAMENTO") {
    const view: QSim[] = qs.map((q) => ({ id: q.id, tipo: q.tipo, enunciado: q.enunciado, assertiva: q.assertiva, alternativas: q.alternativas.map((a) => ({ letra: a.letra, texto: a.texto })), disciplina: q.disciplina.nome, ref: null, origem: q.origem }));
    return (
      <div>
        <PageHeader title={s.titulo} crumbs={[{ href: "/simulados", label: "Simulados" }]} subtitle="Navegue livremente, altere respostas e marque questões. O gabarito aparece ao finalizar." />
        <SimuladoRunner id={s.id} titulo={s.titulo} questoes={view} respostasIni={json(s.respostasJson, {})} marcadasIni={json(s.marcadasJson, [])} duracaoMin={s.duracaoMin} tempoIni={s.tempoUsadoSeg} />
      </div>
    );
  }

  // ── Resultado ──
  const resp = json<Record<string, string>>(s.respostasJson, {});
  const marcadas = new Set(json<string[]>(s.marcadasJson, []));
  const gab = (q: (typeof qs)[number]) => (q.tipo === "CE" ? q.gabaritoCE ?? "" : q.alternativas.find((a) => a.correta)?.letra ?? "");
  const linhas = qs.map((q) => ({ q, r: resp[q.id] ?? null, g: gab(q), ok: resp[q.id] === gab(q) }));
  const acertos = linhas.filter((l) => l.ok).length, branco = linhas.filter((l) => !l.r).length;
  const agrupa = (key: (l: (typeof linhas)[number]) => string[]) => {
    const m = new Map<string, { n: number; c: number }>();
    linhas.forEach((l) => key(l).forEach((k) => { const a = m.get(k) ?? { n: 0, c: 0 }; a.n++; if (l.ok) a.c++; m.set(k, a); }));
    return [...m].map(([k, v]) => ({ k, ...v, acc: v.c / v.n })).sort((a, b) => a.acc - b.acc);
  };
  const porDisc = agrupa((l) => [l.q.disciplina.nome]);
  const porTema = agrupa((l) => (l.q.temas.length ? l.q.temas.map((t) => t.tema.nome) : ["Sem assunto cadastrado"]));
  const anteriores = await prisma.simulado.findMany({ where: { userId: u.id, status: "FINALIZADO" }, orderBy: { fim: "asc" }, select: { id: true, titulo: true, nota: true, fim: true }, take: 30 });
  const idx = anteriores.findIndex((a) => a.id === s.id);
  const anterior = idx > 0 ? anteriores[idx - 1] : null;
  const delta = anterior?.nota !== null && anterior?.nota !== undefined && s.nota !== null ? s.nota - anterior.nota : null;

  return (
    <div className="space-y-8">
      <PageHeader title={`Resultado: ${s.titulo}`} crumbs={[{ href: "/simulados", label: "Simulados" }]} subtitle={`Finalizado em ${fmtData(s.fim, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}`}
        actions={<Link href="/simulados/novo" className="btn btn-primary">Novo simulado</Link>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Aproveitamento" value={pct(s.nota)} tone={s.nota !== null ? (s.nota >= 0.75 ? "good" : s.nota >= 0.55 ? "warn" : "bad") : undefined} hint={delta !== null ? `${delta >= 0 ? "▲" : "▼"} ${Math.abs(Math.round(delta * 100))} p.p. em relação ao anterior` : "Primeiro simulado finalizado"} />
        <Stat label="Acertos" value={`${acertos}/${qs.length}`} hint={`${qs.length - acertos - branco} erros · ${branco} em branco`} />
        <Stat label="Tempo usado" value={fmtMin(s.tempoUsadoSeg / 60)} hint={s.duracaoMin ? `Limite: ${fmtMin(s.duracaoMin)}` : "Sem limite"} />
        <Stat label="Tempo médio por questão" value={`${Math.round(s.tempoUsadoSeg / Math.max(1, qs.length - branco))} s`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Por disciplina"><Tabela itens={porDisc} /></Section>
        <Section title="Por assunto"><Tabela itens={porTema} /></Section>
      </div>
      {anteriores.length > 1 && (
        <Section title="Evolução nos simulados">
          <div className="card"><LinhaSerie data={anteriores.map((a, k) => ({ x: `${k + 1}º ${fmtData(a.fim, { day: "2-digit", month: "2-digit" })}`, Aproveitamento: Math.round((a.nota ?? 0) * 100) }))} x="x" y="Aproveitamento" sufixo="%" dominio={[0, 100]} /></div>
        </Section>
      )}
      <Section title="Correção questão a questão">
        <div className="space-y-3">
          {linhas.map((l, k) => (
            <details key={l.q.id} className="card" open={!l.ok}>
              <summary className="flex cursor-pointer flex-wrap items-center gap-2 text-sm">
                <span className="font-semibold">{k + 1}.</span>
                <span className={`badge ${l.ok ? "badge-green" : l.r ? "badge-red" : "badge-gray"}`}>{l.ok ? "Acertou" : l.r ? "Errou" : "Em branco"}</span>
                {marcadas.has(l.q.id) && <span className="badge badge-amber"><Star size={11} fill="currentColor" />Marcada</span>}
                {l.q.origem === "IA" && <span className="badge badge-purple">GERADA POR IA</span>}
                <span className="muted">{l.q.disciplina.nome}{ref(l.q) ? ` · ${ref(l.q)}` : ""}</span>
              </summary>
              <div className="mt-3 space-y-2 text-sm">
                <p className="whitespace-pre-line">{l.q.enunciado}</p>
                {l.q.assertiva && <p className="rounded-lg p-3 font-serif" style={{ background: "var(--surface-2)" }}>{l.q.assertiva}</p>}
                {l.q.tipo === "ME" && <ul className="space-y-1">{l.q.alternativas.map((a) => <li key={a.letra} style={{ color: a.correta ? "var(--good)" : a.letra === l.r ? "var(--bad)" : undefined }}><b>{a.letra})</b> {a.texto}</li>)}</ul>}
                <p>Sua resposta: <b>{l.r ? (l.q.tipo === "CE" ? (l.r === "C" ? "Certo" : "Errado") : l.r) : "—"}</b> · Gabarito: <b>{l.q.tipo === "CE" ? (l.g === "C" ? "Certo" : "Errado") : l.g}</b></p>
                {l.q.comentario && <p className="muted">{l.q.comentario}</p>}
                {l.q.fundamento && <Link className="link" href={`/legislacao/${l.q.fundamento.diploma.slug}#${l.q.fundamento.artigoId ?? l.q.fundamento.id}`}>Ler o fundamento na lei →</Link>}
              </div>
            </details>
          ))}
        </div>
      </Section>
    </div>
  );
}

function Tabela({ itens }: { itens: { k: string; n: number; c: number; acc: number }[] }) {
  return (
    <div className="card-flat overflow-x-auto">
      <table className="table">
        <thead><tr><th>Item</th><th className="text-right">Acertos</th><th className="text-right">%</th><th>Situação</th></tr></thead>
        <tbody>{itens.map((i) => { const d = DESEMPENHO(i.acc, i.n); return (
          <tr key={i.k}><td>{i.k}</td><td className="text-right tabular-nums">{i.c}/{i.n}</td><td className="text-right tabular-nums">{pct(i.acc)}</td><td><span className={`badge ${d.cls}`}>{d.label}</span></td></tr>
        ); })}</tbody>
      </table>
    </div>
  );
}
