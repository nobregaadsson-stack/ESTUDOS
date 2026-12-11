// Rótulos de disciplina e assunto da prova PC-PE 2024 (Delegado), conferidos manualmente na listagem pública da prova no Qconcursos
// (só os rótulos; nenhum enunciado, alternativa ou comentário foi copiado). Uso: node scripts/rotular-assuntos-pcpe2024.mjs [--aplicar]
// Formato: [início do enunciado (vazio = só pela ordem), disciplina no Qconcursos, assunto]
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const APLICAR = process.argv.includes("--aplicar");
const DC = "dc", DH = "dh", DT = "dtrib", INS = "instit", DA = "dadm", DP = "dp", DPP = "dpp", LEG = "leg", ML = "medlegal", CR = "crim", DCV = "dciv", DE = "demp", DPC = "dpc", DAMB = "damb";
const L = [
  ["No que diz respeito a poder constituinte", DC, "Poder constituinte e reforma da Constituição"], ["A arguição de descumprimento de preceito", DC, "Arguição de Descumprimento de Preceito Fundamental (ADPF)"],
  ["A respeito dos direitos fundamentais", DC, "Teoria dos direitos fundamentais"], ["Em relação aos remédios processuais", DC, "Remédios constitucionais"],
  ["No que diz respeito às atribuições das polícias", DC, "Segurança pública"], ["A respeito da Convenção Americana", DH, "Convenção Americana sobre Direitos Humanos"],
  ["No que se refere aos estados federados", DC, "Organização político-administrativa do Estado"], ["Com relação aos servidores públicos", DC, "Servidores públicos"],
  ["No que diz respeito ao Ministério Público", DC, "Ministério Público"], ["No que diz respeito a impostos", DT, "Impostos"],
  ["No que se refere à política urbana", DC, "Política urbana"], ["Em relação à segurança pública", INS, "Constituição do Estado de Pernambuco"],
  ["A Secretaria de Estado X do estado Y pretende", DA, "Contratação direta (Lei 14.133/2021)"], ["Quando a administração pública utiliza propriedade", DA, "Servidão administrativa"],
  ["Quando a administração pública avoca", DA, "Poderes da Administração"], ["No que se refere aos atos administrativos, são passíveis", DA, "Extinção dos atos administrativos"],
  ["Com base no disposto na Lei n.º 9.784", DA, "Processo administrativo (Lei 9.784/1999)"], ["No estado X, houve a concessão", DA, "Concessão e permissão de serviços públicos (Lei 8.987/1995)"],
  ["Determinado órgão público do estado de Pernambuco", DA, "Parcerias público-privadas"], ["A prerrogativa da administração pública de invalidar", DA, "Princípios da Administração"],
  ["Em determinada secretaria", DA, "Atos de improbidade administrativa (Lei 8.429/1992)"], ["A distribuição de competência dentro", DA, "Desconcentração e descentralização"],
  ["No que se refere à vinculação e à discricionariedade", DA, "Classificação dos atos administrativos"], ["A Secretaria de Estado X do estado Y pra", DA, "Teoria das nulidades dos atos administrativos"],
  ["De acordo com o entendimento jurisprudencial do Supremo", DP, "Princípios limitadores do poder punitivo"], ["De acordo com o que prevê o Código Penal (CP)", DP, "Homicídio"],
  ["Conforme o que dispõe o CP quanto aos crimes de infanticídio", DP, "Prescrição"], ["No que se refere aos crimes contra o patrimônio previstos no CP", DP, "Arrependimento posterior"],
  ["João, às 4 h da manhã", DP, "Furto"], ["De acordo com o entendimento do STJ, ainda que o agente", DP, "Roubo"],
  ["Durante o carnaval", DP, "Lesão corporal"], ["De acordo com o entendimento jurisprudencial do STJ, o agente que, med", DP, "Roubo"],
  ["Considere que João tenha induzido", DP, "Corrupção de menores"], ["Carlos, policial militar", DP, "Fuga de pessoa presa"],
  ["No que se refere aos crimes contra a paz pública", DP, "Constituição de milícia privada"], ["No âmbito dos crimes contra a administração pública", DP, "Tráfico de influência"],
  ["No que se refere à prescrição conforme o CP", DP, "Prescrição"], ["Entre os crimes contra as instituições democráticas", DP, "Crimes contra as instituições democráticas"],
  ["No que se relaciona à incomunicabilidade", DPP, "Incomunicabilidade do indiciado"], ["Assim que a autoridade policial tomar conhecimento", DPP, "Inquérito policial"],
  ["No que se relaciona à produção de provas", DPP, "Provas"], ["No que diz respeito ao termo circunstanciado", DPP, "Juizados Especiais Criminais (Lei 9.099/1995)"],
  ["Na execução penal, o ato praticado além", DP, "Lei de Execução Penal"], ["No que se relaciona ao indulto individual", DP, "Lei de Execução Penal"],
  ["O juiz, para decretar a prisão preventiva", DPP, "Prisão preventiva"], ["Assinale a opção que apresenta e descreve", DPP, "Provas"],
  ["O princípio do devido processo legal", DPP, "Devido processo legal"], ["Julgue os itens a seguir, no que se refere ao sist", DPP, "Sistemas processuais"],
  ["No sistema misto, o processo se divide", DPP, "Sistemas processuais"], ["No que concerne à nulidade absoluta", DPP, "Nulidades"],
  ["No que concerne à nulidade relativa", DPP, "Nulidades"], ["Define-se fumus commissi delicti", DPP, "Inquérito policial"],
  ["Com base na Lei n.º 13.869/2019", DP, "Lei de Abuso de Autoridade"], ["", LEG, "Estatuto da Criança e do Adolescente (ECA)"],
  ["Com base na Lei n.º 8.078/1990", DP, "Crimes contra as relações de consumo (Lei 8.078/1990 e 8.137/1990)"], ["À luz da Lei n.º 9.807/1999", DPP, "Proteção à vítima e à testemunha (Lei 9.807/1999)"],
  ["A respeito dos crimes de trânsito", LEG, "Crimes de trânsito"], ["Acerca da Lei n.º 8.072/1990", DP, "Lei de Crimes Hediondos"],
  ["Acerca dos ditames legais referentes ao institu", DP, "Lei de Execução Penal"], ["Ainda no que se refere à Lei de Execução Penal", DP, "Lei de Execução Penal"],
  ["Assinale a opção correta de acordo com a Lei", DP, "Lei de Drogas"], ["Há quase duas décadas, vigora", DPP, "Lei Maria da Penha"],
  ["De acordo com a Constituição do Estado de Pernambuco", INS, "Constituição do Estado de Pernambuco"], ["De acordo com a Lei Estadual n.º 6.425", INS, "Estatuto dos Policiais Civis de Pernambuco (Lei 6.425/1972)"],
  ["De acordo com a Lei Estadual n.º 6.123", INS, "Regime jurídico dos funcionários civis de Pernambuco (Lei 6.123/1968)"], ["De acordo com a Lei Complementar Estadual n.º 137", INS, "Legislação do Estado de Pernambuco"],
  ["De acordo com a Lei Complementar Estadual n.º 317", INS, "Constituição do Estado de Pernambuco"], ["No âmbito das lesões corporais, a sugilação", ML, "Traumatologia forense"],
  ["Para analisar um corpo humano", ML, "Tanatologia forense"], ["As oito legiões de Mégnin", ML, "Tanatologia forense"],
  ["A respeito de acidentes seguidos", ML, "Traumatologia forense"], ["A respeito de asfixias", ML, "Asfixiologia forense"],
  ["Assinale a opção correta, com referência ao a", ML, "Sexologia forense"], ["", CR, "Criminologia contemporânea e teorias da pena"],
  ["", CR, "Teorias criminológicas (Escola de Chicago e correlatas)"], ["", CR, "Teorias criminológicas (delito como eleição e correlatas)"],
  ["", CR, "Criminologia contemporânea e teorias da pena"], ["", CR, "Teorias criminológicas (Escola de Chicago e correlatas)"],
  ["No que se refere à vigência e à revogação", DCV, "Lei de Introdução às Normas do Direito Brasileiro (LINDB)"], ["Acerca da classificação da posse", DCV, "Posse"],
  ["São requisitos para a aquisição da propriedade", DCV, "Usucapião"], ["A respeito de recuperação judicial", DE, "Recuperação judicial"],
  ["Com base na Lei n.º 11.101/2005", DE, "Recuperação judicial"], ["No âmbito dos tipos de créditos", DE, "Falência"],
  ["Segu", DPC, "Modificação de competência"], ["Segundo o Superior Tribunal de Ju", DPC, "Princípios gerais do processo"],
  ["De a", DPC, "Tutela provisória"], ["O Código de Processo Civil estabelece qu", DPC, "Teoria geral da prova"],
  ["De aco", DPC, "Critérios de competência"], ["Determina", DPC, "Ação civil pública"],
  ["", DT, "Princípios tributários"], ["A partir da jurisprudência dos tribunais", DT, "Competência tributária"],
  ["Segundo o CTN, na ausência de disposição", DT, "Integração e interpretação da lei tributária"], ["De acordo com o CTN, excluem o crédito", DT, "Exclusão do crédito tributário"],
  ["No que se refere ao ilícito tributário", DP, "Crimes contra a ordem tributária (Lei 8.137/1990)"], ["Acerca dos princípios do direito", DAMB, "Princípios do direito ambiental"],
  ["Considerando as disposições da Constitui", DC, "Meio ambiente e ordem social"], ["Nos termos da Lei n.º 12.651/2012", DAMB, "Código Florestal (APP)"],
  ["No que se refere aos crimes e às infrações", DAMB, "Lei de Crimes Ambientais (Lei 9.605/1998)"], ["Segundo a Lei n.º 9.985/2000", DAMB, "Sistema Nacional de Unidades de Conservação (SNUC)"],
];
const norm = (s) => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const discs = Object.fromEntries((await prisma.disciplina.findMany()).map((d) => [d.slug, d]));
const qs = await prisma.questao.findMany({ where: { concurso: { orgao: "PCPE", ano: 2024, cargo: { contains: "Delegado" } } }, include: { disciplina: true }, orderBy: { createdAt: "asc" } });
let ptr = 0, casadas = 0; const mudancas = [], sem = [];
for (const q of qs) {
  const t = norm(q.enunciado + " " + (q.assertiva ?? ""));
  let idx = -1;
  for (let i = ptr; i < L.length && i < ptr + 6; i++) { const k = norm(L[i][0]); if (k.length >= 12 && t.includes(k)) { idx = i; break; } }
  if (idx < 0) for (let i = ptr; i < Math.min(L.length, ptr + 4); i++) { const k = norm(L[i][0]); if (k.length < 12 && (k === "" ? i === ptr : t.startsWith(k))) { idx = i; break; } }
  if (idx < 0) { sem.push(q.id.slice(-6) + " " + q.enunciado.slice(0, 50)); continue; }
  ptr = idx + 1; casadas++;
  const [, slug, assunto] = L[idx];
  const alvo = discs[slug];
  if (q.disciplinaId !== alvo.id) mudancas.push(`${q.disciplina.nome} -> ${alvo.nome} :: ${q.enunciado.slice(0, 50).replace(/\n/g, " ")}`);
  if (APLICAR) {
    const tema = await prisma.tema.upsert({ where: { disciplinaId_nome: { disciplinaId: alvo.id, nome: assunto } }, update: {}, create: { disciplinaId: alvo.id, nome: assunto } });
    await prisma.questaoTema.upsert({ where: { questaoId_temaId: { questaoId: q.id, temaId: tema.id } }, update: {}, create: { questaoId: q.id, temaId: tema.id } });
    if (q.disciplinaId !== alvo.id) await prisma.questao.update({ where: { id: q.id }, data: { disciplinaId: alvo.id } });
  }
}
console.log({ questoesNaBase: qs.length, casadas, semCorrespondencia: sem, disciplinasAlteradas: mudancas.length, aplicado: APLICAR });
console.log(mudancas.join("\n"));
await prisma.$disconnect();
