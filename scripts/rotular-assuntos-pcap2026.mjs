// Catalogação de assunto (e correção de disciplina) da prova PC-AP 2026 (Delegado), feita por IA a partir da leitura do enunciado de cada questão.
// Uso: node scripts/rotular-assuntos-pcap2026.mjs [--aplicar]
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const APLICAR = process.argv.includes("--aplicar");
// [disciplina (slug), assunto] na ordem de cadastro das 66 questões
const L = [
  ["dadm", "Atos de improbidade administrativa (Lei 8.429/1992)"], ["dc", "Servidores públicos"], ["dadm", "Atos de improbidade administrativa (Lei 8.429/1992)"],
  ["dadm", "Processo administrativo disciplinar"], ["dc", "Servidores públicos"], ["dadm", "Lei de Acesso à Informação (Lei 12.527/2011)"],
  ["dc", "Imunidades parlamentares"], ["instit", "Constituição do Estado do Amapá"], ["dc", "Comissões parlamentares de inquérito"],
  ["dc", "Arguição de Descumprimento de Preceito Fundamental (ADPF)"], ["dc", "Poder constituinte e reforma da Constituição"], ["dc", "Direitos políticos"],
  ["dc", "Classificação das constituições"], ["dc", "Repartição de competências"], ["dc", "Nacionalidade e extradição"],
  ["dc", "Processo legislativo"], ["dp", "Lei de Drogas"], ["dp", "Roubo"],
  ["dp", "Crimes contra as instituições democráticas"], ["dp", "Feminicídio"], ["leg", "Crimes de trânsito"],
  ["dp", "Falsidade documental e estelionato (Súmula 17 do STJ)"], ["dp", "Lei de Abuso de Autoridade"], ["dp", "Roubo"],
  ["damb", "Lei de Crimes Ambientais (Lei 9.605/1998)"], ["dp", "Lei de Drogas"], ["dp", "Desistência voluntária e tentativa"],
  ["dp", "Aplicação da pena (circunstâncias atenuantes)"], ["dp", "Prescrição"], ["dp", "Roubo e extorsão"],
  ["damb", "Lei de Crimes Ambientais (Lei 9.605/1998)"], ["dpp", "Prisão preventiva"], ["dpp", "Provas"],
  ["dpp", "Competência (processo penal)"], ["dpp", "Tribunal do Júri"], ["dpp", "Inquérito policial"],
  ["dpp", "Inquérito policial"], ["dpp", "Prisão em flagrante"], ["dpp", "Provas"],
  ["dpp", "Prisão temporária"], ["dpp", "Provas"], ["dpp", "Procedimentos"],
  ["dpp", "Busca domiciliar e inviolabilidade do domicílio"], ["dpp", "Provas ilícitas"], ["dpp", "Juiz das garantias"],
  ["dpp", "Cadeia de custódia e provas digitais"], ["dpp", "Meios de obtenção de prova"], ["demp", "Sociedade limitada unipessoal e EIRELI"],
  ["demp", "Desconsideração da personalidade jurídica"], ["dciv", "Defeitos do negócio jurídico"], ["dciv", "Direito de vizinhança"],
  ["dtrib", "Sigilo fiscal"], ["dtrib", "Responsabilidade tributária"], ["dtrib", "Responsabilidade tributária"],
  ["dtrib", "Garantias e privilégios do crédito tributário"], ["damb", "Responsabilidade por dano ambiental"], ["damb", "Proteção da fauna e competência em matéria ambiental"],
  ["damb", "Sistema Nacional de Unidades de Conservação (SNUC)"], ["damb", "Lei de Crimes Ambientais (Lei 9.605/1998)"], ["medlegal", "Balística forense"],
  ["medlegal", "Traumatologia forense"], ["medlegal", "Antropologia forense"], ["medlegal", "Asfixiologia forense"],
  ["crim", "Criminologia crítica"], ["crim", "Escola Positivista"], ["crim", "Criminologia atuarial"],
];
const discs = Object.fromEntries((await prisma.disciplina.findMany()).map((d) => [d.slug, d]));
const c = await prisma.concurso.findFirst({ where: { orgao: "PCAP", ano: 2026, cargo: { contains: "Delegado" } } });
const qs = await prisma.questao.findMany({ where: { concursoId: c.id, status: "PUBLICADA" }, orderBy: { createdAt: "asc" }, include: { disciplina: true } });
if (qs.length !== L.length) { console.error(`Esperadas ${L.length} questões, encontradas ${qs.length}. Abortado.`); process.exit(1); }
const mudancas = [];
for (const [i, q] of qs.entries()) {
  const [slug, assunto] = L[i];
  const alvo = discs[slug];
  if (q.disciplinaId !== alvo.id) mudancas.push(`${i + 1}: ${q.disciplina.nome} -> ${alvo.nome}`);
  if (!APLICAR) continue;
  const tema = await prisma.tema.upsert({ where: { disciplinaId_nome: { disciplinaId: alvo.id, nome: assunto } }, update: {}, create: { disciplinaId: alvo.id, nome: assunto } });
  await prisma.questaoTema.upsert({ where: { questaoId_temaId: { questaoId: q.id, temaId: tema.id } }, update: {}, create: { questaoId: q.id, temaId: tema.id } });
  if (q.disciplinaId !== alvo.id) await prisma.questao.update({ where: { id: q.id }, data: { disciplinaId: alvo.id } });
}
console.log({ questoes: qs.length, disciplinasAlteradas: mudancas.length, aplicado: APLICAR });
console.log(mudancas.join("\n"));
await prisma.$disconnect();
