import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { lerFrontmatter, metaDaNorma, mdParaFormato, ORIGEM_ACERVO } from "../src/lib/leis-md";
import { parseLegislacao, diffVersoes } from "../src/lib/legis-parser";
import { gravarDispositivos } from "../src/lib/importar-lei";
const p = new PrismaClient();
const R = "C:/Users/Adsson/AppData/Local/Temp/claude/s/743744249725/scratchpad/repo-leis/src2/";
(async () => {
  for (const rel of ["federal/decretos-lei/1940/del-2848-1940-12-07.md", "federal/decretos-lei/1939/del-1442-1939-07-24.md", "federal/decretos-lei/1945/del-7661-1945-06-21.md", "federal/leis-ordinarias/1937/lei-388-1937-02-03.md", "federal/leis-ordinarias/1963/lei-4215-1963-04-27.md"]) {
    const md = readFileSync(R + rel, "utf8");
    const { meta, corpo } = lerFrontmatter(md);
    const m = metaDaNorma(meta);
    const raw = mdParaFormato(corpo);
    const d = await p.diploma.findFirst({ where: { urn: m.urn } });
    if (!d) { console.log("sem diploma", rel); continue; }
    const versoes = await p.diplomaVersao.findMany({ where: { diplomaId: d.id }, orderBy: { numero: "desc" } });
    const pub = versoes.find((v) => v.status === "PUBLICADA");
    const nodes = parseLegislacao(raw);
    const diff = diffVersoes(pub ? parseLegislacao(pub.textoBruto) : [], nodes);
    const notas = `Texto integral do ${ORIGEM_ACERVO}. Redação: ${m.versaoTexto ?? "não informada"}; obtido em ${m.baixadoEm ?? "?"}.`;
    if (!d.origem || versoes.some((v) => v.status === "PENDENTE")) {
      await p.diplomaVersao.updateMany({ where: { diplomaId: d.id, status: "PENDENTE" }, data: { status: "REJEITADA", notas: "Substituída por conversão corrigida do mesmo texto." } });
      await p.diplomaVersao.create({ data: { diplomaId: d.id, numero: versoes[0].numero + 1, textoBruto: raw, fonte: m.fonte, status: "PENDENTE", diffJson: JSON.stringify(diff), notas: `${notas} Aguardando conferência e aprovação.` } });
      console.log(d.slug, "pendente", `+${diff.incluidos.length} ~${diff.alterados.length} -${diff.revogados.length} notas ${diff.soNotas}`);
    } else {
      await p.$transaction(async (tx) => {
        await gravarDispositivos(tx, d.id, raw);
        await tx.diplomaVersao.updateMany({ where: { diplomaId: d.id, status: "PUBLICADA" }, data: { status: "SUBSTITUIDA" } });
        await tx.diplomaVersao.create({ data: { diplomaId: d.id, numero: versoes[0].numero + 1, textoBruto: raw, fonte: m.fonte, status: "PUBLICADA", publicadaEm: new Date(), diffJson: JSON.stringify(diff), notas: `${notas} Conversão corrigida (artigo grafado com "l" no lugar de "1").` } });
      }, { timeout: 300_000 });
      console.log(d.slug, "atualizado", `+${diff.incluidos.length} -${diff.revogados.length}`);
    }
  }
  await p.$disconnect();
})();
