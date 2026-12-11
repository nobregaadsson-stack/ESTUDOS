import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { diaKey } from "@/lib/dates";
import { TIPOS_ATIVIDADE } from "@/lib/constants";

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const ymd = (d: Date) => diaKey(d).replace(/-/g, "");

// Arquivo .ics (iCalendar) com as atividades do cronograma, para importar no Google Agenda, Apple Calendar ou Outlook.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser();
  const c = await prisma.cronograma.findFirst({ where: { id, userId: u.id } });
  if (!c) return new Response("Cronograma não encontrado", { status: 404 });
  const ats = await prisma.atividade.findMany({ where: { cronogramaId: id, status: { not: "REPROGRAMADA" } }, orderBy: { data: "asc" } });
  const agora = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Concursos//Cronograma//PT-BR", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${esc(c.nome)}`];
  for (const a of ats) {
    const fim = new Date(a.data.getTime() + 86400000);
    linhas.push("BEGIN:VEVENT", `UID:${a.id}@concursos.local`, `DTSTAMP:${agora}`, `DTSTART;VALUE=DATE:${ymd(a.data)}`, `DTEND;VALUE=DATE:${ymd(fim)}`,
      `SUMMARY:${esc(`${TIPOS_ATIVIDADE[a.tipo]?.icon ?? ""} ${a.titulo}`.trim())}`,
      `DESCRIPTION:${esc(`${TIPOS_ATIVIDADE[a.tipo]?.label ?? a.tipo} · ${a.minutos} min${a.meta ? ` · meta ${a.meta}` : ""}${a.descricao ? `\n${a.descricao}` : ""}`)}`,
      `STATUS:${a.status === "CONCLUIDA" ? "CONFIRMED" : "TENTATIVE"}`, "TRANSP:TRANSPARENT", "END:VEVENT");
  }
  if (c.dataProva) linhas.push("BEGIN:VEVENT", `UID:prova-${c.id}@concursos.local`, `DTSTAMP:${agora}`, `DTSTART;VALUE=DATE:${ymd(c.dataProva)}`, `DTEND;VALUE=DATE:${ymd(new Date(c.dataProva.getTime() + 86400000))}`, "SUMMARY:🎯 Dia da prova", "END:VEVENT");
  linhas.push("END:VCALENDAR");
  const nome = c.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "-").slice(0, 40) || "cronograma";
  return new Response(linhas.join("\r\n") + "\r\n", { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${nome}.ics"`, "Cache-Control": "no-store" } });
}
