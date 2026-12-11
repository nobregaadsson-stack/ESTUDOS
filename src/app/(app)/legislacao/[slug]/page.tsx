import Link from "next/link";
import { Check, Gavel, StickyNote, TriangleAlert } from "lucide-react";
import { LegendaDestaques } from "@/components/legenda-destaques";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma, json } from "@/lib/db";
import { incidencia } from "@/lib/stats";
import { calcularDestaques, destaquesPadrao, type Range } from "@/lib/destaques";
import { findLoose, normalize } from "@/lib/text";
import { classificarIncidencia } from "@/lib/constants";
import { fmtData } from "@/lib/dates";
import { LinhaDispositivo } from "@/components/lei";
import { AcoesArtigo, LeituraTracker, MarcaTexto, BotaoImprimir } from "@/components/leitor";
import { PageHeader, Empty } from "@/components/ui";
import { ControleDestaques, HistoricoCobranca } from "@/components/leitura-decodificada";
import { PainelArtigo, type PontoAtencao } from "@/components/painel-artigo";
import type { Alteracao } from "@/lib/types";
import { rotuloVersaoTexto } from "@/lib/diplomas";
import { rotuloLei } from "@/lib/rotulo-lei";

const MODOS = [["cores", "Lei decodificada"], ["original", "Lei original"], ["comentada", "Lei comentada"], ["negrito", "Destaques em negrito"], ["anotacoes", "Com anotações"], ["impressao", "Impressão"]];
const ROTULO_PONTO: Record<string, string> = { "hl-red": "Exceção", "hl-blue": "Termo-chave", "hl-green": "Requisito", "hl-gold": "Número/prazo" };

