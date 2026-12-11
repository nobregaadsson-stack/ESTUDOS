import type { PrismaClient, Prisma } from "@prisma/client";
import { parseLegislacao, type ParsedNode } from "./legis-parser";
import { normalize, semNotas } from "./text";

type Tx = PrismaClient | Prisma.TransactionClient;

// Grava a árvore de dispositivos de um diploma. Dispositivos existentes (mesma chave) são
// atualizados — preservando ids e, portanto, os vínculos com questões, anotações e estatísticas.
// Dispositivos que deixaram de existir no novo texto são marcados como revogados (nunca apagados).
// opts.complementacao: o texto anterior era parcial (trechos selecionados); os dispositivos que só agora
// entram não são "alterações" da lei e não recebem a marca de alterado.
export async function gravarDispositivos(db: Tx, diplomaId: string, raw: string, opts: { alteradoEm?: Date; complementacao?: boolean } = {}) {
  const nodes = parseLegislacao(raw);
  const existentes = new Map((await db.dispositivo.findMany({ where: { diplomaId } })).map((d) => [d.chave, d]));
  const idPorTmp = new Map<number, string>();
  const vistos = new Set<string>();
  let alterados = 0, incluidos = 0;
  for (const n of nodes) {
    const parentId = n.parentTmp ? idPorTmp.get(n.parentTmp) ?? null : null;
    const artigoId = n.artigoTmp ? idPorTmp.get(n.artigoTmp) ?? null : null;
    const data = {
      parentId, artigoId, tipo: n.tipo, rotulo: n.rotulo, numeroArtigo: n.numeroArtigo, texto: n.texto, rubrica: n.rubrica,
      revogado: n.revogado, ordem: n.ordem, busca: normalize(`${n.rotulo} ${n.rubrica ?? ""} ${n.texto}`),
    };
    const ex = existentes.get(n.chave);
    if (ex) {
      const mudou = semNotas(ex.texto) !== semNotas(n.texto) || ex.revogado !== n.revogado;
      await db.dispositivo.update({ where: { id: ex.id }, data: { ...data, ...(mudou ? { alteradoEm: opts.alteradoEm ?? new Date() } : {}) } });
      if (mudou) alterados++;
      idPorTmp.set(n.tmp, ex.id);
    } else {
      const c = await db.dispositivo.create({ data: { diplomaId, chave: n.chave, ...data, ...(existentes.size && !opts.complementacao ? { alteradoEm: opts.alteradoEm ?? new Date() } : {}) } });
      idPorTmp.set(n.tmp, c.id);
      incluidos++;
    }
    vistos.add(n.chave);
  }
  let revogados = 0;
  for (const [chave, d] of existentes) {
    if (!vistos.has(chave) && !d.revogado) {
      await db.dispositivo.update({ where: { id: d.id }, data: { revogado: true, alteradoEm: opts.alteradoEm ?? new Date() } });
      revogados++;
    }
  }
  return { nodes: nodes as ParsedNode[], incluidos, alterados, revogados };
}
