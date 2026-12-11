"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { prisma, audit } from "@/lib/db";
import { parseLegislacao, diffVersoes, type DiffLegis } from "@/lib/legis-parser";
import { gravarDispositivos } from "@/lib/importar-lei";
import { ORIGEM_ACERVO } from "@/lib/leis-md";
import { normalize, slugify } from "@/lib/text";
import { criarQuestao, csvParaEntradas, type QuestaoEntrada } from "@/lib/admin-questoes";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;
const staff = () => requireRole("ADMIN", "EDITOR");

// ───── Legislação: versões com diff e aprovação ─────
export async function criarDiploma(fd: FormData) {
  const u = await staff();
  const nome = s(fd, "nome");
  const disciplinaId = s(fd, "disciplinaId");
  if (!nome || !disciplinaId) return;
  const d = await prisma.diploma.create({ data: { nome, apelido: s(fd, "apelido"), numero: s(fd, "numero"), tipo: s(fd, "tipo") ?? "LEI", disciplinaId, categoria: s(fd, "categoria"), fonteUrl: s(fd, "fonteUrl"), slug: s(fd, "slug") ?? slugify(s(fd, "apelido") ?? nome) } });
  await audit(u.id, "CRIAR", "Diploma", d.id);
  redirect(`/admin/legislacao/${d.id}`);
}

export async function criarVersao(_: { erro?: string } | undefined, fd: FormData): Promise<{ erro?: string } | undefined> {
  const u = await staff();
  const diplomaId = String(fd.get("diplomaId"));
  const texto = String(fd.get("texto") || "");
  const novo = parseLegislacao(texto);
  if (!novo.some((n) => n.tipo === "ARTIGO")) return { erro: "Nenhum artigo reconhecido no texto. Confira o formato (linhas iniciando com “Art.”, “§”, incisos romanos com “ - ”, alíneas “a)”)." };
  const atual = await prisma.diplomaVersao.findFirst({ where: { diplomaId, status: "PUBLICADA" }, orderBy: { numero: "desc" } });
  const diff = diffVersoes(atual ? parseLegislacao(atual.textoBruto) : [], novo);
  if (atual && !diff.incluidos.length && !diff.alterados.length && !diff.revogados.length) return { erro: "O texto enviado é idêntico à versão publicada." };
  const ult = await prisma.diplomaVersao.findFirst({ where: { diplomaId }, orderBy: { numero: "desc" } });
  const v = await prisma.diplomaVersao.create({ data: { diplomaId, numero: (ult?.numero ?? 0) + 1, textoBruto: texto, fonte: s(fd, "fonte"), notas: s(fd, "notas"), dataVigencia: s(fd, "dataVigencia") ? new Date(`${s(fd, "dataVigencia")}T00:00:00-03:00`) : null, diffJson: JSON.stringify(diff), status: "PENDENTE" } });
  await audit(u.id, "CRIAR_VERSAO", "DiplomaVersao", v.id, { incluidos: diff.incluidos.length, alterados: diff.alterados.length, revogados: diff.revogados.length });
  redirect(`/admin/legislacao/${diplomaId}?versao=${v.id}`);
}

