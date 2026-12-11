// Importa a Constituição e as leis federais do acervo "ctresb/leis" (https://github.com/ctresb/leis).
//
// Uso:
//   npx tsx scripts/importar-leis.ts <pasta do repositório> [--simular] [--atualizar] [--limite N]
//
// Pastas lidas: constituicao.md e federal/{leis-ordinarias, leis-complementares, leis-delegadas, decretos-lei}.
// Decretos e atos de órgãos reguladores não são importados.
//
// Regras:
//  - Diploma novo, ou já cadastrado no catálogo sem texto: o texto é gravado e publicado (versão 1).
//  - Diploma que já tem texto na plataforma (ex.: CF, CP, CPP do conteúdo inicial): o texto do acervo
//    entra como versão PENDENTE, com o diff, para aprovação no painel administrativo. Nada é publicado
//    por cima de um texto existente sem validação.
//  - Diploma já importado deste acervo: ignorado; com --atualizar, gera versão PENDENTE se o texto mudou.
//  - O texto é gravado como está na fonte. Normas cuja fonte traz só o texto original (sem as alterações
//    posteriores consolidadas) ficam identificadas como tal (campo versaoTexto) e o leitor avisa o aluno.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { ORIGEM_ACERVO, lerFrontmatter, metaDaNorma, mdParaFormato, textoCorrido, infoTipo, apelidoDe, disciplinaPorEmenta, type MetaNorma } from "../src/lib/leis-md";
import { parseLegislacao, diffVersoes, type ParsedNode } from "../src/lib/legis-parser";
import { normalize } from "../src/lib/text";

const ORIGEM = ORIGEM_ACERVO;
const PASTAS = ["leis-ordinarias", "leis-complementares", "leis-delegadas", "decretos-lei"];

const args = process.argv.slice(2);
const raiz = args.find((a) => !a.startsWith("--"));
const SIMULAR = args.includes("--simular");
const ATUALIZAR = args.includes("--atualizar");
const LIMITE = Number(args[args.indexOf("--limite") + 1]) || Infinity;
if (!raiz) { console.error("Informe a pasta do repositório ctresb/leis."); process.exit(1); }

const prisma = new PrismaClient();

function listar(dir: string): string[] {
  const out: string[] = [];
  for (const nome of readdirSync(dir).sort()) {
    const p = join(dir, nome);
    if (statSync(p).isDirectory()) out.push(...listar(p));
    else if (nome.endsWith(".md")) out.push(p);
  }
  return out;
}

// Chave de correspondência com o catálogo existente: "DL:2848:1940", "LEI:10406:2002", "LC:101:2000", "CF".
function chaveCatalogo(tipo: string, numero: string | null, ano: number | null): string | null {
  if (tipo === "CF") return "CF";
  const n = numero?.replace(/\D/g, "");
  if (!n) return null;
  const fam = /DECRETO.?LEI|^DL/i.test(tipo) ? "DL" : /COMPLEMENTAR|^LC/i.test(tipo) ? "LC" : /DELEGADA/i.test(tipo) ? "LD" : "LEI";
  return `${fam}:${Number(n)}:${ano ?? ""}`;
}
function chaveDoSeed(numero: string | null, tipo: string): string | null {
  if (!numero) return null;
  if (/^CF/.test(numero)) return "CF";
  const m = numero.match(/^(DL|LC)?\s*([\d.]+)\/(\d{4})$/);
  if (!m) return null;
  return chaveCatalogo(m[1] ?? (tipo === "LEI_COMPLEMENTAR" ? "LC" : "LEI"), m[2], Number(m[3]));
}

type Dip = { id: string; slug: string; numero: string | null; tipo: string; urn: string | null; origem: string | null; temTexto: boolean };

async function gravarNovo(diplomaId: string, nodes: ParsedNode[], raw: string, m: MetaNorma, numeroVersao: number) {
  const id = new Map<number, string>();
  const rows = nodes.map((n) => {
    const novo = "d" + randomUUID().replace(/-/g, "").slice(0, 24);
    id.set(n.tmp, novo);
    return {
      id: novo, diplomaId, parentId: n.parentTmp ? id.get(n.parentTmp) ?? null : null, artigoId: n.artigoTmp ? id.get(n.artigoTmp) ?? null : null,
      tipo: n.tipo, rotulo: n.rotulo, chave: n.chave, numeroArtigo: n.numeroArtigo, texto: n.texto, rubrica: n.rubrica,
      busca: normalize(`${n.rotulo} ${n.rubrica ?? ""} ${n.texto}`), revogado: n.revogado, ordem: n.ordem,
    };
  });
  const quando = m.baixadoEm ? new Date(`${m.baixadoEm}T12:00:00Z`) : new Date();
  await prisma.$transaction(async (tx) => {
    for (let i = 0; i < rows.length; i += 400) await tx.dispositivo.createMany({ data: rows.slice(i, i + 400) });
    await tx.diplomaVersao.create({
      data: { diplomaId, numero: numeroVersao, textoBruto: raw, fonte: m.fonte, status: "PUBLICADA", publicadaEm: new Date(), dataVigencia: null,
        notas: `Importado do ${ORIGEM}. Redação: ${m.versaoTexto ?? "não informada"}. Texto obtido da fonte em ${m.baixadoEm ?? "data não informada"}.` },
    });
    await tx.diploma.update({ where: { id: diplomaId }, data: { textoAtualizadoEm: quando, origem: ORIGEM, versaoTexto: m.versaoTexto, cobertura: null } });
  }, { timeout: 300_000, maxWait: 60_000 });
}

