import "server-only";
import { extractText, getDocumentProxy } from "unpdf";
import { prisma } from "./db";
import { normalize } from "./text";

export type PropostaEdital = {
  metodo: "HEURISTICA";
  orgao: string; cargo: string; banca: string; dataProva: string;
  disciplinas: { disciplinaId: string | null; nome: string; numQuestoes: number | null; peso: number; conteudo: string }[];
  leis: { diplomaId: string | null; citacao: string; artigos: string }[];
  avisos: string[];
};

export async function textoDoPdf(buf: Buffer) {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text, totalPages } = await extractText(pdf, { mergePages: true });
  return { texto: text, paginas: totalPages };
}

const digitos = (s: string) => (s.match(/\d[\d.]*/)?.[0] ?? "").replace(/\./g, "");
const APELIDOS: [RegExp, string][] = [
  [/constitui[cç][aã]o (federal|da rep[uú]blica)|\bCF\/?88\b/i, "cf"],
  [/c[oó]digo de processo penal|\bCPP\b/i, "cpp"],
  [/c[oó]digo penal(?! militar)|\bCP\b(?!P)/i, "cp"],
];

async function catalogos() {
  const [disciplinas, diplomas] = await Promise.all([prisma.disciplina.findMany(), prisma.diploma.findMany({ select: { id: true, slug: true, nome: true, numero: true, apelido: true } })]);
  return { disciplinas, diplomas };
}

function casarDisciplina(nome: string, ds: { id: string; nome: string }[]) {
  const n = normalize(nome);
  return ds.find((d) => n.includes(normalize(d.nome)) || normalize(d.nome).includes(n))?.id ?? ds.find((d) => n.includes(normalize(d.nome).replace(/^direito /, "")))?.id ?? null;
}
function casarDiploma(citacao: string, numero: string, dips: { id: string; slug: string; numero: string | null }[]) {
  for (const [re, slug] of APELIDOS) if (re.test(citacao) || re.test(numero)) return dips.find((d) => d.slug === slug)?.id ?? null;
  const dg = digitos(numero || citacao);
  if (dg.length >= 3) return dips.find((d) => d.numero && digitos(d.numero.replace(/^\D+/, "")) === dg)?.id ?? null;
  return null;
}

// Extração sem IA: procura nomes de disciplinas cadastradas e citações de leis no texto.
export async function propostaHeuristica(texto: string): Promise<PropostaEdital> {
  const { disciplinas, diplomas } = await catalogos();
  const norm = normalize(texto);
  const discs = disciplinas.filter((d) => norm.includes(normalize(d.nome)));
  const leis = new Map<string, { diplomaId: string | null; citacao: string; artigos: string }>();
  const re = /(lei(?: complementar)?|decreto(?:-lei)?)\s+(?:federal\s+)?n?[ºo°.]*\s*(\d{1,2}\.?\d{3})(?:\s*\/\s*(\d{2,4}))?/gi;
  for (const m of texto.matchAll(re)) {
    const cit = m[0].replace(/\s+/g, " ").trim();
    const id = casarDiploma(cit, m[2], diplomas);
    const k = id ?? digitos(m[2]);
    if (!leis.has(k)) leis.set(k, { diplomaId: id, citacao: cit, artigos: "" });
  }
  for (const [rx, slug] of APELIDOS) {
    const m = texto.match(rx);
    const d = diplomas.find((x) => x.slug === slug);
    if (m && d && !leis.has(d.id)) leis.set(d.id, { diplomaId: d.id, citacao: m[0], artigos: "" });
  }
  const orgao = texto.match(/(?:pol[ií]cia|tribunal|minist[eé]rio|defensoria|procuradoria|secretaria|prefeitura|assembleia|c[aâ]mara)[^\n,;.]{3,80}/i)?.[0]?.trim() ?? "";
  const cargo = texto.match(/cargo(?:s)?\s+de\s+([^\n,;.]{3,80})/i)?.[1]?.trim() ?? "";
  const banca = ["CEBRASPE", "CESPE", "FGV", "FCC", "VUNESP", "IBFC", "AOCP", "FUNDATEC", "CESGRANRIO", "CONSULPLAN", "IDECAN", "IADES", "QUADRIX"].find((b) => texto.toUpperCase().includes(b)) ?? "";
  return {
    metodo: "HEURISTICA", orgao, cargo, banca: banca === "CESPE" ? "CEBRASPE" : banca, dataProva: "",
    disciplinas: discs.map((d) => ({ disciplinaId: d.id, nome: d.nome, numQuestoes: null, peso: 1, conteudo: "" })),
    leis: [...leis.values()],
    avisos: ["Extração automática por padrões de texto (sem IA): pesos, número de questões, intervalos de artigos e data da prova precisam ser preenchidos manualmente."],
  };
}
