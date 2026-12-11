import "server-only";
import { prisma } from "./db";
import { addDias, diaDaSemana, inicioDoDia, diaKey } from "./dates";
import { incidencia } from "./stats";

export type ConfigCronograma = {
  nome: string;
  tipo: "EXTENSIVO" | "RETA_FINAL";
  concursoId?: string | null;
  bancaId?: string | null;
  dataInicio: string; // YYYY-MM-DD
  dataProva?: string | null;
  diasReta?: number | null;
  horasDia: number;
  diasSemana: number[];
  disciplinas: { disciplinaId: string; peso: number; nivel: number; prioritaria: boolean }[];
  diplomas: { diplomaId: string; de?: number | null; ate?: number | null }[];
  ciclosRevisao: number[]; // ex.: [1, 7, 30]
};

type Bloco = { rIni: string; rFim: string; diplomaId: string; disciplinaId: string; apelido: string; ini: number; fim: number; artigos: number; chars: number; questoes: number; incid: number; temMapa: boolean; temJuris: boolean };
type Ativ = { data: Date; tipo: string; titulo: string; descricao?: string; disciplinaId?: string; diplomaId?: string; artigoIni?: number; artigoFim?: number; meta: number; minutos: number; cicloRevisao?: number };

const NIVEL_FATOR: Record<number, number> = { 1: 1.3, 2: 1, 3: 0.7 };

