// Vincula questões à legislação por duas fontes explícitas (nada é inventado):
//  A) questões INEDITAS: o campo "fonte" traz "Base: <lei>, art. N ..." escrito na elaboração da questão
//     -> cria QuestaoDispositivo (artigos), define diplomaId (se uma só lei) e fundamentoId (se um só artigo);
//  B) demais questões: quando o ASSUNTO (tema) nomeia uma lei existente no acervo -> define apenas diplomaId (nível da lei).
// Uso: node scripts/vincular-questoes-fonte.mjs [--aplicar]
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const APLICAR = process.argv.includes("--aplicar");
const dips = await prisma.diploma.findMany({ where: { dispositivos: { some: {} } }, select: { id: true, slug: true, numero: true } });
const porSlug = new Map(dips.map((d) => [d.slug, d]));
const norm = (n) => n.replace(/\./g, "").replace(/^(DL|LC|Lei)\s*/i, "").trim();
const porNumero = new Map();
for (const d of dips) if (d.numero) { const k = norm(d.numero); porNumero.set(k, [...(porNumero.get(k) ?? []), d]); }
function porNum(num, ano, pref) {
  const c = porNumero.get(`${num.replace(/\./g, "")}/${ano}`) ?? [];
  const del = c.find((d) => d.slug.startsWith("del-")), ou = c.find((d) => !d.slug.startsWith("del-"));
  return (pref === "DL" ? del : ou) ?? null;
}
function leiDoSegmento(s) {
  s = s.trim();
  if (/^CF\b/i.test(s)) return porSlug.get("cf");
  if (/^CPP\b/i.test(s)) return porSlug.get("cpp");
  if (/^CP\b/i.test(s)) return porSlug.get("cp");
  if (/^CTN\b/i.test(s)) return porSlug.get("ctn");
  if (/^C[óo]digo Civil/i.test(s)) return porSlug.get("cc");
  const m = s.match(/^(Lei Complementar|Lei|DL|LC)\s*(?:n[ºo°.]*\s*)?([\d.]+)\s*\/\s*(\d{4})/i);
  if (!m) return null;
  return porNum(m[2], m[3], /^DL/i.test(m[1]) ? "DL" : "LEI");
}
function artigosDoSegmento(s) {
  const i = s.search(/\bart/i); if (i < 0) return [];
  const resto = s.slice(i).replace(/^arts?\.?\s*/i, "");
  const out = []; const re = /(§\s*)?(?<![\d.\/])(\d{1,4})\s*[ºo°]?(?:-([A-Z]))?(?![\d\/])/g; let m;
  while ((m = re.exec(resto))) { if (m[1]) continue; out.push([Number(m[2]), m[3] ?? ""]); }
  return out;
}
const cacheArt = new Map();
async function achaArt(d, n, l) {
  const k = `${d.id}|${n}${l}`; if (cacheArt.has(k)) return cacheArt.get(k);
  const r = await prisma.dispositivo.findFirst({ where: { diplomaId: d.id, chave: `art${n}${l}`, tipo: "ARTIGO", revogado: false }, select: { id: true } });
  cacheArt.set(k, r?.id ?? null); return r?.id ?? null;
}

// A) inéditas
const ined = await prisma.questao.findMany({ where: { origem: "INEDITA", fonte: { contains: "Base:" } }, select: { id: true, fonte: true, diplomaId: true, fundamentoId: true, dispositivos: { select: { dispositivoId: true } } } });
let aA = { questoes: 0, vinculos: 0, diploma: 0, fundamento: 0, semArtigo: 0 };
const vinc = [], upd = [];
for (const q of ined) {
  const base = q.fonte.split("Base:")[1]?.trim().replace(/\.$/, "") ?? "";
  const leis = new Set(), ids = new Set();
  for (const seg of base.split(";")) {
    const d = leiDoSegmento(seg); if (!d) continue;
    leis.add(d.id);
    for (const [n, l] of artigosDoSegmento(seg)) { const id = await achaArt(d, n, l); if (id) ids.add(id); }
  }
  if (!leis.size) continue;
  aA.questoes++;
  const ja = new Set(q.dispositivos.map((x) => x.dispositivoId));
  for (const id of ids) if (!ja.has(id)) { vinc.push({ questaoId: q.id, dispositivoId: id }); aA.vinculos++; }
  if (!ids.size) aA.semArtigo++;
  const data = {};
  if (leis.size === 1 && !q.diplomaId) { data.diplomaId = [...leis][0]; aA.diploma++; }
  if (ids.size === 1 && !q.fundamentoId) { data.fundamentoId = [...ids][0]; aA.fundamento++; }
  if (Object.keys(data).length) upd.push([q.id, data]);
}
console.log("A) inéditas:", aA);

