import "server-only";
import { prisma } from "./db";
import { addDias, diaKey, inicioDoDia } from "./dates";

// Serviço central de registro de estudo: toda ação do aluno passa por aqui e
// atualiza histórico, estatísticas diárias, cronograma, revisões e conquistas.

async function bumpDia(userId: string, inc: Partial<Record<"questoes" | "acertos" | "artigos" | "flashcards" | "minutos" | "atividades", number>>) {
  const dia = diaKey();
  await prisma.estatisticaDiaria.upsert({
    where: { userId_dia: { userId, dia } },
    create: { userId, dia, ...inc },
    update: Object.fromEntries(Object.entries(inc).map(([k, v]) => [k, { increment: v }])),
  });
}

export async function avancarAtividades(userId: string, tipo: string, diplomaId: string | null, numeroArtigo: number | null) {
  const hoje = inicioDoDia();
  const ativs = await prisma.atividade.findMany({
    where: {
      cronograma: { userId, ativo: true },
      data: { gte: hoje, lt: addDias(hoje, 1) },
      tipo: tipo === "QUESTOES" ? { in: ["QUESTOES", "REVISAO"] } : tipo,
      status: { in: ["PENDENTE", "EM_ANDAMENTO"] },
    },
  });
  for (const a of ativs) {
    if (a.diplomaId && diplomaId && a.diplomaId !== diplomaId) continue;
    if (a.diplomaId && !diplomaId) continue;
    if (numeroArtigo !== null && a.artigoIni !== null && a.artigoFim !== null && (numeroArtigo < a.artigoIni || numeroArtigo > a.artigoFim)) continue;
    const progresso = tipo === "SIMULADO" ? Math.max(a.meta, 1) : a.progresso + 1;
    const concluida = a.meta > 0 && progresso >= a.meta;
    await prisma.atividade.update({
      where: { id: a.id },
      data: { progresso, status: concluida ? "CONCLUIDA" : "EM_ANDAMENTO", concluidaEm: concluida ? new Date() : null },
    });
    if (concluida) await bumpDia(userId, { atividades: 1 });
    break; // uma atividade por ação
  }
}

export async function registrarResposta(opts: {
  userId: string; questaoId: string; resposta: string; correta: boolean; tempoSeg?: number; modo?: string; simuladoId?: string;
}) {
  const q = await prisma.questao.findUnique({
    where: { id: opts.questaoId },
    select: { diplomaId: true, fundamentoId: true, fundamento: { select: { numeroArtigo: true } }, dispositivos: { select: { dispositivo: { select: { numeroArtigo: true } } }, take: 1 } },
  });
  const r = await prisma.resposta.create({
    data: {
      userId: opts.userId, questaoId: opts.questaoId, resposta: opts.resposta, correta: opts.correta,
      tempoSeg: opts.tempoSeg, modo: opts.modo ?? "LIVRE", simuladoId: opts.simuladoId,
    },
  });
  const min = Math.min((opts.tempoSeg ?? 60) / 60, 10);
  await prisma.estudoLog.create({ data: { userId: opts.userId, tipo: "QUESTAO", refId: opts.questaoId, dispositivoId: q?.fundamentoId, minutos: min } });
  await bumpDia(opts.userId, { questoes: 1, acertos: opts.correta ? 1 : 0, minutos: min });
  const numArt = q?.fundamento?.numeroArtigo ?? q?.dispositivos[0]?.dispositivo.numeroArtigo ?? null;
  await avancarAtividades(opts.userId, "QUESTOES", q?.diplomaId ?? null, numArt);
  await verificarConquistas(opts.userId);
  return r;
}

export async function registrarLeitura(userId: string, artigoId: string, minutos = 1.5) {
  const art = await prisma.dispositivo.findUnique({ where: { id: artigoId }, select: { id: true, diplomaId: true, numeroArtigo: true, rotulo: true, diploma: { select: { apelido: true, nome: true } } } });
  if (!art) return;
  const ja = await prisma.leituraProgresso.findUnique({ where: { userId_dispositivoId: { userId, dispositivoId: artigoId } } });
  // evita contar a mesma leitura várias vezes no mesmo dia
  if (ja && diaKey(ja.ultimaEm) === diaKey()) return;
  await prisma.leituraProgresso.upsert({
    where: { userId_dispositivoId: { userId, dispositivoId: artigoId } },
    create: { userId, dispositivoId: artigoId },
    update: { vezes: { increment: 1 }, ultimaEm: new Date() },
  });
  await prisma.estudoLog.create({ data: { userId, tipo: "LEITURA", refId: artigoId, dispositivoId: artigoId, minutos } });
  await bumpDia(userId, { artigos: 1, minutos });
  await avancarAtividades(userId, "LEITURA", art.diplomaId, art.numeroArtigo);
  // Revisões programadas 24h / 7d / 30d na primeira leitura
  if (!ja) {
    const titulo = `${art.rotulo} — ${art.diploma.apelido ?? art.diploma.nome}`;
    const hoje = inicioDoDia();
    await prisma.revisaoProgramada.createMany({
      data: [1, 7, 30].map((c) => ({ userId, tipo: "ARTIGO", refId: artigoId, dispositivoId: artigoId, titulo, ciclo: c, dueDate: addDias(hoje, c) })),
    });
  }
  await verificarConquistas(userId);
}