export default async function Page({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ modo?: string; q?: string; de?: string; ate?: string }> }) {
  const { slug } = await params;
  const sp = await searchParams;
  const modo = sp.modo ?? "cores";
  const user = await requireUser();
  const d = await prisma.diploma.findUnique({ where: { slug }, include: { versoes: { orderBy: { numero: "desc" }, take: 3 } } });
  if (!d) notFound();
  const disps = await prisma.dispositivo.findMany({ where: { diplomaId: d.id }, orderBy: { ordem: "asc" } });
  const versao = rotuloVersaoTexto(d.versaoTexto);
  const fonteNome = d.fonteUrl ? (d.fonteUrl.includes("planalto.gov.br") ? "Portal da Legislação (Planalto)" : d.fonteUrl.includes("normas.leg.br") ? "normas.leg.br (LexML)" : "fonte oficial") : null;
  const avisos = (
    <>
      {d.revogada && <div className="rounded-lg px-4 py-3 text-sm badge-red"><TriangleAlert size={14} className="mr-1 inline" />Norma registrada como <strong>revogada</strong> pela fonte. O texto é mantido para consulta histórica e não deve ser estudado como direito vigente.</div>}
      {d.origem && versao.aviso && <div className="rounded-lg px-4 py-3 text-sm badge-amber"><TriangleAlert size={14} className="mr-1 inline" />{versao.aviso}</div>}
    </>
  );
  if (!disps.length) return <div className="space-y-6"><PageHeader title={rotuloLei(d)} subtitle={d.ementa ?? undefined} crumbs={[{ href: "/legislacao", label: "Legislação" }]} />{avisos}<Empty title="Texto ainda não importado">{d.fonteUrl ? <>Consulte o texto na <a className="link" href={d.fonteUrl} target="_blank" rel="noreferrer">{fonteNome}</a>. </> : null}O administrador pode importar o texto oficial pelo painel.</Empty></div>;

  const [questoes, inc, notas, marcas, favs, lidos] = await Promise.all([
    prisma.questao.findMany({ where: { status: "PUBLICADA", fundamento: { diplomaId: d.id } }, select: { fundamentoId: true, fundamentoTrecho: true, alteracoesJson: true } }),
    incidencia({ diplomaId: d.id, incluirIneditas: true }),
    prisma.anotacao.findMany({ where: { userId: user.id, dispositivo: { diplomaId: d.id } }, orderBy: { createdAt: "asc" } }),
    prisma.destaqueUsuario.findMany({ where: { userId: user.id, dispositivo: { diplomaId: d.id } } }),
    prisma.favorito.findMany({ where: { userId: user.id, tipo: "DISPOSITIVO" }, select: { refId: true } }),
    prisma.leituraProgresso.findMany({ where: { userId: user.id, dispositivo: { diplomaId: d.id } }, select: { dispositivoId: true, ultimaEm: true } }),
  ]);
  const ranges = calcularDestaques(disps, questoes.map((q) => ({ fundamentoId: q.fundamentoId, fundamentoTrecho: q.fundamentoTrecho, alteracoes: json<Alteracao[]>(q.alteracoesJson, []) })));
  const add = (id: string, r: Range) => ranges.set(id, [...(ranges.get(id) ?? []), r]);
  for (const m of marcas) { const disp = disps.find((x) => x.id === m.dispositivoId); const p = disp && findLoose(disp.texto, m.trecho); if (p) add(m.dispositivoId, { ini: p[0], fim: p[1], cls: "hl-user", fonte: "busca", titulo: "Seu marca-texto" }); }
  // Parte Especial do Código Penal: destaques por palavra-chave, Raio-X do artigo e modo comentado.
  const inicioEspecial = slug === "cp" ? (disps.find((x) => x.tipo === "PARTE" && /ESPECIAL/i.test(x.rotulo))?.ordem ?? null) : null;
  const ehEspecial = (x: { ordem: number }) => inicioEspecial !== null && x.ordem > inicioEspecial;
  if (inicioEspecial !== null && modo !== "original") for (const x of disps) if (ehEspecial(x) && !x.revogado) for (const r of destaquesPadrao(x.texto)) add(x.id, r);
  const artigoDeDisp = (f: { id: string; tipo: string; artigoId: string | null } | null) => (f ? (f.tipo === "ARTIGO" ? f.id : f.artigoId) : null);
  const [respostasCP, jurisCP, cardsCP, comentadas] = inicioEspecial === null ? [[], [], [], []] as const : await Promise.all([
    prisma.resposta.findMany({ where: { userId: user.id, questao: { diplomaId: d.id } }, select: { correta: true, questao: { select: { fundamento: { select: { id: true, tipo: true, artigoId: true } } } } } }),
    prisma.jurisprudenciaDispositivo.findMany({ where: { dispositivo: { diplomaId: d.id } }, select: { dispositivo: { select: { id: true, tipo: true, artigoId: true } }, jurisprudencia: { select: { id: true, titulo: true } } } }),
    prisma.flashcard.findMany({ where: { dispositivo: { diplomaId: d.id }, OR: [{ ownerId: null, status: "PUBLICADA" }, { ownerId: user.id }] }, select: { dispositivo: { select: { id: true, tipo: true, artigoId: true } } } }),
    modo === "comentada" ? prisma.questao.findMany({ where: { status: "PUBLICADA", fundamento: { diplomaId: d.id } }, orderBy: [{ origem: "asc" }, { ano: "desc" }], select: { id: true, origem: true, ano: true, tipo: true, enunciado: true, assertiva: true, gabaritoCE: true, comentario: true, pegadinha: true, banca: { select: { sigla: true } }, alternativas: { select: { letra: true, correta: true } }, fundamento: { select: { id: true, tipo: true, artigoId: true } } } }) : Promise.resolve([]),
  ]);
  const respPorArt = new Map<string, { n: number; ok: number }>();
  for (const r of respostasCP) { const a = artigoDeDisp(r.questao.fundamento); if (!a) continue; const c = respPorArt.get(a) ?? { n: 0, ok: 0 }; c.n++; if (r.correta) c.ok++; respPorArt.set(a, c); }
  const jurPorArt = new Map<string, { id: string; titulo: string }[]>();
  for (const j of jurisCP) { const a = artigoDeDisp(j.dispositivo); if (!a) continue; const l = jurPorArt.get(a) ?? []; if (!l.some((x) => x.id === j.jurisprudencia.id)) l.push(j.jurisprudencia); jurPorArt.set(a, l); }
  const cardsPorArt = new Map<string, number>();
  for (const c of cardsCP) { const a = artigoDeDisp(c.dispositivo); if (a) cardsPorArt.set(a, (cardsPorArt.get(a) ?? 0) + 1); }
  const comentPorArt = new Map<string, typeof comentadas>();
  for (const q of comentadas) { const a = artigoDeDisp(q.fundamento); if (a) comentPorArt.set(a, [...(comentPorArt.get(a) ?? []), q]); }
  const pontosDe = (partes: typeof disps): PontoAtencao[] => {
    const vistos = new Set<string>(), out: (PontoAtencao & { pr: number })[] = [];
    const ordem = ["hl-red", "hl-blue", "hl-green", "hl-gold"];
    for (const p of partes) for (const r of ranges.get(p.id) ?? []) {
      if (!ordem.includes(r.cls) || r.fonte === "busca") continue;
      const t = p.texto.slice(r.ini, r.fim).trim();
      if (t.length < 3) continue;
      const k = r.cls + normalize(t);
      if (vistos.has(k)) continue; vistos.add(k);
      out.push({ cls: r.cls, texto: `${ROTULO_PONTO[r.cls]}: “${t.length > 70 ? t.slice(0, 70) + "…" : t}”`, auto: r.fonte === "padrao", pr: ordem.indexOf(r.cls) * 2 + (r.fonte === "padrao" ? 1 : 0) });
    }
    return out.sort((a, b) => a.pr - b.pr).slice(0, 7).map(({ pr: _pr, ...o }) => o);
  };
  const termo = sp.q?.trim();
  let achados = 0;
  if (termo) for (const x of disps) { let from = 0; const nt = normalize(x.texto); const nq = normalize(termo); let i; while (nq && (i = nt.indexOf(nq, from)) >= 0) { add(x.id, { ini: i, fim: i + nq.length, cls: "hl-red", fonte: "busca", titulo: "Resultado da busca" }); from = i + nq.length; achados++; } }

  const artigos = disps.filter((x) => x.tipo === "ARTIGO");
  const partesDe = new Map<string, typeof disps>();
  disps.forEach((x) => { if (x.artigoId) partesDe.set(x.artigoId, [...(partesDe.get(x.artigoId) ?? []), x]); });
  const maxInc = Math.max(0, ...[...inc.porArtigo.values()].map((v) => v.total));
  const favSet = new Set(favs.map((f) => f.refId));
  const lidoMap = new Map(lidos.map((l) => [l.dispositivoId, l.ultimaEm]));
  const alterado = disps.filter((x) => x.alteradoEm && (!lidoMap.size || [...lidoMap.values()].some((u) => x.alteradoEm! > u)));
  const de = Number(sp.de) || 0, ate = Number(sp.ate) || 0;
  const rotuloDe = new Map(disps.map((x) => [x.id, x.rotulo]));

  return (
    <div id="leitura-raiz" className={`space-y-4 ${modo === "negrito" ? "mode-bold" : ""}`}>
      <PageHeader title={rotuloLei(d)} subtitle={<>{d.nome}{d.ementa && d.ementa !== d.nome ? <> — {d.ementa}</> : null} · Texto obtido em {fmtData(d.textoAtualizadoEm)} · Fonte: {d.fonteUrl ? <a href={d.fonteUrl} target="_blank" rel="noreferrer" className="link">{fonteNome}</a> : "—"}{d.origem ? <> · via acervo <a href="https://github.com/ctresb/leis" target="_blank" rel="noreferrer" className="link">ctresb/leis</a></> : null} · <span className={`badge ${versao.cls}`}>{versao.label}</span>{d.cobertura ? <> · Cobertura: {d.cobertura}</> : null}</>}
        crumbs={[{ href: "/legislacao", label: "Legislação Decodificada" }, { href: `/legislacao/${slug}`, label: rotuloLei(d) }]}
        actions={<div className="no-print flex gap-2"><Link href={`/vade-mecum/${slug}`} className="btn">Questões</Link><Link href={`/raio-x?lei=${slug}`} className="btn">Raio-X</Link></div>} />
      <div className="no-print space-y-2">{avisos}</div>
      {alterado.length > 0 && <div className="no-print rounded-lg px-4 py-3 text-sm badge-amber"><TriangleAlert size={14} className="mr-1 inline" />Esta legislação sofreu alterações registradas na plataforma ({alterado.length} dispositivo(s)) desde a última versão que você estudou. Os dispositivos alterados estão sinalizados.</div>}
      {(modo === "cores" || modo === "negrito" || modo === "comentada") && <LegendaDestaques questoes={questoes.length} automatico={inicioEspecial !== null} className="no-print" />}
      {(modo === "cores" || modo === "negrito" || modo === "comentada") && <ControleDestaques alvoId="leitura-raiz" />}
      {de > 0 && <div className="no-print rounded-lg px-4 py-2 text-sm badge-blue">Meta do cronograma: leitura dos arts. {de} a {ate}. A leitura é registrada automaticamente após alguns segundos em cada artigo.</div>}

      <div className="grid gap-6 lg:grid-cols-[230px_1fr]">
        <aside className="no-print lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto">
          <form className="mb-3 flex gap-1" action={`/legislacao/${slug}`}><input type="hidden" name="modo" value={modo} /><input name="q" defaultValue={termo} className="input" placeholder="Buscar no texto…" /></form>
          {termo && <p className="mb-2 text-xs muted">{achados} ocorrência(s) de “{termo}”. <Link href={`?modo=${modo}`} className="link">limpar</Link></p>}
          <div className="mb-3 flex flex-wrap gap-1">{MODOS.map(([k, l]) => <Link key={k} href={`?modo=${k}${termo ? `&q=${encodeURIComponent(termo)}` : ""}`} className={`tab !px-2 !py-1 text-xs ${modo === k ? "tab-active" : ""}`}>{l}</Link>)}</div>
          <nav className="card-flat p-2 text-sm">
            <div className="label px-2 pt-1">Índice</div>
            {inicioEspecial !== null ? menuHierarquico() : artigos.map((a) => itemMenu(a))}
          </nav>
        </aside>

        <div className="space-y-4">
          {modo === "impressao" && <div className="no-print flex justify-end"><BotaoImprimir /></div>}
          {renderEstrutura()}
        </div>
      </div>
      <LeituraTracker lidos={[...lidoMap.keys()]} />
      <MarcaTexto slug={slug} />
      <HistoricoCobranca slug={slug} />
    </div>
  );

  function Comentarios({ qs, juris }: { qs: typeof comentadas; juris: { id: string; titulo: string }[] }) {
    if (!qs.length && !juris.length) return <p className="no-print mt-3 rounded-lg p-3 font-sans text-xs muted" style={{ background: "var(--surface-2)" }}>Lei comentada: ainda não há questões comentadas nem jurisprudência vinculadas a este artigo.</p>;
    return (
      <div className="no-print mt-3 space-y-2 rounded-lg p-3 font-sans text-sm" style={{ background: "var(--surface-2)" }}>
        <div className="text-xs font-semibold muted">Comentários, pegadinhas e questões</div>
        {qs.slice(0, 5).map((q) => (
          <div key={q.id} className="space-y-1 border-t pt-2 first:border-t-0 first:pt-0" style={{ borderColor: "var(--border)" }}>
            <div className="flex flex-wrap gap-1.5 text-xs"><span className="badge">{q.origem === "CONCURSO" ? "Concurso" : q.origem === "IA" ? "Inédita (IA)" : "Inédita"}</span>{q.banca && <span className="badge">{q.banca.sigla}</span>}{q.ano && <span className="badge">{q.ano}</span>}<span className="badge">Gabarito: {q.tipo === "CE" ? (q.gabaritoCE === "C" ? "Certo" : "Errado") : q.alternativas.find((a) => a.correta)?.letra ?? "—"}</span></div>
            <p>{(q.assertiva ?? q.enunciado).slice(0, 360)}{(q.assertiva ?? q.enunciado).length > 360 ? "…" : ""}</p>
            {q.pegadinha && <p className="text-xs"><strong>Pegadinha:</strong> {q.pegadinha}</p>}
            {q.comentario && <p className="text-xs muted">{q.comentario.slice(0, 420)}{q.comentario.length > 420 ? "…" : ""}</p>}
          </div>
        ))}
        {qs.length > 5 && <p className="text-xs faint">+{qs.length - 5} questão(ões) em “Resolver questões”.</p>}
        {juris.slice(0, 3).map((j) => <p key={j.id} className="text-xs"><Gavel size={12} className="mr-1 inline muted" /><Link href={`/jurisprudencia/${j.id}`} className="link">{j.titulo}</Link></p>)}
      </div>
    );
  }

  function itemMenu(a: (typeof disps)[number]) {
    const n = inc.porArtigo.get(a.id)?.total ?? 0;
    const fora = de && (a.numeroArtigo! < de || a.numeroArtigo! > ate);
    return <a key={a.id} href={`#${a.id}`} className={`flex items-center justify-between rounded px-2 py-1 hover:bg-[var(--surface-2)] ${fora ? "opacity-50" : ""}`}><span className="inline-flex items-center gap-1">{lidoMap.has(a.id) && <Check size={12} style={{ color: "var(--good)" }} />}{a.rotulo}</span>{n > 0 && <span className="badge">{n}</span>}</a>;
  }

  // Menu lateral por Parte › Título › Capítulo (Código Penal): títulos da Parte Especial abertos, os demais recolhidos.
  function menuHierarquico() {
    type Grupo = { chave: string; titulo: string; especial: boolean; itens: React.ReactNode[] };
    const grupos: Grupo[] = [];
    let atual: Grupo | null = null;
    for (const x of disps) {
      if (x.tipo === "PARTE") { grupos.push({ chave: x.id, titulo: x.rotulo, especial: ehEspecial(x) || /ESPECIAL/i.test(x.rotulo), itens: [] }); atual = null; continue; }
      if (x.tipo === "TITULO") { atual = { chave: x.id, titulo: `${x.rotulo} — ${x.rubrica ?? ""}`, especial: ehEspecial(x), itens: [] }; grupos.push(atual); continue; }
      if (x.tipo === "CAPITULO" && atual) { atual.itens.push(<div key={x.id} className="px-2 pt-1.5 text-[11px] font-semibold uppercase tracking-wide faint">{x.rotulo}{x.rubrica ? ` · ${x.rubrica}` : ""}</div>); continue; }
      if (x.tipo === "ARTIGO" && atual) atual.itens.push(itemMenu(x));
    }
    return grupos.map((g) => g.itens.length === 0
      ? <div key={g.chave} className="mt-2 px-2 text-xs font-bold uppercase tracking-wide">{g.titulo}</div>
      : <details key={g.chave} open={g.especial} className="mt-1"><summary className="cursor-pointer rounded px-2 py-1 text-xs font-semibold hover:bg-[var(--surface-2)]">{g.titulo}</summary><div className="ml-1">{g.itens}</div></details>);
  }

  function renderEstrutura() {
    // percorre na ordem, intercalando cabeçalhos estruturais e artigos
    return disps.filter((x) => x.tipo === "ARTIGO" || !x.artigoId && x.tipo !== "ARTIGO").map((x) => {
      if (x.tipo !== "ARTIGO") return <h2 key={x.id} className="pt-4 text-center text-sm font-semibold uppercase tracking-wide muted">{x.rotulo}{x.rubrica ? <><br />{x.rubrica}</> : null}</h2>;
      const partes = [x, ...(partesDe.get(x.id) ?? [])];
      const i = inc.porArtigo.get(x.id);
      const cl = classificarIncidencia(i?.total ?? 0, maxInc);
      const notasArt = notas.filter((n) => partes.some((p) => p.id === n.dispositivoId));
      return (
        <section key={x.id} data-artigo={x.id} className="card law law-art" id={x.id}>
          {x.rubrica && <div className="law-rubrica !mt-0">{x.rubrica}</div>}
          <div className="no-print mb-2 flex flex-wrap items-center gap-1.5 font-sans text-xs">
            <span className={`badge ${cl.cls}`}>{cl.label}</span>
            {i && <><span className="badge">{i.total} questão(ões)</span>{Object.entries(i.porBanca).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([b, n]) => <span key={b} className="badge">{b}: {Math.round((n / i.total) * 100)}%</span>)}{i.concursos.size > 0 && <span className="badge">{i.concursos.size} concurso(s) · último: {[...i.concursos.values()].sort((a, b) => (b.ano ?? 0) - (a.ano ?? 0))[0].nome}</span>}</>}
            {partes.some((p) => p.alteradoEm) && <span className="badge badge-amber">Alterado em {fmtData(partes.find((p) => p.alteradoEm)!.alteradoEm)}</span>}
            {i && <Link href={`/vade-mecum/${slug}/${x.id}`} className="link ml-auto">Resolver questões →</Link>}
          </div>
          {(() => {
            const texto = partes.map((p) => <LinhaDispositivo key={p.id} n={p} ranges={ranges.get(p.id)} modo={modo} />);
            if (!ehEspecial(x) || modo === "original" || modo === "impressao") return texto;
            const rs = respPorArt.get(x.id);
            const top = i ? Object.entries(i.porBanca).sort((a, b) => b[1] - a[1])[0] : null;
            return (
              <div className="grid gap-4 xl:grid-cols-[1fr_15rem]">
                <div>{texto}</div>
                <PainelArtigo slug={slug} artigoId={x.id} rotulo={x.rotulo} disciplinaId={d!.disciplinaId} incidencia={cl} total={i?.total ?? 0} bancaTop={top ? { sigla: top[0], n: top[1] } : null}
                  aproveitamento={rs ? rs.ok / rs.n : null} tentativas={rs?.n ?? 0} ultimaLeitura={lidoMap.get(x.id) ?? null} pontos={pontosDe(partes)} jurisprudencias={jurPorArt.get(x.id) ?? []} flashcards={cardsPorArt.get(x.id) ?? 0} />
              </div>
            );
          })()}
          {modo === "comentada" && ehEspecial(x) && <Comentarios qs={comentPorArt.get(x.id) ?? []} juris={jurPorArt.get(x.id) ?? []} />}
          {modo === "anotacoes" && notasArt.map((n) => <p key={n.id} className="mt-2 rounded-lg p-2 font-sans text-sm" style={{ background: "var(--hl-user)" }}><StickyNote size={13} className="mr-1 inline" /><strong>{rotuloDe.get(n.dispositivoId)}:</strong> {n.texto}</p>)}
          {modo !== "impressao" && <div className="mt-3 border-t pt-2" style={{ borderColor: "var(--border)" }}>
            <AcoesArtigo artigoId={x.id} slug={slug} favorito={favSet.has(x.id)} lido={lidoMap.has(x.id)} temDestaque={marcas.some((m) => partes.some((p) => p.id === m.dispositivoId))}
              notas={notasArt.map((n) => ({ id: n.id, texto: n.texto, dispositivoId: n.dispositivoId, rotulo: rotuloDe.get(n.dispositivoId) ?? "" }))}
              dispositivos={partes.map((p) => ({ id: p.id, rotulo: p.tipo === "ARTIGO" ? "caput" : p.rotulo }))} />
          </div>}
        </section>
      );
    });
  }
}

