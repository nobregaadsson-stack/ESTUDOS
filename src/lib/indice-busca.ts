// Índice de texto completo (PostgreSQL, GIN sobre to_tsvector) para Dispositivo.busca, para a pesquisa
// global continuar rápida com centenas de milhares de dispositivos. O campo "busca" já vem normalizado
// (minúsculas, sem acentos), por isso a configuração 'simple' (sem stemming nem stopwords).
// O índice se mantém sozinho em inserções e alterações; não há gatilhos.
import type { PrismaClient } from "@prisma/client";

export const INDICE_FTS = "DispositivoBusca_fts_idx";
const VETOR = `to_tsvector('simple', "busca")`;

export async function criarIndiceBusca(db: PrismaClient, opts: { reconstruir?: boolean } = {}) {
  await db.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS "${INDICE_FTS}" ON "Dispositivo" USING GIN (${VETOR})`);
  if (opts.reconstruir) await db.$executeRawUnsafe(`REINDEX INDEX "${INDICE_FTS}"`);
  disponivel = true;
}

// O Prisma não conhece índices de expressão: "prisma db push" tentaria apagá-lo. Por isso o script
// db:push remove o índice antes e o recria depois (ver package.json).
export async function removerIndiceBusca(db: PrismaClient) {
  await db.$executeRawUnsafe(`DROP INDEX IF EXISTS "${INDICE_FTS}"`);
  disponivel = false;
}

let disponivel: boolean | null = null;

async function indiceExiste(db: PrismaClient) {
  if (disponivel === null) {
    const r = await db.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(*) AS n FROM pg_indexes WHERE indexname = $1`, INDICE_FTS);
    disponivel = Number(r[0]?.n ?? 0) > 0;
  }
  return disponivel;
}

// Ids dos dispositivos que contêm algum dos termos (prefixo), mais relevantes primeiro.
// Retorna null se o índice não existir (o chamador usa a busca simples).
export async function idsPorTexto(db: PrismaClient, termos: string[], limite = 200): Promise<string[] | null> {
  if (!(await indiceExiste(db))) return null;
  const limpa = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const tokens = [...new Set(termos.flatMap((t) => t.split(/\s+/)).map(limpa).filter((t) => t.length >= 2))].slice(0, 12);
  if (!tokens.length) return [];
  const frases = termos.filter((t) => /\s/.test(t))
    .map((t) => t.split(/\s+/).map(limpa).filter(Boolean))
    .filter((ws) => ws.length > 1)
    .map((ws) => `(${ws.join(" <-> ")})`);
  const tokensQ = tokens.map((t) => `${t}:*`);
  const e = frases.length ? frases : [];
  // 1) Linhas com TODAS as palavras: poucas e relevantes, então vale ranquear (ts_rank recalcula o texto de cada
  //    linha, caro em conjuntos grandes; por isso o conjunto ranqueado é limitado).
  const todas = [...e, ...tokensQ].join(" & ");
  const primeiras = await db.$queryRawUnsafe<{ id: string }[]>(
    `WITH c AS (SELECT d.id, d."busca" FROM "Dispositivo" d WHERE to_tsvector('simple', d."busca") @@ to_tsquery('simple', $1) AND d."revogado" = false LIMIT 3000)
     SELECT c.id FROM c ORDER BY ts_rank(to_tsvector('simple', c."busca"), to_tsquery('simple', $1)) DESC LIMIT $2`,
    todas, limite,
  );
  const ids = primeiras.map((r) => r.id);
  if (ids.length >= limite || tokens.length < 2) return ids;
  // 2) Completa com linhas que têm QUALQUER palavra, sem ranquear (rápido; o chamador pontua depois).
  const qualquer = [...e, ...tokensQ].join(" | ");
  const resto = await db.$queryRawUnsafe<{ id: string }[]>(
    `SELECT id FROM "Dispositivo" WHERE ${VETOR} @@ to_tsquery('simple', $1) AND "revogado" = false LIMIT $2`,
    qualquer, limite,
  );
  return [...new Set([...ids, ...resto.map((r) => r.id)])].slice(0, limite);
}
