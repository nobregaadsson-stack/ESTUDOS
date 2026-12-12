import "server-only";
import { prisma } from "./db";
import { idsPorTexto } from "./indice-busca";
import { expandirTermos, normalize } from "./text";
import { rotuloCompleto } from "./legis-parser";

export type ResultadoBusca = { tipo: string; id: string; titulo: string; trecho: string; href: string; score: number; extra?: string };
export const CATEGORIAS_BUSCA: Record<string, string> = {
  lei: "Legislação", questao: "Questões", juris: "Jurisprudência", doutrina: "Doutrina", flashcard: "Flashcards", tabela: "Prazos e números",
};

const STOP = new Set(["de", "da", "do", "das", "dos", "e", "a", "o", "as", "os", "em", "no", "na", "nos", "nas", "por", "para", "com", "um", "uma", "que", "se", "ao", "aos", "qual", "quais", "como", "sobre", "art", "artigo"]);

// Termos: a frase inteira + sinônimos + palavras relevantes isoladas.
export function termosDe(q: string) {
  const frase = expandirTermos(q);
  const palavras = normalize(q).split(/[^a-z0-9º-]+/).filter((w) => w.length >= 3 && !STOP.has(w));
  return { frase, palavras: [...new Set(palavras)] };
}

function pontuar(texto: string, t: ReturnType<typeof termosDe>) {
  let s = 0;
  for (const f of t.frase) if (texto.includes(f)) s += 10;
  for (const p of t.palavras) if (texto.includes(p)) s += 2;
  return s;
}

function trechoEm(texto: string, t: ReturnType<typeof termosDe>, n = 220) {
  const norm = normalize(texto);
  const alvo = [...t.frase, ...t.palavras].map((x) => norm.indexOf(x)).filter((i) => i >= 0).sort((a, b) => a - b)[0] ?? 0;
  const ini = Math.max(0, alvo - 60);
  return (ini > 0 ? "…" : "") + texto.slice(ini, ini + n) + (ini + n < texto.length ? "…" : "");
}