export async function registrarFlashcard(userId: string, flashcardId: string, dispositivoId: string | null) {
  await prisma.estudoLog.create({ data: { userId, tipo: "FLASHCARD", refId: flashcardId, dispositivoId, minutos: 0.5 } });
  await bumpDia(userId, { flashcards: 1, minutos: 0.5 });
  await avancarAtividades(userId, "FLASHCARDS", null, null);
}

export async function registrarGenerico(userId: string, tipo: "MAPA" | "JURISPRUDENCIA" | "DOUTRINA" | "TABELA", refId: string, minutos = 3) {
  await prisma.estudoLog.create({ data: { userId, tipo, refId, minutos } });
  await bumpDia(userId, { minutos });
  await avancarAtividades(userId, tipo === "MAPA" ? "MAPA" : tipo === "JURISPRUDENCIA" ? "JURISPRUDENCIA" : "REVISAO", null, null);
}

export async function sequenciaDias(userId: string): Promise<number> {
  const dias = await prisma.estatisticaDiaria.findMany({ where: { userId }, select: { dia: true, questoes: true, artigos: true, flashcards: true, minutos: true }, orderBy: { dia: "desc" }, take: 400 });
  const ativos = new Set(dias.filter((d) => d.questoes + d.artigos + d.flashcards > 0 || d.minutos > 0).map((d) => d.dia));
  let n = 0;
  let cur = new Date();
  if (!ativos.has(diaKey(cur))) cur = addDias(cur, -1); // hoje ainda não estudou: conta até ontem
  while (ativos.has(diaKey(cur))) { n++; cur = addDias(cur, -1); }
  return n;
}

const CONQUISTAS = [
  { codigo: "Q100", nome: "100 questões", descricao: "Resolveu 100 questões.", icone: "🎯" },
  { codigo: "Q1000", nome: "1.000 questões", descricao: "Resolveu 1.000 questões.", icone: "🏹" },
  { codigo: "D7", nome: "7 dias seguidos", descricao: "Estudou 7 dias consecutivos.", icone: "🔥" },
  { codigo: "D30", nome: "30 dias seguidos", descricao: "Estudou 30 dias consecutivos.", icone: "🌋" },
  { codigo: "ACC90", nome: "90% em uma disciplina", descricao: "Aproveitamento ≥ 90% em uma disciplina (mín. 50 questões).", icone: "🏅" },
  { codigo: "EXT", nome: "Projeto extensivo concluído", descricao: "Concluiu todas as atividades de um projeto extensivo.", icone: "🎓" },
  { codigo: "LEI50", nome: "50 artigos lidos", descricao: "Leu 50 artigos diferentes.", icone: "📚" },
];
export { CONQUISTAS };

export async function verificarConquistas(userId: string) {
  const ja = new Set((await prisma.usuarioConquista.findMany({ where: { userId }, include: { conquista: true } })).map((c) => c.conquista.codigo));
  const ganhar: string[] = [];
  const total = await prisma.resposta.count({ where: { userId } });
  if (total >= 100 && !ja.has("Q100")) ganhar.push("Q100");
  if (total >= 1000 && !ja.has("Q1000")) ganhar.push("Q1000");
  if (!ja.has("D7") || !ja.has("D30")) {
    const seq = await sequenciaDias(userId);
    if (seq >= 7 && !ja.has("D7")) ganhar.push("D7");
    if (seq >= 30 && !ja.has("D30")) ganhar.push("D30");
  }
  if (!ja.has("LEI50") && (await prisma.leituraProgresso.count({ where: { userId } })) >= 50) ganhar.push("LEI50");
  if (!ja.has("ACC90") && total >= 50) {
    const porDisc = await prisma.resposta.findMany({ where: { userId }, select: { correta: true, questao: { select: { disciplinaId: true } } } });
    const agg: Record<string, [number, number]> = {};
    porDisc.forEach((r) => { const a = (agg[r.questao.disciplinaId] ??= [0, 0]); a[0]++; if (r.correta) a[1]++; });
    if (Object.values(agg).some(([n, c]) => n >= 50 && c / n >= 0.9)) ganhar.push("ACC90");
  }
  if (!ja.has("EXT")) {
    const exts = await prisma.cronograma.findMany({ where: { userId, tipo: "EXTENSIVO" }, select: { id: true } });
    for (const c of exts) {
      const [tot, pend] = await Promise.all([
        prisma.atividade.count({ where: { cronogramaId: c.id, status: { not: "REPROGRAMADA" } } }),
        prisma.atividade.count({ where: { cronogramaId: c.id, status: { notIn: ["REPROGRAMADA", "CONCLUIDA"] } } }),
      ]);
      if (tot > 0 && pend === 0) { ganhar.push("EXT"); break; }
    }
  }
  for (const codigo of ganhar) {
    const c = await prisma.conquista.findUnique({ where: { codigo } });
    if (!c) continue;
    await prisma.usuarioConquista.create({ data: { userId, conquistaId: c.id } });
    await prisma.notificacao.create({ data: { userId, tipo: "CONQUISTA", titulo: `Conquista: ${c.nome}`, mensagem: c.descricao, link: "/desafios" } });
  }
}
