// Importa o texto compilado do Planalto (convertido com scripts/planalto_md.py) para um diploma.
//
//   python scripts/planalto_md.py pagina.htm saida.md "Título"
//   npx tsx scripts/importar-planalto.ts saida.md <slug> <url-da-página> [--obtido AAAA-MM-DD]
//
// O slug "cf" recebe o arquivo da Constituição inteira, que é separado em CF e ADCT.
// Regras (as mesmas do importador do acervo):
//  - diploma com vínculos (questões, anotações, leituras, mapas, flashcards…) ou que veio do conteúdo
//    inicial: o texto entra como VERSÃO PENDENTE, para aprovação em Admin → Legislação;
//  - diploma do acervo sem nenhum vínculo: o texto é substituído e publicado.
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { mdParaFormato } from "../src/lib/leis-md";
import { parseLegislacao, diffVersoes } from "../src/lib/legis-parser";
import { gravarDispositivos } from "../src/lib/importar-lei";

const prisma = new PrismaClient();
const [arquivo, slugAlvo, url] = process.argv.slice(2);
const obtido = process.argv.includes("--obtido") ? process.argv[process.argv.indexOf("--obtido") + 1] : new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
if (!arquivo || !slugAlvo || !url) {
  console.error("Uso: npx tsx scripts/importar-planalto.ts <arquivo.md> <slug> <url> [--obtido AAAA-MM-DD]");
  process.exit(1);
}

async function temVinculos(diplomaId: string) {
  if (await prisma.estudoLog.count({ where: { dispositivo: { diplomaId } } })) return true;
  const w = { dispositivo: { diplomaId } };
  const [q, f, a, d, l, r, m, fl, t, j] = await Promise.all([
    prisma.questaoDispositivo.count({ where: w }), prisma.questao.count({ where: { fundamento: { diplomaId } } }),
    prisma.anotacao.count({ where: w }), prisma.destaqueUsuario.count({ where: w }), prisma.leituraProgresso.count({ where: w }),
    prisma.revisaoProgramada.count({ where: w }), prisma.mapaDispositivo.count({ where: w }), prisma.flashcard.count({ where: w }),
    prisma.tabelaItem.count({ where: w }), prisma.jurisprudenciaDispositivo.count({ where: w }),
  ]);
  return q + f + a + d + l + r + m + fl + t + j > 0;
}

async function aplicar(slug: string, raw: string) {
  const d = await prisma.diploma.findUnique({ where: { slug } });
  if (!d) throw new Error(`Diploma "${slug}" não encontrado.`);
  const nodes = parseLegislacao(raw);
  const arts = nodes.filter((n) => n.tipo === "ARTIGO").length;
  if (!arts) throw new Error(`${slug}: nenhum artigo reconhecido no texto convertido.`);
  const notas = `Texto compilado do Planalto (${url}), obtido em ${obtido}.`;
  const versoes = await prisma.diplomaVersao.findMany({ where: { diplomaId: d.id }, orderBy: { numero: "desc" } });
  const pub = versoes.find((v) => v.status === "PUBLICADA");
  if (pub?.textoBruto === raw) return console.log(`${slug}: texto igual ao publicado.`);
  const diff = diffVersoes(pub ? parseLegislacao(pub.textoBruto) : [], nodes);
  const resumo = `${arts} artigos; +${diff.incluidos.length} ~${diff.alterados.length} -${diff.revogados.length} (só notas/grafia: ${diff.soNotas})`;

  // Outras versões pendentes deste diploma deixam de valer: o texto do Planalto as substitui.
  await prisma.diplomaVersao.updateMany({ where: { diplomaId: d.id, status: "PENDENTE" }, data: { status: "REJEITADA", notas: `Substituída pelo texto compilado do Planalto obtido em ${obtido}.` } });

  const doSeed = !d.origem;
  if (doSeed || (await temVinculos(d.id))) {
    await prisma.diplomaVersao.create({ data: { diplomaId: d.id, numero: (versoes[0]?.numero ?? 0) + 1, textoBruto: raw, fonte: url, status: "PENDENTE", diffJson: JSON.stringify(diff), notas: `${notas} Aguardando conferência e aprovação.` } });
    return console.log(`${slug}: versão PENDENTE criada — ${resumo}`);
  }
  // Sem vínculos: substitui a árvore inteira (o texto anterior do acervo estava incompleto ou errado).
  await prisma.$transaction(async (tx) => {
    await tx.dispositivo.updateMany({ where: { diplomaId: d.id }, data: { parentId: null, artigoId: null } });
    await tx.dispositivo.deleteMany({ where: { diplomaId: d.id } });
    await gravarDispositivos(tx, d.id, raw);
    await tx.diplomaVersao.updateMany({ where: { diplomaId: d.id, status: "PUBLICADA" }, data: { status: "SUBSTITUIDA" } });
    await tx.diplomaVersao.create({ data: { diplomaId: d.id, numero: (versoes[0]?.numero ?? 0) + 1, textoBruto: raw, fonte: url, status: "PUBLICADA", publicadaEm: new Date(), diffJson: JSON.stringify(diff), notas } });
    await tx.diploma.update({ where: { id: d.id }, data: { fonteUrl: url, origem: null, versaoTexto: "compilada (texto vigente)", cobertura: null, textoAtualizadoEm: new Date(`${obtido}T12:00:00-03:00`) } });
  }, { timeout: 600_000 });
  console.log(`${slug}: texto substituído e publicado — ${arts} artigos`);
}

(async () => {
  const md = readFileSync(arquivo, "utf8");
  if (slugAlvo === "cf") {
    const corte = md.search(/^# ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS/m);
    if (corte < 0) throw new Error("ADCT não encontrado no arquivo da Constituição.");
    await aplicar("cf", mdParaFormato(md.slice(0, corte)));
    await aplicar("adct", mdParaFormato(md.slice(corte)));
  } else await aplicar(slugAlvo, mdParaFormato(md));
  await prisma.$disconnect();
})().catch(async (e) => { console.error(e instanceof Error ? e.message : e); await prisma.$disconnect(); process.exit(1); });