export async function publicarVersao(fd: FormData) {
  const u = await staff();
  const v = await prisma.diplomaVersao.findUnique({ where: { id: String(fd.get("id")) }, include: { diploma: true } });
  if (!v || v.status !== "PENDENTE") return;
  // Diff recalculado contra a versão publicada agora (com a regra atual de notas/grafia).
  const pub = await prisma.diplomaVersao.findFirst({ where: { diplomaId: v.diplomaId, status: "PUBLICADA" }, orderBy: { numero: "desc" } });
  const diff: DiffLegis = pub ? diffVersoes(parseLegislacao(pub.textoBruto), parseLegislacao(v.textoBruto)) : (JSON.parse(v.diffJson ?? "{}") as DiffLegis);
  const quando = v.dataVigencia ?? new Date();
  // Texto anterior parcial ("Arts. 121, 155…"): os dispositivos novos completam a lei, não são alterações.
  const complementacao = !!v.diploma.cobertura;
  // Data em que o texto foi obtido na fonte, quando a versão informa ("obtido em AAAA-MM-DD")
  const obtido = v.notas?.match(/obtido em (\d{4}-\d{2}-\d{2})/)?.[1];
  await prisma.$transaction(async (tx) => {
    await gravarDispositivos(tx, v.diplomaId, v.textoBruto, { alteradoEm: quando, complementacao });
    await tx.diplomaVersao.updateMany({ where: { diplomaId: v.diplomaId, status: "PUBLICADA" }, data: { status: "SUBSTITUIDA" } });
    await tx.diplomaVersao.update({ where: { id: v.id }, data: { status: "PUBLICADA", publicadaEm: new Date(), aprovadoPor: u.id, diffJson: JSON.stringify(diff) } });
    await tx.diploma.update({ where: { id: v.diplomaId }, data: {
      textoAtualizadoEm: obtido ? new Date(`${obtido}T12:00:00-03:00`) : quando,
      cobertura: null,
      ...(v.fonte ? { fonteUrl: v.fonte } : {}),
      ...(v.notas?.includes("ctresb") ? { origem: ORIGEM_ACERVO } : v.fonte?.includes("planalto.gov.br") ? { origem: null } : {}),
      ...(/compilad/i.test(v.notas ?? "") ? { versaoTexto: "compilada (texto vigente)" } : {}),
    } });
  }, { timeout: 300_000 });
  // Questões afetadas: fundamento ou vínculo em dispositivo alterado/revogado
  const chavesAlt = diff.alterados.map((a) => a.chave), chavesRev = diff.revogados.map((a) => a.chave);
  const disps = await prisma.dispositivo.findMany({ where: { diplomaId: v.diplomaId, chave: { in: [...chavesAlt, ...chavesRev] } }, select: { id: true, chave: true, artigoId: true, tipo: true } });
  const ids = disps.map((d) => d.id), idsRev = disps.filter((d) => chavesRev.includes(d.chave)).map((d) => d.id);
  const afetadas = await prisma.questao.findMany({ where: { OR: [{ fundamentoId: { in: ids } }, { dispositivos: { some: { dispositivoId: { in: ids } } } }] }, select: { id: true, fundamentoId: true } });
  for (const q of afetadas) {
    const revogada = q.fundamentoId && idsRev.includes(q.fundamentoId);
    await prisma.questao.update({ where: { id: q.id }, data: { versaoAfetadaId: v.id, ...(revogada ? { status: "DESATUALIZADA" } : {}) } });
  }
  // Aviso aos alunos que já leram os artigos afetados
  const artigos = [...new Set(disps.map((d) => (d.tipo === "ARTIGO" ? d.id : d.artigoId)).filter(Boolean) as string[])];
  const leitores = await prisma.leituraProgresso.findMany({ where: { dispositivoId: { in: artigos } }, select: { userId: true }, distinct: ["userId"] });
  const nome = v.diploma.apelido ?? v.diploma.nome;
  if (diff.alterados.length + diff.revogados.length + diff.incluidos.length > 0) {
    await prisma.notificacao.createMany({ data: leitores.map((l) => ({ userId: l.userId, tipo: "LEGISLACAO", titulo: `Alteração em ${nome}`, mensagem: `${diff.alterados.length} dispositivo(s) alterado(s), ${diff.incluidos.length} incluído(s) e ${diff.revogados.length} revogado(s) em artigos que você já estudou.`, link: `/legislacao/${v.diploma.slug}` })) });
  }
  await audit(u.id, "PUBLICAR_VERSAO", "DiplomaVersao", v.id, { questoesAfetadas: afetadas.length, avisados: leitores.length });
  revalidatePath("/legislacao", "layout");
  redirect(`/admin/legislacao/${v.diplomaId}?publicada=${afetadas.length}`);
}

export async function rejeitarVersao(fd: FormData) {
  const u = await staff();
  const v = await prisma.diplomaVersao.update({ where: { id: String(fd.get("id")) }, data: { status: "REJEITADA", notas: s(fd, "motivo") } });
  await audit(u.id, "REJEITAR_VERSAO", "DiplomaVersao", v.id);
  revalidatePath(`/admin/legislacao/${v.diplomaId}`);
}

// ───── Questões ─────
export async function moderarQuestao(fd: FormData) {
  const u = await staff();
  const id = String(fd.get("id")), acao = String(fd.get("acao"));
  const status = acao === "aprovar" ? "PUBLICADA" : acao === "rejeitar" ? "REJEITADA" : acao === "desatualizar" ? "DESATUALIZADA" : null;
  if (!status) return;
  await prisma.questao.update({ where: { id }, data: { status, ...(acao === "aprovar" ? { versaoAfetadaId: null } : {}) } });
  await audit(u.id, status, "Questao", id);
  revalidatePath("/admin/questoes");
}

