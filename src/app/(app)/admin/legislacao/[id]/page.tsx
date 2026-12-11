import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma, json } from "@/lib/db";
import { fmtData } from "@/lib/dates";
import { wordDiff } from "@/lib/text";
import { rotuloCompleto, type DiffLegis } from "@/lib/legis-parser";
import { PageHeader, Section } from "@/components/ui";
import { VersaoForm } from "@/components/admin-forms";
import { DiffTexto } from "@/components/diff";
import { publicarVersao, rejeitarVersao } from "@/app/actions/admin";
import { rotuloLei } from "@/lib/rotulo-lei";

const ST: Record<string, string> = { PENDENTE: "badge-amber", PUBLICADA: "badge-green", REJEITADA: "badge-red", SUBSTITUIDA: "badge-gray" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ versao?: string; publicada?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const d = await prisma.diploma.findUnique({ where: { id }, include: { versoes: { orderBy: { numero: "desc" } } } });
  if (!d) notFound();
  const atual = d.versoes.find((v) => v.status === "PUBLICADA");
  const sel = d.versoes.find((v) => v.id === sp.versao) ?? d.versoes.find((v) => v.status === "PENDENTE");
  const diff = sel ? json<DiffLegis>(sel.diffJson, { incluidos: [], revogados: [], alterados: [] }) : null;
  const afetadas = sel && diff ? await prisma.questao.count({ where: { diplomaId: d.id, OR: [{ fundamento: { chave: { in: [...diff.alterados, ...diff.revogados].map((x) => x.chave) } } }] } }) : 0;
  return (
    <div className="space-y-6">
      <PageHeader title={rotuloLei(d)} crumbs={[{ href: "/admin/legislacao", label: "Legislação" }]} subtitle={`${d.nome}${d.fonteUrl ? " · fonte oficial cadastrada" : ""} · texto de referência: ${fmtData(d.textoAtualizadoEm)}`}
        actions={<Link className="btn" href={`/legislacao/${d.slug}`}>Ver no leitor</Link>} />
      {sp.publicada !== undefined && <p className="rounded-lg px-3 py-2 text-sm badge-green">Versão publicada. {sp.publicada} questão(ões) marcadas como afetadas para revisão; alunos que leram os artigos foram avisados.</p>}
      <Section title="Versões">
        <div className="card-flat overflow-x-auto"><table className="table">
          <thead><tr><th>Versão</th><th>Situação</th><th>Criada</th><th>Vigência</th><th>Notas</th><th></th></tr></thead>
          <tbody>{d.versoes.map((v) => (
            <tr key={v.id}><td>v{v.numero}</td><td><span className={`badge ${ST[v.status]}`}>{v.status}</span></td><td>{fmtData(v.createdAt)}</td><td>{fmtData(v.dataVigencia)}</td><td className="max-w-xs truncate">{v.notas ?? ""}</td><td><Link className="link text-sm" href={`?versao=${v.id}`}>Ver diferenças</Link></td></tr>
          ))}</tbody>
        </table></div>
      </Section>
      {sel && diff && (
        <Section title={`Diferenças da v${sel.numero} em relação à versão publicada anterior`}>
          <div className="flex flex-wrap gap-2 text-sm"><span className="badge badge-blue">{diff.incluidos.length} incluído(s)</span><span className="badge badge-amber">{diff.alterados.length} alterado(s)</span><span className="badge badge-red">{diff.revogados.length} revogado(s)</span>{sel.status === "PENDENTE" && <span className="badge">{afetadas} questão(ões) com fundamento afetado</span>}</div>
          <div className="space-y-2">
            {diff.alterados.map((a) => (
              <div key={a.chave} className="card text-sm"><div className="mb-1 font-semibold">{rotuloCompleto(a.chave)} — alterado</div>
                <p className="font-serif leading-relaxed"><DiffTexto ops={wordDiff(a.antes, a.depois)} legendas={{ del: "Texto anterior", ins: "Texto novo" }} /></p></div>
            ))}
            {diff.incluidos.slice(0, 200).map((a) => <div key={a.chave} className="card text-sm"><div className="mb-1 font-semibold">{rotuloCompleto(a.chave)} — incluído</div><p className="font-serif diff-ins">{a.texto}</p></div>)}
            {diff.revogados.map((a) => <div key={a.chave} className="card text-sm"><div className="mb-1 font-semibold">{rotuloCompleto(a.chave)} — revogado / suprimido</div><p className="font-serif diff-del">{a.texto}</p></div>)}
          </div>
          {sel.status === "PENDENTE" && (
            <div className="card flex flex-wrap items-end gap-3">
              <form action={publicarVersao}><input type="hidden" name="id" value={sel.id} /><button className="btn btn-primary">Aprovar e publicar</button></form>
              <form action={rejeitarVersao} className="flex items-end gap-2"><input type="hidden" name="id" value={sel.id} /><label className="space-y-1"><span className="label">Motivo</span><input name="motivo" className="input" /></label><button className="btn btn-danger">Rejeitar</button></form>
            </div>
          )}
        </Section>
      )}
      <Section title="Nova versão do texto"><VersaoForm diplomaId={d.id} textoAtual={atual?.textoBruto ?? ""} /></Section>
    </div>
  );
}
