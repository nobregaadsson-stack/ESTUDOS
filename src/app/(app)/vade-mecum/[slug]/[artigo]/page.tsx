import Link from "next/link";
import { Gavel, Hash, Layers } from "lucide-react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { buscarQuestoes } from "@/lib/questoes";
import { incidencia } from "@/lib/stats";
import { LinhaDispositivo } from "@/components/lei";
import { QuestaoCard } from "@/components/questao";
import { PageHeader, Stat, Empty, pct } from "@/components/ui";
import { classificarIncidencia } from "@/lib/constants";
import { rotuloCompleto } from "@/lib/legis-parser";
import { rotuloLei } from "@/lib/rotulo-lei";

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string; artigo: string }>; searchParams: Promise<{ d?: string; modo?: string }> }) {
  const { slug, artigo } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const art = await prisma.dispositivo.findFirst({ where: { id: artigo, diploma: { slug } }, include: { diploma: true } });
  if (!art) notFound();
  const partes = await prisma.dispositivo.findMany({ where: { OR: [{ id: art.id }, { artigoId: art.id }] }, orderBy: { ordem: "asc" } });
  const alvo = sp.d ?? art.id;
  const [{ itens, total }, inc, incDiploma, rel] = await Promise.all([
    buscarQuestoes(user.id, { artigo: alvo, modo: sp.modo, limite: "100" }),
    prisma.questao.groupBy({ by: ["fundamentoId"], where: { status: "PUBLICADA", fundamentoId: { in: partes.map((p) => p.id) } }, _count: true }),
    incidencia({ diplomaId: art.diplomaId, incluirIneditas: true }),
    Promise.all([
      prisma.jurisprudencia.findMany({ where: { dispositivos: { some: { dispositivoId: { in: partes.map((p) => p.id) } } } }, select: { id: true, titulo: true, tribunal: true, numero: true, tipo: true } }),
      prisma.flashcard.count({ where: { dispositivoId: { in: partes.map((p) => p.id) }, OR: [{ ownerId: null, status: "PUBLICADA" }, { ownerId: { not: null } }] } }),
      prisma.tabelaItem.findMany({ where: { dispositivoId: { in: partes.map((p) => p.id) } }, select: { id: true, assunto: true, valor: true } }),
    ]),
  ]);
  const [juris, nCards, tabelas] = rel;
  const porDisp = new Map(inc.map((g) => [g.fundamentoId!, g._count]));
  const maxInc = Math.max(0, ...[...incDiploma.porArtigo.values()].map((v) => v.total));
  const classe = classificarIncidencia(incDiploma.porArtigo.get(art.id)?.total ?? 0, maxInc);
  const resp = itens.reduce((s, q) => s + q.historico.total, 0), acert = itens.reduce((s, q) => s + q.historico.acertos, 0);
  const alvoNode = partes.find((p) => p.id === alvo);

  return (
    <div className="space-y-6">
      <PageHeader title={`${art.rotulo}${art.rubrica ? ` — ${art.rubrica}` : ""}`} subtitle={art.diploma.nome}
        crumbs={[{ href: "/vade-mecum", label: "Vade Mecum" }, { href: `/vade-mecum/${slug}`, label: rotuloLei(art.diploma) }, { href: "#", label: art.rotulo }]}
        actions={<><Link className="btn" href={`/legislacao/${slug}#${art.id}`}>Ler no contexto</Link></>} />
      <div className="grid gap-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <div className="card law">
            {partes.map((p) => (
              <LinhaDispositivo key={p.id} n={p} extra={(porDisp.get(p.id) ?? 0) > 0 ? <Link href={`?d=${p.id}`} className={`badge ml-2 align-middle font-sans ${alvo === p.id ? "badge-blue" : ""}`} title="Filtrar questões deste dispositivo">{porDisp.get(p.id)} q.</Link> : null} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="muted">Questões de:</span><span className="badge badge-blue">{rotuloCompleto(alvoNode?.chave ?? art.chave)}</span>
            {alvo !== art.id && <Link href="?" className="link text-xs">ver todas do artigo</Link>}
            <span className="ml-auto flex gap-1">{[["", "Sequencial"], ["aleatorio", "Aleatório"], ["erros", "Erros"], ["revisao", "Revisão"]].map(([m, l]) => <Link key={m} href={`?${new URLSearchParams({ ...(sp.d ? { d: sp.d } : {}), ...(m ? { modo: m } : {}) })}`} className={`tab ${(sp.modo ?? "") === m ? "tab-active" : ""}`}>{l}</Link>)}</span>
          </div>
          {itens.length === 0 ? <Empty title="Sem questões para este dispositivo">Nenhuma questão cadastrada (ou nenhuma no modo escolhido).</Empty> : itens.map((q, i) => <QuestaoCard key={q.id} q={q} modo="POR_ARTIGO" indice={i} total={total} />)}
        </div>
        <aside className="space-y-4 lg:col-span-2">
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Questões" value={total} />
            <Stat label="Seu aproveitamento" value={pct(resp ? acert / resp : null)} hint={`${resp} resposta(s)`} />
          </div>
          <div className="card space-y-2 text-sm">
            <div className="font-semibold">Incidência na base</div>
            <span className={`badge ${classe.cls}`}>{classe.label}</span>
            {Object.entries(incDiploma.porArtigo.get(art.id)?.porBanca ?? {}).map(([b, n]) => <div key={b} className="flex justify-between"><span>{b}</span><span className="tabular-nums">{n}</span></div>)}
            <p className="text-xs faint">Calculado sobre {incDiploma.totalQuestoes} questão(ões) cadastradas deste diploma. A ausência de questões na base não significa ausência de cobrança em provas reais.</p>
          </div>
          <div className="card space-y-3 text-sm">
            <div className="font-semibold">Conteúdos relacionados</div>
            <div><div className="label">Jurisprudência</div>{juris.length ? juris.map((j) => <Link key={j.id} href={`/jurisprudencia/${j.id}`} className="link flex items-center gap-1.5"><Gavel size={13} />{j.tribunal} {j.tipo === "SUMULA_VINCULANTE" ? "SV" : ""} {j.numero} — {j.titulo}</Link>) : <span className="faint">—</span>}</div>
            <div><div className="label">Prazos e números</div>{tabelas.length ? tabelas.map((t) => <div key={t.id} className="flex items-baseline gap-1.5"><Hash size={12} className="muted" />{t.assunto}: <strong>{t.valor}</strong></div>) : <span className="faint">—</span>}</div>
            <div><div className="label">Flashcards</div>{nCards ? <Link href={`/flashcards/revisar?artigo=${art.id}`} className="link inline-flex items-center gap-1.5"><Layers size={14} />Revisar {nCards} cartão(ões)</Link> : <span className="faint">—</span>}</div>
          </div>
        </aside>
      </div>
    </div>
  );
}