export async function salvarQuestaoForm(_: { erro?: string; ok?: string } | undefined, fd: FormData): Promise<{ erro?: string; ok?: string } | undefined> {
  const u = await staff();
  const tipo = fd.get("tipo") === "ME" ? "ME" : "CE";
  const letras = ["A", "B", "C", "D", "E"];
  const e: QuestaoEntrada = {
    tipo, enunciado: s(fd, "enunciado") ?? undefined, assertiva: s(fd, "assertiva") ?? undefined, gabarito: s(fd, "gabarito") ?? undefined,
    alternativas: tipo === "ME" ? letras.filter((l) => s(fd, `alt_${l}`)).map((l) => ({ letra: l, texto: s(fd, `alt_${l}`)!, correta: s(fd, "correta") === l })) : undefined,
    origem: (s(fd, "origem") ?? "INEDITA") as QuestaoEntrada["origem"], banca: s(fd, "banca") ?? undefined, ano: s(fd, "ano") ? Number(s(fd, "ano")) : undefined,
    concurso: s(fd, "orgao") && s(fd, "cargo") ? { orgao: s(fd, "orgao")!, cargo: s(fd, "cargo")! } : undefined, cargo: s(fd, "cargo") ?? undefined,
    disciplina: s(fd, "disciplina") ?? "", lei: s(fd, "lei") ?? undefined, dispositivo: s(fd, "dispositivo") ?? undefined, trecho: s(fd, "trecho") ?? undefined,
    comentario: s(fd, "comentario") ?? undefined, pegadinha: s(fd, "pegadinha") ?? undefined, dificuldade: Number(s(fd, "dificuldade") ?? 2),
    temas: (s(fd, "temas") ?? "").split(",").map((t) => t.trim()).filter(Boolean), fonte: s(fd, "fonte") ?? undefined, licenca: s(fd, "licenca") ?? undefined,
  };
  try {
    const q = await criarQuestao(e, { status: s(fd, "status") ?? "PUBLICADA", userId: u.id });
    await audit(u.id, "CRIAR", "Questao", q.id);
    revalidatePath("/admin/questoes");
    return { ok: "Questão cadastrada." };
  } catch (err) { return { erro: (err as Error).message }; }
}

export async function importarQuestoes(_: { erro?: string; ok?: string } | undefined, fd: FormData): Promise<{ erro?: string; ok?: string } | undefined> {
  const u = await staff();
  const formato = s(fd, "formato"), dados = String(fd.get("dados") || "");
  let itens: QuestaoEntrada[];
  try { itens = formato === "csv" ? csvParaEntradas(dados) : JSON.parse(dados); } catch { return { erro: "Não foi possível ler os dados. Verifique o formato." }; }
  if (!Array.isArray(itens) || !itens.length) return { erro: "Nenhuma questão encontrada." };
  const erros: string[] = [];
  let ok = 0;
  for (const [i, e] of itens.slice(0, 1000).entries()) {
    try { await criarQuestao(e, { status: s(fd, "status") ?? "PENDENTE_REVISAO", userId: u.id }); ok++; } catch (err) { erros.push(`#${i + 1}: ${(err as Error).message}`); }
  }
  await audit(u.id, "IMPORTAR", "Questao", undefined, { ok, erros: erros.length });
  revalidatePath("/admin/questoes");
  return erros.length ? { erro: `${ok} importada(s). Falhas:\n${erros.slice(0, 30).join("\n")}` } : { ok: `${ok} questão(ões) importada(s).` };
}

// ───── Conteúdo editorial ─────
export async function salvarJurisprudencia(fd: FormData) {
  const u = await staff();
  const dataJ = s(fd, "dataJulgamento");
  const j = await prisma.jurisprudencia.create({ data: {
    tipo: s(fd, "tipo") ?? "JULGADO", tribunal: s(fd, "tribunal") ?? "STF", numero: s(fd, "numero"), titulo: s(fd, "titulo") ?? "", resumo: s(fd, "resumo") ?? "", entendimento: s(fd, "entendimento") ?? "",
    processo: s(fd, "processo"), relator: s(fd, "relator"), dataJulgamento: dataJ ? new Date(`${dataJ}T12:00:00-03:00`) : null, informativo: s(fd, "informativo"), assunto: s(fd, "assunto"),
    disciplinaId: String(fd.get("disciplinaId")), situacao: "VIGENTE", situacaoNota: s(fd, "situacaoNota"), fonteUrl: s(fd, "fonteUrl"), dataReferencia: new Date(),
    repercussaoGeral: fd.get("rg") === "on", repetitivo: fd.get("repetitivo") === "on", temaNumero: s(fd, "temaNumero"),
    busca: normalize(`${s(fd, "numero") ?? ""} ${s(fd, "titulo") ?? ""} ${s(fd, "entendimento") ?? ""} ${s(fd, "assunto") ?? ""}`),
  } });
  await audit(u.id, "CRIAR", "Jurisprudencia", j.id);
  revalidatePath("/jurisprudencia");
  revalidatePath("/admin/conteudo");
}

export async function atualizarSituacaoJuris(fd: FormData) {
  const u = await staff();
  const id = String(fd.get("id")), situacao = String(fd.get("situacao"));
  if (!["VIGENTE", "SUPERADA", "CANCELADA", "ALTERADA", "DISTINGUIDA"].includes(situacao)) return;
  await prisma.jurisprudencia.update({ where: { id }, data: { situacao, situacaoNota: s(fd, "nota"), dataReferencia: new Date() } });
  await audit(u.id, `SITUACAO_${situacao}`, "Jurisprudencia", id);
  revalidatePath("/jurisprudencia", "layout");
  revalidatePath("/admin/conteudo");
}

