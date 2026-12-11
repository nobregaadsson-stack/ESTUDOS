// Publica a versão PENDENTE mais recente de um diploma (mesmo fluxo de "Publicar" em Admin → Legislação).
// Uso: npx tsx scripts/publicar-versao.ts <slug>
import { PrismaClient } from "@prisma/client";
import { parseLegislacao, diffVersoes, type DiffLegis } from "../src/lib/legis-parser";
import { gravarDispositivos } from "../src/lib/importar-lei";
import { ORIGEM_ACERVO } from "../src/lib/leis-md";

const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
async function main() {
const slug = process.argv[2];
const adm = await prisma.user.findFirst({ where: { role: "ADMIN" } });
const d = await prisma.diploma.findUnique({ where: { slug } });
if (!d || !adm) throw new Error("diploma ou admin não encontrado");
const v = await prisma.diplomaVersao.findFirst({ where: { diplomaId: d.id, status: "PENDENTE" }, orderBy: { numero: "desc" } });
if (!v) throw new Error("sem versão pendente");
const pub = await prisma.diplomaVersao.findFirst({ where: { diplomaId: d.id, status: "PUBLICADA" }, orderBy: { numero: "desc" } });
const diff: DiffLegis = pub ? diffVersoes(parseLegislacao(pub.textoBruto), parseLegislacao(v.textoBruto)) : JSON.parse(v.diffJson ?? "{}");
console.log("diff:", { incluidos: diff.incluidos.length, alterados: diff.alterados.length, revogados: diff.revogados.length });
const quando = v.dataVigencia ?? new Date();
const complementacao = !!d.cobertura;
const obtido = v.notas?.match(/obtido em (\d{4}-\d{2}-\d{2})/)?.[1];
await prisma.$transaction(async (tx) => {
  await gravarDispositivos(tx, d.id, v.textoBruto, { alteradoEm: quando, complementacao });
  await tx.diplomaVersao.updateMany({ where: { diplomaId: d.id, status: "PUBLICADA" }, data: { status: "SUBSTITUIDA" } });
  await tx.diplomaVersao.update({ where: { id: v.id }, data: { status: "PUBLICADA", publicadaEm: new Date(), aprovadoPor: adm.id, diffJson: JSON.stringify(diff) } });
  await tx.diploma.update({ where: { id: d.id }, data: {
    textoAtualizadoEm: obtido ? new Date(`${obtido}T12:00:00-03:00`) : quando, cobertura: null,
    ...(v.fonte ? { fonteUrl: v.fonte } : {}),
    ...(v.notas?.includes("ctresb") ? { origem: ORIGEM_ACERVO } : {}),
    ...(/compilad/i.test(v.notas ?? "") ? { versaoTexto: "compilada (texto vigente)" } : {}),
  } });
}, { timeout: 300_000 });
await prisma.auditLog.create({ data: { userId: adm.id, acao: "PUBLICAR_VERSAO", entidade: "DiplomaVersao", entidadeId: v.id } });
console.log("dispositivos:", await prisma.dispositivo.count({ where: { diplomaId: d.id } }));
}
main().then(() => prisma.$disconnect()).catch((e) => { console.error(e); process.exit(1); });
