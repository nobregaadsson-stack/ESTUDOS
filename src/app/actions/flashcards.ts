"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { agendar, type Nota } from "@/lib/srs";
import { registrarFlashcard } from "@/lib/estudo";
import { normalize } from "@/lib/text";

export async function avaliarCartao(flashcardId: string, nota: Nota) {
  const user = await requireUser();
  const card = await prisma.flashcard.findUnique({ where: { id: flashcardId }, select: { dispositivoId: true } });
  const st = await prisma.cardState.findUnique({ where: { userId_flashcardId: { userId: user.id, flashcardId } } });
  const base = st ?? { intervalo: 0, facilidade: 2.5, repeticoes: 0, lapsos: 0, estado: "NOVO" };
  const r = agendar(base, nota);
  await prisma.cardState.upsert({
    where: { userId_flashcardId: { userId: user.id, flashcardId } },
    create: { userId: user.id, flashcardId, due: r.due, intervalo: r.intervalo, facilidade: r.facilidade, repeticoes: r.repeticoes, lapsos: r.lapsos, estado: r.estado, ultimaRev: new Date() },
    update: { due: r.due, intervalo: r.intervalo, facilidade: r.facilidade, repeticoes: r.repeticoes, lapsos: r.lapsos, estado: r.estado, ultimaRev: new Date() },
  });
  await prisma.reviewLog.create({ data: { userId: user.id, flashcardId, nota, intervaloAntes: base.intervalo, intervaloDepois: r.intervalo } });
  await registrarFlashcard(user.id, flashcardId, card?.dispositivoId ?? null);
  return { due: r.due.toISOString(), intervalo: r.intervalo };
}

export async function marcarCartao(flashcardId: string, campo: "favorito" | "dificil", valor: boolean) {
  const user = await requireUser();
  await prisma.cardState.upsert({
    where: { userId_flashcardId: { userId: user.id, flashcardId } },
    create: { userId: user.id, flashcardId, due: new Date(), [campo]: valor },
    update: { [campo]: valor },
  });
}

export async function criarCartao(fd: FormData) {
  const user = await requireUser();
  const frente = String(fd.get("frente") ?? "").trim(), verso = String(fd.get("verso") ?? "").trim();
  if (!frente || !verso) return;
  let deckId = String(fd.get("deckId") ?? "") || null;
  const novoDeck = String(fd.get("novoDeck") ?? "").trim();
  if (novoDeck) deckId = (await prisma.deck.create({ data: { nome: novoDeck, ownerId: user.id } })).id;
  if (deckId && !(await prisma.deck.findFirst({ where: { id: deckId, OR: [{ ownerId: user.id }, { ownerId: null }] } }))) deckId = null;
  await prisma.flashcard.create({
    data: {
      frente, verso, fundamento: String(fd.get("fundamento") ?? "") || null, tipo: String(fd.get("tipo") ?? "PERSONALIZADO"),
      disciplinaId: String(fd.get("disciplinaId") ?? "") || null, dispositivoId: String(fd.get("dispositivoId") ?? "") || null,
      deckId, ownerId: user.id, origem: "USUARIO", busca: normalize(frente + " " + verso),
    },
  });
  revalidatePath("/flashcards");
}

export async function cartaoDaTabela(itemId: string) {
  const user = await requireUser();
  const t = await prisma.tabelaItem.findUniqueOrThrow({ where: { id: itemId } });
  const ex = await prisma.flashcard.findFirst({ where: { ownerId: user.id, frente: { contains: t.assunto, mode: "insensitive" } } });
  if (ex) return { ok: true, existente: true };
  let deck = await prisma.deck.findFirst({ where: { ownerId: user.id, nome: "Minhas tabelas" } });
  deck ??= await prisma.deck.create({ data: { nome: "Minhas tabelas", ownerId: user.id, descricao: "Cartões gerados a partir das aba Prazos e Números" } });
  await prisma.flashcard.create({ data: { frente: `${t.assunto}?`, verso: `${t.valor}\n(${t.referencia})`, tipo: "PRAZO", dispositivoId: t.dispositivoId, disciplinaId: t.disciplinaId, deckId: deck.id, ownerId: user.id, origem: "USUARIO", busca: normalize(t.assunto + " " + t.valor) } });
  revalidatePath("/flashcards");
  return { ok: true, existente: false };
}

export async function excluirCartao(id: string) {
  const user = await requireUser();
  await prisma.flashcard.deleteMany({ where: { id, ownerId: user.id } });
  revalidatePath("/flashcards");
}
