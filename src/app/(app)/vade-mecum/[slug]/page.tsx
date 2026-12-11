import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { incidencia, desempenho } from "@/lib/stats";
import { PageHeader, Empty, pct } from "@/components/ui";
import { DESEMPENHO } from "@/lib/constants";
import { fmtData } from "@/lib/dates";
import { rotuloLei } from "@/lib/rotulo-lei";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await requireUser();
  const d = await prisma.diploma.findUnique({ where: { slug } });
  if (!d) notFound();
  const disps = await prisma.dispositivo.findMany({ where: { diplomaId: d.id, tipo: { in: ["PARTE", "LIVRO", "TITULO", "CAPITULO", "SECAO", "SUBSECAO", "ARTIGO"] } }, orderBy: { ordem: "asc" }, select: { id: true, tipo: true, rotulo: true, rubrica: true, parentId: true, revogado: true, texto: true } });
  const [inc, dese] = await Promise.all([incidencia({ diplomaId: d.id, incluirIneditas: true }), desempenho(user.id)]);
  const perf = new Map(dese.artigo.map((a) => [a.key, a]));
  const filhos = new Map<string | null, typeof disps>();
  disps.forEach((x) => filhos.set(x.parentId, [...(filhos.get(x.parentId) ?? []), x]));

  const render = (pid: string | null, nivel = 0): React.ReactNode => (filhos.get(pid) ?? []).map((n) => {
    if (n.tipo !== "ARTIGO") return (
      <details key={n.id} open className={nivel ? "ml-4" : ""}>
        <summary className="cursor-pointer py-1.5 text-sm font-semibold"><span className="muted">{n.rotulo}</span>{n.rubrica ? ` — ${n.rubrica}` : ""}</summary>
        <div className="border-l pl-2" style={{ borderColor: "var(--border)" }}>{render(n.id, nivel + 1)}</div>
      </details>
    );
    const q = inc.porArtigo.get(n.id)?.total ?? 0;
    const p = perf.get(n.id);
    const ds = DESEMPENHO(p ? p.acc : null, p?.total ?? 0);
    return (
      <Link key={n.id} href={`/vade-mecum/${slug}/${n.id}`} className="ml-2 flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-[var(--surface-2)]">
        <span className="w-24 shrink-0 font-semibold">{n.rotulo}</span>
        <span className={`min-w-0 flex-1 truncate ${n.revogado ? "law-revogado" : "muted"}`}>{n.rubrica ?? n.texto.split("\n")[0]}</span>
        <span className={`badge ${q ? "badge-blue" : ""}`}>{q} q.</span>
        {p && <span className={`text-xs font-semibold ${ds.cls}`} title={ds.label}>{pct(p.acc)}</span>}
      </Link>
    );
  });

  return (
    <div className="space-y-6">
      <PageHeader title={rotuloLei(d)} subtitle={<>{d.nome}{d.cobertura ? <> · <strong>Cobertura:</strong> {d.cobertura}</> : null}{d.textoAtualizadoEm ? ` · Texto atualizado em ${fmtData(d.textoAtualizadoEm)}` : ""}</>}
        crumbs={[{ href: "/vade-mecum", label: "Vade Mecum" }, { href: `/vade-mecum/${slug}`, label: rotuloLei(d) }]}
        actions={<><Link className="btn btn-primary" href={`/questoes?lei=${slug}`}>Resolver todas ({inc.totalQuestoes})</Link><Link className="btn" href={`/legislacao/${slug}`}>Ler a lei</Link></>} />
      {disps.length === 0 ? <Empty title="Texto ainda não importado">Um administrador pode importar o texto oficial em Painel Administrativo → Legislação.</Empty> : (
        <div className="card">
          <p className="mb-3 text-xs faint">Navegação: diploma → livro → título → capítulo → seção → artigo. Ao abrir o artigo, filtre por parágrafo, inciso ou alínea. Contagens calculadas a partir das questões cadastradas (aplicadas, inéditas e de IA).</p>
          {render(null)}
        </div>
      )}
    </div>
  );
}
