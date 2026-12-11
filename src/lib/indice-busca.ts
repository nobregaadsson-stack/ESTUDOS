// Índice de texto completo (SQLite FTS5) sobre Dispositivo.busca, para a pesquisa global continuar
// rápida com centenas de milhares de dispositivos. É uma tabela virtual "external content": não duplica
// o texto, e gatilhos a mantêm sincronizada com inserções, alterações e exclusões.
// Em PostgreSQL, substitua por índice GIN/pg_trgm ou tsvector (ver README).
import type { PrismaClient } from "@prisma/client";

export const TABELA_FTS = "DispositivoBusca";

export async function criarIndiceBusca(db: PrismaClient, opts: { reconstruir?: boolean } = {}) {
  await db.$executeRawUnsafe(
    `CREATE VIRTUAL TABLE IF NOT EXISTS ${TABELA_FTS} USING fts5(busca, content='Dispositivo', content_rowid='rowid', tokenize='unicode61 remove_diacritics 2')`,
  );
  await db.$executeRawUnsafe(`CREATE TRIGGER IF NOT EXISTS ${TABELA_FTS}_ai AFTER INSERT ON Dispositivo BEGIN
    INSERT INTO ${TABELA_FTS}(rowid, busca) VALUES (new.rowid, new.busca); END`);
  await db.$executeRawUnsafe(`CREATE TRIGGER IF NOT EXISTS ${TABELA_FTS}_ad AFTER DELETE ON Dispositivo BEGIN
    INSERT INTO ${TABELA_FTS}(${TABELA_FTS}, rowid, busca) VALUES ('delete', old.rowid, old.busca); END`);
  await db.$executeRawUnsafe(`CREATE TRIGGER IF NOT EXISTS ${TABELA_FTS}_au AFTER UPDATE OF busca ON Dispositivo BEGIN
    INSERT INTO ${TABELA_FTS}(${TABELA_FTS}, rowid, busca) VALUES ('delete', old.rowid, old.busca);
    INSERT INTO ${TABELA_FTS}(rowid, busca) VALUES (new.rowid, new.busca); END`);
  if (opts.reconstruir) await db.$executeRawUnsafe(`INSERT INTO ${TABELA_FTS}(${TABELA_FTS}) VALUES ('rebuild')`);
}

// O Prisma não conhece tabelas virtuais: "prisma db push" tentaria apagá-las. Por isso o script
// db:push remove o índice antes e o recria depois (ver package.json).
export async function removerIndiceBusca(db: PrismaClient) {
  for (const s of ["ai", "ad", "au"]) await db.$executeRawUnsafe(`DROP TRIGGER IF EXISTS ${TABELA_FTS}_${s}`);
  await db.$executeRawUnsafe(`DROP TABLE IF EXISTS ${TABELA_FTS}`);
}

let disponivel: boolean | null = null;

// Ids dos dispositivos que contêm algum dos termos (prefixo), mais relevantes primeiro (bm25).
// Retorna null se o índice não existir (o chamador usa a busca simples).
export async function idsPorTexto(db: PrismaClient, termos: string[], limite = 200): Promise<string[] | null> {
  if (disponivel === false) return null;
  const tokens = termos
    .flatMap((t) => t.split(/\s+/))
    .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((t) => t.length >= 2)
    .slice(0, 12);
  if (!tokens.length) return [];
  const frases = termos.filter((t) => /\s/.test(t)).map((t) => `"${t.replace(/[^\p{L}\p{N} ]/gu, "").trim()}"`);
  const match = [...frases, ...tokens.map((t) => `${t}*`)].join(" OR ");
  try {
    const rows = await db.$queryRawUnsafe<{ id: string }[]>(
      `SELECT d.id AS id FROM ${TABELA_FTS} f JOIN Dispositivo d ON d.rowid = f.rowid
       WHERE ${TABELA_FTS} MATCH ? AND d.revogado = 0 ORDER BY bm25(${TABELA_FTS}) LIMIT ?`,
      match, limite,
    );
    disponivel = true;
    return rows.map((r) => r.id);
  } catch (e) {
    if (/no such table/i.test((e as Error).message)) { disponivel = false; return null; }
    throw e;
  }
}
