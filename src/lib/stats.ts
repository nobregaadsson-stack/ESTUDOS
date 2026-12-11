import "server-only";
import { prisma } from "./db";
import { addDias, diaKey, inicioDoDia } from "./dates";
import { rotuloCompleto } from "./legis-parser";
import { normalize } from "./text";
import { rotuloLei } from "./rotulo-lei";

type Disp = { id: string; tipo: string; artigoId: string | null };
export const artigoDe = (d: Disp | null | undefined) => (d ? (d.tipo === "ARTIGO" ? d.id : d.artigoId) : null);

export type Agg = { key: string; label: string; total: number; acertos: number; acc: number; tempoMedio: number | null; extra?: string };

function agg(map: Map<string, Agg>, key: string | null | undefined, label: string, correta: boolean, tempo: number | null, extra?: string) {
  if (!key) return;
  const a = map.get(key) ?? { key, label, total: 0, acertos: 0, acc: 0, tempoMedio: null, extra, _t: 0, _n: 0 } as Agg & { _t: number; _n: number };
  a.total++;
  if (correta) a.acertos++;
  const x = a as Agg & { _t: number; _n: number };
  if (tempo) { x._t = (x._t ?? 0) + tempo; x._n = (x._n ?? 0) + 1; }
  map.set(key, a);
}
function fin(map: Map<string, Agg>) {
  return [...map.values()]
    .map((a) => { const x = a as Agg & { _t?: number; _n?: number }; return { key: a.key, label: a.label, total: a.total, acertos: a.acertos, acc: a.total ? a.acertos / a.total : 0, tempoMedio: x._n ? (x._t ?? 0) / x._n : null, extra: a.extra }; })
    .sort((a, b) => b.total - a.total);
}

