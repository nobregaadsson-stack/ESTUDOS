import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtData } from "@/lib/dates";
import { BotaoImprimir } from "@/components/leitor";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser();
  const p = await prisma.desafioParticipacao.findFirst({ where: { id, userId: u.id, status: "CONCLUIDO" }, include: { desafio: true } });
  if (!p) notFound();
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="no-print flex justify-end"><BotaoImprimir /></div>
      <div className="card space-y-6 py-14 text-center" style={{ border: "3px double var(--accent)" }}>
        <div className="text-xs font-semibold uppercase tracking-[0.3em] muted">Certificado de conclusão de desafio</div>
        <div className="text-4xl" aria-hidden>🏆</div>
        <p className="text-lg">Certificamos que</p>
        <p className="font-serif text-3xl font-semibold">{u.name}</p>
        <p className="text-lg">concluiu o desafio</p>
        <p className="font-serif text-2xl">“{p.desafio.titulo}”</p>
        <p className="muted">iniciado em {fmtData(p.inicio)} e concluído em {fmtData(p.concluidoEm)}, na plataforma 🪿Concursos.</p>
        <p className="text-xs faint">Documento de reconhecimento pessoal de estudo, sem valor acadêmico. Código de verificação: {p.id}</p>
      </div>
    </div>
  );
}
