import { readFileSync } from "node:fs";
const [f, a, b, h = "110", t = "150", soCauda] = process.argv.slice(2);
const qs = JSON.parse(readFileSync(f, "utf8"));
qs.slice(+a, +b).forEach((q, i) => {
  const s = (q.assertiva ?? q.enunciado).replace(/\s+/g, " ");
  const head = soCauda ? "" : s.slice(0, +h);
  if (s.length <= +h + +t) { if (!soCauda || s.length <= 190) return console.log(+a + i, q.disciplina.slug, q.fundamento ? `[${q.fundamento.diploma?.apelido ?? ""} ${q.fundamento.rotulo}]` : "", s); if (soCauda) return console.log(+a + i, "…" + s.slice(-+t)); }
  console.log(+a + i, q.disciplina.slug, q.fundamento ? `[${q.fundamento.diploma?.apelido ?? ""} ${q.fundamento.rotulo}]` : "", soCauda ? "…" + s.slice(-+t) : `${head} … ${s.slice(-+t)}`);
});
