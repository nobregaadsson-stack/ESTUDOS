import { readFileSync, readdirSync } from "node:fs";
import { mdParaFormato } from "../src/lib/leis-md";
import { parseLegislacao } from "../src/lib/legis-parser";
const dir = process.argv[2];
for (const f of readdirSync(dir).filter((f) => /^(lei|lcp)-.*\.md$/.test(f))) {
  const nodes = parseLegislacao(mdParaFormato(readFileSync(`${dir}/${f}`, "utf8")));
  const arts = nodes.filter((n) => n.tipo === "ARTIGO");
  const nums = arts.map((a) => a.numeroArtigo ?? 0);
  const faltam: number[] = []; const max = Math.max(...nums, 0); const set = new Set(nums);
  for (let i = 1; i <= max; i++) if (!set.has(i)) faltam.push(i);
  const chaves = nodes.map((n) => n.chave); const dup = chaves.length - new Set(chaves).size;
  console.log(f.padEnd(20), "nós", String(nodes.length).padStart(5), "arts", String(arts.length).padStart(4), "max", String(max).padStart(4), "rev", String(nodes.filter((n) => n.revogado).length).padStart(4), "dup", dup, "faltam", faltam.length ? faltam.slice(0, 8).join(",") + (faltam.length > 8 ? "…" : "") : "-", "|", (arts[0]?.texto ?? "").slice(0, 60));
}
