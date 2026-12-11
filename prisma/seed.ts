import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { readFileSync } from "fs";
import { join } from "path";
import { gravarDispositivos } from "../src/lib/importar-lei";
import { normalize } from "../src/lib/text";
import { CONQUISTAS_SEED } from "./seed-conquistas";
import { QUESTOES, JURIS, FLASHCARDS, TABELAS, MAPAS, DOUTRINA } from "./seed-content";

const prisma = new PrismaClient();
const REF = new Date("2026-12-10T12:00:00-03:00"); // data de consulta ao Planalto / referência

const DISCIPLINAS: [string, string][] = [
  ["dc", "Direito Constitucional"], ["dp", "Direito Penal"], ["dpp", "Direito Processual Penal"], ["dadm", "Direito Administrativo"],
  ["dciv", "Direito Civil"], ["dpc", "Direito Processual Civil"], ["dtrib", "Direito Tributário"], ["deleit", "Direito Eleitoral"],
  ["demp", "Direito Empresarial"], ["dh", "Direitos Humanos"], ["damb", "Direito Ambiental"], ["dcons", "Direito do Consumidor"],
  ["leg", "Legislação Especial"],
];

const BANCAS: [string, string][] = [
  ["FGV", "Fundação Getulio Vargas"], ["CEBRASPE", "Cebraspe"], ["FCC", "Fundação Carlos Chagas"], ["VUNESP", "Fundação Vunesp"],
  ["AOCP", "Instituto AOCP"], ["IBFC", "IBFC"], ["CESGRANRIO", "Fundação Cesgranrio"], ["FUNDATEC", "Fundatec"], ["CONSULPLAN", "Consulplan"],
];

