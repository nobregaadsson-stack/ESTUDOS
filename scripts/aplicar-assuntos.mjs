// Aplica assuntos (e correção de disciplina) catalogados por IA. Linhas: "índice|slug-disciplina|assunto", índice = posição em dump-sem-tema.
// Uso: node scripts/aplicar-assuntos.mjs <dump.json> <lote.txt> [--aplicar]
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const [dump, lote] = process.argv.slice(2);
const APLICAR = process.argv.includes("--aplicar");
const qs = JSON.parse(readFileSync(dump, "utf8"));
const discs = Object.fromEntries((await prisma.disciplina.findMany()).map((d) => [d.slug, d]));
// Matérias não jurídicas (raciocínio lógico, contabilidade, atualidades…) ficam em "Conhecimentos Gerais".
if (!discs.gerais && APLICAR) discs.gerais = await prisma.disciplina.create({ data: { slug: "gerais", nome: "Conhecimentos Gerais", ordem: 16 } });
else if (!discs.gerais) discs.gerais = { id: "(nova)", slug: "gerais" };
const linhas = readFileSync(lote, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
let ok = 0, mud = 0;
for (const l of linhas) {
  const [i, slug, ...r] = l.split("|"); const assunto = r.join("|").trim(); const q = qs[+i];
  if (!q || !discs[slug] || !assunto) { console.error("linha inválida:", l); continue; }
  const atual = await prisma.questao.findUnique({ where: { id: q.id }, select: { disciplinaId: true } });
  if (atual.disciplinaId !== discs[slug].id) mud++;
  ok++;
  if (!APLICAR) continue;
  const tema = await prisma.tema.upsert({ where: { disciplinaId_nome: { disciplinaId: discs[slug].id, nome: assunto } }, update: {}, create: { disciplinaId: discs[slug].id, nome: assunto } });
  await prisma.questaoTema.deleteMany({ where: { questaoId: q.id, temaId: { not: tema.id } } });
  await prisma.questaoTema.upsert({ where: { questaoId_temaId: { questaoId: q.id, temaId: tema.id } }, update: {}, create: { questaoId: q.id, temaId: tema.id } });
  if (atual.disciplinaId !== discs[slug].id) await prisma.questao.update({ where: { id: q.id }, data: { disciplinaId: discs[slug].id } });
}
console.log({ lote, linhas: linhas.length, validas: ok, disciplinasAlteradas: mud, aplicado: APLICAR });
await prisma.$disconnect();