export async function salvarTabela(fd: FormData) {
  const u = await staff();
  const t = await prisma.tabelaItem.create({ data: { categoria: s(fd, "categoria") ?? "PRAZO_PROCESSUAL", assunto: s(fd, "assunto") ?? "", valor: s(fd, "valor") ?? "", observacao: s(fd, "observacao"), disciplinaId: String(fd.get("disciplinaId")), diplomaId: String(fd.get("diplomaId")), referencia: s(fd, "referencia") ?? "", busca: normalize(`${s(fd, "assunto")} ${s(fd, "valor")} ${s(fd, "referencia")}`) } });
  await audit(u.id, "CRIAR", "TabelaItem", t.id);
  revalidatePath("/tabelas");
  revalidatePath("/admin/conteudo");
}

export async function salvarDoutrina(fd: FormData) {
  const u = await staff();
  const d = await prisma.doutrina.create({ data: { assunto: s(fd, "assunto") ?? "", disciplinaId: String(fd.get("disciplinaId")), conceito: s(fd, "conceito") ?? "", assertiva: s(fd, "assertiva"), entendimentoBanca: s(fd, "entendimentoBanca"), gabarito: s(fd, "gabarito"), referencia: s(fd, "referencia"), comentario: s(fd, "comentario"), origem: "INEDITA", destaques: JSON.stringify((s(fd, "destaques") ?? "").split(",").map((x) => x.trim()).filter(Boolean)), busca: normalize(`${s(fd, "assunto")} ${s(fd, "conceito")}`) } });
  await audit(u.id, "CRIAR", "Doutrina", d.id);
  revalidatePath("/doutrina");
  revalidatePath("/admin/conteudo");
}

export async function salvarFlashcardPublico(fd: FormData) {
  const u = await staff();
  const deckNome = s(fd, "deck") ?? "Geral";
  const deck = (await prisma.deck.findFirst({ where: { nome: deckNome, ownerId: null } })) ?? (await prisma.deck.create({ data: { nome: deckNome, descricao: "Baralho da plataforma" } }));
  const f = await prisma.flashcard.create({ data: { deckId: deck.id, frente: s(fd, "frente") ?? "", verso: s(fd, "verso") ?? "", fundamento: s(fd, "fundamento"), tipo: s(fd, "tipo") ?? "LEI", disciplinaId: s(fd, "disciplinaId"), status: "PENDENTE_REVISAO", busca: normalize(`${s(fd, "frente")} ${s(fd, "verso")}`) } });
  await audit(u.id, "CRIAR", "Flashcard", f.id);
  revalidatePath("/flashcards");
  revalidatePath("/admin/conteudo");
}

// ───── Usuários (somente ADMIN) ─────
export async function alterarPapel(fd: FormData) {
  const u = await requireRole("ADMIN");
  const id = String(fd.get("id")), role = String(fd.get("role"));
  if (!["STUDENT", "EDITOR", "ADMIN"].includes(role) || id === u.id) return;
  await prisma.user.update({ where: { id }, data: { role } });
  await audit(u.id, `PAPEL_${role}`, "User", id);
  revalidatePath("/admin/usuarios");
}

export async function alternarAtivo(fd: FormData) {
  const u = await requireRole("ADMIN");
  const id = String(fd.get("id"));
  if (id === u.id) return;
  const alvo = await prisma.user.findUniqueOrThrow({ where: { id } });
  await prisma.user.update({ where: { id }, data: { ativo: !alvo.ativo } });
  if (alvo.ativo) await prisma.session.deleteMany({ where: { userId: id } });
  await audit(u.id, alvo.ativo ? "DESATIVAR" : "ATIVAR", "User", id);
  revalidatePath("/admin/usuarios");
}

// ───── Revisão de flashcards da plataforma ─────
export async function revisarFlashcards(fd: FormData) {
  const u = await staff();
  const status = String(fd.get("status"));
  if (!["PUBLICADA", "REJEITADA", "PENDENTE_REVISAO"].includes(status)) return;
  const ids = fd.getAll("id").map(String).filter(Boolean);
  const deckId = s(fd, "deckId");
  const where = ids.length ? { id: { in: ids } } : deckId ? { deckId, ownerId: null, status: "PENDENTE_REVISAO" } : null;
  if (!where) return;
  const r = await prisma.flashcard.updateMany({ where: { ...where, ownerId: null }, data: { status } });
  await audit(u.id, `FLASHCARD_${status}`, "Flashcard", deckId ?? ids[0] ?? "-", { quantidade: r.count });
  revalidatePath("/admin/flashcards");
  revalidatePath("/flashcards");
}
