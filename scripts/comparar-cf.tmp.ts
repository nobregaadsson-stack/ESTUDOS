import { readFileSync, writeFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { mdParaFormato } from "../src/lib/leis-md";
import { parseLegislacao, diffVersoes } from "../src/lib/legis-parser";
const p = new PrismaClient();
const semNotas = (t: string) => t.replace(/\((?:[^()]*\([^()]*\))*[^()]*\)/g, " ").replace(/[“”"«»]/g, "").replace(/\s+/g, " ").replace(/\s([,.;:])/g, "$1").trim().toLowerCase();
(async () => {
  const md = readFileSync(process.argv[2], "utf8");
  const corte = md.search(/^# ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS/m);
  const partes = { cf: mdParaFormato(md.slice(0, corte)), adct: mdParaFormato(md.slice(corte)) };
  for (const [slug, raw] of Object.entries(partes)) {
    writeFileSync(`${process.argv[3]}/${slug}-planalto.txt`, raw);
    const d = await p.diploma.findUnique({ where: { slug } });
    const v = await p.diplomaVersao.findFirst({ where: { diplomaId: d!.id, status: slug === "cf" ? "PENDENTE" : "PUBLICADA" }, orderBy: { numero: "desc" } });
    const novo = parseLegislacao(raw), repo = parseLegislacao(v!.textoBruto);
    const arts = (n: typeof novo) => n.filter((x) => x.tipo === "ARTIGO").length;
    const diff = diffVersoes(repo, novo);
    const reais = diff.alterados.filter((a) => semNotas(a.antes) !== semNotas(a.depois));
    console.log(`== ${slug}: planalto ${novo.length} nós/${arts(novo)} arts; repo ${repo.length}/${arts(repo)}; +${diff.incluidos.length} -${diff.revogados.length} ~${diff.alterados.length} (sem notas: ${reais.length})`);
    console.log("  incluídos:", diff.incluidos.map((x) => x.chave).slice(0, 60).join(" "));
    console.log("  ausentes:", diff.revogados.map((x) => x.chave).slice(0, 60).join(" "));
    for (const a of reais.slice(0, 25)) console.log("  ~", a.chave, "\n     R:", semNotas(a.antes).slice(0, 150), "\n     P:", semNotas(a.depois).slice(0, 150));
  }
  await p.$disconnect();
})();
