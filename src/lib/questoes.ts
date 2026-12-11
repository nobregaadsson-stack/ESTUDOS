import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { rotuloCompleto } from "./legis-parser";

export type FiltrosQuestao = {
  lei?: string; artigo?: string; capitulo?: string; disciplina?: string; banca?: string; ano?: string; concurso?: string; cargo?: string;
  dificuldade?: string; situacao?: string; favoritas?: string; comentadas?: string; origem?: string; tema?: string; de?: string; ate?: string;
  tipo?: string; caderno?: string; modo?: string; q?: string; limite?: string;
};

export type QuestaoView = {
  id: string; tipo: string; enunciado: string; assertiva: string | null; alternativas: { letra: string; texto: string }[];
  origem: string; banca: string | null; ano: number | null; concurso: string | null; cargo: string | null; disciplina: string;
  diploma: string | null; diplomaSlug: string | null; dispositivo: string | null; artigoId: string | null; dificuldade: number; temas: string[];
  favorito: boolean; historico: { total: number; acertos: number; ultima: boolean | null }; comentarios: number;
};

export async function buscarQuestoes(userId: string, f: FiltrosQuestao): Promise<{ itens: QuestaoView[]; total: number }> {
  const where: Prisma.QuestaoWhereInput = { status: "PUBLICADA" };
  const and: Prisma.QuestaoWhereInput[] = [];
  if (f.lei) where.diploma = { slug: f.lei };
  if (f.disciplina) where.disciplinaId = f.disciplina;
  if (f.banca) where.bancaId = f.banca === "sem" ? null : f.banca;
  if (f.ano) where.ano = Number(f.ano);
  if (f.concurso) where.concursoId = f.concurso;
  if (f.cargo) where.cargo = f.cargo;
  if (f.origem) where.origem = f.origem;
  if (f.tipo === "ME" || f.tipo === "CE") where.tipo = f.tipo;
  if (f.tema) where.temas = { some: { temaId: f.tema } };
  if (f.caderno) where.cadernos = { some: { cadernoId: f.caderno, caderno: { userId } } };
  if (f.comentadas) where.comentarios = { some: {} };
  if (f.q) where.busca = { contains: f.q.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase() };
  if (f.artigo) and.push({ OR: [{ fundamentoId: f.artigo }, { fundamento: { artigoId: f.artigo } }, { dispositivos: { some: { dispositivo: { OR: [{ id: f.artigo }, { artigoId: f.artigo }] } } } }] });
  if (f.capitulo) and.push({ OR: [{ fundamento: { parentId: f.capitulo } }, { fundamento: { artigo: { parentId: f.capitulo } } }] });
  if (f.de || f.ate) and.push({ fundamento: { numeroArtigo: { gte: Number(f.de || 0), lte: Number(f.ate || 99999) } } });
  if (f.favoritas) {
    const favs = await prisma.favorito.findMany({ where: { userId, tipo: "QUESTAO" }, select: { refId: true } });
    and.push({ id: { in: favs.map((x) => x.refId) } });
  }
  // Situação do usuário (com base na última resposta)
  const respostas = await prisma.resposta.findMany({ where: { userId }, select: { questaoId: true, correta: true, createdAt: true }, orderBy: { createdAt: "asc" } });
  const hist = new Map<string, { total: number; acertos: number; ultima: boolean; ultimaEm: Date }>();
  for (const r of respostas) {
    const h = hist.get(r.questaoId) ?? { total: 0, acertos: 0, ultima: false, ultimaEm: r.createdAt };
    h.total++; if (r.correta) h.acertos++; h.ultima = r.correta; h.ultimaEm = r.createdAt;
    hist.set(r.questaoId, h);
  }
  const situacao = f.modo === "erros" ? "erradas" : f.modo === "nao-respondidas" ? "nao-respondidas" : f.modo === "revisao" ? "resolvidas" : f.situacao;
  if (situacao === "certas") and.push({ id: { in: [...hist].filter(([, h]) => h.ultima).map(([k]) => k) } });
  if (situacao === "erradas") and.push({ id: { in: [...hist].filter(([, h]) => !h.ultima).map(([k]) => k) } });
  if (situacao === "resolvidas") and.push({ id: { in: [...hist.keys()] } });
  if (situacao === "nao-respondidas") and.push({ id: { notIn: [...hist.keys()] } });
  if (and.length) where.AND = and;

  const qs = await prisma.questao.findMany({
    where,
    include: {
      alternativas: { orderBy: { letra: "asc" }, select: { letra: true, texto: true } },
      banca: { select: { sigla: true } }, concurso: { select: { orgao: true, cargo: true } }, disciplina: { select: { nome: true } },
      diploma: { select: { apelido: true, nome: true, slug: true, ordem: true } },
      fundamento: { select: { chave: true, ordem: true, tipo: true, id: true, artigoId: true } },
      temas: { select: { tema: { select: { nome: true } } } },
      _count: { select: { comentarios: true } },
    },
  });
  const favs = new Set((await prisma.favorito.findMany({ where: { userId, tipo: "QUESTAO", refId: { in: qs.map((q) => q.id) } }, select: { refId: true } })).map((x) => x.refId));

  let ordenadas = [...qs];
  const seq = (a: (typeof qs)[0], b: (typeof qs)[0]) => (a.diploma?.slug ?? "").localeCompare(b.diploma?.slug ?? "") || (a.fundamento?.ordem ?? 0) - (b.fundamento?.ordem ?? 0);
  if (f.modo === "aleatorio" || f.modo === "simulado") ordenadas.sort(() => Math.random() - 0.5);
  else if (f.modo === "revisao") ordenadas.sort((a, b) => {
    const ha = hist.get(a.id)!, hb = hist.get(b.id)!;
    return ha.acertos / ha.total - hb.acertos / hb.total || ha.ultimaEm.getTime() - hb.ultimaEm.getTime();
  });
  else ordenadas.sort(seq);
  const total = ordenadas.length;
  ordenadas = ordenadas.slice(0, Math.min(Number(f.limite) || 40, 200));

  return {
    total,
    itens: ordenadas.map((q) => {
      const h = hist.get(q.id);
      return {
        id: q.id, tipo: q.tipo, enunciado: q.enunciado, assertiva: q.assertiva, alternativas: q.alternativas, origem: q.origem,
        banca: q.banca?.sigla ?? null, ano: q.ano, concurso: q.concurso ? `${q.concurso.orgao} — ${q.concurso.cargo}` : null, cargo: q.cargo,
        disciplina: q.disciplina.nome, diploma: q.diploma?.apelido ?? q.diploma?.nome ?? null, diplomaSlug: q.diploma?.slug ?? null,
        dispositivo: q.fundamento ? rotuloCompleto(q.fundamento.chave) : null,
        artigoId: q.fundamento ? (q.fundamento.tipo === "ARTIGO" ? q.fundamento.id : q.fundamento.artigoId) : null,
        dificuldade: q.dificuldade, temas: q.temas.map((t) => t.tema.nome), favorito: favs.has(q.id),
        historico: { total: h?.total ?? 0, acertos: h?.acertos ?? 0, ultima: h ? h.ultima : null }, comentarios: q._count.comentarios,
      };
    }),
  };
}