// B) assunto -> lei
const TEMA_SLUG = [
  [/maria da penha/i, "maria-da-penha"], [/^lei de execu[çc][ãa]o penal/i, "lep"], [/lei de drogas/i, "lei-drogas"], [/lei 14\.133|licita[çc][õo]es? \(lei 14|contrata[çc][ãa]o direta \(lei 14/i, "licitacoes"],
  [/abuso de autoridade/i, "abuso-autoridade"], [/8\.429|improbidade administrativa/i, "improbidade"], [/lavagem/i, "lavagem"], [/organiza[çc][ãa]o criminosa/i, "orcrim"],
  [/desarmamento/i, "estatuto-desarmamento"], [/racismo \(lei 7\.716|crimes de racismo/i, "lei-7716-1989"], [/9\.784/i, "processo-administrativo"], [/8\.987/i, "lei-8987-1995"],
  [/^c[óo]digo de processo penal/i, "cpp"], [/^c[óo]digo penal/i, "cp"], [/^lei penal no (espa[çc]o|tempo)/i, "cp"], [/^lei processual penal no tempo/i, "cpp"],
  [/crimes hediondos/i, "lei-8072"], [/interceptação|intercepta[çc][ãa]o/i, "interceptacao"], [/pris[ãa]o temporária|pris[ãa]o tempor[áa]ria/i, "lei-7960"], [/crimes ambientais/i, "crimes-ambientais"],
  [/9\.099|juizados especiais criminais/i, "lei-9099-1995"], [/13\.431|depoimento especial/i, "lei-13431-2017"], [/12\.830/i, "lei-12830-2013"], [/13\.964|lei anticrime/i, "lei-13964-2019"],
  [/9\.807/i, "lei-9807-1999"], [/8\.137/i, "lei-8137-1990"], [/12\.846|lei anticorrup/i, "lei-12846-2013"], [/12\.527|acesso à informa|acesso a informa/i, "lai"], [/13\.303|lei das estatais/i, "lei-13303-2016"],
  [/estatuto da crian[çc]a|\bECA\b/i, "lei-8069-1990"], [/estatuto da pessoa idosa/i, "lei-10741-2003"], [/c[óo]digo de tr[âa]nsito|\bCTB\b/i, "lei-9503-1997"],
  [/marco civil/i, "lei-12965-2014"], [/\bLGPD\b|prote[çc][ãa]o de dados/i, "lei-13709-2018"], [/pessoa com defici[êe]ncia/i, "lei-13146-2015"], [/igualdade racial/i, "lei-12288-2010"],
  [/henry borel/i, "lei-14344-2022"], [/contraven[çc][õo]es penais/i, "del-3688-1941"], [/c[óo]digo florestal/i, "lei-12651-2012"], [/estatuto da cidade/i, "lei-10257-2001"],
  [/lei de arquivos|8\.159/i, "lei-8159-1991"], [/12\.318|aliena[çc][ãa]o parental/i, "lei-12318-2010"],
  [/responsabilidade fiscal/i, "lrf"], [/c[óo]digo de defesa do consumidor/i, "cdc"], [/^lei de tortura|crime de tortura|\(lei 9\.455/i, "lei-9455-1997"], [/8\.112/i, "lei-8112-1990"],
];
const comTema = await prisma.questao.findMany({ where: { diplomaId: null, status: "PUBLICADA", temas: { some: {} } }, select: { id: true, temas: { select: { tema: { select: { nome: true } } } } } });
const destino = new Map(); const porSlugCount = {};
for (const q of comTema) {
  const slugs = new Set();
  for (const t of q.temas) for (const [re, slug] of TEMA_SLUG) if (re.test(t.tema.nome) && porSlug.has(slug)) slugs.add(slug);
  if (slugs.size === 1) { const s = [...slugs][0]; destino.set(q.id, porSlug.get(s).id); porSlugCount[s] = (porSlugCount[s] ?? 0) + 1; }
}
console.log("B) por assunto:", destino.size, "questões", JSON.stringify(porSlugCount));

if (APLICAR) {
  for (let i = 0; i < vinc.length; i += 500) await prisma.questaoDispositivo.createMany({ data: vinc.slice(i, i + 500) });
  for (const [id, data] of upd) await prisma.questao.update({ where: { id }, data });
  for (const [id, did] of destino) await prisma.questao.update({ where: { id }, data: { diplomaId: did } });
  console.log("aplicado");
}
await prisma.$disconnect();
