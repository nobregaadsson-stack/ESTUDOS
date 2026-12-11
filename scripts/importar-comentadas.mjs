/**
 * Importa questões extraídas de PDFs de "provas comentadas" (ver scripts/comentadas_pdf.py + filtrar-comentadas.py).
 *  - SÓ enunciado/alternativas/gabarito. O texto dos comentários dos professores NÃO é importado (direitos autorais).
 *  - Entram como PENDENTE_REVISAO (nada é publicado sem validação do admin) e o gabarito é EXTRAOFICIAL.
 *  - Também vincula ao concurso as questões PC-DF/PC-MA 2026 que já estavam no banco sem concurso (pela URL da fonte).
 * Uso: node scripts/importar-comentadas.mjs <final.json> <assuntos.txt> [--aplicar]
 */
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const [arq, assuntosArq, flag] = process.argv.slice(2); const aplicar = flag === "--aplicar";
const norm = (s) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const PROVAS = {
  "pcal-del-2023": { orgao: "PCAL", banca: "CEBRASPE", ano: 2023 },
  "pcrs-del-2025": { orgao: "PCRS", banca: "FUNDATEC", ano: 2025 },
  "pcsp-del-2023": { orgao: "PCSP", banca: "VUNESP", ano: 2023 },
};
const CARGO = "Delegado de Polícia";
const qs = JSON.parse(readFileSync(arq, "utf8"));
const map = new Map(readFileSync(assuntosArq, "utf8").split("\n").filter(Boolean).map((l) => { const [i, s, ...a] = l.split("|"); return [+i, { slug: s, assunto: a.join("|") }]; }));
const admin = await prisma.user.findFirst({ where: { role: "ADMIN" } });
const discs = new Map((await prisma.disciplina.findMany()).map((d) => [d.slug, d]));
const stats = { importar: 0, excluidas: 0, existentes: 0, erros: [] };

async function concursoDe(pid) {
  const m = PROVAS[pid]; const banca = await prisma.banca.findUnique({ where: { sigla: m.banca } });
  if (!banca) throw new Error("banca ausente " + m.banca);
  const ex = await prisma.concurso.findFirst({ where: { orgao: m.orgao, cargo: CARGO, ano: m.ano } });
  if (ex) return { id: ex.id, bancaId: banca.id };
  if (!aplicar) return { id: null, bancaId: banca.id };
  const c = await prisma.concurso.create({ data: { orgao: m.orgao, cargo: CARGO, ano: m.ano, carreira: "DELEGADO", bancaId: banca.id } });
  return { id: c.id, bancaId: banca.id };
}

const cache = {};
for (let i = 0; i < qs.length; i++) {
  const q = qs[i], a = map.get(i);
  if (!a) { stats.excluidas++; continue; }
  const d = discs.get(a.slug); if (!d) { stats.erros.push(`${i}: disciplina ${a.slug}`); continue; }
  const m = PROVAS[q.prova]; const c = (cache[q.prova] ??= await concursoDe(q.prova));
  const ce = !!q.assertiva;
  const busca = norm([q.enunciado ?? "", q.assertiva ?? "", ...Object.values(q.alternativas ?? {}), a.assunto].join(" ")).replace(/\s+/g, " ");
  const dupTxt = norm(q.assertiva ?? q.enunciado).replace(/[^a-z0-9]+/g, " ").trim().slice(0, 80);
  const dup = (await prisma.questao.findMany({ where: { busca: { contains: dupTxt.slice(0, 40) } }, select: { id: true, busca: true } })).find((x) => x.busca.replace(/[^a-z0-9]+/g, " ").includes(dupTxt));
  if (dup) { stats.existentes++; continue; }
  stats.importar++;
  if (!aplicar) continue;
  const tema = await prisma.tema.upsert({ where: { disciplinaId_nome: { disciplinaId: d.id, nome: a.assunto } }, create: { disciplinaId: d.id, nome: a.assunto }, update: {} });
  await prisma.questao.create({ data: {
    tipo: ce ? "CE" : "ME", enunciado: ce ? "Julgue o item a seguir." : q.enunciado, assertiva: ce ? q.assertiva : null, gabaritoCE: ce ? q.gabarito : null,
    origem: "CONCURSO", status: "PENDENTE_REVISAO", bancaId: c.bancaId, concursoId: c.id, ano: m.ano, cargo: CARGO, disciplinaId: d.id, dificuldade: 2,
    fonte: `Caderno de provas ${m.banca} / ${m.orgao} ${m.ano} (Delegado de Polícia), extraído de PDF de prova comentada. Gabarito EXTRAOFICIAL elaborado por terceiros: conferir com o gabarito oficial antes de publicar. Comentários do material não reproduzidos.`,
    createdById: admin.id, busca, temas: { create: [{ temaId: tema.id }] },
    alternativas: ce ? undefined : { create: Object.entries(q.alternativas).map(([l, t]) => ({ letra: l.toUpperCase(), texto: t, correta: l.toUpperCase() === q.gabarito })) },
  } });
}
console.log(JSON.stringify(stats));

// vínculo das questões PC-DF/PC-MA 2026 já existentes (sem concurso) com o respectivo concurso, pela URL da fonte
for (const [url, orgao] of [["pc_df_26_delegado", "PCDF"], ["pc_ma_26_delegado", "PCMA"]]) {
  const ids = await prisma.questao.findMany({ where: { concursoId: null, fonte: { contains: url } }, select: { id: true, bancaId: true } });
  console.log(orgao, "questões sem concurso com fonte", url, ":", ids.length);
  if (!aplicar || !ids.length) continue;
  let c = await prisma.concurso.findFirst({ where: { orgao, cargo: CARGO, ano: 2026 } });
  c ??= await prisma.concurso.create({ data: { orgao, cargo: CARGO, ano: 2026, carreira: "DELEGADO", bancaId: ids[0].bancaId } });
  const r = await prisma.questao.updateMany({ where: { id: { in: ids.map((x) => x.id) } }, data: { concursoId: c.id } });
  console.log("  vinculadas:", r.count);
}
await prisma.$disconnect();