export async function desempenho(userId: string, desde?: Date) {
  const rs = await prisma.resposta.findMany({
    where: { userId, ...(desde ? { createdAt: { gte: desde } } : {}) },
    select: {
      correta: true, tempoSeg: true, createdAt: true, questaoId: true,
      questao: {
        select: {
          ano: true, dificuldade: true, cargo: true,
          disciplina: { select: { id: true, nome: true } },
          diploma: { select: { id: true, nome: true, apelido: true, slug: true } },
          banca: { select: { id: true, sigla: true } },
          concurso: { select: { id: true, orgao: true, cargo: true, ano: true } },
          fundamento: { select: { id: true, tipo: true, artigoId: true, chave: true, numeroArtigo: true, diplomaId: true, parent: { select: { rubrica: true, rotulo: true, tipo: true } } } },
          temas: { select: { tema: { select: { id: true, nome: true } } } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  const by = {
    disciplina: new Map<string, Agg>(), diploma: new Map<string, Agg>(), artigo: new Map<string, Agg>(), capitulo: new Map<string, Agg>(),
    tema: new Map<string, Agg>(), banca: new Map<string, Agg>(), concurso: new Map<string, Agg>(), ano: new Map<string, Agg>(), dificuldade: new Map<string, Agg>(),
  };
  const artigoIds = new Set<string>();
  rs.forEach((r) => { const a = artigoDe(r.questao.fundamento); if (a) artigoIds.add(a); });
  const artigos = new Map((await prisma.dispositivo.findMany({ where: { id: { in: [...artigoIds] } }, select: { id: true, rotulo: true, rubrica: true, diploma: { select: { apelido: true, nome: true, slug: true } }, parent: { select: { id: true, rotulo: true, rubrica: true } } } })).map((a) => [a.id, a]));

  for (const r of rs) {
    const q = r.questao, c = r.correta, t = r.tempoSeg;
    agg(by.disciplina, q.disciplina.id, q.disciplina.nome, c, t);
    agg(by.diploma, q.diploma?.id, q.diploma ? rotuloLei(q.diploma) : "", c, t, q.diploma?.slug);
    const aid = artigoDe(q.fundamento);
    const art = aid ? artigos.get(aid) : null;
    if (art) {
      agg(by.artigo, art.id, `${art.rotulo}${art.rubrica ? " (" + art.rubrica + ")" : ""} — ${art.diploma.apelido ?? art.diploma.nome}`, c, t, art.diploma.slug);
      if (art.parent) agg(by.capitulo, art.parent.id, `${art.parent.rotulo}${art.parent.rubrica ? " — " + art.parent.rubrica : ""} (${art.diploma.apelido ?? art.diploma.nome})`, c, t);
    }
    q.temas.forEach((tm) => agg(by.tema, tm.tema.id, tm.tema.nome, c, t));
    agg(by.banca, q.banca?.id ?? "sem", q.banca?.sigla ?? "Sem banca (inéditas/IA)", c, t);
    if (q.concurso) agg(by.concurso, q.concurso.id, `${q.concurso.orgao} — ${q.concurso.cargo}${q.concurso.ano ? " (" + q.concurso.ano + ")" : ""}`, c, t);
    agg(by.ano, String(q.ano ?? "s/ano"), q.ano ? String(q.ano) : "Sem ano", c, t);
    agg(by.dificuldade, String(q.dificuldade), ["", "Fácil", "Média", "Difícil"][q.dificuldade] ?? "?", c, t);
  }
  const total = rs.length, acertos = rs.filter((r) => r.correta).length;
  const tempos = rs.filter((r) => r.tempoSeg).map((r) => r.tempoSeg!);
  return {
    total, acertos, acc: total ? acertos / total : 0,
    tempoMedio: tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null,
    disciplina: fin(by.disciplina), diploma: fin(by.diploma), artigo: fin(by.artigo), capitulo: fin(by.capitulo), tema: fin(by.tema),
    banca: fin(by.banca), concurso: fin(by.concurso), ano: fin(by.ano).sort((a, b) => a.label.localeCompare(b.label)), dificuldade: fin(by.dificuldade),
    respostas: rs,
  };
}

export async function evolucao(userId: string, dias = 30) {
  const ini = addDias(inicioDoDia(), -(dias - 1));
  const st = await prisma.estatisticaDiaria.findMany({ where: { userId, dia: { gte: diaKey(ini) } } });
  const map = new Map(st.map((s) => [s.dia, s]));
  return Array.from({ length: dias }, (_, i) => {
    const d = addDias(ini, i);
    const k = diaKey(d);
    const s = map.get(k);
    return { dia: k.slice(5).split("-").reverse().join("/"), questoes: s?.questoes ?? 0, acertos: s?.acertos ?? 0, acc: s && s.questoes ? Math.round((s.acertos / s.questoes) * 100) : null, minutos: Math.round(s?.minutos ?? 0), artigos: s?.artigos ?? 0 };
  });
}

export async function evolucaoMensal(userId: string) {
  const st = await prisma.estatisticaDiaria.findMany({ where: { userId } });
  const m = new Map<string, { mes: string; questoes: number; acertos: number; minutos: number }>();
  st.forEach((s) => {
    const k = s.dia.slice(0, 7);
    const a = m.get(k) ?? { mes: k.split("-").reverse().join("/"), questoes: 0, acertos: 0, minutos: 0 };
    a.questoes += s.questoes; a.acertos += s.acertos; a.minutos += s.minutos;
    m.set(k, a);
  });
  return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, v]) => ({ ...v, acc: v.questoes ? Math.round((v.acertos / v.questoes) * 100) : null, minutos: Math.round(v.minutos) }));
}

// ─── Incidência (Raio-X / Legislação Decodificada) — calculada SOMENTE a partir das questões cadastradas ───
export type FiltroIncidencia = { diplomaId?: string; bancaId?: string; carreira?: string; concursoId?: string; incluirIneditas?: boolean; anoIni?: number; anoFim?: number; disciplinaId?: string; cargo?: string };

export async function incidencia(f: FiltroIncidencia) {
  const origens = f.incluirIneditas ? ["CONCURSO", "INEDITA", "IA"] : ["CONCURSO"];
  const qs = await prisma.questao.findMany({
    where: {
      status: "PUBLICADA", origem: { in: origens },
      ...(f.diplomaId ? { diplomaId: f.diplomaId } : {}),
      ...(f.disciplinaId ? { disciplinaId: f.disciplinaId } : {}),
      ...(f.bancaId ? { bancaId: f.bancaId } : {}),
      ...(f.cargo ? { cargo: f.cargo } : {}),
      ...(f.concursoId ? { concursoId: f.concursoId } : {}),
      ...(f.carreira ? { concurso: { carreira: f.carreira } } : {}),
      ...(f.anoIni || f.anoFim ? { ano: { gte: f.anoIni ?? 0, lte: f.anoFim ?? 9999 } } : {}),
    },
    select: {
      id: true, ano: true, origem: true, diplomaId: true,
      banca: { select: { sigla: true } },
      concurso: { select: { id: true, orgao: true, cargo: true, ano: true, carreira: true } },
      disciplina: { select: { nome: true } },
      fundamento: { select: { id: true, tipo: true, artigoId: true } },
      dispositivos: { select: { dispositivo: { select: { id: true, tipo: true, artigoId: true } } } },
    },
  });
  type Inc = { total: number; porBanca: Record<string, number>; concursos: Map<string, { nome: string; ano: number | null }>; anos: Record<string, number> };
  const porArtigo = new Map<string, Inc>();
  const porAno: Record<string, number> = {}, porBanca: Record<string, number> = {}, porDisciplina: Record<string, number> = {}, porCarreira: Record<string, number> = {};
  let anoMin = Infinity, anoMax = -Infinity;
  for (const q of qs) {
    const arts = new Set<string>();
    const a0 = artigoDe(q.fundamento); if (a0) arts.add(a0);
    q.dispositivos.forEach((d) => { const a = artigoDe(d.dispositivo); if (a) arts.add(a); });
    const banca = q.banca?.sigla ?? (q.origem === "CONCURSO" ? "Banca não informada" : "Inédita/IA");
    for (const a of arts) {
      const inc: Inc = porArtigo.get(a) ?? { total: 0, porBanca: {}, concursos: new Map(), anos: {} };
      inc.total++;
      inc.porBanca[banca] = (inc.porBanca[banca] ?? 0) + 1;
      if (q.concurso) inc.concursos.set(q.concurso.id, { nome: `${q.concurso.orgao} — ${q.concurso.cargo}`, ano: q.concurso.ano });
      if (q.ano) inc.anos[q.ano] = (inc.anos[q.ano] ?? 0) + 1;
      porArtigo.set(a, inc);
    }
    if (q.ano) { porAno[q.ano] = (porAno[q.ano] ?? 0) + 1; anoMin = Math.min(anoMin, q.ano); anoMax = Math.max(anoMax, q.ano); }
    porBanca[banca] = (porBanca[banca] ?? 0) + 1;
    porDisciplina[q.disciplina.nome] = (porDisciplina[q.disciplina.nome] ?? 0) + 1;
    if (q.concurso) porCarreira[q.concurso.carreira] = (porCarreira[q.concurso.carreira] ?? 0) + 1;
  }
  return {
    totalQuestoes: qs.length, porArtigo, porAno, porBanca, porDisciplina, porCarreira,
    periodo: Number.isFinite(anoMin) ? `${anoMin}–${anoMax}` : null, origens,
  };
}

// ─── Recomendações inteligentes (baseadas no desempenho real do aluno) ───
export type Recomendacao = { tipo: string; texto: string; href: string; prioridade: number };

export async function recomendacoes(userId: string): Promise<Recomendacao[]> {
  const d = await desempenho(userId);
  const recs: Recomendacao[] = [];
  const media = d.acc;
  for (const a of d.artigo.filter((x) => x.total >= 3 && x.acc < 0.6).slice(0, 3)) {
    recs.push({ tipo: "ARTIGO", prioridade: 1 - a.acc, texto: `Você teve ${Math.round(a.acc * 100)}% de aproveitamento em ${a.total} questões sobre ${a.label}. Recomendamos reler o dispositivo e refazer as questões erradas.`, href: `/vade-mecum/${a.extra}/${a.key}` });
  }
  for (const t of d.tema.filter((x) => x.total >= 3 && x.acc < 0.6).slice(0, 2)) {
    recs.push({ tipo: "TEMA", prioridade: 0.9 - t.acc, texto: `Aproveitamento de ${Math.round(t.acc * 100)}% no tema "${t.label}". Reforce com o modo de erros.`, href: `/questoes?modo=erros&tema=${t.key}` });
  }
  if (d.total >= 10) for (const disc of d.disciplina.filter((x) => x.total >= 5 && x.acc < media - 0.1)) {
    recs.push({ tipo: "DISCIPLINA", prioridade: 0.7, texto: `${disc.label} está abaixo da sua média geral (${Math.round(disc.acc * 100)}% vs ${Math.round(media * 100)}%).`, href: `/questoes?disciplina=${disc.key}&modo=revisao` });
  }
  // padrões: disciplina boa, mas capítulo específico ruim
  for (const disc of d.disciplina.filter((x) => x.total >= 10 && x.acc >= 0.7)) {
    const fraco = d.capitulo.find((c) => c.total >= 4 && c.acc < disc.acc - 0.2);
    if (fraco) recs.push({ tipo: "PADRAO", prioridade: 0.8, texto: `Seu aproveitamento geral em ${disc.label} é de ${Math.round(disc.acc * 100)}%, mas em ${fraco.label} cai para ${Math.round(fraco.acc * 100)}%. Sugerimos um bloco de reforço específico.`, href: `/estatisticas` });
  }
  const atrasadas = await prisma.revisaoProgramada.count({ where: { userId, concluidaEm: null, dueDate: { lt: inicioDoDia() } } });
  if (atrasadas) recs.push({ tipo: "REVISAO", prioridade: 0.95, texto: `Você tem ${atrasadas} revisão(ões) programada(s) atrasada(s).`, href: "/cronogramas#revisoes" });
  // artigos com questões e nunca lidos
  const lidos = new Set((await prisma.leituraProgresso.findMany({ where: { userId }, select: { dispositivoId: true } })).map((l) => l.dispositivoId));
  const inc = await incidencia({ incluirIneditas: true });
  const top = [...inc.porArtigo.entries()].filter(([id]) => !lidos.has(id)).sort((a, b) => b[1].total - a[1].total).slice(0, 2);
  if (top.length) {
    const arts = await prisma.dispositivo.findMany({ where: { id: { in: top.map((t) => t[0]) } }, select: { id: true, rotulo: true, rubrica: true, diploma: { select: { slug: true, apelido: true, nome: true } } } });
    for (const a of arts) recs.push({ tipo: "NAO_ESTUDADO", prioridade: 0.5, texto: `Ainda não estudado: ${a.rotulo}${a.rubrica ? " (" + a.rubrica + ")" : ""} — ${a.diploma.apelido ?? a.diploma.nome}, dispositivo com questões cadastradas na base.`, href: `/legislacao/${a.diploma.slug}#${a.id}` });
  }
  // revisão de conteúdos lidos há mais tempo
  const antigos = await prisma.leituraProgresso.findMany({ where: { userId, ultimaEm: { lt: addDias(new Date(), -30) } }, take: 1, orderBy: { ultimaEm: "asc" }, include: { dispositivo: { select: { rotulo: true, diploma: { select: { slug: true, apelido: true } } } } } });
  antigos.forEach((l) => recs.push({ tipo: "ANTIGO", prioridade: 0.4, texto: `Você leu ${l.dispositivo.rotulo} (${l.dispositivo.diploma.apelido}) há mais de 30 dias. Uma revisão rápida ajuda a consolidar.`, href: `/legislacao/${l.dispositivo.diploma.slug}#${l.dispositivoId}` }));
  return recs.sort((a, b) => b.prioridade - a.prioridade).slice(0, 6);
}

export { rotuloCompleto };


// ─── Raio-X por cargo: disciplinas e assuntos mais cobrados nas questões cadastradas + desempenho do aluno ───
export type RaioXAssunto = { nome: string; slug: string | null; questoes: number; relDisc: number; relGeral: number; resp: number; acc: number | null; ultimo: Date | null };
export type RaioXDisciplina = { id: string; nome: string; questoes: number; relGeral: number; resp: number; acc: number | null; ultimo: Date | null; assuntos: RaioXAssunto[] };

export async function raioXCargo(userId: string, f: { cargo?: string; bancaId?: string; anoIni?: number; anoFim?: number; incluirIneditas?: boolean }) {
  const origens = f.incluirIneditas ? ["CONCURSO", "INEDITA", "IA"] : ["CONCURSO"];
  const qs = await prisma.questao.findMany({
    where: {
      status: "PUBLICADA", origem: { in: origens },
      ...(f.cargo ? { cargo: f.cargo } : {}), ...(f.bancaId ? { bancaId: f.bancaId } : {}),
      ...(f.anoIni || f.anoFim ? { ano: { gte: f.anoIni ?? 0, lte: f.anoFim ?? 9999 } } : {}),
    },
    select: { id: true, disciplinaId: true, enunciado: true, assertiva: true, diploma: { select: { slug: true, apelido: true, nome: true } }, disciplina: { select: { nome: true, ordem: true } }, temas: { select: { tema: { select: { id: true, nome: true } } }, take: 1 } },
  });
  // Assunto = lei vinculada à questão; sem vínculo, a única lei de destaque citada pelo nome no enunciado/assertiva.
  const destaques = await prisma.diploma.findMany({ where: { destaque: true, ativo: true }, select: { slug: true, apelido: true, nome: true } });
  const nomes = destaques.map((d) => ({ d, chaves: [d.apelido, d.nome.replace(/\s*\(.*\)\s*$/, "")].filter((x): x is string => !!x && x.length >= 8).map((x) => normalize(x)) })).filter((x) => x.chaves.length);
  const assuntoDe = (q: (typeof qs)[number]) => {
    if (q.temas[0]) return { chave: `tema:${q.temas[0].tema.id}`, slug: null as string | null, nome: q.temas[0].tema.nome };
    if (q.diploma) return { chave: q.diploma.slug, slug: q.diploma.slug as string | null, nome: rotuloLei(q.diploma) };
    const t = normalize(`${q.enunciado} ${q.assertiva ?? ""}`);
    const achou = nomes.filter((n) => n.chaves.some((c) => t.includes(c)));
    return achou.length === 1 ? { chave: achou[0].d.slug, slug: achou[0].d.slug as string | null, nome: rotuloLei(achou[0].d) } : { chave: "_", slug: null, nome: "Sem assunto identificado" };
  };
  const resp = await prisma.resposta.findMany({ where: { userId, questaoId: { in: qs.map((q) => q.id) } }, select: { questaoId: true, correta: true, createdAt: true } });
  const rPorQ = new Map<string, { n: number; ok: number; ultimo: Date }>();
  for (const r of resp) {
    const x = rPorQ.get(r.questaoId) ?? { n: 0, ok: 0, ultimo: r.createdAt };
    x.n++; if (r.correta) x.ok++; if (r.createdAt > x.ultimo) x.ultimo = r.createdAt;
    rPorQ.set(r.questaoId, x);
  }
  const agg = () => ({ questoes: 0, resp: 0, ok: 0, ultimo: null as Date | null });
  const soma = (a: ReturnType<typeof agg>, id: string) => {
    a.questoes++;
    const r = rPorQ.get(id);
    if (r) { a.resp += r.n; a.ok += r.ok; if (!a.ultimo || r.ultimo > a.ultimo) a.ultimo = r.ultimo; }
  };
  const total = qs.length;
  const discs = new Map<string, { nome: string; ordem: number; a: ReturnType<typeof agg>; ass: Map<string, { nome: string; slug: string | null; a: ReturnType<typeof agg> }> }>();
  for (const q of qs) {
    const d = discs.get(q.disciplinaId) ?? { nome: q.disciplina.nome, ordem: q.disciplina.ordem, a: agg(), ass: new Map() };
    soma(d.a, q.id);
    const as = assuntoDe(q);
    const k = normalize(as.nome);
    const x = d.ass.get(k) ?? { nome: as.nome, slug: as.slug, a: agg() };
    soma(x.a, q.id);
    d.ass.set(k, x); discs.set(q.disciplinaId, d);
  }
  const pct = (n: number, t: number) => (t ? (n / t) * 100 : 0);
  const lista: RaioXDisciplina[] = [...discs.entries()].map(([id, d]) => ({
    id, nome: d.nome, questoes: d.a.questoes, relGeral: pct(d.a.questoes, total), resp: d.a.resp, acc: d.a.resp ? Math.round((d.a.ok / d.a.resp) * 100) : null, ultimo: d.a.ultimo,
    assuntos: [...d.ass.values()].map((x) => ({ nome: x.nome, slug: x.slug, questoes: x.a.questoes, relDisc: pct(x.a.questoes, d.a.questoes), relGeral: pct(x.a.questoes, total), resp: x.a.resp, acc: x.a.resp ? Math.round((x.a.ok / x.a.resp) * 100) : null, ultimo: x.a.ultimo }))
      .sort((a, b) => (a.nome === "Sem assunto identificado" ? 1 : 0) - (b.nome === "Sem assunto identificado" ? 1 : 0) || b.questoes - a.questoes),
  })).sort((a, b) => b.questoes - a.questoes);
  const resTotal = resp.length, okTotal = resp.filter((r) => r.correta).length;
  return { total, disciplinas: lista, desempenhoGeral: resTotal ? Math.round((okTotal / resTotal) * 100) : null, respostas: resTotal };
}
