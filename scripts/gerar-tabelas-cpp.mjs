// Itens de "Prazos e números" do CPP. O assunto é descrito à mão; o valor é extraído do texto literal
// do dispositivo (se a expressão não casar, o item é descartado e avisado). Uso: node scripts/gerar-tabelas-cpp.mjs [--aplicar]
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient({ datasources: { db: { url: "file:C:/Users/Adsson/lex-estudo/prisma/dev.db" } } });
const APLICAR = process.argv.includes("--aplicar");
const norm = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const ord = (n) => (n <= 9 ? `${n}º` : String(n));
const refer = (chave) => "CPP, " + chave.split(".").map((p) => {
  let m;
  if ((m = p.match(/^art(\d+)([A-Z]?)$/))) return `art. ${ord(+m[1])}${m[2] ? "-" + m[2] : ""}`;
  if (p === "pu") return "parágrafo único";
  if ((m = p.match(/^p(\d+)([A-Z]?)$/))) return `§ ${ord(+m[1])}${m[2] ? "-" + m[2] : ""}`;
  if ((m = p.match(/^i(.+)$/))) return `inciso ${m[1]}`;
  return p;
}).join(", ");

const H = /(\d+ \([^)]+\) horas)/, D = /(\d+ \([^)]+\) dias|\b(?:um|dois|três|cinco|oito|dez|quinze|trinta) dias)/;
// [chave, categoria, assunto, regex do valor (grupo 1) ou string literal presente no texto]
const ITENS = [
  ["art10", "PRAZO_PROCESSUAL", "Conclusão do inquérito — indiciado preso", /prazo de (10 dias), se o indiciado/],
  ["art10", "PRAZO_PROCESSUAL", "Conclusão do inquérito — indiciado solto", /ou no prazo de (30 dias), quando/],
  ["art46", "PRAZO_PROCESSUAL", "Oferecimento da denúncia — réu preso", /será de (5 dias)/],
  ["art46", "PRAZO_PROCESSUAL", "Oferecimento da denúncia — réu solto ou afiançado", /e de (15 dias), se o réu/],
  ["art39.p5", "PRAZO_PROCESSUAL", "Denúncia quando o MP dispensa o inquérito", /no prazo de (quinze dias)/],
  ["art28.p1", "PRAZO_PROCESSUAL", "Revisão do arquivamento pela vítima (comunicação do arquivamento)", /no prazo de (30 \(trinta\) dias)/],
  ["art38", "PRAZO_PROCESSUAL", "Decadência do direito de queixa ou representação", /prazo de (seis meses)/],
  ["art38.p2", "PRAZO_PROCESSUAL", "Decadência — violência doméstica e familiar contra a mulher", /no prazo de (12 \(doze\) meses)/],
  ["art306.p1", "PRAZO_PROCESSUAL", "Envio do auto de prisão em flagrante ao juiz", /Em até (24 \(vinte e quatro\) horas)/],
  ["art310", "PRAZO_PROCESSUAL", "Audiência de custódia", /até (24 \(vinte e quatro\) horas)/],
  ["art310A.p1", "PRAZO_PROCESSUAL", "Coleta de material biológico (perfil genético) na custódia", /no prazo de (10 \(dez\) dias)/],
  ["art289.p3", "PRAZO_PROCESSUAL", "Remoção do preso (mandado de outra comarca)", /no prazo máximo de (30 \(trinta\) dias)/],
  ["art322", "LIMITE", "Fiança concedida pela autoridade policial — pena máxima", /não seja superior a (4 \(quatro\) anos)/],
  ["art3B.p2", "PRAZO_PROCESSUAL", "Prorrogação do inquérito com investigado preso (juiz das garantias)", /por até (15 \(quinze\) dias)/],
  ["art13A.pu", "PRAZO_PROCESSUAL", "Atendimento da requisição de dados (sequestro, cárcere, tráfico de pessoas)", /no prazo de (24 \(vinte e quatro\) horas)/],
  ["art13B.p3", "PRAZO_PROCESSUAL", "Instauração do inquérito após o registro da ocorrência (tráfico de pessoas)", /no prazo máximo de (72 \(setenta e duas\) horas)/],
  ["art13B.p4", "PRAZO_PROCESSUAL", "Manifestação judicial sobre a requisição de sinais/localização", /no prazo de (12 \(doze\) horas)/],
  ["art14A.p1", "PRAZO_PROCESSUAL", "Constituição de defensor pelo investigado (agente de segurança pública)", /no prazo de até (48 \(quarenta e oito\) horas)/],
  ["art136", "PRAZO_PROCESSUAL", "Arresto do imóvel — inscrição da hipoteca legal", /no prazo de (15 \(quinze\) dias)/],
  ["art361", "PRAZO_PROCESSUAL", "Citação por edital — prazo do edital", /com o prazo de (quinze dias)/],
  ["art382", "PRAZO_PROCESSUAL", "Embargos de declaração contra a sentença", /no prazo de (dois dias)/],
  ["art396", "PRAZO_PROCESSUAL", "Resposta à acusação (procedimentos ordinário e sumário)", /no prazo de (10 \(dez\) dias)/],
  ["art400", "PRAZO_PROCESSUAL", "Audiência de instrução e julgamento — procedimento ordinário", /no prazo máximo de (60 \(sessenta\) dias)/],
  ["art531", "PRAZO_PROCESSUAL", "Audiência de instrução e julgamento — procedimento sumário", /no prazo máximo de (30 \(trinta\) dias)/],
  ["art406", "PRAZO_PROCESSUAL", "Júri — resposta à acusação", /no prazo de (10 \(dez\) dias)/],
  ["art410", "PRAZO_PROCESSUAL", "Júri — inquirição de testemunhas e diligências", /no prazo máximo de (10 \(dez\) dias)/],
  ["art412", "PRAZO_PROCESSUAL", "Júri — conclusão da primeira fase (sumário da culpa)", /no prazo máximo de (90 \(noventa\) dias)/],
  ["art422", "PRAZO_PROCESSUAL", "Júri — rol de testemunhas para o plenário", /no prazo de (5 \(cinco\) dias)/],
  ["art428", "PRAZO_PROCESSUAL", "Desaforamento por excesso de serviço — julgamento não realizado em", /no prazo de (6 \(seis\) meses)/],
  ["art433", "QUANTIDADE", "Júri — jurados sorteados para a reunião periódica", /até completar o número de (25 \(vinte e cinco\) jurados)/],
  ["art447", "QUANTIDADE", "Júri — jurados do Conselho de Sentença", /(7 \(sete\)) dos quais/],
  ["art463", "QUANTIDADE", "Júri — mínimo de jurados para instalar os trabalhos", /pelo menos, (15 \(quinze\) jurados)/],
  ["art514", "PRAZO_PROCESSUAL", "Crimes de responsabilidade de funcionários — resposta por escrito", /dentro do prazo de (quinze dias)/],
  ["art586", "PRAZO_PROCESSUAL", "Recurso em sentido estrito", /no prazo de (cinco dias)/],
  ["art593", "PRAZO_PROCESSUAL", "Apelação — interposição", /no prazo de (cinco dias)/],
  ["art600", "PRAZO_PROCESSUAL", "Apelação — razões do apelante e do apelado (cada um)", /prazo de (oito dias) cada um/],
  ["art619", "PRAZO_PROCESSUAL", "Embargos de declaração contra acórdão", /no prazo de (dois dias)/],
];

const d = await prisma.diploma.findUnique({ where: { slug: "cpp" } });
const exist = new Set((await prisma.tabelaItem.findMany({ select: { dispositivoId: true, assunto: true } })).map((e) => `${e.dispositivoId}|${e.assunto}`));
const data = [];
for (const [chave, categoria, assunto, re] of ITENS) {
  const x = await prisma.dispositivo.findFirst({ where: { diplomaId: d.id, chave } });
  const m = x && x.texto.split("\n")[0].match(re);
  if (!m) { console.log("DESCARTADO:", chave, assunto); continue; }
  if (exist.has(`${x.id}|${assunto}`)) continue;
  const referencia = refer(chave);
  data.push({ categoria, assunto, valor: m[1], disciplinaId: d.disciplinaId, diplomaId: d.id, dispositivoId: x.id, referencia, busca: norm(`${assunto} ${m[1]} ${referencia}`) });
}
console.log("novos:", data.length);
if (!APLICAR) data.forEach((i) => console.log(`${i.assunto} | ${i.valor} | ${i.referencia}`));
else console.log("inseridos:", (await prisma.tabelaItem.createMany({ data })).count);
await prisma.$disconnect();
