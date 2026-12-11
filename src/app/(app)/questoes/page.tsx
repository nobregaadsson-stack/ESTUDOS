import { requireUser } from "@/lib/auth";
import { buscarQuestoes, opcoesFiltro, type FiltrosQuestao } from "@/lib/questoes";
import { PageHeader, Empty } from "@/components/ui";
import { FiltrosQuestoes } from "@/components/filtros-questoes";
import { QuestaoCard } from "@/components/questao";
import Link from "next/link";

export const metadata = { title: "Questões" };

export default async function Page({ searchParams }: { searchParams: Promise<FiltrosQuestao> }) {
  const f = await searchParams;
  const user = await requireUser();
  const [{ itens, total }, op] = await Promise.all([buscarQuestoes(user.id, f), opcoesFiltro()]);
  const modo = f.modo ?? "sequencial";
  const mais = new URLSearchParams(Object.entries({ ...f, limite: String((Number(f.limite) || 40) + 40) }).filter(([, v]) => v) as [string, string][]);
  return (
    <div className="space-y-6">
      <PageHeader title="Vade Mecum de Questões" subtitle="Resolva questões vinculadas aos dispositivos legais. Cada resposta atualiza seu histórico, estatísticas e cronograma."
        crumbs={[{ href: "/vade-mecum", label: "Vade Mecum" }, { href: "/questoes", label: "Questões" }]} />
      <FiltrosQuestoes f={f} op={op} />
      <p className="text-sm muted">{total} questão(ões) encontrada(s){total > itens.length ? ` · exibindo ${itens.length}` : ""}.</p>
      {itens.length === 0 ? (
        <Empty title="Nenhuma questão encontrada">{modo === "erros" ? "Você não tem questões erradas com esses filtros. 🎉" : modo === "revisao" ? "Resolva questões primeiro: o modo revisão usa o seu histórico." : "Ajuste os filtros ou cadastre questões no painel administrativo."}</Empty>
      ) : (
        <div className="space-y-4">{itens.map((q, i) => <QuestaoCard key={q.id + modo} q={q} modo={modo.toUpperCase()} indice={i} total={total} />)}</div>
      )}
      {total > itens.length && <div className="text-center"><Link className="btn" href={`/questoes?${mais}`}>Carregar mais</Link></div>}
    </div>
  );
}
