// Importa flashcards da plataforma (baralhos globais) a partir de arquivos em scripts/dados/flashcards/.
// Cada cartão é ligado ao artigo da lei (dispositivoId) quando indicado, e leva a referência em "fundamento".
// Pula cartões cuja "frente" já existe. Confere números (anos, dias, horas, meses) do verso com o texto do artigo.
// Uso: node scripts/importar-flashcards.mjs <arquivo.mjs> [...] [--aplicar]
import { PrismaClient } from "@prisma/client";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const APLICAR = process.argv.includes("--aplicar");
const arquivos = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const ROTULO = {
  cp: "Código Penal", cpp: "Código de Processo Penal", cf: "CF/1988", lep: "LEP (Lei 7.210/1984)", "lei-drogas": "Lei 11.343/2006",
  "abuso-autoridade": "Lei 13.869/2019", "lei-8072": "Lei 8.072/1990", orcrim: "Lei 12.850/2013", lavagem: "Lei 9.613/1998", "lei-9455-1997": "Lei 9.455/1997",
  "lei-7716-1989": "Lei 7.716/1989", "estatuto-desarmamento": "Lei 10.826/2003", "maria-da-penha": "Lei 11.340/2006", interceptacao: "Lei 9.296/1996",
  "lei-9099-1995": "Lei 9.099/1995", "lei-9807-1999": "Lei 9.807/1999", "lei-12830-2013": "Lei 12.830/2013", "lei-7960": "Lei 7.960/1989", licitacoes: "Lei 14.133/2021",
  improbidade: "Lei 8.429/1992", "processo-administrativo": "Lei 9.784/1999", "lei-8112-1990": "Lei 8.112/1990", "lei-8069-1990": "ECA (Lei 8.069/1990)",
  "lei-10741-2003": "Estatuto da Pessoa Idosa (Lei 10.741/2003)", "lei-9503-1997": "CTB (Lei 9.503/1997)", "lei-13709-2018": "LGPD (Lei 13.709/2018)",
  "lei-12965-2014": "Marco Civil da Internet (Lei 12.965/2014)", "lei-13146-2015": "Estatuto da Pessoa com Deficiência (Lei 13.146/2015)", "lei-12288-2010": "Estatuto da Igualdade Racial (Lei 12.288/2010)",
  cdc: "CDC (Lei 8.078/1990)", "del-3688-1941": "Lei das Contravenções Penais (DL 3.688/1941)", "lei-12016-2009": "Lei 12.016/2009", "lei-9873-1999": "Lei 9.873/1999",
  "lei-4717-1965": "Lei 4.717/1965", "lei-2889-1956": "Lei 2.889/1956", lai: "LAI (Lei 12.527/2011)",
};
const disc = new Map((await prisma.disciplina.findMany({ select: { id: true, slug: true } })).map((d) => [d.slug, d.id]));
const dips = new Map((await prisma.diploma.findMany({ select: { id: true, slug: true } })).map((d) => [d.slug, d.id]));
const existentes = new Set((await prisma.flashcard.findMany({ select: { frente: true } })).map((f) => norm(f.frente.trim())));
const decks = new Map((await prisma.deck.findMany({ where: { ownerId: null } })).map((d) => [d.nome, d.id]));
const U = ["zero","um","dois","tres","quatro","cinco","seis","sete","oito","nove","dez","onze","doze","treze","quatorze","quinze","dezesseis","dezessete","dezoito","dezenove"];
const D = { 20: "vinte", 30: "trinta", 40: "quarenta", 50: "cinquenta", 60: "sessenta", 70: "setenta", 80: "oitenta", 90: "noventa", 100: "cem" };
const porExtenso = (n) => { n = Number(n); if (n < 20) return [U[n], n === 1 ? "uma" : n === 2 ? "duas" : null].filter(Boolean); if (D[n]) return [D[n]]; if (n < 100) return [`${D[Math.floor(n / 10) * 10]} e ${U[n % 10]}`]; return []; };
const cacheTexto = new Map();
async function artigo(slug, art) {
  const k = `${slug}|${art}`; if (cacheTexto.has(k)) return cacheTexto.get(k);
  const did = dips.get(slug); if (!did) { cacheTexto.set(k, null); return null; }
  const a = await prisma.dispositivo.findFirst({ where: { diplomaId: did, chave: `art${art}`, tipo: "ARTIGO" }, select: { id: true, texto: true } });
  let r = null;
  if (a) { const filhos = await prisma.dispositivo.findMany({ where: { artigoId: a.id }, select: { texto: true }, orderBy: { ordem: "asc" } }); r = { id: a.id, texto: norm([a.texto, ...filhos.map((f) => f.texto)].join(" ")) }; }
  cacheTexto.set(k, r); return r;
}
const stats = { total: 0, novos: 0, duplicados: 0, semArtigo: [], semLei: [], confere: [], decksNovos: new Set() };
const aCriar = [];
for (const f of arquivos) {
  const rows = (await import(pathToFileURL(resolve(f)).href)).default;
  for (const [baralho, dslug, tipo, lei, art, frente, verso, fundOv] of rows) {
    stats.total++;
    if (existentes.has(norm(frente.trim()))) { stats.duplicados++; continue; }
    existentes.add(norm(frente.trim()));
    if (!disc.has(dslug)) throw new Error("disciplina inexistente: " + dslug);
    let dispositivoId = null;
    if (lei) {
      if (!dips.has(lei)) stats.semLei.push(`${lei}: ${frente.slice(0, 50)}`);
      else if (art != null) {
        const a = await artigo(lei, art);
        if (!a) stats.semArtigo.push(`${lei} art.${art}: ${frente.slice(0, 50)}`);
        else {
          dispositivoId = a.id;
          // confere números com unidade (anos, dias, horas, meses) citados no verso com o texto do artigo
          const faltam = [];
          for (const m of verso.matchAll(/\b(\d{1,3}(?:\.\d{3})*)\s*(anos?|dias?|horas?|meses|mês|salários)/gi)) {
            const n = m[1].replace(/\./g, "");
            const txt = a.texto.replace(/\./g, "");
            const achou = new RegExp(`(?<![\\d.,])${n}(?![\\d.,])`).test(txt) || porExtenso(n).some((w) => new RegExp(`(?<![a-z])${w}(?![a-z])`).test(txt));
            if (!achou) faltam.push(m[0]);
          }
          // faixas "X a Y anos|meses|dias" do verso: precisam aparecer juntas no texto do artigo (dígitos ou por extenso)
          for (const m of verso.matchAll(/\b(\d{1,3})\s*(?:anos?|meses|dias?|horas?)?\s+a\s+(\d{1,3})\s*(anos?|meses|dias?|horas?)/gi)) {
            const [, x, y] = m; const txt = a.texto.replace(/\./g, "");
            const f = (n) => `(?:${[String(n), ...porExtenso(n)].join("|")})`;
            if (!new RegExp(`(?<![\\d.,a-z])${f(x)}\\s*(?:\\([^)]*\\))?\\s*(?:anos?|meses|mes|dias?|horas?)?\\s*a\\s*${f(y)}(?![\\d.,a-z])`).test(txt)) faltam.push(`FAIXA ${m[0]}`);
          }
          if (faltam.length) stats.confere.push(`${lei} art.${art} [${[...new Set(faltam)].join(" | ")}] ← ${frente.slice(0, 55)}`);
        }
      }
    }
    const fundamento = fundOv ?? (lei && art != null ? `${ROTULO[lei] ?? lei}, art. ${String(art).replace(/^(\d+)([A-Z])$/, "$1-$2")}` : lei ? ROTULO[lei] ?? lei : "Doutrina majoritária");
    if (!decks.has(baralho)) stats.decksNovos.add(baralho);
    aCriar.push({ baralho, disciplinaId: disc.get(dslug), tipo, dispositivoId, frente: frente.trim(), verso: verso.trim(), fundamento });
    stats.novos++;
  }
}
console.log({ total: stats.total, novos: stats.novos, duplicados: stats.duplicados, decksNovos: [...stats.decksNovos] });
console.log("Sem lei no acervo:", stats.semLei.length, stats.semLei.slice(0, 20));
console.log("Sem artigo localizado:", stats.semArtigo.length, stats.semArtigo.slice(0, 40));
console.log("Números do verso que NÃO aparecem no texto do artigo (conferir):", stats.confere.length);
stats.confere.forEach((x) => console.log("  -", x));
if (APLICAR) {
  for (const nome of stats.decksNovos) decks.set(nome, (await prisma.deck.create({ data: { nome, descricao: "Baralho da plataforma. Conteúdo original, com referência legal em cada cartão." } })).id);
  for (const c of aCriar) {
    await prisma.flashcard.create({ data: { deckId: decks.get(c.baralho), frente: c.frente, verso: c.verso, fundamento: c.fundamento, tipo: c.tipo, dispositivoId: c.dispositivoId, disciplinaId: c.disciplinaId, ownerId: null, origem: "INEDITA", status: "PENDENTE_REVISAO", busca: norm(`${c.frente} ${c.verso}`) } });
  }
  console.log("Importados:", aCriar.length);
}
await prisma.$disconnect();
