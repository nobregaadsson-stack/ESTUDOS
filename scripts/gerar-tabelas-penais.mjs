// Gera itens da aba "Tabelas" a partir do texto literal do CP e do CPP já cadastrados no banco.
// Uso: node scripts/gerar-tabelas-penais.mjs [--aplicar]   (sem a flag, apenas mostra o resumo)
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const APLICAR = process.argv.includes("--aplicar");

const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const ord = (n) => (n <= 9 ? `${n}º` : String(n));
// remove notas de redação entre parênteses ("(Redação dada pela Lei ...)")
const limpaNota = (s) => s.replace(/\s*\((?:[^()]*?(?:Lei|Decreto|Emenda|Vetado|vetad|Redação|acrescid|revogad|Incluí|Vide|Vigência|Nome jurídico|Expressão|“Caput”)[^()]*)\)/gi, "").replace(/\s+/g, " ").trim();

function refer(sigla, chave) {
  const partes = chave.split(".").map((p) => {
    let m;
    if ((m = p.match(/^art(\d+)([A-Z]?)$/))) return `art. ${ord(+m[1])}${m[2] ? "-" + m[2] : ""}`;
    if (p === "pu") return "parágrafo único";
    if ((m = p.match(/^p(\d+)([A-Z]?)$/))) return `§ ${ord(+m[1])}${m[2] ? "-" + m[2] : ""}`;
    if ((m = p.match(/^i(.+)$/))) return `inciso ${m[1]}`;
    if (/^[a-z]$/.test(p)) return `alínea "${p}"`;
    return p;
  });
  return `${sigla}, ${partes.join(", ")}`;
}

async function carregar(slug) {
  const d = await prisma.diploma.findUnique({ where: { slug } });
  const ds = await prisma.dispositivo.findMany({ where: { diplomaId: d.id }, orderBy: { ordem: "asc" } });
  return { d, ds, porId: new Map(ds.map((x) => [x.id, x])) };
}