export async function gerarCronograma(userId: string, cfg: ConfigCronograma) {
  const inicio = new Date(`${cfg.dataInicio}T00:00:00-03:00`);
  const fimPadrao = cfg.tipo === "RETA_FINAL" ? addDias(inicio, (cfg.diasReta ?? 30) - 1) : addDias(inicio, 120);
  let fim = cfg.dataProva ? addDias(new Date(`${cfg.dataProva}T00:00:00-03:00`), -1) : fimPadrao;
  if (cfg.tipo === "RETA_FINAL" && cfg.diasReta && cfg.dataProva) fim = addDias(new Date(`${cfg.dataProva}T00:00:00-03:00`), -1);
  if (fim.getTime() - inicio.getTime() > 400 * 86400000) fim = addDias(inicio, 400);
  const dias: Date[] = [];
  for (let d = inicio; d <= fim; d = addDias(d, 1)) if (cfg.diasSemana.includes(diaDaSemana(d))) dias.push(d);
  if (!dias.length) throw new Error("Nenhum dia de estudo no período informado.");

  // ── Blocos de leitura a partir da base de legislação ──
  const pesoDisc = new Map(cfg.disciplinas.map((d) => [d.disciplinaId, d.peso * (NIVEL_FATOR[d.nivel] ?? 1) * (d.prioritaria ? 1.5 : 1)]));
  const inc = await incidencia({ incluirIneditas: true, bancaId: cfg.bancaId ?? undefined });
  const incConcurso = await incidencia({ bancaId: cfg.bancaId ?? undefined });
  const blocos: Bloco[] = [];
  for (const sel of cfg.diplomas) {
    const dip = await prisma.diploma.findUnique({ where: { id: sel.diplomaId } });
    if (!dip) continue;
    const arts = await prisma.dispositivo.findMany({
      where: { diplomaId: dip.id, tipo: "ARTIGO", revogado: false, ...(sel.de || sel.ate ? { numeroArtigo: { gte: sel.de ?? 0, lte: sel.ate ?? 99999 } } : {}) },
      orderBy: { ordem: "asc" }, include: { partesDoArt: { select: { texto: true, id: true } }, mapas: { select: { mapaId: true } }, jurisprudencias: { select: { jurisprudenciaId: true } } },
    });
    let cur: Bloco | null = null;
    for (const a of arts) {
      const chars = a.texto.length + a.partesDoArt.reduce((s, p) => s + p.texto.length, 0);
      if (!cur || cur.chars + chars > 3500 || cur.artigos >= 8) {
        if (cur) blocos.push(cur);
        cur = { rIni: a.rotulo.replace(/^Art\. /, ""), rFim: "", diplomaId: dip.id, disciplinaId: dip.disciplinaId, apelido: dip.apelido ?? dip.nome, ini: a.numeroArtigo ?? 0, fim: a.numeroArtigo ?? 0, artigos: 0, chars: 0, questoes: 0, incid: 0, temMapa: false, temJuris: false };
      }
      cur.fim = a.numeroArtigo ?? cur.fim;
      cur.rFim = a.rotulo.replace(/^Art\. /, "");
      cur.artigos++; cur.chars += chars;
      cur.questoes += inc.porArtigo.get(a.id)?.total ?? 0;
      cur.incid += incConcurso.porArtigo.get(a.id)?.total ?? 0;
      cur.temMapa ||= a.mapas.length > 0;
      cur.temJuris ||= a.jurisprudencias.length > 0;
    }
    if (cur) blocos.push(cur);
  }
  if (!blocos.length) throw new Error("Os diplomas selecionados ainda não têm texto importado.");

  // ── Ordenação ──
  let fila: Bloco[];
  if (cfg.tipo === "RETA_FINAL") {
    fila = [...blocos].sort((a, b) => (b.incid * 3 + b.questoes) * (pesoDisc.get(b.disciplinaId) ?? 1) - (a.incid * 3 + a.questoes) * (pesoDisc.get(a.disciplinaId) ?? 1));
  } else {
    const porDisc = new Map<string, Bloco[]>();
    blocos.forEach((b) => porDisc.set(b.disciplinaId, [...(porDisc.get(b.disciplinaId) ?? []), b]));
    const consumo = new Map<string, number>();
    fila = [];
    while (fila.length < blocos.length) {
      const cands = [...porDisc].filter(([, l]) => l.length);
      cands.sort(([a], [b]) => (consumo.get(a) ?? 0) / (pesoDisc.get(a) ?? 1) - (consumo.get(b) ?? 0) / (pesoDisc.get(b) ?? 1));
      const [k, l] = cands[0];
      fila.push(l.shift()!);
      consumo.set(k, (consumo.get(k) ?? 0) + 1);
    }
  }
  const temCards = (await prisma.flashcard.count({ where: { OR: [{ ownerId: null, status: "PUBLICADA" }, { ownerId: userId }] } })) > 0;

  // ── Distribuição nos dias ──
  const capacidade = Math.round(cfg.horasDia * 60);
  const atividades: Ativ[] = [];
  const revisoes = new Map<string, Ativ[]>(); // diaKey -> revisões
  let filaIdx = 0, ciclo = 1;
  dias.forEach((dia, n) => {
    let livre = capacidade;
    const push = (a: Omit<Ativ, "data">) => { atividades.push({ ...a, data: dia }); livre -= a.minutos; };
    if (temCards) push({ tipo: "FLASHCARDS", titulo: "Flashcards — fila diária", meta: 20, minutos: 15 });
    for (const r of revisoes.get(diaKey(dia)) ?? []) { if (livre < 10) break; push(r); }
    if (cfg.tipo === "RETA_FINAL" && n > 0 && n % 5 === 4 && livre >= 60) push({ tipo: "SIMULADO", titulo: "Simulado de treino (prioridade do edital)", meta: 30, minutos: 60 });
    while (livre >= 20) {
      if (filaIdx >= fila.length) { filaIdx = 0; ciclo++; }
      const b = fila[filaIdx++];
      const ref = b.rIni === b.rFim ? `${b.apelido}, art. ${b.rIni}` : `${b.apelido}, arts. ${b.rIni} a ${b.rFim}`;
      if (ciclo === 1) {
        const minLeit = Math.max(15, Math.round(b.chars / 450));
        push({ tipo: "LEITURA", titulo: `Leitura: ${ref}`, disciplinaId: b.disciplinaId, diplomaId: b.diplomaId, artigoIni: b.ini, artigoFim: b.fim, meta: b.artigos, minutos: minLeit });
        if (b.questoes) { const m = Math.min(30, b.questoes); push({ tipo: "QUESTOES", titulo: `Questões: ${ref}`, disciplinaId: b.disciplinaId, diplomaId: b.diplomaId, artigoIni: b.ini, artigoFim: b.fim, meta: m, minutos: Math.max(10, m * 2) }); }
        if (b.temJuris && n % 3 === 0) push({ tipo: "JURISPRUDENCIA", titulo: `Jurisprudência: ${ref}`, disciplinaId: b.disciplinaId, diplomaId: b.diplomaId, meta: 1, minutos: 15 });
        // revisões programadas deste bloco
        for (const c of cfg.ciclosRevisao) {
          const alvo = dias.find((d) => d >= addDias(dia, c));
          if (!alvo) continue;
          const k = diaKey(alvo);
          revisoes.set(k, [...(revisoes.get(k) ?? []), { data: alvo, tipo: "REVISAO", titulo: `Revisão (${c === 1 ? "24h" : `${c} dias`}): ${ref}`, disciplinaId: b.disciplinaId, diplomaId: b.diplomaId, artigoIni: b.ini, artigoFim: b.fim, meta: Math.min(10, Math.max(1, b.questoes)), minutos: 15, cicloRevisao: c }]);
        }
      } else {
        // revisão acumulada (ciclos seguintes): releitura dirigida + questões de revisão
        push({ tipo: "REVISAO", titulo: `Revisão acumulada (ciclo ${ciclo}): ${ref}`, disciplinaId: b.disciplinaId, diplomaId: b.diplomaId, artigoIni: b.ini, artigoFim: b.fim, meta: Math.min(20, Math.max(1, b.questoes)), minutos: 25 });
      }
    }
  });

  const cron = await prisma.cronograma.create({
    data: {
      userId, nome: cfg.nome, tipo: cfg.tipo, concursoId: cfg.concursoId || null, dataInicio: inicio, dataProva: cfg.dataProva ? new Date(`${cfg.dataProva}T00:00:00-03:00`) : null,
      horasDia: cfg.horasDia, diasSemana: cfg.diasSemana.join(","), configJson: JSON.stringify(cfg),
    },
  });
  await prisma.cronograma.updateMany({ where: { userId, id: { not: cron.id }, tipo: { in: ["EXTENSIVO", "RETA_FINAL", "PERSONALIZADO"] } }, data: { ativo: false } });
  for (let i = 0; i < atividades.length; i += 200) {
    await prisma.atividade.createMany({ data: atividades.slice(i, i + 200).map((a) => ({ ...a, cronogramaId: cron.id, dataOriginal: a.data })) });
  }
  return cron;
}

