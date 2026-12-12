import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { fmtData } from "@/lib/dates";
import { TIPOS_DESAFIO, atualizarParticipacao } from "@/lib/desafios";
import { PageHeader, Section, Progress } from "@/components/ui";
import { participar, abandonar, criarDesafio } from "@/app/actions/desafios";
import { GansoArte, type TemaGanso } from "@/components/ganso-arte";

export const metadata = { title: "Desafios" };

const GANSO_DESAFIO: Record<string, TemaGanso> = { DIAS_CONSECUTIVOS: "fogo", QUESTOES_DIARIAS: "alvo", ARTIGOS_DIARIOS: "leitura", QUESTOES_TOTAL: "trofeu", REVISAO: "revisao" };
const GANSO_CONQUISTA: Record<string, TemaGanso> = { Q100: "alvo", Q1000: "trofeu", D7: "fogo", D30: "foguete", ACC90: "medalha", EXT: "formatura", LEI50: "leitura", DESAFIO: "festa" };

export default async function Page() {
  const u = await requireUser();
  const [desafios, parts, conquistas, minhas, disciplinas] = await Promise.all([
    prisma.desafio.findMany({ where: { OR: [{ publico: true }, { criadorId: u.id }] }, include: { disciplina: true, _count: { select: { participacoes: true } } }, orderBy: { createdAt: "asc" } }),
    prisma.desafioParticipacao.findMany({ where: { userId: u.id }, include: { desafio: true }, orderBy: { inicio: "desc" } }),
    prisma.conquista.findMany({ orderBy: { codigo: "asc" } }),
    prisma.usuarioConquista.findMany({ where: { userId: u.id } }),
    prisma.disciplina.findMany({ orderBy: { ordem: "asc" } }),
  ]);
  const progs = new Map<string, number>();
  for (const p of parts) progs.set(p.id, await atualizarParticipacao(p));
  const atual = await prisma.desafioParticipacao.findMany({ where: { userId: u.id }, include: { desafio: true }, orderBy: { inicio: "desc" } });
  const ativos = atual.filter((p) => p.status === "ATIVO");
  const ganhas = new Map(minhas.map((m) => [m.conquistaId, m.obtidaEm]));

  return (
    <div className="space-y-8">
      <PageHeader title="Desafios" subtitle="O progresso é calculado automaticamente a partir do seu histórico de estudo." />

      <Section title="Meus desafios em andamento">
        {ativos.length === 0 ? <div className="card text-sm muted">Você não participa de nenhum desafio agora. Escolha um abaixo ou crie o seu.</div> : (
          <div className="grid gap-3 md:grid-cols-2">{ativos.map((p) => {
            const t = TIPOS_DESAFIO[p.desafio.tipo];
            const prog = progs.get(p.id) ?? 0;
            return (
              <div key={p.id} className="card flex items-center gap-4">
                <GansoArte tema={GANSO_DESAFIO[p.desafio.tipo] ?? "alvo"} size={88} />
                <div className="min-w-0 flex-1 space-y-2">
                <div className="flex justify-between gap-2"><span className="font-semibold">{p.desafio.titulo}</span><span className="text-xs muted">até {fmtData(p.fim)}</span></div>
                <Progress value={prog} max={p.desafio.meta} />
                <div className="flex items-center justify-between text-xs muted">
                  <span>{prog}/{p.desafio.meta} {t?.unidade}{p.desafio.metaDiaria ? ` (meta: ${p.desafio.metaDiaria}/dia)` : ""}</span>
                  <form action={abandonar}><input type="hidden" name="id" value={p.id} /><button className="btn btn-sm btn-ghost">Abandonar</button></form>
                </div>
                </div>
              </div>
            );
          })}</div>
        )}
      </Section>

      <Section title="Desafios disponíveis">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">{desafios.map((d) => {
          const participando = ativos.some((p) => p.desafioId === d.id);
          return (
            <div key={d.id} className="card flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <GansoArte tema={GANSO_DESAFIO[d.tipo] ?? "alvo"} size={88} />
                <div className="font-semibold">{d.titulo}</div>
              </div>
              <p className="flex-1 text-sm muted">{d.descricao ?? TIPOS_DESAFIO[d.tipo]?.label}</p>
              <div className="flex flex-wrap gap-1 text-xs"><span className="badge">{d.dias} dias</span>{d.disciplina && <span className="badge">{d.disciplina.nome}</span>}{!d.publico && <span className="badge badge-amber">Privado</span>}<span className="badge">{d._count.participacoes} participação(ões)</span></div>
              {participando ? <span className="badge badge-green self-start">Participando</span> : <form action={participar}><input type="hidden" name="id" value={d.id} /><button className="btn btn-sm btn-primary">Participar</button></form>}
            </div>
          );
        })}</div>
      </Section>

      <Section title="Criar desafio personalizado">
        <form action={criarDesafio} className="card grid gap-3 md:grid-cols-3">
          <label className="space-y-1 md:col-span-2"><span className="label">Título</span><input name="titulo" className="input" placeholder="Ex.: 15 dias de CPP" /></label>
          <label className="space-y-1"><span className="label">Tipo</span><select name="tipo" className="input">{Object.entries(TIPOS_DESAFIO).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
          <label className="space-y-1"><span className="label">Duração (dias)</span><input name="dias" type="number" min={1} max={365} defaultValue={15} className="input" /></label>
          <label className="space-y-1"><span className="label">Meta diária (questões/artigos por dia)</span><input name="metaDiaria" type="number" min={1} defaultValue={20} className="input" /></label>
          <label className="space-y-1"><span className="label">Meta total (dias seguidos, questões ou revisões)</span><input name="meta" type="number" min={1} defaultValue={100} className="input" /></label>
          <label className="space-y-1"><span className="label">Disciplina (só para total de questões)</span><select name="disciplinaId" className="input"><option value="">Todas</option>{disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></label>
          <label className="space-y-1 md:col-span-2"><span className="label">Descrição</span><input name="descricao" className="input" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publico" /> Visível para outros alunos</label>
          <div className="md:col-span-3"><button className="btn btn-primary">Criar e participar</button></div>
        </form>
      </Section>

      <Section title="Conquistas">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{conquistas.map((c) => {
          const em = ganhas.get(c.id);
          return (
            <div key={c.id} className="card flex flex-col items-center text-center">
              <GansoArte tema={GANSO_CONQUISTA[c.codigo] ?? "medalha"} size={112} apagado={!em} />
              <div className="mt-1 text-sm font-semibold">{c.nome}</div>
              <div className="text-xs muted">{c.descricao}</div>
              <div className="mt-1 text-[11px] faint">{em ? `Obtida em ${fmtData(em)}` : "Bloqueada"}</div>
            </div>
          );
        })}</div>
      </Section>

      {atual.some((p) => p.status !== "ATIVO") && (
        <Section title="Histórico de desafios">
          <div className="card-flat overflow-x-auto"><table className="table">
            <thead><tr><th>Desafio</th><th>Período</th><th>Situação</th><th></th></tr></thead>
            <tbody>{atual.filter((p) => p.status !== "ATIVO").map((p) => (
              <tr key={p.id}><td>{p.desafio.titulo}</td><td>{fmtData(p.inicio)} – {fmtData(p.fim)}</td>
                <td><span className={`badge ${p.status === "CONCLUIDO" ? "badge-green" : p.status === "EXPIRADO" ? "badge-red" : "badge-gray"}`}>{p.status === "CONCLUIDO" ? "Concluído" : p.status === "EXPIRADO" ? "Expirado" : "Abandonado"}</span></td>
                <td className="text-right">{p.status === "CONCLUIDO" && <Link className="link text-sm" href={`/desafios/certificado/${p.id}`}>Certificado</Link>}</td></tr>
            ))}</tbody>
          </table></div>
        </Section>
      )}
    </div>
  );
}
