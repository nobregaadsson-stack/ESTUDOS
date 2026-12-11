import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { WHERE_PRINCIPAIS, diplomasPrincipais } from "@/lib/diplomas";
import { rotuloCompleto } from "@/lib/legis-parser";
import { ORIGEM_QUESTAO } from "@/lib/constants";
import { PageHeader, Section, Tabs } from "@/components/ui";
import { QuestaoForm, ImportarForm } from "@/components/admin-forms";
import { moderarQuestao } from "@/app/actions/admin";
import { rotuloLei } from "@/lib/rotulo-lei";

const ABAS = { PENDENTE_REVISAO: "Pendentes", AFETADAS: "Afetadas por alteração legal", PUBLICADA: "Publicadas", REJEITADA: "Rejeitadas", DESATUALIZADA: "Desatualizadas" } as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string; origem?: string; novo?: string }> }) {
  const sp = await searchParams;
  const status = (sp.status && sp.status in ABAS ? sp.status : "PENDENTE_REVISAO") as keyof typeof ABAS;
  const where: Prisma.QuestaoWhereInput = status === "AFETADAS" ? { versaoAfetadaId: { not: null } } : { status };
  if (sp.origem) where.origem = sp.origem;
  const [qs, total, disciplinas, leis, bancas] = await Promise.all([
    prisma.questao.findMany({ where, take: 50, orderBy: { createdAt: "desc" }, include: { alternativas: { orderBy: { letra: "asc" } }, disciplina: true, banca: true, fundamento: { include: { diploma: { select: { apelido: true, slug: true } } } }, versaoAfetada: { select: { numero: true } } } }),
    prisma.questao.count({ where }),
    prisma.disciplina.findMany({ orderBy: { ordem: "asc" } }), diplomasPrincipais(), prisma.banca.findMany({ orderBy: { sigla: "asc" } }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Questões" subtitle="Revise questões geradas por IA e importadas, cadastre novas e trate as afetadas por alterações legislativas." actions={<><Link className="btn" href="?novo=1#cadastro">Cadastrar</Link><Link className="btn" href="?novo=2#importar">Importar em lote</Link></>} />
      <Tabs active={status} items={Object.entries(ABAS).map(([k, l]) => ({ key: k, label: l, href: `?status=${k}` }))} />
      <div className="flex gap-2 text-sm">{["", "IA", "CONCURSO", "INEDITA"].map((o) => <Link key={o} href={`?status=${status}${o ? `&origem=${o}` : ""}`} className={`badge ${sp.origem === o || (!sp.origem && !o) ? "badge-blue" : ""}`}>{o ? ORIGEM_QUESTAO[o]?.label ?? o : "Todas as origens"}</Link>)}</div>
      <p className="text-sm muted">{total} questão(ões){total > 50 ? " — exibindo as 50 mais recentes" : ""}.</p>
      <div className="space-y-3">{qs.map((q) => (
        <div key={q.id} className="card space-y-2 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`badge ${ORIGEM_QUESTAO[q.origem]?.cls ?? ""}`}>{q.origem === "IA" ? "GERADA POR INTELIGÊNCIA ARTIFICIAL" : ORIGEM_QUESTAO[q.origem]?.label}</span>
            <span className="muted">{q.disciplina.nome}{q.fundamento ? ` · ${rotuloCompleto(q.fundamento.chave)} — ${q.fundamento.diploma.apelido}` : ""}{q.banca ? ` · ${q.banca.sigla} ${q.ano ?? ""}` : ""}</span>
            {q.versaoAfetada && <span className="badge badge-red">Afetada pela v{q.versaoAfetada.numero}</span>}
          </div>
          <p className="whitespace-pre-line">{q.enunciado}</p>
          {q.assertiva && <p className="rounded p-2 font-serif" style={{ background: "var(--surface-2)" }}>{q.assertiva} <b>— Gabarito: {q.gabaritoCE === "C" ? "Certo" : "Errado"}</b></p>}
          {q.alternativas.length > 0 && <ul>{q.alternativas.map((a) => <li key={a.letra} style={a.correta ? { color: "var(--good)", fontWeight: 600 } : undefined}>{a.letra}) {a.texto}</li>)}</ul>}
          {q.fundamentoTrecho && <p className="text-xs"><span className="muted">Trecho do fundamento:</span> “{q.fundamentoTrecho}”</p>}
          {!q.fundamentoTrecho && q.origem === "IA" && <p className="text-xs badge-amber rounded px-2 py-1">O trecho citado pela IA não foi localizado literalmente no texto da lei: confira o fundamento.</p>}
          {q.fundamento && <details className="text-xs"><summary className="cursor-pointer muted">Texto do dispositivo de fundamento</summary><p className="mt-1 font-serif">{q.fundamento.texto}</p></details>}
          {q.comentario && <p className="text-xs muted">Comentário: {q.comentario}</p>}
          {q.fonte && <p className="text-xs faint">Fonte: {q.fonte}</p>}
          <div className="flex flex-wrap gap-2">
            {q.status !== "PUBLICADA" || q.versaoAfetadaId ? <form action={moderarQuestao}><input type="hidden" name="id" value={q.id} /><input type="hidden" name="acao" value="aprovar" /><button className="btn btn-sm btn-primary">{q.versaoAfetadaId ? "Conferida — manter publicada" : "Aprovar e publicar"}</button></form> : null}
            {q.status !== "REJEITADA" && <form action={moderarQuestao}><input type="hidden" name="id" value={q.id} /><input type="hidden" name="acao" value="rejeitar" /><button className="btn btn-sm btn-danger">Rejeitar</button></form>}
            {q.status === "PUBLICADA" && <form action={moderarQuestao}><input type="hidden" name="id" value={q.id} /><input type="hidden" name="acao" value="desatualizar" /><button className="btn btn-sm">Marcar desatualizada</button></form>}
          </div>
        </div>
      ))}</div>
      {sp.novo === "1" && <Section title="Cadastrar questão" id="cadastro"><QuestaoForm disciplinas={disciplinas.map((d) => ({ v: d.slug, l: d.nome }))} leis={leis.map((l) => ({ v: l.slug, l: rotuloLei(l) }))} bancas={bancas.map((b) => ({ v: b.sigla, l: b.sigla }))} /></Section>}
      {sp.novo === "2" && <Section title="Importar questões em lote" id="importar"><ImportarForm /></Section>}
    </div>
  );
}
