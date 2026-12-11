// Lista as questões publicadas sem assunto (ordem estável) em arquivo JSON para catalogação. Uso: node scripts/dump-sem-tema.mjs <saida.json>
import { PrismaClient } from "@prisma/client";
import { writeFileSync } from "node:fs";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const qs = await prisma.questao.findMany({ where: { status: process.argv[3] ?? "PUBLICADA", temas: { none: {} } }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  select: { id: true, origem: true, tipo: true, enunciado: true, assertiva: true, disciplina: { select: { slug: true } }, concurso: { select: { orgao: true, cargo: true, ano: true } }, fundamento: { select: { rotulo: true, diploma: { select: { apelido: true } } } } } });
qs.sort((a, b) => `${a.concurso?.orgao}${a.concurso?.cargo}`.localeCompare(`${b.concurso?.orgao}${b.concurso?.cargo}`));
writeFileSync(process.argv[2], JSON.stringify(qs));
const g = {};
qs.forEach((q) => { const k = q.concurso ? `${q.concurso.orgao} ${q.concurso.cargo} ${q.concurso.ano}` : `(sem concurso) ${q.origem}`; g[k] = (g[k] ?? 0) + 1; });
console.log(qs.length); console.log(g);
await prisma.$disconnect();
