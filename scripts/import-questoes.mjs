/**
 * Importa questoes de provas de concurso para o banco de dados do Lex Estudo.
 * Mesmo comportamento do Admin > Questoes > Importar em lote.
 * As questoes sao criadas com status PENDENTE_REVISAO.
 *
 * Uso: node import-questoes.mjs <arquivo.json>
 */
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'fs';

const DB_URL = 'file:C:/Users/Adsson/lex-estudo/prisma/dev.db';
const prisma = new PrismaClient({ datasources: { db: { url: DB_URL } } });

function normalize(s) {
  return (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

async function criarQuestao(e) {
  const tipo = e.tipo === 'ME' ? 'ME' : 'CE';

  if (!['CONCURSO', 'INEDITA', 'IA'].includes(e.origem))
    throw new Error(`origem invalida: ${e.origem}`);
  if (e.origem === 'CONCURSO' && (!e.banca || !e.ano || !e.fonte))
    throw new Error(`questao CONCURSO exige banca, ano e fonte`);

  const disc = await prisma.disciplina.findFirst({
    where: { OR: [{ slug: e.disciplina }, { id: e.disciplina }, { nome: e.disciplina }] },
  });
  if (!disc) throw new Error(`disciplina nao encontrada: ${e.disciplina}`);

  if (tipo === 'CE' && (!e.assertiva || !['C', 'E'].includes((e.gabarito ?? '').toUpperCase())))
    throw new Error(`questao CE exige assertiva e gabarito C ou E`);
  if (tipo === 'ME' && (!e.alternativas || e.alternativas.length < 2 || e.alternativas.filter(a => a.correta).length !== 1))
    throw new Error(`questao ME exige alternativas com exatamente uma correta`);

  const banca = e.banca ? await prisma.banca.findUnique({ where: { sigla: e.banca.toUpperCase() } }) : null;
  if (e.banca && !banca) throw new Error(`banca nao cadastrada: ${e.banca}`);

  let concursoId = null;
  if (e.concurso) {
    const ex = await prisma.concurso.findFirst({
      where: { orgao: e.concurso.orgao, cargo: e.concurso.cargo, ano: e.concurso.ano ?? e.ano ?? null },
    });
    concursoId = ex?.id ?? (await prisma.concurso.create({
      data: { orgao: e.concurso.orgao, cargo: e.concurso.cargo, ano: e.concurso.ano ?? e.ano, carreira: /policial penal|pol[ií]cia penal/i.test(e.concurso.cargo) ? 'POLICIAL_PENAL' : /delegado/i.test(e.concurso.cargo) ? 'DELEGADO' : /escriv/i.test(e.concurso.cargo) ? 'ESCRIVAO' : /investigador|agente/i.test(e.concurso.cargo) ? 'AGENTE' : /perito|papiloscop/i.test(e.concurso.cargo) ? 'PERITO' : 'OUTRA', bancaId: banca?.id },
    })).id;
  }

  const temaIds = [];
  for (const t of e.temas ?? []) {
    const tema = await prisma.tema.upsert({
      where: { disciplinaId_nome: { disciplinaId: disc.id, nome: t } },
      create: { disciplinaId: disc.id, nome: t },
      update: {},
    });
    temaIds.push(tema.id);
  }

  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (!admin) throw new Error('Nenhum usuario ADMIN encontrado no banco');

  const busca = normalize([e.enunciado ?? '', e.assertiva ?? '', ...(e.alternativas ?? []).map(a => a.texto), ...(e.temas ?? [])].join(' '));

  const dup = await prisma.questao.findFirst({ where: { fonte: e.fonte ?? null, busca, ano: e.ano ?? null } });
  if (dup) throw new Error('duplicada (ja importada)');
  return prisma.questao.create({
    data: {
      tipo,
      enunciado: e.enunciado || (tipo === 'CE' ? 'Julgue o item a seguir.' : 'Assinale a alternativa correta.'),
      assertiva: tipo === 'CE' ? e.assertiva : null,
      gabaritoCE: tipo === 'CE' ? e.gabarito.toUpperCase() : null,
      origem: e.origem,
      status: 'PENDENTE_REVISAO',
      bancaId: banca?.id,
      concursoId,
      ano: e.ano ?? null,
      cargo: e.cargo ?? e.concurso?.cargo ?? null,
      disciplinaId: disc.id,
      dificuldade: Math.min(3, Math.max(1, e.dificuldade ?? 2)),
      comentario: e.comentario || null,
      fonte: e.fonte || null,
      licenca: e.licenca || null,
      createdById: admin.id,
      busca,
      temas: { create: temaIds.map(temaId => ({ temaId })) },
      alternativas: tipo === 'ME' ? {
        create: e.alternativas.map(a => ({
          letra: a.letra.toUpperCase(),
          texto: a.texto,
          correta: !!a.correta,
          explicacao: a.explicacao ?? null,
        })),
      } : undefined,
    },
  });
}

async function main() {
  const arquivo = process.argv[2];
  if (!arquivo) { console.error('Uso: node import-questoes.mjs <arquivo.json>'); process.exit(1); }

  const questoes = JSON.parse(readFileSync(arquivo, 'utf-8'));
  console.log(`Importando ${questoes.length} questao(oes) de ${arquivo} ...`);

  let ok = 0, erros = 0;
  for (let i = 0; i < questoes.length; i++) {
    const q = questoes[i];
    try {
      await criarQuestao(q);
      ok++;
      if (ok % 10 === 0) process.stdout.write(`  ${ok}/${questoes.length}\r`);
    } catch (err) {
      erros++;
      if (erros <= 5) console.error(`  [${i + 1}] ERRO: ${err.message}`);
    }
  }

  console.log(`\nConcluido: ${ok} importada(s), ${erros} erro(s).`);
  await prisma.$disconnect();
}

main().catch(err => { console.error(err); prisma.$disconnect(); process.exit(1); });
