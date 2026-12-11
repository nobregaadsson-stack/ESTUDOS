// Uso: npx tsx scripts/testar-conversao.ts <arquivo.md> [artigo]
import { readFileSync } from "node:fs";
import { lerFrontmatter, metaDaNorma, mdParaFormato, apelidoDe, disciplinaPorEmenta } from "../src/lib/leis-md";
import { parseLegislacao, rotuloCompleto } from "../src/lib/legis-parser";

const [arq, art] = process.argv.slice(2);
const { meta, corpo } = lerFrontmatter(readFileSync(arq, "utf8"));
const m = metaDaNorma(meta);
const fmt = mdParaFormato(corpo);
const nodes = parseLegislacao(fmt);
const tipos = nodes.reduce<Record<string, number>>((a, n) => ((a[n.tipo] = (a[n.tipo] ?? 0) + 1), a), {});
console.log(apelidoDe(m), "|", disciplinaPorEmenta(m.ementa), "|", m.versaoTexto, "| revogada:", m.revogada);
console.log(tipos, "revogados:", nodes.filter((n) => n.revogado).length, "duplicadas:", nodes.filter((n) => /_\d+$/.test(n.chave)).map((n) => n.chave));
if (art) for (const n of nodes.filter((n) => n.numeroArtigo === Number(art))) console.log(`[${n.tipo}${n.revogado ? " REV" : ""}] ${rotuloCompleto(n.chave)}${n.rubrica ? ` {${n.rubrica}}` : ""}: ${n.texto.slice(0, 140).replace(/\n/g, " ⏎ ")}`);
else console.log(fmt.split("\n").slice(0, 25).join("\n"));
