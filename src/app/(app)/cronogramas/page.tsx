import Link from "next/link";
import { Plus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { diplomasPrincipais, resolverDiploma } from "@/lib/diplomas";
import { prisma, json } from "@/lib/db";
import { diaKey } from "@/lib/dates";
import { PageHeader } from "@/components/ui";
import { CronogramaForm } from "@/components/cronograma-form";

export const metadata = { title: "Cronogramas" };

// "121-129; 155-157" → primeiro e último artigo
function faixa(s: string | null): { de: number | null; ate: number | null } {
  const nums = (s ?? "").match(/\d+/g)?.map(Number) ?? [];
  return nums.length ? { de: Math.min(...nums), ate: Math.max(...nums) } : { de: null, ate: null };
}

export default async function Page({ searchParams }: { searchParams: Promise<{ tipo?: string; edital?: string; extras?: string; incluir?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  // Leis além das principais: as do edital escolhido e as incluídas pelo aluno por número (?incluir=Lei 8.112/1990).
  const extras = (sp.extras ?? "").split(",").filter(Boolean);
  let naoEncontrada: string | null = null;
  if (sp.incluir) { const d = await resolverDiploma(sp.incluir); if (d) extras.push(d.id); else naoEncontrada = sp.incluir; }
  const doEdital = sp.edital ? (await prisma.editalLei.findMany({ where: { editalId: sp.edital }, select: { diplomaId: true } })).map((l) => l.diplomaId) : [];
  const dips = await diplomasPrincipais([...extras, ...doEdital]);
  const [disciplinas, contagem, concursos, bancas, perfil] = await Promise.all([
    prisma.disciplina.findMany({ orderBy: { ordem: "asc" } }),
    prisma.dispositivo.groupBy({ by: ["diplomaId"], where: { tipo: "ARTIGO", revogado: false, diplomaId: { in: dips.map((d) => d.id) } }, _count: true, _min: { numeroArtigo: true }, _max: { numeroArtigo: true } }),
    prisma.concurso.findMany({ include: { banca: true }, orderBy: { createdAt: "desc" } }),
    prisma.banca.findMany({ orderBy: { sigla: "asc" } }),
    prisma.perfilEstudo.findUnique({ where: { userId: u.id } }),
  ]);
  const cnt = new Map(contagem.map((c) => [c.diplomaId, c]));
  const diplomas = dips.filter((d) => cnt.has(d.id)).map((d) => ({
    id: d.id, nome: d.apelido ? `${d.apelido} — ${d.nome}` : d.nome, disciplinaId: d.disciplinaId, artigos: cnt.get(d.id)!._count,
    min: cnt.get(d.id)!._min.numeroArtigo, max: cnt.get(d.id)!._max.numeroArtigo, cobertura: d.cobertura,
  }));
  let preset = null;
  if (sp.edital) {
    const ed = await prisma.edital.findFirst({ where: { id: sp.edital, status: "CONFIRMADO" }, include: { leis: true, disciplinas: true } });
    if (ed) preset = {
      concursoId: ed.concursoId,
      diplomas: ed.leis.filter((l) => cnt.has(l.diplomaId)).map((l) => ({ id: l.diplomaId, ...faixa(l.artigos) })),
      disciplinas: ed.disciplinas.map((d) => ({ id: d.disciplinaId, peso: d.peso })),
    };
  }
  const projetos = await prisma.cronograma.findMany({ where: { userId: u.id }, orderBy: [{ ativo: "desc" }, { createdAt: "desc" }], select: { id: true, nome: true, ativo: true } });
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title={sp.tipo === "RETA_FINAL" ? "Nova Reta Final" : "Novo cronograma"} crumbs={[{ href: "/cronogramas", label: "Cronogramas" }]}
        subtitle={sp.tipo === "RETA_FINAL" ? "Concentra o tempo nos artigos com mais questões de concurso cadastradas na base, com simulados periódicos e revisões rápidas." : "Leitura integral dos artigos selecionados, intercalando disciplinas por peso, com questões, flashcards e revisões."} />
      {projetos.length > 0 && (
        <div className="card-flat mb-4 flex flex-wrap items-center gap-2 px-4 py-2.5 text-sm">
          <span className="text-xs font-semibold muted">Meus projetos</span>
          {projetos.map((p) => <Link key={p.id} href={`/cronogramas/${p.id}`} className={`badge ${p.ativo ? "badge-green" : "badge-gray"} hover:underline`}>{p.nome}{p.ativo ? " · ativo" : ""}</Link>)}
        </div>
      )}
      <details className="card mb-4 text-sm" open={!!naoEncontrada}><summary className="flex cursor-pointer items-center gap-2 font-semibold"><Plus size={16} className="muted" />Precisa de outra lei? Inclua do acervo federal</summary>
      <form className="mt-3 flex flex-wrap items-end gap-2" action="/cronogramas">
        {sp.tipo && <input type="hidden" name="tipo" value={sp.tipo} />}{sp.edital && <input type="hidden" name="edital" value={sp.edital} />}
        <input type="hidden" name="extras" value={extras.join(",")} />
        <label className="flex-1 space-y-1"><span className="label">Incluir outra lei do acervo federal</span><input name="incluir" className="input" placeholder="Ex.: Lei 8.112/1990, LC 101/2000, DL 3.689/1941" /></label>
        <button className="btn">Incluir</button>
        {naoEncontrada && <p className="w-full badge-amber rounded px-2 py-1">Lei “{naoEncontrada}” não encontrada no acervo.</p>}
        <p className="w-full text-xs muted">A lei aparece na etapa “Conteúdo”. Inclua-a antes de preencher o restante do formulário.</p>
      </form></details>
      {diplomas.length === 0 ? <div className="card text-sm muted">Nenhuma lei com texto importado ainda.</div> : (
        <CronogramaForm tipoInicial={sp.tipo === "RETA_FINAL" ? "RETA_FINAL" : "EXTENSIVO"} hoje={diaKey()} disciplinas={disciplinas.map((d) => ({ id: d.id, nome: d.nome }))} diplomas={diplomas}
          concursos={concursos.map((c) => ({ id: c.id, nome: `${c.orgao} — ${c.cargo}${c.ano ? ` (${c.ano})` : ""}`, dataProva: c.dataProva ? diaKey(c.dataProva) : null, bancaId: c.bancaId }))}
          bancas={bancas.map((b) => ({ id: b.id, nome: `${b.sigla} — ${b.nome}` }))}
          perfil={{ horasDia: perfil?.horasDia ?? 3, diasSemana: (perfil?.diasSemana ?? "1,2,3,4,5,6").split(",").map(Number), concursoId: perfil?.concursoId ?? null, bancaId: perfil?.bancaId ?? null, nivel: json<Record<string, number>>(perfil?.nivelJson, {}) }}
          preset={preset} />
      )}
    </div>
  );
}
