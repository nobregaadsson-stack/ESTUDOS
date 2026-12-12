import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { normalize } from "./text";

// Com o acervo federal importado há dezenas de milhares de diplomas: listas completas só via busca paginada.
// "Principais" = destaques do catálogo + diplomas com questões, edital ou material vinculados.
export const WHERE_PRINCIPAIS: Prisma.DiplomaWhereInput = {
  ativo: true,
  OR: [{ destaque: true }, { questoes: { some: {} } }, { editais: { some: {} } }],
};

export async function diplomasPrincipais(extraIds: string[] = []) {
  return prisma.diploma.findMany({
    where: extraIds.length ? { OR: [WHERE_PRINCIPAIS, { id: { in: extraIds } }] } : WHERE_PRINCIPAIS,
    orderBy: [{ ordem: "asc" }, { nome: "asc" }],
    select: { id: true, slug: true, nome: true, apelido: true, ementa: true, numero: true, categoria: true, disciplinaId: true, cobertura: true, textoAtualizadoEm: true, destaque: true },
  });
}

export const TIPOS_ACERVO: Record<string, string> = {
  LEI: "Leis ordinárias", LEI_COMPLEMENTAR: "Leis complementares", DECRETO_LEI: "Decretos-leis", LEI_DELEGADA: "Leis delegadas",
  CODIGO: "Códigos", ESTATUTO: "Estatutos", CONSTITUICAO: "Constituição",
};

// Interpreta "Lei 8.112/1990", "8112/90", "LC 101", "DL 3.689/1941", "lei-8112-1990".
export function interpretarReferencia(q: string): { tipo?: string; numero?: string; ano?: number } | null {
  const t = normalize(q).replace(/\s+/g, " ").trim();
  const m = t.match(/^(?:(lei complementar|lc|decreto[- ]lei|del|dl|lei delegada|ld|lei)\s*(?:n[ºo°.]*\s*)?)?(\d[\d.]*)(?:\s*(?:\/|de)\s*(\d{2,4}))?$/);
  if (!m) return null;
  const sig = m[1] ?? "";
  const tipo = /complementar|^lc/.test(sig) ? "LEI_COMPLEMENTAR" : /decreto|^del|^dl/.test(sig) ? "DECRETO_LEI" : /delegada|^ld/.test(sig) ? "LEI_DELEGADA" : sig ? "LEI" : undefined;
  let ano = m[3] ? Number(m[3]) : undefined;
  if (ano && ano < 100) ano += ano > 30 ? 1900 : 2000;
  return { tipo, numero: String(Number(m[2].replace(/\./g, ""))), ano };
}

function whereReferencia(ref: NonNullable<ReturnType<typeof interpretarReferencia>>): Prisma.DiplomaWhereInput {
  const n = ref.numero!;
  const fmt = Number(n).toLocaleString("pt-BR");
  return {
    AND: [
      { OR: [{ numero: { startsWith: `${n}/` } }, { numero: { contains: ` ${fmt}/` } }, { numero: { startsWith: `${fmt}/` } }, { numero: n }] },
      ...(ref.ano ? [{ OR: [{ ano: ref.ano }, { numero: { endsWith: `/${ref.ano}` } }] }] : []),
      ...(ref.tipo === "LEI" ? [{ tipo: { in: ["LEI", "CODIGO", "ESTATUTO"] } }] : ref.tipo ? [{ tipo: ref.tipo }] : []),
    ],
  };
}

// Encontra um diploma por slug ou referência textual. Prefere o que tem texto e é mais recente.
export async function resolverDiploma(q: string) {
  const s = q.trim();
  if (!s) return null;
  const porSlug = await prisma.diploma.findUnique({ where: { slug: s.toLowerCase() } });
  if (porSlug) return porSlug;
  const ref = interpretarReferencia(s);
  if (!ref) return null;
  const achados = await prisma.diploma.findMany({ where: whereReferencia(ref), orderBy: [{ destaque: "desc" }, { revogada: "asc" }, { ano: "desc" }], take: 5 });
  return achados[0] ?? null;
}

export type FiltroAcervo = { q?: string; tipo?: string; situacao?: string; texto?: string; pagina?: number };

export async function buscarAcervo(f: FiltroAcervo, porPagina = 30) {
  const and: Prisma.DiplomaWhereInput[] = [{ ativo: true }];
  if (f.tipo) and.push({ tipo: f.tipo });
  if (f.situacao === "vigentes") and.push({ revogada: false });
  if (f.situacao === "revogadas") and.push({ revogada: true });
  if (f.texto === "compilada") and.push({ versaoTexto: { startsWith: "compilada" } });
  const q = f.q?.trim();
  if (q) {
    const ref = interpretarReferencia(q);
    if (ref) and.push(whereReferencia(ref));
    else for (const palavra of q.split(/\s+/).filter((p) => p.length > 2).slice(0, 6)) and.push({ OR: [{ ementa: { contains: palavra, mode: "insensitive" } }, { nome: { contains: palavra, mode: "insensitive" } }, { apelido: { contains: palavra, mode: "insensitive" } }] });
  }
  const where: Prisma.DiplomaWhereInput = { AND: and };
  const pagina = Math.max(1, f.pagina ?? 1);
  const [total, itens] = await Promise.all([
    prisma.diploma.count({ where }),
    prisma.diploma.findMany({
      where, orderBy: [{ destaque: "desc" }, { ano: "desc" }, { nome: "asc" }], skip: (pagina - 1) * porPagina, take: porPagina,
      select: { id: true, slug: true, nome: true, apelido: true, ementa: true, tipo: true, ano: true, revogada: true, versaoTexto: true, cobertura: true, destaque: true, textoAtualizadoEm: true },
    }),
  ]);
  return { total, itens, pagina, paginas: Math.max(1, Math.ceil(total / porPagina)) };
}

export function rotuloVersaoTexto(v: string | null | undefined): { label: string; cls: string; aviso?: string } {
  if (!v) return { label: "Redação não informada", cls: "badge-gray" };
  if (v.startsWith("compilada")) return { label: "Texto compilado (vigente)", cls: "badge-green" };
  if (v.startsWith("republica")) return { label: "Republicação/retificação", cls: "badge-amber", aviso: "Este texto é a republicação ou retificação publicada pela fonte, sem a consolidação das alterações posteriores. Confira a redação vigente na fonte oficial antes de estudar ou citar." };
  return { label: "Texto original", cls: "badge-amber", aviso: "Este é o texto original da norma, sem as alterações posteriores consolidadas. Dispositivos podem ter sido alterados ou revogados depois da publicação: confira a redação vigente na fonte oficial." };
}
