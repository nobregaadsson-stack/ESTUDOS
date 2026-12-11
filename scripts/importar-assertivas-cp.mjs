// Importa as 100 assertivas inéditas de scripts/dados/questoes-cp-ineditas.mjs como PENDENTE_REVISAO (origem IA).
// Uso: node scripts/importar-assertivas-cp.mjs [--simular]
import { PrismaClient } from "@prisma/client";
import itens from "./dados/questoes-cp-ineditas.mjs";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const SIM = process.argv.includes("--simular");
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
const dp = await prisma.disciplina.findUnique({ where: { slug: "dp" } });
const cp = await prisma.diploma.findUnique({ where: { slug: "cp" } });
const FONTE = "Elaboração própria (gerada por IA) a partir do texto do CP cadastrado e de súmulas do STF/STJ; não é questão de concurso. Revisar antes de publicar.";
let novos = 0, dup = 0, vinc = 0;
for (const [bloco, ref, tecnica, gab, assertiva, comentario] of itens) {
  const busca = norm(assertiva);
  if (await prisma.questao.findFirst({ where: { origem: "IA", busca } })) { dup++; continue; }
  let fundId = null;
  const m = ref.match(/^CP, art\. (\d+)(?:-([A-Z]))?/);
  if (m) { const d = await prisma.dispositivo.findFirst({ where: { diplomaId: cp.id, chave: `art${m[1]}${m[2] ?? ""}`, tipo: "ARTIGO" }, select: { id: true } }); fundId = d?.id ?? null; }
  if (SIM) { novos++; if (fundId) vinc++; continue; }
  await prisma.questao.create({ data: {
    tipo: "CE", enunciado: "Julgue o item a seguir.", assertiva, gabaritoCE: gab, origem: "IA", status: "PENDENTE_REVISAO",
    disciplinaId: dp.id, diplomaId: cp.id, dificuldade: 2, fundamentoId: fundId,
    comentario: `${comentario}\n\nBase: ${ref}. Técnica de elaboração: ${tecnica}.`, fonte: FONTE, licenca: "Conteúdo próprio da plataforma", busca, createdById: admin?.id ?? null,
    dispositivos: fundId ? { create: [{ dispositivoId: fundId }] } : undefined } });
  novos++; if (fundId) vinc++;
}
console.log({ total: itens.length, novos, jaExistentes: dup, comArtigoVinculado: vinc, simulado: SIM });
await prisma.$disconnect();
