import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDias, fmtData, inicioDoDia } from "@/lib/dates";
import { PageHeader, Empty } from "@/components/ui";
import { marcarNotificacoes } from "@/app/actions/conta";

export const metadata = { title: "Notificações" };

// Gera avisos de rotina (revisões atrasadas, flashcards vencidos) no máximo uma vez por dia.
async function lembretes(userId: string) {
  const hoje = inicioDoDia();
  const ja = await prisma.notificacao.findFirst({ where: { userId, tipo: "LEMBRETE", createdAt: { gte: hoje } } });
  if (ja) return;
  const [atrasadas, cards] = await Promise.all([
    prisma.revisaoProgramada.count({ where: { userId, concluidaEm: null, dueDate: { lt: hoje } } }),
    prisma.cardState.count({ where: { userId, due: { lt: addDias(hoje, 1) } } }),
  ]);
  if (atrasadas) await prisma.notificacao.create({ data: { userId, tipo: "LEMBRETE", titulo: "Revisões atrasadas", mensagem: `Você tem ${atrasadas} revisão(ões) programada(s) atrasada(s).`, link: "/cronogramas#revisoes" } });
  if (cards) await prisma.notificacao.create({ data: { userId, tipo: "LEMBRETE", titulo: "Flashcards para hoje", mensagem: `${cards} cartão(ões) aguardam revisão.`, link: "/flashcards/revisar" } });
}

export default async function Page() {
  const u = await requireUser();
  await lembretes(u.id);
  const ns = await prisma.notificacao.findMany({ where: { userId: u.id }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="Notificações" actions={ns.some((n) => !n.lida) ? <form action={marcarNotificacoes}><button className="btn">Marcar todas como lidas</button></form> : undefined} />
      {ns.length === 0 ? <Empty title="Nenhuma notificação">Avisos de alterações na legislação, revisões e desafios aparecem aqui.</Empty> : (
        <ul className="space-y-2">{ns.map((n) => (
          <li key={n.id} className="card flex items-start gap-3" style={n.lida ? { opacity: 0.65 } : { borderColor: "var(--accent)" }}>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{n.titulo}</div>
              <p className="text-sm muted">{n.mensagem}</p>
              <div className="mt-1 flex gap-3 text-xs faint"><span>{fmtData(n.createdAt, { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>{n.link && <Link className="link" href={n.link}>Abrir</Link>}</div>
            </div>
            {!n.lida && <form action={marcarNotificacoes}><input type="hidden" name="id" value={n.id} /><button className="btn btn-sm btn-ghost">Lida</button></form>}
          </li>
        ))}</ul>
      )}
    </div>
  );
}
