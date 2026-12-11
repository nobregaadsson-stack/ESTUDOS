import type { Prisma } from "@prisma/client";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { previaIntervalos } from "@/lib/srs";
import { rotuloCompleto } from "@/lib/legis-parser";
import { PageHeader } from "@/components/ui";
import { RevisaoFlashcards, type CartaoFila } from "@/components/flashcard-review";

export const metadata = { title: "Revisar flashcards" };

export default async function Page({ searchParams }: { searchParams: Promise<{ deck?: string; tipo?: string; disciplina?: string; artigo?: string; dificeis?: string; favoritos?: string }> }) {
  const u = await requireUser();
  const sp = await searchParams;
  const where: Prisma.FlashcardWhereInput = { OR: [{ ownerId: null, status: "PUBLICADA" }, { ownerId: u.id }] };
  if (sp.deck) where.deckId = sp.deck;
  if (sp.tipo) where.tipo = sp.tipo;
  if (sp.disciplina) where.disciplinaId = sp.disciplina;
  if (sp.artigo) where.dispositivo = { OR: [{ id: sp.artigo }, { artigoId: sp.artigo }] };
  if (sp.dificeis) where.states = { some: { userId: u.id, dificil: true } };
  if (sp.favoritos) where.states = { some: { userId: u.id, favorito: true } };
  const cards = await prisma.flashcard.findMany({ where, include: { deck: true, states: { where: { userId: u.id } }, dispositivo: { select: { chave: true, id: true, artigoId: true, diploma: { select: { apelido: true, slug: true } } } } } });
  const agora = new Date();
  const filtroEspecial = !!(sp.artigo || sp.dificeis || sp.favoritos);
  const vencidos = cards.filter((c) => c.states[0]?.ultimaRev && c.states[0].due <= agora).sort((a, b) => a.states[0].due.getTime() - b.states[0].due.getTime());
  const novos = cards.filter((c) => !c.states[0]?.ultimaRev).slice(0, 20);
  const extras = filtroEspecial ? cards.filter((c) => c.states[0]?.ultimaRev && c.states[0].due > agora) : [];
  const fila: CartaoFila[] = [...vencidos, ...novos, ...extras].map((c) => {
    const st = c.states[0];
    return {
      id: c.id, frente: c.frente, verso: c.verso, fundamento: c.fundamento, deck: c.deck?.nome ?? null, novo: !st?.ultimaRev, favorito: !!st?.favorito, dificil: !!st?.dificil,
      ref: c.dispositivo ? `${c.dispositivo.diploma.apelido}, ${rotuloCompleto(c.dispositivo.chave)}` : null,
      refHref: c.dispositivo ? `/legislacao/${c.dispositivo.diploma.slug}#${c.dispositivo.artigoId ?? c.dispositivo.id}` : null,
      previa: previaIntervalos(st ? { intervalo: st.intervalo, facilidade: st.facilidade, repeticoes: st.repeticoes, lapsos: st.lapsos, estado: st.estado } : { intervalo: 0, facilidade: 2.5, repeticoes: 0, lapsos: 0, estado: "NOVO" }),
    };
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Fila de revisão" subtitle={`${vencidos.length} para revisar · ${novos.length} novos${extras.length ? ` · ${extras.length} extras (revisão antecipada)` : ""}`} crumbs={[{ href: "/flashcards", label: "Flashcards" }]} />
      <RevisaoFlashcards fila={fila} />
    </div>
  );
}
