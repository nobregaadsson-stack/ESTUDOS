import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import { mdParaFormato } from "../src/lib/leis-md";
import { parseLegislacao, diffVersoes } from "../src/lib/legis-parser";
const p = new PrismaClient();
(async () => {
  for (const slug of ["cp", "cpp", "lei-7960", "lei-8072"]) {
    const novo = parseLegislacao(mdParaFormato(readFileSync(`${process.argv[2]}/p-${slug}.md`, "utf8")));
    const d = await p.diploma.findUnique({ where: { slug } });
    const pend = await p.diplomaVersao.findFirst({ where: { diplomaId: d!.id, status: "PENDENTE" } });
    const pub = await p.diplomaVersao.findFirst({ where: { diplomaId: d!.id, status: "PUBLICADA" } });
    const repo = parseLegislacao(pend!.textoBruto);
    const arts = (n: typeof novo) => n.filter((x) => x.tipo === "ARTIGO").length;
    const dup = novo.length - new Set(novo.map((n) => n.chave)).size;
    const r = diffVersoes(repo, novo), s = diffVersoes(parseLegislacao(pub!.textoBruto), novo);
    console.log(`== ${slug}: planalto ${novo.length} nós/${arts(novo)} arts (dup ${dup}); repo ${repo.length}/${arts(repo)} | repo→planalto +${r.incluidos.length} -${r.revogados.length} ~${r.alterados.length} notas ${r.soNotas} | seed→planalto ~${s.alterados.length} -${s.revogados.length}`);
    console.log("  só no planalto:", r.incluidos.map((x) => x.chave).slice(0, 25).join(" "));
    console.log("  revogados no planalto:", r.revogados.map((x) => x.chave).slice(0, 25).join(" "));
    for (const a of r.alterados.slice(0, 6)) console.log("  ~", a.chave, "| R:", a.antes.slice(0, 110).replace(/\n/g, " ⏎ "), "| P:", a.depois.slice(0, 110).replace(/\n/g, " ⏎ "));
    for (const a of s.alterados.slice(0, 4)) console.log("  seed~", a.chave, "| S:", a.antes.slice(0, 90).replace(/\n/g, " ⏎ "), "| P:", a.depois.slice(0, 90).replace(/\n/g, " ⏎ "));
  }
  await p.$disconnect();
})();
