// Cria (ou reconstrói) o índice de texto completo da pesquisa global. Uso: npm run busca:indexar [-- --remover]
import { PrismaClient } from "@prisma/client";
import { criarIndiceBusca, removerIndiceBusca } from "../src/lib/indice-busca";
const p = new PrismaClient();
(async () => {
  const t = Date.now();
  if (process.argv.includes("--remover")) {
    await removerIndiceBusca(p);
    console.log("Índice de busca removido.");
    return p.$disconnect();
  }
  await criarIndiceBusca(p, { reconstruir: true });
  console.log(`Índice de busca reconstruído em ${Math.round((Date.now() - t) / 1000)}s.`);
  await p.$disconnect();
})().catch(async (e) => { console.error(e); await p.$disconnect(); process.exit(1); });
