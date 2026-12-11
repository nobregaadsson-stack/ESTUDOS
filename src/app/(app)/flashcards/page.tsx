import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { criarCartao } from "@/app/actions/flashcards";
import { PageHeader, Stat, Section, Progress } from "@/components/ui";
import { ArrowRight, Layers, Play } from "lucide-react";

export const metadata = { title: "Flashcards" };

export default async function Page() {
  const u = await requireUser();
  const visivel = { OR: [{ ownerId: null, status: "PUBLICADA" }, { ownerId: u.id }] };
  const cartaoVisivel = { OR: [{ ownerId: null, status: "PUBLICADA" }, { ownerId: u.id }] };
  const [decks, due, novos, revHoje, discs, meus] = await Promise.all([
    prisma.deck.findMany({ where: { OR: [{ ownerId: null }, { ownerId: u.id }] }, include: { flashcards: { where: cartaoVisivel, select: { id: true, states: { where: { userId: u.id }, select: { due: true } } } } }, orderBy: { nome: "asc" } }),
    prisma.cardState.count({ where: { userId: u.id, due: { lte: new Date() }, repeticoes: { gte: 0 }, ultimaRev: { not: null } } }),
    prisma.flashcard.count({ where: { ...visivel, states: { none: { userId: u.id, ultimaRev: { not: null } } } } }),
    prisma.reviewLog.count({ where: { userId: u.id, createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } } }),
    prisma.disciplina.findMany({ orderBy: { ordem: "asc" } }),
    prisma.flashcard.findMany({ where: { ownerId: u.id }, orderBy: { createdAt: "desc" }, take: 20, include: { deck: true } }),
  ]);
  const agora = new Date();
  return (
    <div className="space-y-6">
      <PageHeader title="Flashcards" subtitle="Repetição espaçada (SM-2 adaptado): avalie cada cartão como Errei, Difícil, Bom ou Fácil e o sistema agenda a próxima revisão."
        actions={<Link href="/flashcards/revisar" className="btn btn-primary"><Play size={14} fill="currentColor" />Revisar agora ({due + Math.min(novos, 20)})</Link>} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Para revisar" value={due} /><Stat label="Novos disponíveis" value={novos} hint="Até 20 novos por sessão" />
        <Stat label="Revisados hoje" value={revHoje} /><Stat label="Meus cartões" value={meus.length} />
      </div>
      <Section title="Baralhos">
        <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map((d) => {
            const vencidos = d.flashcards.filter((f) => f.states[0] && f.states[0].due <= agora).length;
            const novosD = d.flashcards.filter((f) => !f.states[0]).length;
            return (
              <Link key={d.id} href={`/flashcards/revisar?deck=${d.id}`} className="card card-hover group relative flex flex-col gap-3 overflow-hidden !pl-5">
                <span className="absolute inset-y-0 left-0 w-1" style={{ background: d.ownerId ? "var(--series-3)" : "var(--accent)" }} aria-hidden />
                <div className="flex items-start gap-3">
                  <span className="icon-tile !h-9 !w-9" style={{ background: "var(--accent-soft)", color: "var(--accent)" }}><Layers size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold leading-snug">{d.nome}</div>
                    <div className="text-xs faint">{d.ownerId ? "Baralho pessoal" : "Baralho da plataforma"} · {d.flashcards.length} cartões</div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div><div className="text-lg font-bold tabular-nums">{d.flashcards.length - novosD}</div><div className="text-[11px] faint">Estudados</div></div>
                  <div><div className="text-lg font-bold tabular-nums" style={{ color: vencidos ? "var(--warn)" : undefined }}>{vencidos}</div><div className="text-[11px] faint">Para revisar</div></div>
                  <div><div className="text-lg font-bold tabular-nums">{novosD}</div><div className="text-[11px] faint">Novos</div></div>
                </div>
                <Progress value={d.flashcards.length - novosD} max={d.flashcards.length} />
                <span className="inline-flex items-center gap-1 text-sm font-semibold link">Estudar baralho<ArrowRight size={14} className="transition-transform duration-200 group-hover:translate-x-1" /></span>
              </Link>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="muted">Filas especiais:</span>
          {[["tipo=PRAZO", "Prazos e números"], ["tipo=JURISPRUDENCIA", "Jurisprudência"], ["tipo=DOUTRINA", "Doutrina"], ["dificeis=1", "Marcados como difíceis"], ["favoritos=1", "Favoritos"]].map(([q, l]) => <Link key={q} href={`/flashcards/revisar?${q}`} className="tab">{l}</Link>)}
          {discs.slice(0, 4).map((d) => <Link key={d.id} href={`/flashcards/revisar?disciplina=${d.id}`} className="tab">{d.nome}</Link>)}
        </div>
      </Section>
      <Section title="Criar cartão personalizado">
        <form action={criarCartao} className="card grid gap-3 md:grid-cols-2">
          <div><label className="label">Frente</label><textarea name="frente" required rows={3} className="textarea" placeholder="Pergunta, afirmação incompleta ou informação a memorizar" /></div>
          <div><label className="label">Verso</label><textarea name="verso" required rows={3} className="textarea" placeholder="Resposta e explicação" /></div>
          <div><label className="label">Fundamento legal</label><input name="fundamento" className="input" placeholder="ex.: CPP, art. 316, parágrafo único" /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Tipo</label><select name="tipo" className="select"><option value="PERSONALIZADO">Personalizado</option><option value="LEI">Lei</option><option value="PRAZO">Prazo/número</option><option value="JURISPRUDENCIA">Jurisprudência</option><option value="DOUTRINA">Doutrina</option></select></div>
            <div><label className="label">Disciplina</label><select name="disciplinaId" className="select"><option value="">—</option>{discs.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Baralho</label><select name="deckId" className="select"><option value="">Sem baralho</option>{decks.filter((d) => d.ownerId).map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></div>
            <div><label className="label">ou novo baralho</label><input name="novoDeck" className="input" placeholder="Nome" /></div>
          </div>
          <div className="flex items-end justify-end"><button className="btn btn-primary">Criar cartão</button></div>
        </form>
      </Section>
    </div>
  );
}
