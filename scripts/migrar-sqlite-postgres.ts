// Copia todos os dados do banco SQLite antigo (prisma/dev.db) para o PostgreSQL do DATABASE_URL/DIRECT_URL.
//
// Pré-requisitos: o esquema já criado no Postgres (npm run db:push) e o banco de destino vazio.
// Uso: npx tsx scripts/migrar-sqlite-postgres.ts [caminho/do/banco.db] [--forcar]
//
// Como funciona: remove temporariamente as chaves estrangeiras do Postgres (assim a ordem das tabelas
// não importa), copia tabela por tabela em lotes, recria as chaves (o Postgres valida tudo nesse
// momento), cria o índice de busca e atualiza as estatísticas.
import { DatabaseSync } from "node:sqlite";
import { Prisma, PrismaClient } from "@prisma/client";
import { criarIndiceBusca, removerIndiceBusca } from "../src/lib/indice-busca";

const args = process.argv.slice(2);
const ORIGEM = args.find((a) => !a.startsWith("--")) ?? "prisma/dev.db";
const FORCAR = args.includes("--forcar");
const LOTE_BYTES = 4 * 1024 * 1024;
const LOTE_LINHAS = 2000;

const pg = new PrismaClient({ datasourceUrl: process.env.DIRECT_URL || process.env.DATABASE_URL });
const sqlite = new DatabaseSync(ORIGEM, { readOnly: true });

type Campo = Prisma.DMMF.Field;

function converter(v: unknown, f: Campo): unknown {
  if (v === null || v === undefined) return null;
  switch (f.type) {
    case "Boolean": return v === 1 || v === true || v === "1" || v === "true";
    case "DateTime": return new Date(typeof v === "string" && /^\d+$/.test(v) ? Number(v) : (v as number | string));
    case "Int": return Number(v);
    case "Float": return Number(v);
    case "BigInt": return BigInt(v as number);
    case "Bytes": return Buffer.from(v as Uint8Array);
    // O Postgres não aceita o caractere nulo (\0) em texto.
    case "String": return typeof v === "string" ? v.replace(/\u0000/g, "") : String(v);
    default: return v;
  }
}

const tamanho = (o: Record<string, unknown>) => {
  let n = 0;
  for (const v of Object.values(o)) n += typeof v === "string" ? v.length : v instanceof Buffer ? v.length : 8;
  return n;
};

async function main() {
  const t0 = Date.now();
  const modelos = Prisma.dmmf.datamodel.models;
  const tabelasSqlite = new Set((sqlite.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as { name: string }[]).map((r) => r.name));

  const jaTem = await pg.user.count();
  if (jaTem > 0 && !FORCAR) throw new Error(`O Postgres de destino já tem ${jaTem} usuário(s). Use um banco vazio (ou --forcar para apagar e copiar de novo).`);

  // 1. Tira as chaves estrangeiras e o índice de busca (recriados no fim; carga fica bem mais rápida).
  const fks = await pg.$queryRawUnsafe<{ tabela: string; nome: string; def: string }[]>(
    `SELECT conrelid::regclass::text AS tabela, conname AS nome, pg_get_constraintdef(oid) AS def
     FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace`,
  );
  for (const fk of fks) await pg.$executeRawUnsafe(`ALTER TABLE ${fk.tabela} DROP CONSTRAINT "${fk.nome}"`);
  await removerIndiceBusca(pg);
  console.log(`${fks.length} chaves estrangeiras removidas temporariamente.`);

  try {
    if (FORCAR) for (const m of modelos) await pg.$executeRawUnsafe(`TRUNCATE TABLE "${m.dbName ?? m.name}"`);

    // 2. Copia tabela por tabela.
    for (const m of modelos) {
      const tabela = m.dbName ?? m.name;
      if (!tabelasSqlite.has(tabela)) { console.log(`- ${tabela}: não existe no SQLite, pulando.`); continue; }
      const colunasSqlite = new Set((sqlite.prepare(`PRAGMA table_info("${tabela}")`).all() as { name: string }[]).map((c) => c.name));
      const campos = m.fields.filter((f) => (f.kind === "scalar" || f.kind === "enum") && colunasSqlite.has(f.dbName ?? f.name));
      const delegate = (pg as unknown as Record<string, { createMany: (a: { data: unknown[] }) => Promise<{ count: number }> }>)[m.name[0].toLowerCase() + m.name.slice(1)];
      const total = (sqlite.prepare(`SELECT count(*) AS n FROM "${tabela}"`).get() as { n: number }).n;
      const sel = sqlite.prepare(`SELECT rowid AS __rowid, * FROM "${tabela}" WHERE rowid > ? ORDER BY rowid LIMIT 5000`);
      let ultimo = 0, copiados = 0, lote: Record<string, unknown>[] = [], bytes = 0;
      const enviar = async () => {
        if (!lote.length) return;
        await delegate.createMany({ data: lote });
        copiados += lote.length; lote = []; bytes = 0;
        process.stdout.write(`\r- ${tabela}: ${copiados}/${total}`);
      };
      for (;;) {
        const linhas = sel.all(ultimo) as Record<string, unknown>[];
        if (!linhas.length) break;
        for (const l of linhas) {
          ultimo = l.__rowid as number;
          const o: Record<string, unknown> = {};
          for (const f of campos) o[f.name] = converter(l[f.dbName ?? f.name], f);
          lote.push(o); bytes += tamanho(o);
          if (bytes >= LOTE_BYTES || lote.length >= LOTE_LINHAS) await enviar();
        }
      }
      await enviar();
      process.stdout.write(`\r- ${tabela}: ${copiados}/${total}${copiados === total ? "" : "  ← DIFERENTE!"}\n`);
    }
  } finally {
    // 3. Recria as chaves (o Postgres confere a integridade de todos os dados aqui).
    console.log("Recriando chaves estrangeiras…");
    for (const fk of fks) await pg.$executeRawUnsafe(`ALTER TABLE ${fk.tabela} ADD CONSTRAINT "${fk.nome}" ${fk.def}`);
  }

  console.log("Criando índice de busca…");
  await criarIndiceBusca(pg);
  await pg.$executeRawUnsafe("ANALYZE");
  console.log(`Migração concluída em ${Math.round((Date.now() - t0) / 1000)}s.`);
}

main()
  .catch((e) => { console.error("\nFalhou:", e); process.exitCode = 1; })
  .finally(async () => { sqlite.close(); await pg.$disconnect(); });