// Move atividades vencidas e não concluídas para os próximos dias de estudo, preservando o histórico.
export async function reprogramarPendentes(userId: string, cronogramaId: string) {
  const cron = await prisma.cronograma.findFirst({ where: { id: cronogramaId, userId } });
  if (!cron) return 0;
  const hoje = inicioDoDia();
  const atrasadas = await prisma.atividade.findMany({ where: { cronogramaId, data: { lt: hoje }, status: { in: ["PENDENTE", "EM_ANDAMENTO", "NAO_REALIZADA"] } }, orderBy: { data: "asc" } });
  const diasSemana = cron.diasSemana.split(",").map(Number);
  const extraPorDia = new Map<string, number>();
  let d = hoje;
  for (const a of atrasadas) {
    while (!diasSemana.includes(diaDaSemana(d)) || (extraPorDia.get(diaKey(d)) ?? 0) >= 3) d = addDias(d, 1);
    extraPorDia.set(diaKey(d), (extraPorDia.get(diaKey(d)) ?? 0) + 1);
    await prisma.atividade.update({ where: { id: a.id }, data: { status: "REPROGRAMADA" } });
    await prisma.atividade.create({ data: {
      cronogramaId, data: d, dataOriginal: a.dataOriginal, disciplinaId: a.disciplinaId, diplomaId: a.diplomaId, tipo: a.tipo, titulo: a.titulo, descricao: a.descricao,
      artigoIni: a.artigoIni, artigoFim: a.artigoFim, meta: a.meta, progresso: a.progresso, minutos: a.minutos, cicloRevisao: a.cicloRevisao, reprogramadaDeId: a.id,
    } });
  }
  return atrasadas.length;
}