// Diplomas com texto importado (fonte oficial) e entradas de catálogo (texto a importar pelo admin).
const DIPLOMAS = [
  { slug: "cf", nome: "Constituição Federal (CF/88)", apelido: "CF/88", numero: "CF/1988", tipo: "CONSTITUICAO", disc: "dc", categoria: "Direito Constitucional", arquivo: "cf.txt", fonte: "https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm", cobertura: "Art. 5º (direitos e deveres individuais e coletivos)", ordem: 1 },
  { slug: "cp", nome: "Código Penal (Decreto-Lei nº 2.848/1940)", apelido: "CP", numero: "DL 2.848/1940", tipo: "CODIGO", disc: "dp", categoria: "Direito Penal", arquivo: "cp.txt", fonte: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del2848compilado.htm", cobertura: "Arts. 121, 121-A, 121-B, 155, 157 e 213", ordem: 1 },
  { slug: "cpp", nome: "Código de Processo Penal (Decreto-Lei nº 3.689/1941)", apelido: "CPP", numero: "DL 3.689/1941", tipo: "CODIGO", disc: "dpp", categoria: "Direito Processual Penal", arquivo: "cpp.txt", fonte: "https://www.planalto.gov.br/ccivil_03/decreto-lei/del3689compilado.htm", cobertura: "Arts. 311 a 316 (prisão preventiva)", ordem: 1 },
  { slug: "lei-7960", nome: "Lei de Prisão Temporária (Lei nº 7.960/1989)", apelido: "Lei 7.960/89", numero: "7.960/1989", tipo: "LEI", disc: "dpp", categoria: "Direito Processual Penal", arquivo: "l7960.txt", fonte: "https://www.planalto.gov.br/ccivil_03/leis/l7960.htm", cobertura: "Arts. 1º a 3º", ordem: 2 },
  { slug: "lei-8072", nome: "Lei de Crimes Hediondos (Lei nº 8.072/1990)", apelido: "Lei 8.072/90", numero: "8.072/1990", tipo: "LEI", disc: "dp", categoria: "Direito Penal", arquivo: "l8072.txt", fonte: "https://www.planalto.gov.br/ccivil_03/leis/l8072compilada.htm", cobertura: "Arts. 1º e 2º", ordem: 5 },
  // Catálogo (texto ainda não importado)
  { slug: "adct", nome: "Ato das Disposições Constitucionais Transitórias", apelido: "ADCT", tipo: "CONSTITUICAO", disc: "dc", categoria: "Direito Constitucional", ordem: 2 },
  { slug: "lep", nome: "Lei de Execução Penal (Lei nº 7.210/1984)", apelido: "LEP", numero: "7.210/1984", tipo: "LEI", disc: "dp", categoria: "Direito Penal", ordem: 2 },
  { slug: "lei-drogas", nome: "Lei de Drogas (Lei nº 11.343/2006)", apelido: "Lei de Drogas", numero: "11.343/2006", tipo: "LEI", disc: "dp", categoria: "Direito Penal", ordem: 3 },
  { slug: "estatuto-desarmamento", nome: "Estatuto do Desarmamento (Lei nº 10.826/2003)", apelido: "Estatuto do Desarmamento", numero: "10.826/2003", tipo: "ESTATUTO", disc: "dp", categoria: "Direito Penal", ordem: 4 },
  { slug: "abuso-autoridade", nome: "Lei de Abuso de Autoridade (Lei nº 13.869/2019)", apelido: "Abuso de Autoridade", numero: "13.869/2019", tipo: "LEI", disc: "dp", categoria: "Direito Penal", ordem: 6 },
  { slug: "orcrim", nome: "Lei de Organizações Criminosas (Lei nº 12.850/2013)", apelido: "Lei de Orcrim", numero: "12.850/2013", tipo: "LEI", disc: "dp", categoria: "Direito Penal", ordem: 7 },
  { slug: "lavagem", nome: "Lei de Lavagem de Dinheiro (Lei nº 9.613/1998)", apelido: "Lei de Lavagem", numero: "9.613/1998", tipo: "LEI", disc: "dp", categoria: "Direito Penal", ordem: 8 },
  { slug: "maria-da-penha", nome: "Lei Maria da Penha (Lei nº 11.340/2006)", apelido: "Maria da Penha", numero: "11.340/2006", tipo: "LEI", disc: "dp", categoria: "Direito Penal", ordem: 9 },
  { slug: "interceptacao", nome: "Lei de Interceptação Telefônica (Lei nº 9.296/1996)", apelido: "Lei 9.296/96", numero: "9.296/1996", tipo: "LEI", disc: "dpp", categoria: "Direito Processual Penal", ordem: 3 },
  { slug: "identificacao-criminal", nome: "Lei de Identificação Criminal (Lei nº 12.037/2009)", apelido: "Lei 12.037/09", numero: "12.037/2009", tipo: "LEI", disc: "dpp", categoria: "Direito Processual Penal", ordem: 4 },
  { slug: "improbidade", nome: "Lei de Improbidade Administrativa (Lei nº 8.429/1992)", apelido: "LIA", numero: "8.429/1992", tipo: "LEI", disc: "dadm", categoria: "Direito Administrativo", ordem: 1 },
  { slug: "licitacoes", nome: "Lei de Licitações e Contratos (Lei nº 14.133/2021)", apelido: "Lei 14.133/21", numero: "14.133/2021", tipo: "LEI", disc: "dadm", categoria: "Direito Administrativo", ordem: 2 },
  { slug: "processo-administrativo", nome: "Lei do Processo Administrativo Federal (Lei nº 9.784/1999)", apelido: "Lei 9.784/99", numero: "9.784/1999", tipo: "LEI", disc: "dadm", categoria: "Direito Administrativo", ordem: 3 },
  { slug: "lai", nome: "Lei de Acesso à Informação (Lei nº 12.527/2011)", apelido: "LAI", numero: "12.527/2011", tipo: "LEI", disc: "dadm", categoria: "Direito Administrativo", ordem: 4 },
  { slug: "lrf", nome: "Lei de Responsabilidade Fiscal (LC nº 101/2000)", apelido: "LRF", numero: "LC 101/2000", tipo: "LEI_COMPLEMENTAR", disc: "dadm", categoria: "Direito Administrativo", ordem: 5 },
  { slug: "cc", nome: "Código Civil (Lei nº 10.406/2002)", apelido: "CC", numero: "10.406/2002", tipo: "CODIGO", disc: "dciv", categoria: "Direito Civil", ordem: 1 },
  { slug: "cpc", nome: "Código de Processo Civil (Lei nº 13.105/2015)", apelido: "CPC", numero: "13.105/2015", tipo: "CODIGO", disc: "dpc", categoria: "Direito Processual Civil", ordem: 1 },
  { slug: "ctn", nome: "Código Tributário Nacional (Lei nº 5.172/1966)", apelido: "CTN", numero: "5.172/1966", tipo: "CODIGO", disc: "dtrib", categoria: "Direito Tributário", ordem: 1 },
  { slug: "codigo-eleitoral", nome: "Código Eleitoral (Lei nº 4.737/1965)", apelido: "Código Eleitoral", numero: "4.737/1965", tipo: "CODIGO", disc: "deleit", categoria: "Direito Eleitoral", ordem: 1 },
  { slug: "cdc", nome: "Código de Defesa do Consumidor (Lei nº 8.078/1990)", apelido: "CDC", numero: "8.078/1990", tipo: "CODIGO", disc: "dcons", categoria: "Direito do Consumidor", ordem: 1 },
  { slug: "crimes-ambientais", nome: "Lei de Crimes Ambientais (Lei nº 9.605/1998)", apelido: "Lei 9.605/98", numero: "9.605/1998", tipo: "LEI", disc: "damb", categoria: "Direito Ambiental", ordem: 1 },
];

const SLUG_LEI: Record<string, string> = { cf: "cf", cp: "cp", cpp: "cpp", l7960: "lei-7960", l8072: "lei-8072" };

async function main() {
  console.log("→ Limpando conteúdo da plataforma (usuários são preservados)…");
  for (const m of ["questaoJurisprudencia", "questaoDispositivo", "questaoTema", "alternativa", "resposta", "cadernoQuestao", "comentario", "questao", "tema",
    "jurisprudenciaDispositivo", "jurisprudencia", "mapaDispositivo", "mapaMental", "cardState", "reviewLog", "flashcard", "deck", "tabelaItem", "doutrina",
    "anotacao", "destaqueUsuario", "leituraProgresso", "revisaoProgramada", "estudoLog", "editalLei", "atividade", "diplomaVersao", "dispositivo", "diploma",
    "desafioParticipacao", "desafio", "usuarioConquista", "conquista"] as const) {
    // @ts-expect-error acesso dinâmico ao delegate
    await prisma[m].deleteMany({ where: m === "deck" || m === "flashcard" ? { ownerId: null } : {} });
  }

  const disc: Record<string, string> = {};
  for (const [i, [slug, nome]] of DISCIPLINAS.entries()) {
    const d = await prisma.disciplina.upsert({ where: { slug }, create: { slug, nome, ordem: i }, update: { nome, ordem: i } });
    disc[slug] = d.id;
  }
  for (const [sigla, nome] of BANCAS) await prisma.banca.upsert({ where: { sigla }, create: { sigla, nome }, update: { nome } });

  console.log("→ Importando legislação…");
  const disp: Record<string, Record<string, { id: string; numeroArtigo: number | null }>> = {};
  const diplomaId: Record<string, string> = {};
  for (const d of DIPLOMAS) {
    const dip = await prisma.diploma.create({
      data: {
        slug: d.slug, nome: d.nome, apelido: d.apelido, numero: d.numero, tipo: d.tipo, disciplinaId: disc[d.disc], categoria: d.categoria, ordem: d.ordem,
        fonteUrl: d.fonte, cobertura: d.arquivo ? d.cobertura : "Texto ainda não importado", textoAtualizadoEm: d.arquivo ? REF : null,
        destaque: true, ano: Number(d.numero?.match(/(\d{4})$/)?.[1]) || null, versaoTexto: d.arquivo ? "compilada (texto vigente)" : null,
      },
    });
    diplomaId[d.slug] = dip.id;
    if (d.arquivo) {
      const raw = readFileSync(join(__dirname, "data", d.arquivo), "utf8");
      const r = await gravarDispositivos(prisma, dip.id, raw);
      await prisma.diplomaVersao.create({ data: { diplomaId: dip.id, numero: 1, textoBruto: raw, fonte: d.fonte, dataVigencia: REF, status: "PUBLICADA", publicadaEm: REF, notas: "Texto compilado do Portal da Legislação (Planalto), consultado em 10/12/2026." } });
      console.log(`   ${d.apelido}: ${r.incluidos} dispositivos`);
    }
    const ds = await prisma.dispositivo.findMany({ where: { diplomaId: dip.id }, select: { id: true, chave: true, numeroArtigo: true } });
    disp[d.slug] = Object.fromEntries(ds.map((x) => [x.chave, x]));
  }
  const D = (lei: string, chave: string) => {
    const x = disp[SLUG_LEI[lei] ?? lei]?.[chave];
    if (!x) throw new Error(`Dispositivo não encontrado: ${lei} ${chave}`);
    return x.id;
  };
  const discDaLei: Record<string, string> = { cf: "dc", cp: "dp", cpp: "dpp", l7960: "dpp", l8072: "dp" };

  console.log("→ Jurisprudência…");
  const juris: Record<string, string> = {};
  for (const j of JURIS) {
    const r = await prisma.jurisprudencia.create({
      data: {
        tipo: j.tipo, tribunal: j.tribunal, numero: j.numero, titulo: j.titulo, resumo: j.resumo, entendimento: j.texto, assunto: j.assunto,
        disciplinaId: disc[j.disc], dataJulgamento: new Date(j.data + "T12:00:00-03:00"), repercussaoGeral: !!j.rg, temaNumero: j.tema, relator: j.relator, processo: j.processo,
        situacao: "VIGENTE", situacaoNota: "Situação conferida na data de referência. Confirme no portal oficial do tribunal antes da prova.",
        fonteUrl: j.tribunal === "STF" ? "https://portal.stf.jus.br/jurisprudencia/" : "https://scon.stj.jus.br/SCON/",
        dataReferencia: REF, busca: normalize(`${j.ref} ${j.titulo} ${j.texto} ${j.assunto}`),
        dispositivos: { create: j.arts.map(([l, c]) => ({ dispositivoId: D(l, c) })) },
      },
    });
    juris[j.ref] = r.id;
  }

  console.log("→ Questões inéditas…");
  const temas: Record<string, string> = {};
  for (const q of QUESTOES) {
    const dId = disc[discDaLei[q.lei]];
    const fundId = D(q.lei, q.chave);
    const temaIds: string[] = [];
    for (const t of q.temas) {
      const k = dId + t;
      temas[k] ??= (await prisma.tema.upsert({ where: { disciplinaId_nome: { disciplinaId: dId, nome: t } }, create: { disciplinaId: dId, nome: t }, update: {} })).id;
      temaIds.push(temas[k]);
    }
    await prisma.questao.create({
      data: {
        tipo: q.tipo ?? "CE", enunciado: q.enunciado ?? "Julgue o item a seguir, com base na legislação.", assertiva: q.assertiva, gabaritoCE: q.gabarito,
        origem: "INEDITA", status: "PUBLICADA", disciplinaId: dId, diplomaId: diplomaId[SLUG_LEI[q.lei]], dificuldade: q.dificuldade ?? 2,
        fundamentoId: fundId, fundamentoTrecho: q.trecho, alteracoesJson: JSON.stringify(q.alteracoes ?? []), pegadinha: q.pegadinha, comentario: q.comentario,
        fonte: "🪿Concursos — questão inédita elaborada pela equipe (não aplicada em concurso)", licenca: "Conteúdo original da plataforma",
        busca: normalize(`${q.enunciado ?? ""} ${q.assertiva ?? ""} ${q.temas.join(" ")}`),
        dispositivos: { create: [{ dispositivoId: fundId }] },
        temas: { create: temaIds.map((temaId) => ({ temaId })) },
        alternativas: q.alternativas ? { create: q.alternativas.map(([texto, letra, correta]) => ({ texto, letra: letra.toUpperCase(), correta })) } : undefined,
        jurisprudencias: q.juris ? { create: q.juris.map((r) => ({ jurisprudenciaId: juris[r] })) } : undefined,
      },
    });
  }

  console.log("→ Flashcards, tabelas, mapas e doutrina…");
  const decks: Record<string, string> = {};
  for (const f of FLASHCARDS) {
    decks[f.deck] ??= (await prisma.deck.create({ data: { nome: f.deck, descricao: "Baralho da plataforma" } })).id;
    await prisma.flashcard.create({ data: { deckId: decks[f.deck], frente: f.frente, verso: f.verso, tipo: f.tipo ?? "LEI", dispositivoId: D(f.lei, f.chave), disciplinaId: disc[discDaLei[f.lei]], fundamento: undefined, busca: normalize(f.frente + " " + f.verso) } });
  }
  for (const t of TABELAS) {
    await prisma.tabelaItem.create({ data: { categoria: t.cat, assunto: t.assunto, valor: t.valor, disciplinaId: disc[t.disc], diplomaId: diplomaId[SLUG_LEI[t.lei]], dispositivoId: D(t.lei, t.chave), referencia: t.ref, busca: normalize(`${t.assunto} ${t.valor} ${t.ref}`) } });
  }
  for (const m of MAPAS) {
    const fix = (n: { t: string; ref?: string; c?: unknown[] }): unknown => ({ ...n, ref: n.ref ? D(m.lei, n.ref) : undefined, c: n.c?.map((x) => fix(x as never)) });
    await prisma.mapaMental.create({
      data: { titulo: m.titulo, assunto: m.assunto, disciplinaId: disc[m.disc], estruturaJson: JSON.stringify(fix(m.arvore)), busca: normalize(m.titulo + " " + m.assunto + " " + JSON.stringify(m.arvore)), dispositivos: { create: m.refs.map((r) => ({ dispositivoId: D(m.lei, r) })) } },
    });
  }
  for (const d of DOUTRINA) {
    await prisma.doutrina.create({ data: { assunto: d.assunto, disciplinaId: disc[d.disc], conceito: d.conceito, comentario: d.comentario, referencia: d.referencia ?? null, destaques: JSON.stringify(d.destaques), origem: "INEDITA", busca: normalize(d.assunto + " " + d.conceito) } });
  }

  console.log("→ Desafios e conquistas…");
  for (const c of CONQUISTAS_SEED) await prisma.conquista.create({ data: c });
  const desafios = [
    { titulo: "Desafio 7 dias de lei seca", descricao: "Leia legislação durante 7 dias consecutivos.", tipo: "DIAS_CONSECUTIVOS", meta: 7, dias: 7 },
    { titulo: "Desafio 30 dias de questões", descricao: "Resolva pelo menos 30 questões por dia durante 30 dias.", tipo: "QUESTOES_DIARIAS", meta: 30, metaDiaria: 30, dias: 30 },
    { titulo: "Desafio Lei Seca: 20 artigos/dia", descricao: "Leia 20 artigos por dia durante 14 dias.", tipo: "ARTIGOS_DIARIOS", meta: 14, metaDiaria: 20, dias: 14 },
    { titulo: "500 questões de Direito Penal", descricao: "Resolva 500 questões de Direito Penal em 60 dias.", tipo: "QUESTOES_TOTAL", meta: 500, dias: 60, disciplinaId: disc.dp },
    { titulo: "Desafio de revisão", descricao: "Conclua 20 revisões programadas em 15 dias.", tipo: "REVISAO", meta: 20, dias: 15 },
  ];
  for (const d of desafios) await prisma.desafio.create({ data: d });

  console.log("→ Usuários de teste…");
  const adminPass = process.env.SEED_ADMIN_PASSWORD ?? "Admin@12345";
  const alunoPass = process.env.SEED_ALUNO_PASSWORD ?? "Aluno@12345";
  await prisma.user.upsert({ where: { email: "admin@lexestudo.local" }, update: {}, create: { email: "admin@lexestudo.local", name: "Administrador", nickname: "admin", role: "ADMIN", passwordHash: await bcrypt.hash(adminPass, 10), showInRanking: false, consentLgpdAt: new Date() } });
  await prisma.user.upsert({ where: { email: "editor@lexestudo.local" }, update: {}, create: { email: "editor@lexestudo.local", name: "Editor de Conteúdo", nickname: "editor", role: "EDITOR", passwordHash: await bcrypt.hash(adminPass, 10), showInRanking: false, consentLgpdAt: new Date() } });
  await prisma.user.upsert({ where: { email: "aluno@lexestudo.local" }, update: {}, create: { email: "aluno@lexestudo.local", name: "Aluno Demonstração", nickname: "aluno-demo", role: "STUDENT", passwordHash: await bcrypt.hash(alunoPass, 10), consentLgpdAt: new Date() } });

  const [nd, nq, nj] = await Promise.all([prisma.dispositivo.count(), prisma.questao.count(), prisma.jurisprudencia.count()]);
  console.log(`✔ Seed concluído: ${nd} dispositivos, ${nq} questões inéditas, ${nj} súmulas/julgados.`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
