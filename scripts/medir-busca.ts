// Mede o tempo da pesquisa global (diagnóstico de desempenho). Uso: npx tsx scripts/medir-busca.ts
import { PrismaClient } from "@prisma/client";
import { idsPorTexto } from "../src/lib/indice-busca";
const p = new PrismaClient();
(async () => {
  for (const termo of ["prisao temporaria", "feminicidio", "servidor publico", "xyzzyx", "licitacao dispensa"]) {
    const t = Date.now();
    const ids = await idsPorTexto(p, termo.split(" "), 240);
    const ds = ids?.length ? await p.dispositivo.findMany({ where: { id: { in: ids } }, select: { rotulo: true, diploma: { select: { apelido: true } } } }) : [];
    console.log(termo.padEnd(20), String(ids?.length ?? "sem índice").padStart(4), "resultados", String(Date.now() - t).padStart(5), "ms |", ds.slice(0, 3).map((d) => `${d.diploma.apelido} ${d.rotulo}`).join("; "));
  }
  await p.$disconnect();
})();