const ehTitulo = (r) => r && !/^\(/.test(r) && r !== r.toUpperCase() && r.length < 140;
const frag = (x) => (x.tipo === "INCISO" ? `inciso ${x.rotulo}` : x.tipo === "ALINEA" ? `alínea ${x.rotulo}` : x.rotulo);
// rubrica do dispositivo ou do artigo/parágrafo ancestral mais próximo que tenha rubrica própria (nunca títulos de capítulo)
function titulo(x, porId) {
  const trilha = [];
  let cur = x;
  while (cur && ["ARTIGO", "PARAGRAFO", "INCISO", "ALINEA"].includes(cur.tipo)) {
    const r = cur.rubrica && limpaNota(cur.rubrica);
    if (ehTitulo(r)) return { r, suf: trilha.reverse().map(frag).join(", ") };
    trilha.push(cur);
    cur = cur.parentId ? porId.get(cur.parentId) : null;
  }
  return null;
}
const nomeAssunto = (t) => (t.suf ? `${t.r} — ${t.suf}` : t.r);

const chaveOk = (c) => /^art\d+[A-Z]?(\.(p\d+[A-Z]?|pu|i[IVXLC]+|[a-z]))*$/.test(c);
const itens = [];
const { d: cp, ds: dcp, porId: pcp } = await carregar("cp");

// ── PENA: "Pena - reclusão, de seis a vinte anos." ──
for (const x of dcp) {
  if (x.revogado || !chaveOk(x.chave) || !["ARTIGO", "PARAGRAFO", "INCISO", "ALINEA"].includes(x.tipo)) continue;
  const m = x.texto.match(/(?:^|\n)\s*Pena\s*[-–—]\s*([^\n]+)/);
  if (!m) continue;
  const valor = limpaNota(m[1]).replace(/[.\s]+$/, "");
  if (!valor || valor.length > 200 || /^\s*(?:vide|revogad)/i.test(valor)) continue;
  const t = titulo(x, pcp);
  if (!t) continue;
  const assunto = nomeAssunto(t);
  itens.push({ categoria: "PENA", assunto, valor, d: cp, sigla: "CP", x });
}

// ── PRESCRIÇÃO: art. 109 (incisos) ──
for (const x of dcp.filter((y) => y.chave.startsWith("art109.i") && y.tipo === "INCISO" && !y.revogado)) {
  const t = limpaNota(x.texto).replace(/[.;]\s*$/, "");
  const m = t.match(/^em (.+?), se (.+)$/i);
  if (!m) continue;
  itens.push({ categoria: "PRESCRICAO", assunto: `Prescrição da pretensão punitiva — ${m[2]}`, valor: m[1].replace(/^(\d+) \(.*?\) anos/, "$1 anos"), d: cp, sigla: "CP", x });
}
// ── PRESCRIÇÃO/REQUISITO: outras regras literais do CP com prazo ──
const extras = [
  ["art110", "caput", /prescri[çc][ãa]o.*?depois de transitar em julgado.*?regula-se pela pena aplicada/i, "Prescrição da pretensão executória", null],
];

// ── FRAÇÃO: aumento/diminuição ──
const RE_FR = /\b(aumentad[ao]s?|diminuíd[ao]s?|reduzid[ao]s?)\s+((?:de|em|até|da)\s+(?:(?:até|de)\s+)?(?:\d+\/\d+|a metade|metade|o dobro|o triplo)[^;.:]*?)(?=[,;.:]|\s+se\b|\s+quando\b|\s+nos\b|\s+nas\b|\s+para\b|\s+pelo\b|\s+em\b|$)/i;
for (const x of dcp) {
  if (x.revogado || !chaveOk(x.chave) || !["PARAGRAFO", "INCISO", "ALINEA", "ARTIGO"].includes(x.tipo)) continue;
  const tx = limpaNota(x.texto.split("\n")[0]);
  if (tx.length > 420) continue;
  const m = tx.match(RE_FR);
  if (!m) continue;
  if (!/pena/i.test(tx) && !(x.parentId && /pena/i.test(pcp.get(x.parentId)?.texto || ""))) continue;
  const t = titulo(x, pcp);
  if (!t) continue;
  const verbo = /^aument/i.test(m[1]) ? "Aumento" : "Diminuição";
  const valor = m[2].replace(/\s+/g, " ").trim().replace(/[ ,]+$/, "");
  if (valor.length > 90) continue;
  itens.push({ categoria: "FRACAO", assunto: /^(aumento|diminuição|redução) de pena/i.test(t.r) ? nomeAssunto(t) : `${verbo} de pena — ${nomeAssunto(t)}`, valor, d: cp, sigla: "CP", x });
}

// dedupe: por dispositivo+categoria, e contra o que já existe
const existentes = await prisma.tabelaItem.findMany({ select: { dispositivoId: true, categoria: true, assunto: true } });
const ja = new Set(existentes.map((e) => `${e.dispositivoId}|${e.categoria}`));
const vistos = new Set();
const novos = itens.filter((i) => {
  const k = `${i.x.id}|${i.categoria}`;
  if (ja.has(k) || vistos.has(k)) return false;
  vistos.add(k);
  return true;
});
const por = {};
for (const i of novos) por[i.categoria + "/" + i.sigla] = (por[i.categoria + "/" + i.sigla] || 0) + 1;
console.log("candidatos:", itens.length, "novos:", novos.length, por);
if (!APLICAR) {
  for (const c of ["PENA", "PRESCRICAO", "FRACAO", "PRAZO_PROCESSUAL"]) {
    console.log("\n##", c);
    for (const i of novos.filter((n) => n.categoria === c).slice(0, c === "PENA" ? 12 : 40)) console.log(` ${i.assunto} | ${i.valor} | ${refer(i.sigla, i.x.chave)}`);
  }
} else {
  const data = novos.map((i) => {
    const referencia = refer(i.sigla, i.x.chave);
    return { categoria: i.categoria, assunto: i.assunto, valor: i.valor, disciplinaId: i.d.disciplinaId, diplomaId: i.d.id, dispositivoId: i.x.id, referencia, busca: norm(`${i.assunto} ${i.valor} ${referencia}`) };
  });
  const r = await prisma.tabelaItem.createMany({ data });
  console.log("inseridos:", r.count);
}
await prisma.$disconnect();
