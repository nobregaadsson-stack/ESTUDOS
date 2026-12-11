import Link from "next/link";
import { LegendaDestaques } from "@/components/legenda-destaques";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader, Progress } from "@/components/ui";
import { fmtData } from "@/lib/dates";
import { buscarAcervo, rotuloVersaoTexto, TIPOS_ACERVO } from "@/lib/diplomas";
import { rotuloLei } from "@/lib/rotulo-lei";
import { LeiCard, GrupoTitulo, corCategoria } from "@/components/lei-card";

export const metadata = { title: "Legislação Decodificada" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; tipo?: string; situacao?: string; texto?: string; p?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const buscando = !!(sp.q || sp.tipo || sp.situacao || sp.texto || sp.p);
  const acervo = await buscarAcervo({ q: sp.q, tipo: sp.tipo, situacao: sp.situacao ?? "vigentes", texto: sp.texto, pagina: Number(sp.p) || 1 });
  const totalAcervo = await prisma.diploma.count({ where: { origem: { not: null } } });
  const diplomas = await prisma.diploma.findMany({ where: { ativo: true, destaque: true }, orderBy: [{ ordem: "asc" }, { nome: "asc" }], include: { disciplina: { select: { ordem: true } }, _count: { select: { dispositivos: { where: { tipo: "ARTIGO" } } } }, versoes: { where: { status: "PENDENTE" }, select: { id: true } } } });
  const lidos = await prisma.leituraProgresso.findMany({ where: { userId: user.id }, select: { dispositivo: { select: { diplomaId: true } } } });
  const porDip = new Map<string, number>();
  lidos.forEach((l) => porDip.set(l.dispositivo.diplomaId, (porDip.get(l.dispositivo.diplomaId) ?? 0) + 1));
  const grupos = new Map<string, typeof diplomas>();
  diplomas.sort((a, b) => a.disciplina.ordem - b.disciplina.ordem).forEach((d) => { const k = d.categoria ?? "Outros"; grupos.set(k, [...(grupos.get(k) ?? []), d]); });
  return (
    <div className="space-y-8">
      <PageHeader title="Legislação Decodificada" subtitle="Lei seca com destaques derivados das questões cadastradas, estatísticas por artigo, anotações e marca-texto." />
      <LegendaDestaques />
      <section id="acervo" className="space-y-3">
        <h2 className="text-[19px] font-bold tracking-tight">Acervo de legislação federal{totalAcervo ? ` · ${totalAcervo.toLocaleString("pt-BR")} normas importadas` : ""}</h2>
        <form className="card grid gap-2 md:grid-cols-[1fr_auto_auto_auto_auto]" action="/legislacao#acervo">
          <input name="q" defaultValue={sp.q} className="input" placeholder="Número (ex.: 8.112/1990, LC 101, DL 3.689) ou palavras da ementa" />
          <select name="tipo" defaultValue={sp.tipo ?? ""} className="input"><option value="">Todos os tipos</option>{Object.entries(TIPOS_ACERVO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select name="situacao" defaultValue={sp.situacao ?? "vigentes"} className="input"><option value="vigentes">Não revogadas</option><option value="revogadas">Revogadas</option><option value="todas">Todas</option></select>
          <select name="texto" defaultValue={sp.texto ?? ""} className="input"><option value="">Qualquer redação</option><option value="compilada">Só texto compilado</option></select>
          <button className="btn btn-primary">Buscar</button>
        </form>
        {buscando && <>
          <p className="text-sm muted">{acervo.total.toLocaleString("pt-BR")} norma(s) encontrada(s){acervo.paginas > 1 ? ` · página ${acervo.pagina} de ${acervo.paginas}` : ""}.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {acervo.itens.map((d) => { const v = rotuloVersaoTexto(d.versaoTexto); return (
              <Link key={d.id} href={`/legislacao/${d.slug}`} className="card card-hover block space-y-1.5">
                <div className="font-medium">{rotuloLei(d)}</div>
                {d.ementa && <div className="line-clamp-3 text-xs muted">{d.ementa}</div>}
                <div className="flex flex-wrap gap-1 text-xs">
                  {d.revogada && <span className="badge badge-red">Revogada</span>}
                  {d.versaoTexto && <span className={`badge ${v.cls}`}>{v.label}</span>}
                  {d.cobertura && <span className="badge badge-outline">{d.cobertura.length > 40 ? "Sem dispositivos estruturados" : d.cobertura}</span>}
                </div>
              </Link>
            ); })}
          </div>
          {acervo.paginas > 1 && <nav className="flex flex-wrap gap-2 text-sm">
            {acervo.pagina > 1 && <Link className="btn btn-sm" href={`?${new URLSearchParams({ ...sp, p: String(acervo.pagina - 1) } as Record<string, string>)}#acervo`}>← Anterior</Link>}
            {acervo.pagina < acervo.paginas && <Link className="btn btn-sm" href={`?${new URLSearchParams({ ...sp, p: String(acervo.pagina + 1) } as Record<string, string>)}#acervo`}>Próxima →</Link>}
          </nav>}
        </>}
        {!buscando && totalAcervo > 0 && <p className="text-sm muted">Pesquise por número ou assunto para abrir qualquer lei, lei complementar, lei delegada ou decreto-lei federal. Textos do acervo ctresb/leis, convertidos de fontes oficiais; cada norma indica se o texto é compilado (vigente) ou original.</p>}
      </section>
      <h2 className="text-[19px] font-bold tracking-tight">Diplomas principais</h2>
      {[...grupos].map(([cat, ds], gi) => { const cor = corCategoria(gi); return (
        <section key={cat} className="space-y-3">
          <GrupoTitulo titulo={cat} cor={cor} n={ds.length} />
          <div className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ds.map((d) => {
              const n = d._count.dispositivos, l = porDip.get(d.id) ?? 0;
              return (
                <LeiCard key={d.id} href={`/legislacao/${d.slug}`} titulo={rotuloLei(d)} subtitulo={d.cobertura} apelido={d.apelido} cor={cor} acao={l ? "Continuar leitura" : "Começar leitura"}>
                  {n > 0 ? <div className="space-y-1.5"><div className="flex justify-between text-xs"><span className="faint">{l} de {n} artigos lidos</span><span className="font-semibold tabular-nums">{Math.round((l / n) * 100)}%</span></div><Progress value={l} max={n} tone={cor} /><div className="text-[11px] faint">Texto de {fmtData(d.textoAtualizadoEm)}</div></div> : <span className="badge badge-outline">Texto não importado</span>}
                  {d.versoes.length > 0 && <span className="badge badge-amber self-start">Atualização legislativa em análise</span>}
                </LeiCard>
              );
            })}
          </div>
        </section>
      ); })}
    </div>
  );
}
