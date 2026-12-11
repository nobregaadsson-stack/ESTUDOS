// Importa o JSON gerado por scripts/jt_stj.py ("Jurisprudência em Teses" do STJ) para a tabela Jurisprudencia.
// Uso: node scripts/importar-jt-stj.mjs <arquivo.json> [--simular]
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const arq = process.argv[2]; const SIM = process.argv.includes("--simular");
const itens = JSON.parse(readFileSync(arq, "utf-8"));
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const REF = new Date("2025-06-30T12:00:00Z"); // data da compilação do STJ (junho/2025)
const FONTE = "https://scon.stj.jus.br/SCON/jt/";

const discs = Object.fromEntries((await prisma.disciplina.findMany({ select: { id: true, slug: true } })).map((d) => [d.slug, d.id]));
const dips = await prisma.diploma.findMany({ select: { id: true, slug: true, numero: true } });
const porSlug = new Map(dips.map((d) => [d.slug, d]));
const dg = (s) => s.replace(/\D/g, "");
const porNum = new Map();
for (const d of dips) { const m = d.numero?.match(/^(DL|LC|Lei)?\s*([\d.]+)\/(\d{2,4})$/i); if (!m) continue;
  const ano = m[3].length === 2 ? (Number(m[3]) > 30 ? 1900 + Number(m[3]) : 2000 + Number(m[3])) : Number(m[3]);
  porNum.set(`${/dl/i.test(m[1] ?? "") ? "DL" : /lc/i.test(m[1] ?? "") ? "LC" : "LEI"}:${Number(dg(m[2]))}:${ano}`, d); }
const FIX = [[/^(?:c[óo]digo penal|CP)\b/i, "cp"], [/^(?:c[óo]digo de processo penal|CPP)\b/i, "cpp"], [/^(?:constitui[çc][ãa]o federal|CRFB|CF)\b/i, "cf"]];
function lei(t) {
  for (const [re, sl] of FIX) if (re.test(t) && porSlug.has(sl)) return porSlug.get(sl);
  const m = t.match(/^(Lei Complementar|Lei|Decreto-Lei)\s*(?:n[ºo°.]*\s*)?([\d.]+)\s*\/\s*(\d{2,4})/i); if (!m) return null;
  const ano = m[3].length === 2 ? (Number(m[3]) > 30 ? 1900 + Number(m[3]) : 2000 + Number(m[3])) : Number(m[3]);
  return porNum.get(`${/complementar/i.test(m[1]) ? "LC" : /decreto/i.test(m[1]) ? "DL" : "LEI"}:${Number(dg(m[2]))}:${ano}`) ?? null;
}
const RE = /\bart(?:s)?\.?\s*(\d+)\s*(?:[ºo°])?(?:\s*-\s*([A-Z]))?((?:\s*(?:,|e|a|ou)\s*\d+(?:\s*[ºo°])?(?:\s*-\s*[A-Z])?)*)([^.;:\n]{0,70}?)\s*,?\s+(?:do|da|das|dos|de)\s+((?:C[óo]digo (?:Penal|de Processo Penal)|CPP|CP\b|CRFB(?:\s*\/\s*88)?|CF(?:\s*\/\s*88)?|Constitui[çc][ãa]o (?:Federal|da Rep[úu]blica)|(?:Lei(?: Complementar)?|Decreto-Lei)\s*(?:n[ºo°.]*\s*)?[\d.]+\s*\/\s*\d{2,4}))/gi;
const cache = new Map();
async function artigo(d, n, l) { const k = `${d.id}|${n}|${l ?? ""}`; if (cache.has(k)) return cache.get(k);
  const r = await prisma.dispositivo.findFirst({ where: { diplomaId: d.id, chave: `art${n}${l ?? ""}`, tipo: "ARTIGO", revogado: false }, select: { id: true } });
  cache.set(k, r?.id ?? null); return r?.id ?? null; }

const resumo = (t) => { if (t.length <= 230) return t; const c = t.slice(0, 230); const i = Math.max(c.lastIndexOf(". "), c.lastIndexOf("; ")); return (i > 80 ? c.slice(0, i + 1) : c.slice(0, c.lastIndexOf(" ")) + "…"); };
let novos = 0, dup = 0, links = 0;
for (const x of itens) {
  if (await prisma.jurisprudencia.findFirst({ where: { tribunal: "STJ", numero: x.numero }, select: { id: true } })) { dup++; continue; }
  const info = x.fundamentacao?.match(/Vide Informativos? de Jurisprud[êe]ncia N\.\s*([^)]+)/i)?.[1]?.trim();
  const ids = new Set();
  for (const m of x.entendimento.matchAll(RE)) { const d = lei(m[5]); if (!d) continue;
    const nums = [[m[1], m[2]]]; for (const y of (m[3] || "").matchAll(/(\d+)\s*(?:[ºo°])?(?:\s*-\s*([A-Z]))?/g)) nums.push([y[1], y[2]]);
    for (const [n, l] of nums) { const id = await artigo(d, Number(n), l); if (id) ids.add(id); } }
  const nota = [x.situacaoNota, "Fonte: compilação \"Jurisprudência em Teses\" do STJ (junho/2025), que não é repositório oficial de jurisprudência. Confirme no portal do STJ antes da prova."].filter(Boolean).join(" ");
  const data = { tipo: "JULGADO", tribunal: "STJ", numero: x.numero, titulo: x.titulo, resumo: resumo(x.entendimento), entendimento: x.entendimento, fundamentacao: x.fundamentacao,
    processo: x.processo, relator: x.relator, dataPublicacao: x.dataPublicacao ? new Date(`${x.dataPublicacao}T12:00:00Z`) : null, informativo: info ? `Informativos ${info}` : null,
    repetitivo: x.repetitivo, temaNumero: x.temaNumero, assunto: x.assunto, disciplinaId: discs[x.disciplina], situacao: x.situacao, situacaoNota: nota, fonteUrl: FONTE, dataReferencia: REF,
    busca: norm(`${x.titulo} ${x.entendimento} ${x.assunto} ${x.processo ?? ""}`) };
  if (SIM) { novos++; links += ids.size; continue; }
  await prisma.jurisprudencia.create({ data: { ...data, dispositivos: { create: [...ids].map((dispositivoId) => ({ dispositivoId })) } } });
  novos++; links += ids.size;
}
console.log({ total: itens.length, novos, jaExistentes: dup, vinculosComArtigos: links, simulado: SIM });
await prisma.$disconnect();