async function versaoPendente(d: Dip, raw: string, nodes: ParsedNode[], m: MetaNorma) {
  const versoes = await prisma.diplomaVersao.findMany({ where: { diplomaId: d.id }, orderBy: { numero: "desc" } });
  if (versoes.some((v) => v.status === "PENDENTE" && v.textoBruto === raw)) return "já pendente";
  const pub = versoes.find((v) => v.status === "PUBLICADA");
  if (pub && pub.textoBruto === raw) return "sem mudança";
  const diff = diffVersoes(pub ? parseLegislacao(pub.textoBruto) : [], nodes);
  await prisma.diplomaVersao.create({
    data: { diplomaId: d.id, numero: (versoes[0]?.numero ?? 0) + 1, textoBruto: raw, fonte: m.fonte, status: "PENDENTE", diffJson: JSON.stringify(diff),
      notas: `Texto integral do ${ORIGEM}. Redação: ${m.versaoTexto ?? "não informada"}; obtido em ${m.baixadoEm ?? "?"}. Aguardando conferência e aprovação.` },
  });
  return `pendente (+${diff.incluidos.length} ~${diff.alterados.length} -${diff.revogados.length})`;
}

async function main() {
  const t0 = Date.now();
  if (!SIMULAR) {
    await prisma.$queryRawUnsafe("PRAGMA journal_mode=WAL");
    await prisma.$executeRawUnsafe("PRAGMA synchronous=NORMAL");
  }
  const disciplinas = new Map((await prisma.disciplina.findMany()).map((x) => [x.slug, x.id]));
  if (!disciplinas.has("leg")) throw new Error('Disciplina "leg" (Legislação Especial) ausente: rode o seed antes.');
  const existentes = await prisma.diploma.findMany({ select: { id: true, slug: true, numero: true, tipo: true, urn: true, origem: true, _count: { select: { dispositivos: true } } } });
  const porChave = new Map<string, Dip>();
  const porUrn = new Map<string, Dip>();
  const slugs = new Set(existentes.map((x) => x.slug));
  for (const x of existentes) {
    const d: Dip = { ...x, temTexto: x._count.dispositivos > 0 };
    const k = chaveDoSeed(x.numero, x.tipo);
    if (k) porChave.set(k, d);
    if (x.urn) porUrn.set(x.urn, d);
  }
  const adct = existentes.find((x) => x.slug === "adct");

  // Fila: Constituição (separada em CF e ADCT) + leis federais.
  type Item = { rel: string; meta: MetaNorma; raw: string; corrido?: string; chave: string | null; slugFixo?: string; nome?: string; apelido?: string; urnFixa?: string };
  const fila: (() => Item)[] = [];
  const cfPath = join(raiz!, "constituicao.md");
  fila.push(() => {
    const md = readFileSync(cfPath, "utf8");
    const corte = md.search(/^# ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS/m);
    const meta: MetaNorma = { titulo: "Constituição da República Federativa do Brasil de 1988", tipo: "Constituição", numero: "", data: "1988-10-05", ano: 1988, ementa: null, situacao: "Em vigor", revogada: false,
      versaoTexto: "compilada (texto vigente)", publicacao: "DOU de 5/10/1988", urn: "urn:lex:br:federal:constituicao:1988-10-05;1988", fonte: md.match(/\((https:\/\/www\.planalto\.gov\.br[^)]+)\)/)?.[1] ?? null, baixadoEm: md.match(/obtido em (\d{4}-\d{2}-\d{2})/)?.[1] ?? null };
    const item: Item = { rel: "constituicao.md", meta, raw: mdParaFormato(corte > 0 ? md.slice(0, corte) : md), chave: "CF" };
    if (corte > 0) {
      fila.splice(1, 0, () => ({ rel: "constituicao.md#ADCT", meta: { ...meta, titulo: "Ato das Disposições Constitucionais Transitórias", urn: "urn:lex:br:federal:constituicao:1988-10-05;1988;adct" },
        raw: mdParaFormato(md.slice(corte)), chave: "ADCT", slugFixo: "adct" }));
    }
    return item;
  });
  const arquivos = PASTAS.flatMap((p) => listar(join(raiz!, "federal", p)));
  for (const arq of arquivos) fila.push(() => {
    const { meta, corpo } = lerFrontmatter(readFileSync(arq, "utf8"));
    const m = metaDaNorma(meta);
    return { rel: relative(raiz!, arq).replace(/\\/g, "/"), meta: m, raw: mdParaFormato(corpo), corrido: textoCorrido(corpo), chave: chaveCatalogo(m.tipo, m.numero, m.ano) };
  });

  const est = { lidos: 0, novos: 0, preenchidos: 0, pendentes: 0, ignorados: 0, semDispositivos: 0, dispositivos: 0, artigos: 0, erros: 0 };
  const semDisp: string[] = [];
  for (let i = 0; i < fila.length && est.lidos < LIMITE; i++) {
    let it: Item;
    try { it = fila[i](); } catch (e) { est.erros++; console.error("Erro lendo", e); continue; }
    est.lidos++;
    try {
      let nodes = parseLegislacao(it.raw);
      let arts = nodes.filter((n) => n.tipo === "ARTIGO").length;
      if (!arts && it.corrido) {
        // Sem artigos identificáveis: guarda o texto da fonte como um bloco único, para não perdê-lo.
        nodes = [{ tmp: 1, parentTmp: null, artigoTmp: null, tipo: "ARTIGO", rotulo: "Texto integral", chave: "texto", numeroArtigo: null, texto: it.corrido, rubrica: null, revogado: false, ordem: 1 }];
        it.raw = `+ ${it.corrido.replace(/\n/g, "\n+ ")}`;
      }
      est.dispositivos += nodes.length; est.artigos += arts;
      if (!arts) { est.semDispositivos++; if (semDisp.length < 40) semDisp.push(it.rel); }
      if (SIMULAR) continue;

      const m = it.meta;
      const existente = (it.chave === "ADCT" && adct ? { ...adct, temTexto: adct._count.dispositivos > 0 } : null)
        ?? (m.urn ? porUrn.get(m.urn) : undefined) ?? (it.chave ? porChave.get(it.chave) : undefined);
      const metaComum = { ementa: m.ementa, ano: m.ano, revogada: m.revogada, urn: m.urn, fonteUrl: m.fonte, dataPublicacao: m.data ? new Date(`${m.data}T12:00:00Z`) : null };

      if (existente) {
        if (existente.origem && !ATUALIZAR) { est.ignorados++; continue; }
        if (existente.temTexto) {
          await prisma.diploma.update({ where: { id: existente.id }, data: { urn: m.urn, ementa: m.ementa, ano: m.ano } });
          const r = await versaoPendente(existente, it.raw, nodes, m);
          if (r.startsWith("pendente")) est.pendentes++; else est.ignorados++;
          console.log(`   ${it.rel}: diploma já tinha texto → ${r}`);
        } else {
          await prisma.diploma.update({ where: { id: existente.id }, data: metaComum });
          if (nodes.length) await gravarNovo(existente.id, nodes, it.raw, m, 1);
          est.preenchidos++;
          existente.temTexto = nodes.length > 0; existente.origem = ORIGEM;
        }
        continue;
      }

      const ti = infoTipo(m.tipo);
      let slug = it.slugFixo ?? `${ti.slug}-${m.numero.toLowerCase().replace(/[^a-z0-9]+/g, "")}-${m.ano ?? "sd"}`;
      for (let k = 2; slugs.has(slug); k++) slug = `${slug.replace(/-v\d+$/, "")}-v${k}`;
      slugs.add(slug);
      const novo = await prisma.diploma.create({
        data: {
          slug, nome: m.titulo || apelidoDe(m), apelido: apelidoDe(m), numero: m.numero ? `${m.numero}/${m.ano ?? ""}` : null, tipo: ti.tipo, esfera: "FEDERAL",
          disciplinaId: disciplinas.get(disciplinaPorEmenta(m.ementa)) ?? disciplinas.get("leg")!, categoria: ti.grupo, ...metaComum,
          origem: ORIGEM, versaoTexto: m.versaoTexto, cobertura: nodes.length ? null : "A fonte não traz dispositivos estruturados (texto disponível na origem)",
        },
      });
      const d: Dip = { id: novo.id, slug, numero: novo.numero, tipo: novo.tipo, urn: m.urn, origem: ORIGEM, temTexto: nodes.length > 0 };
      if (m.urn) porUrn.set(m.urn, d);
      if (nodes.length) await gravarNovo(novo.id, nodes, it.raw, m, 1);
      est.novos++;
    } catch (e) {
      est.erros++;
      console.error(`Erro em ${it.rel}:`, (e as Error).message.slice(0, 300));
    }
    if (est.lidos % 500 === 0) console.log(`… ${est.lidos}/${fila.length} (${Math.round((Date.now() - t0) / 1000)}s) — ${est.dispositivos} dispositivos`);
  }
  console.log(SIMULAR ? "Simulação concluída:" : "Importação concluída:", est, `${Math.round((Date.now() - t0) / 1000)}s`);
  if (semDisp.length) console.log("Exemplos sem artigos identificados:", semDisp.slice(0, 15));
  await prisma.$disconnect();
}

main().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
