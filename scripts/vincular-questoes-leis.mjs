// Vincula questões à legislação quando o PRÓPRIO TEXTO da questão cita "art. N do/da <lei>".
// Cria vínculos em QuestaoDispositivo (artigo citado) e preenche Questao.diplomaId se só uma lei é citada.
// Não define fundamento nem inventa: sem citação explícita, a questão fica sem vínculo.
// Uso: node scripts/vincular-questoes-leis.mjs [--aplicar]
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const APLICAR = process.argv.includes("--aplicar");

const dips = await prisma.diploma.findMany({ select: { id: true, slug: true, numero: true, nome: true, apelido: true } });
const porSlug = new Map(dips.map((d) => [d.slug, d]));
const digitos = (s) => s.replace(/\D/g, "");
// "Lei 11.340/2006" -> chave "LEI:11340:2006"; numero do banco ex.: "DL 2.848/1940", "Lei 7.960/89"
const porNumero = new Map();
for (const d of dips) {
  const m = d.numero?.match(/^(DL|LC|Lei)?\s*([\d.]+)\/(\d{2,4})$/i);
  if (!m) continue;
  let ano = m[3].length === 2 ? (Number(m[3]) > 30 ? 1900 + Number(m[3]) : 2000 + Number(m[3])) : Number(m[3]);
  const fam = /dl/i.test(m[1] ?? "") ? "DL" : /lc/i.test(m[1] ?? "") ? "LC" : "LEI";
  porNumero.set(`${fam}:${Number(digitos(m[2]))}:${ano}`, d);
}
const FIXAS = [
  [/^(?:c[óo]digo penal|CP)\b/i, "cp"], [/^(?:c[óo]digo de processo penal|CPP)\b/i, "cpp"],
  [/^(?:constitui[çc][ãa]o federal|constitui[çc][ãa]o da rep[úu]blica|CRFB(?:\/\s*88)?|CF(?:\s*\/\s*88)?|CF\b)/i, "cf"],
];
function resolverLei(t) {
  for (const [re, slug] of FIXAS) if (re.test(t) && porSlug.has(slug)) return porSlug.get(slug);
  const m = t.match(/^(Lei Complementar|Lei|Decreto-Lei|LC|DL)\s*(?:n[ºo°.]*\s*)?([\d.]+)\s*\/\s*(\d{2,4})/i);
  if (!m) return null;
  const ano = m[3].length === 2 ? (Number(m[3]) > 30 ? 1900 + Number(m[3]) : 2000 + Number(m[3])) : Number(m[3]);
  const fam = /complementar|^LC/i.test(m[1]) ? "LC" : /decreto|^DL/i.test(m[1]) ? "DL" : "LEI";
  return porNumero.get(`${fam}:${Number(digitos(m[2]))}:${ano}`) ?? null;
}

// "art. 121", "arts. 121 e 155", "art. 121, § 2º, II, do Código Penal", "art. 5º, XLII, da CF"
const RE = /\bart(?:s)?\.?\s*(\d+)\s*(?:[ºo°])?(?:\s*-\s*([A-Z]))?((?:\s*(?:,|e|a|ou)\s*\d+(?:\s*[ºo°])?(?:\s*-\s*[A-Z])?)*)([^.;:\n]{0,70}?)\s*,?\s+(?:do|da|das|dos|de)\s+((?:C[óo]digo (?:Penal|de Processo Penal)|CPP|CP\b|CRFB(?:\s*\/\s*88)?|CF(?:\s*\/\s*88)?|Constitui[çc][ãa]o (?:Federal|da Rep[úu]blica)|(?:Lei(?: Complementar)?|Decreto-Lei)\s*(?:n[ºo°.]*\s*)?[\d.]+\s*\/\s*\d{2,4}))/gi;

const qs = await prisma.questao.findMany({ where: { dispositivos: { none: {} } }, select: { id: true, enunciado: true, assertiva: true, comentario: true, diplomaId: true, alternativas: { select: { texto: true } } } });
const cacheArt = new Map();
async function achaArtigo(d, num, letra) {
  const k = `${d.id}|${num}|${letra ?? ""}`;
  if (cacheArt.has(k)) return cacheArt.get(k);
  const chave = `art${num}${letra ?? ""}`;
  const r = await prisma.dispositivo.findFirst({ where: { diplomaId: d.id, chave, tipo: "ARTIGO", revogado: false }, select: { id: true } });
  cacheArt.set(k, r?.id ?? null);
  return r?.id ?? null;
}
const vinculos = []; const diploma = new Map(); let comCitacao = 0;
for (const q of qs) {
  const txt = [q.enunciado, q.assertiva, ...q.alternativas.map((a) => a.texto), q.comentario].filter(Boolean).join("\n");
  const ids = new Set(); const leis = new Set();
  for (const m of txt.matchAll(RE)) {
    const d = resolverLei(m[5]);
    if (!d) continue;
    const nums = [[m[1], m[2]]];
    for (const x of (m[3] || "").matchAll(/(\d+)\s*(?:[ºo°])?(?:\s*-\s*([A-Z]))?/g)) nums.push([x[1], x[2]]);
    for (const [n, l] of nums) { const id = await achaArtigo(d, Number(n), l); if (id) { ids.add(id); leis.add(d.id); } }
  }
  if (!ids.size) continue;
  comCitacao++;
  if (process.argv.includes("--amostra") && comCitacao % 14 === 0) { const mm = [...txt.matchAll(RE)][0]; console.log("»", mm[0].replace(/\s+/g," ")); }
  for (const id of ids) vinculos.push({ questaoId: q.id, dispositivoId: id });
  if (leis.size === 1 && !q.diplomaId) diploma.set(q.id, [...leis][0]);
}
console.log({ questoesSemVinculo: qs.length, comCitacaoExplicita: comCitacao, vinculos: vinculos.length, diplomaDefinido: diploma.size });
if (APLICAR) {
  for (let i = 0; i < vinculos.length; i += 500) await prisma.questaoDispositivo.createMany({ data: vinculos.slice(i, i + 500) });
  for (const [qid, did] of diploma) await prisma.questao.update({ where: { id: qid }, data: { diplomaId: did } });
  console.log("aplicado");
}
await prisma.$disconnect();
