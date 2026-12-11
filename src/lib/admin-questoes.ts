import "server-only";
import { prisma } from "./db";
import { resolverDiploma } from "./diplomas";
import { normalize } from "./text";
import { findLoose } from "./text";

// Formato de entrada para cadastro/importação de questões.
export type QuestaoEntrada = {
  tipo?: "CE" | "ME"; enunciado?: string; assertiva?: string; gabarito?: string;
  alternativas?: { letra: string; texto: string; correta?: boolean; explicacao?: string }[];
  origem: "CONCURSO" | "INEDITA" | "IA"; banca?: string; ano?: number; concurso?: { orgao: string; cargo: string; ano?: number }; cargo?: string;
  disciplina: string; lei?: string; dispositivo?: string; trecho?: string; comentario?: string; pegadinha?: string; dificuldade?: number;
  temas?: string[]; fonte?: string; licenca?: string;
};

export async function criarQuestao(e: QuestaoEntrada, opts: { status: string; userId: string }) {
  const tipo = e.tipo === "ME" ? "ME" : "CE";
  if (!["CONCURSO", "INEDITA", "IA"].includes(e.origem)) throw new Error("origem inválida (CONCURSO, INEDITA ou IA)");
  if (e.origem === "CONCURSO" && (!e.banca || !e.ano || !e.fonte)) throw new Error("questão de CONCURSO exige banca, ano e fonte verificável");
  const disc = await prisma.disciplina.findFirst({ where: { OR: [{ slug: e.disciplina }, { id: e.disciplina }, { nome: e.disciplina }] } });
  if (!disc) throw new Error(`disciplina não encontrada: ${e.disciplina}`);
  const dip = e.lei ? (await prisma.diploma.findFirst({ where: { OR: [{ slug: e.lei }, { id: e.lei }] } })) ?? (await resolverDiploma(e.lei)) : null;
  if (e.lei && !dip) throw new Error(`lei não encontrada: ${e.lei}`);
  const disp = dip && e.dispositivo ? await prisma.dispositivo.findUnique({ where: { diplomaId_chave: { diplomaId: dip.id, chave: e.dispositivo } } }) : null;
  if (e.dispositivo && !disp) throw new Error(`dispositivo não encontrado: ${e.dispositivo}`);
  if (disp && e.trecho && !findLoose(disp.texto, e.trecho)) throw new Error("o trecho de fundamento não foi encontrado no texto do dispositivo");
  if (tipo === "CE" && (!e.assertiva || !["C", "E"].includes((e.gabarito ?? "").toUpperCase()))) throw new Error("questão CE exige assertiva e gabarito C ou E");
  if (tipo === "ME" && (!e.alternativas || e.alternativas.length < 2 || e.alternativas.filter((a) => a.correta).length !== 1)) throw new Error("questão ME exige alternativas com exatamente uma correta");
  const banca = e.banca ? await prisma.banca.findUnique({ where: { sigla: e.banca.toUpperCase() } }) : null;
  if (e.banca && !banca) throw new Error(`banca não cadastrada: ${e.banca}`);
  let concursoId: string | null = null;
  if (e.concurso) {
    const ex = await prisma.concurso.findFirst({ where: { orgao: e.concurso.orgao, cargo: e.concurso.cargo, ano: e.concurso.ano ?? e.ano ?? null } });
    concursoId = ex?.id ?? (await prisma.concurso.create({ data: { orgao: e.concurso.orgao, cargo: e.concurso.cargo, ano: e.concurso.ano ?? e.ano, carreira: "OUTRA", bancaId: banca?.id } })).id;
  }
  const temaIds: string[] = [];
  for (const t of e.temas ?? []) temaIds.push((await prisma.tema.upsert({ where: { disciplinaId_nome: { disciplinaId: disc.id, nome: t } }, create: { disciplinaId: disc.id, nome: t }, update: {} })).id);
  return prisma.questao.create({
    data: {
      tipo, enunciado: e.enunciado || (tipo === "CE" ? "Julgue o item a seguir." : "Assinale a alternativa correta."), assertiva: tipo === "CE" ? e.assertiva : null, gabaritoCE: tipo === "CE" ? e.gabarito!.toUpperCase() : null,
      origem: e.origem, status: opts.status, bancaId: banca?.id, concursoId, ano: e.ano ?? null, cargo: e.cargo ?? e.concurso?.cargo ?? null,
      disciplinaId: disc.id, diplomaId: dip?.id, dificuldade: Math.min(3, Math.max(1, e.dificuldade ?? 2)), fundamentoId: disp?.id, fundamentoTrecho: e.trecho || null,
      comentario: e.comentario || null, pegadinha: e.pegadinha || null, fonte: e.fonte || null, licenca: e.licenca || null, createdById: opts.userId,
      busca: normalize(`${e.enunciado ?? ""} ${e.assertiva ?? ""} ${(e.alternativas ?? []).map((a) => a.texto).join(" ")} ${(e.temas ?? []).join(" ")}`),
      dispositivos: disp ? { create: [{ dispositivoId: disp.id }] } : undefined,
      temas: { create: temaIds.map((temaId) => ({ temaId })) },
      alternativas: tipo === "ME" ? { create: e.alternativas!.map((a) => ({ letra: a.letra.toUpperCase(), texto: a.texto, correta: !!a.correta, explicacao: a.explicacao ?? null })) } : undefined,
    },
  });
}

// CSV (separador ;) para questões CE: assertiva;gabarito;origem;disciplina;lei;dispositivo;trecho;banca;ano;fonte;comentario;dificuldade;temas(|)
export function csvParaEntradas(csv: string): QuestaoEntrada[] {
  const linhas = csv.split(/\r?\n/).filter((l) => l.trim());
  const cab = linhas.shift()!.split(";").map((c) => c.trim().toLowerCase());
  const parse = (l: string) => { const out: string[] = []; let cur = "", q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ";" && !q) { out.push(cur); cur = ""; } else cur += ch; } out.push(cur); return out.map((x) => x.trim()); };
  return linhas.map((l) => {
    const v = Object.fromEntries(parse(l).map((x, i) => [cab[i], x]));
    return { tipo: "CE", assertiva: v.assertiva, gabarito: v.gabarito, origem: (v.origem || "INEDITA").toUpperCase() as QuestaoEntrada["origem"], disciplina: v.disciplina, lei: v.lei || undefined, dispositivo: v.dispositivo || undefined, trecho: v.trecho || undefined, banca: v.banca || undefined, ano: v.ano ? Number(v.ano) : undefined, fonte: v.fonte || undefined, comentario: v.comentario || undefined, dificuldade: v.dificuldade ? Number(v.dificuldade) : undefined, temas: v.temas ? v.temas.split("|").map((t) => t.trim()).filter(Boolean) : [] };
  });
}