export async function opcoesFiltro() {
  const [diplomas, disciplinas, bancas, concursos, temas, anos, cargos] = await Promise.all([
    prisma.diploma.findMany({ where: { questoes: { some: {} } }, select: { slug: true, apelido: true, nome: true, ementa: true }, orderBy: { nome: "asc" } }),
    prisma.disciplina.findMany({ where: { questoes: { some: {} } }, select: { id: true, nome: true }, orderBy: { ordem: "asc" } }),
    prisma.banca.findMany({ select: { id: true, sigla: true }, orderBy: { sigla: "asc" } }),
    prisma.concurso.findMany({ select: { id: true, orgao: true, cargo: true, ano: true }, orderBy: { ano: "desc" } }),
    prisma.tema.findMany({ where: { questoes: { some: {} } }, select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
    prisma.questao.findMany({ where: { ano: { not: null } }, select: { ano: true }, distinct: ["ano"], orderBy: { ano: "desc" } }),
    prisma.questao.findMany({ where: { cargo: { not: null } }, select: { cargo: true }, distinct: ["cargo"], orderBy: { cargo: "asc" } }),
  ]);
  return { diplomas, disciplinas, bancas, concursos, temas, anos: anos.map((a) => a.ano!), cargos: cargos.map((c) => c.cargo!) };
}
