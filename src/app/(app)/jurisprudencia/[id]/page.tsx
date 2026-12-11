import Link from "next/link";
import { Check, TriangleAlert } from "lucide-react";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { registrarGenerico } from "@/lib/estudo";
import { PageHeader } from "@/components/ui";
import { fmtData } from "@/lib/dates";
import { rotuloCompleto } from "@/lib/legis-parser";
import { ORIGEM_QUESTAO } from "@/lib/constants";

async function revisar(fd: FormData) {
  "use server";
  const u = await requireUser();
  const id = String(fd.get("id"));
  await registrarGenerico(u.id, "JURISPRUDENCIA", id, 3);
  revalidatePath(`/jurisprudencia/${id}`);
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await requireUser();
  const j = await prisma.jurisprudencia.findUnique({ where: { id }, include: { disciplina: true, dispositivos: { include: { dispositivo: { include: { diploma: true } } } }, questoes: { include: { questao: { include: { banca: true, concurso: true } } } } } });
  if (!j) notFound();
  const revisoes = await prisma.estudoLog.count({ where: { userId: u.id, tipo: "JURISPRUDENCIA", refId: id } });
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => v ? <div className="flex gap-3 py-1 text-sm"><span className="w-40 shrink-0 muted">{k}</span><span>{v}</span></div> : null;
  return (
    <div className="space-y-6">
      <PageHeader title={j.titulo} subtitle={`${j.tribunal} · ${j.disciplina.nome}${j.assunto ? ` · ${j.assunto}` : ""}`} crumbs={[{ href: "/jurisprudencia", label: "Jurisprudência" }]}
        actions={<form action={revisar}><input type="hidden" name="id" value={j.id} /><button className="btn btn-primary"><Check size={15} />Registrar revisão{revisoes ? ` (${revisoes})` : ""}</button></form>} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {j.situacao !== "VIGENTE" && <div className="card badge-red text-sm"><strong><TriangleAlert size={14} className="mr-1 inline" />Entendimento {j.situacao.toLowerCase()}.</strong> O texto abaixo é mantido para fins históricos e não representa a posição atual do tribunal.{j.situacaoNota ? ` ${j.situacaoNota}` : ""}</div>}
          <div className="card space-y-3">
            <div className="label">{j.tipo === "JULGADO" ? "Entendimento firmado / tese" : "Enunciado"}</div>
            <blockquote className="law border-l-4 pl-4" style={{ borderColor: "var(--accent)" }}>{j.entendimento}</blockquote>
            <div className="label pt-2">Resumo objetivo</div><p className="text-sm">{j.resumo}</p>
            {j.fundamentacao && <><div className="label pt-2">Fundamentação</div><p className="text-sm">{j.fundamentacao}</p></>}
          </div>
          {j.questoes.length > 0 && (
            <div className="card space-y-3">
              <div className="font-semibold">Cobrado em questões</div>
              {j.questoes.map(({ questao: q }) => (
                <div key={q.id} className="rounded-lg border p-3 text-sm" style={{ borderColor: "var(--border)" }}>
                  <div className="mb-1 flex flex-wrap gap-1 text-xs"><span className={`badge ${ORIGEM_QUESTAO[q.origem].cls}`}>{ORIGEM_QUESTAO[q.origem].label}</span>{q.banca && <span className="badge">{q.banca.sigla}</span>}{q.ano && <span className="badge">{q.ano}</span>}{q.concurso && <span className="badge">{q.concurso.orgao}</span>}</div>
                  <p className="law">{q.assertiva ?? q.enunciado}</p>
                  <details className="mt-1"><summary className="cursor-pointer text-xs link">Ver gabarito e comentário</summary><p className="mt-1"><strong>Gabarito: {q.gabaritoCE === "C" ? "CERTO" : q.gabaritoCE === "E" ? "ERRADO" : "ver alternativas"}</strong> — {q.comentario}</p></details>
                </div>
              ))}
            </div>
          )}
        </div>
        <aside className="card h-fit">
          <Row k="Tipo" v={j.tipo.replace("_", " ").toLowerCase()} />
          <Row k="Número" v={j.numero} />
          <Row k="Processo" v={j.processo} />
          <Row k="Relator" v={j.relator} />
          <Row k={j.tipo === "JULGADO" ? "Julgamento" : "Aprovação"} v={fmtData(j.dataJulgamento)} />
          <Row k="Publicação" v={j.dataPublicacao ? fmtData(j.dataPublicacao) : null} />
          <Row k="Informativo" v={j.informativo} />
          <Row k="Repercussão geral" v={j.repercussaoGeral ? `Sim${j.temaNumero ? ` — Tema ${j.temaNumero}` : ""}` : null} />
          <Row k="Repetitivo" v={j.repetitivo ? "Sim" : null} />
          <Row k="Situação" v={<span className={`badge ${j.situacao === "VIGENTE" ? "badge-green" : "badge-red"}`}>{j.situacao.toLowerCase()}</span>} />
          <Row k="Data de referência" v={fmtData(j.dataReferencia)} />
          {j.situacaoNota && <p className="mt-2 text-xs faint">{j.situacaoNota}</p>}
          {j.fonteUrl && <a href={j.fonteUrl} target="_blank" rel="noreferrer" className="link mt-2 block text-sm">Consultar no portal oficial ↗</a>}
          <div className="label mt-4">Artigos relacionados</div>
          {j.dispositivos.length ? j.dispositivos.map((d) => <Link key={d.dispositivoId} className="link block text-sm" href={`/legislacao/${d.dispositivo.diploma.slug}#${d.dispositivo.artigoId ?? d.dispositivoId}`}>{d.dispositivo.diploma.apelido} — {rotuloCompleto(d.dispositivo.chave)}</Link>) : <span className="text-sm faint">—</span>}
        </aside>
      </div>
    </div>
  );
}
