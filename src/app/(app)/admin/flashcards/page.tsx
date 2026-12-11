import { prisma } from "@/lib/db";
import { PageHeader, Section, Tabs, Empty } from "@/components/ui";
import { revisarFlashcards } from "@/app/actions/admin";

export const metadata = { title: "Revisão de flashcards" };
const ABAS = { PENDENTE_REVISAO: "Pendentes", PUBLICADA: "Publicados", REJEITADA: "Rejeitados" } as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; deck?: string }> }) {
  const sp = await searchParams;
  const status = (sp.status && sp.status in ABAS ? sp.status : "PENDENTE_REVISAO") as keyof typeof ABAS;
  const where = { ownerId: null, status, ...(sp.deck ? { deckId: sp.deck } : {}) };
  const [cards, total, grupos, decks] = await Promise.all([
    prisma.flashcard.findMany({ where, take: 60, orderBy: [{ deckId: "asc" }, { createdAt: "asc" }], include: { deck: true, dispositivo: { select: { chave: true, diploma: { select: { apelido: true, nome: true } } } } } }),
    prisma.flashcard.count({ where }),
    prisma.flashcard.groupBy({ by: ["status"], where: { ownerId: null }, _count: true }),
    prisma.deck.findMany({ where: { ownerId: null }, orderBy: { nome: "asc" }, select: { id: true, nome: true, _count: { select: { flashcards: { where: { status } } } } } }),
  ]);
  const cont = Object.fromEntries(grupos.map((g) => [g.status, g._count]));
  const alvo = status === "PENDENTE_REVISAO" ? "PUBLICADA" : "PENDENTE_REVISAO";
  return (
    <div className="space-y-6">
      <PageHeader title="Revisão de flashcards" subtitle="Cartões da plataforma só aparecem para os alunos depois de publicados." />
      <Tabs active={status} items={(Object.keys(ABAS) as (keyof typeof ABAS)[]).map((k) => ({ key: k, href: `/admin/flashcards?status=${k}`, label: `${ABAS[k]} (${cont[k] ?? 0})` }))} />
      <Section title="Por baralho">
        <div className="flex flex-wrap gap-2">
          {decks.filter((d) => d._count.flashcards > 0).map((d) => (
            <div key={d.id} className="card flex items-center gap-2 p-2 text-sm">
              <a href={`/admin/flashcards?status=${status}&deck=${d.id}`} className="underline">{d.nome} ({d._count.flashcards})</a>
              {status === "PENDENTE_REVISAO" && <form action={revisarFlashcards}><input type="hidden" name="deckId" value={d.id} /><input type="hidden" name="status" value="PUBLICADA" /><button className="btn btn-primary btn-sm">Publicar baralho</button></form>}
            </div>
          ))}
        </div>
      </Section>
      <Section title={`${ABAS[status]} — ${total} cartões${total > 60 ? " (mostrando 60)" : ""}`}>
        {cards.length === 0 ? <Empty title="Nenhum cartão aqui." /> : (
          <div className="space-y-2">
            {cards.map((c) => (
              <div key={c.id} className="card p-3 text-sm">
                <div className="muted text-xs">{c.deck?.nome} · {c.tipo}{c.dispositivo ? ` · ${c.dispositivo.diploma.apelido ?? c.dispositivo.diploma.nome}, ${c.dispositivo.chave}` : ""}</div>
                <p className="font-medium">{c.frente}</p>
                <p className="whitespace-pre-line">{c.verso}</p>
                {c.fundamento && <p className="muted text-xs">Fundamento: {c.fundamento}</p>}
                <div className="mt-2 flex gap-2">
                  <form action={revisarFlashcards}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value={alvo} /><button className="btn btn-sm">{alvo === "PUBLICADA" ? "Publicar" : "Voltar a pendente"}</button></form>
                  {status !== "REJEITADA" && <form action={revisarFlashcards}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="REJEITADA" /><button className="btn btn-sm btn-danger">Rejeitar</button></form>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}