export async function buscarGlobal(q: string, opts: { categoria?: string; userId?: string; limite?: number } = {}): Promise<ResultadoBusca[]> {
  const t = termosDe(q);
  if (!t.frase.length && !t.palavras.length) return [];
  const chaves = [...t.frase, ...t.palavras];
  const OR = chaves.map((k) => ({ busca: { contains: k } }));
  const cat = opts.categoria;
  const lim = 80;
  const out: ResultadoBusca[] = [];

  // número de artigo ("art. 121", "121-a")
  const numArt = q.match(/art(?:igo)?\.?\s*(\d+)/i)?.[1];

  if (!cat || cat === "lei") {
    const incluir = { diploma: { select: { slug: true, apelido: true, nome: true, destaque: true, revogada: true } } } as const;
    // Com o índice de texto completo (acervo grande), busca por relevância; sem ele, varredura simples.
    const ids = await idsPorTexto(prisma, chaves, lim * 3);
    const ds = ids === null
      ? await prisma.dispositivo.findMany({ where: { revogado: false, OR: [...OR, ...(numArt ? [{ tipo: "ARTIGO", numeroArtigo: Number(numArt) }] : [])] }, take: lim * 2, include: incluir })
      : [
          ...(ids.length ? await prisma.dispositivo.findMany({ where: { id: { in: ids } }, include: incluir }) : []),
          // "art. 157": artigos com esse número nos diplomas principais
          ...(numArt ? await prisma.dispositivo.findMany({ where: { tipo: "ARTIGO", numeroArtigo: Number(numArt), revogado: false, diploma: { destaque: true } }, take: 20, include: incluir }) : []),
        ].filter((d, i, arr) => arr.findIndex((x) => x.id === d.id) === i);
    for (const d of ds) {
      const score = pontuar(d.busca, t) + (numArt && d.numeroArtigo === Number(numArt) && d.tipo === "ARTIGO" ? 25 : 0) + (d.tipo === "ARTIGO" ? 1 : 0)
        + (d.diploma.destaque ? 6 : 0) - (d.diploma.revogada ? 6 : 0);
      if (score <= 0) continue;
      out.push({ tipo: "lei", id: d.id, titulo: `${d.tipo === "ARTIGO" ? d.rotulo : rotuloCompleto(d.chave)} — ${d.diploma.apelido ?? d.diploma.nome}${d.rubrica ? ` (${d.rubrica})` : ""}${d.diploma.revogada ? " [norma revogada]" : ""}`, trecho: trechoEm(d.texto, t), href: `/legislacao/${d.diploma.slug}#${d.artigoId ?? d.id}`, score, extra: d.texto });
    }
  }
  if (!cat || cat === "questao") {
    const qs = await prisma.questao.findMany({ where: { status: "PUBLICADA", OR }, take: lim, include: { diploma: { select: { slug: true } }, fundamento: { select: { id: true, artigoId: true } } } });
    for (const x of qs) {
      const score = pontuar(x.busca, t);
      if (score > 0) out.push({ tipo: "questao", id: x.id, titulo: `Questão ${x.origem === "IA" ? "(gerada por IA)" : x.origem === "INEDITA" ? "inédita" : "de concurso"}${x.ano ? ` · ${x.ano}` : ""}`, trecho: trechoEm(x.assertiva ?? x.enunciado, t), href: x.diploma && x.fundamento ? `/vade-mecum/${x.diploma.slug}/${x.fundamento.artigoId ?? x.fundamento.id}` : `/questoes?q=${encodeURIComponent(q)}`, score });
    }
  }
  if (!cat || cat === "juris") {
    const js = await prisma.jurisprudencia.findMany({ where: { OR }, take: lim });
    for (const j of js) {
      const score = pontuar(j.busca, t);
      if (score > 0) out.push({ tipo: "juris", id: j.id, titulo: `${j.tribunal} — ${j.titulo}${j.situacao !== "VIGENTE" ? ` [${j.situacao}]` : ""}`, trecho: trechoEm(j.entendimento, t), href: `/jurisprudencia/${j.id}`, score, extra: `${j.entendimento} (situação: ${j.situacao}${j.situacaoNota ? ` — ${j.situacaoNota}` : ""})` });
    }
  }
  if (!cat || cat === "doutrina") {
    const ds = await prisma.doutrina.findMany({ where: { OR }, take: lim });
    for (const d of ds) { const score = pontuar(d.busca, t); if (score > 0) out.push({ tipo: "doutrina", id: d.id, titulo: d.assunto, trecho: trechoEm(d.conceito, t), href: `/doutrina#${d.id}`, score, extra: d.conceito }); }
  }
  if (!cat || cat === "flashcard") {
    const fs = await prisma.flashcard.findMany({ where: { OR, AND: [{ OR: [{ ownerId: null, status: "PUBLICADA" }, ...(opts.userId ? [{ ownerId: opts.userId }] : [])] }] }, take: lim });
    for (const f of fs) { const score = pontuar(f.busca, t); if (score > 0) out.push({ tipo: "flashcard", id: f.id, titulo: f.frente.slice(0, 120), trecho: f.verso.slice(0, 200), href: "/flashcards", score }); }
  }
  if (!cat || cat === "tabela") {
    const ts = await prisma.tabelaItem.findMany({ where: { OR }, take: lim });
    for (const x of ts) { const score = pontuar(x.busca, t); if (score > 0) out.push({ tipo: "tabela", id: x.id, titulo: x.assunto, trecho: `${x.valor} — ${x.referencia}`, href: `/tabelas?q=${encodeURIComponent(x.assunto)}`, score, extra: `${x.assunto}: ${x.valor} (${x.referencia})` }); }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, opts.limite ?? 120);
}
