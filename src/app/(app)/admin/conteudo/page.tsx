import { prisma } from "@/lib/db";
import { WHERE_PRINCIPAIS, diplomasPrincipais } from "@/lib/diplomas";
import { fmtData } from "@/lib/dates";
import { CATEGORIAS_TABELA } from "@/lib/constants";
import { PageHeader, Section, Tabs } from "@/components/ui";
import { salvarJurisprudencia, atualizarSituacaoJuris, salvarTabela, salvarDoutrina, salvarFlashcardPublico } from "@/app/actions/admin";
import { rotuloLei } from "@/lib/rotulo-lei";

const ABAS = { juris: "Jurisprudência", tabelas: "Prazos e números", doutrina: "Doutrina", flashcards: "Flashcards" } as const;
const SITUACOES = ["VIGENTE", "SUPERADA", "CANCELADA", "ALTERADA", "DISTINGUIDA"];

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const sp = await searchParams;
  const aba = (sp.aba && sp.aba in ABAS ? sp.aba : "juris") as keyof typeof ABAS;
  const [disciplinas, diplomas] = await Promise.all([prisma.disciplina.findMany({ orderBy: { ordem: "asc" } }), diplomasPrincipais()]);
  const selDisc = <label className="space-y-1"><span className="label">Disciplina</span><select name="disciplinaId" className="input" required>{disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></label>;
  return (
    <div className="space-y-6">
      <PageHeader title="Conteúdo editorial" subtitle="Todo conteúdo deve indicar origem e referência. Não cadastre julgados, súmulas ou referências sem conferência na fonte oficial." />
      <Tabs active={aba} items={Object.entries(ABAS).map(([k, l]) => ({ key: k, label: l, href: `?aba=${k}` }))} />
      {aba === "juris" && <Juris selDisc={selDisc} />}
      {aba === "tabelas" && (
        <form action={salvarTabela} className="card grid gap-3 md:grid-cols-3">
          <label className="space-y-1"><span className="label">Categoria</span><select name="categoria" className="input">{Object.entries(CATEGORIAS_TABELA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label className="space-y-1 md:col-span-2"><span className="label">Assunto</span><input name="assunto" className="input" required /></label>
          <label className="space-y-1"><span className="label">Valor</span><input name="valor" className="input" required placeholder="Ex.: 5 dias, prorrogável por igual período" /></label>
          <label className="space-y-1"><span className="label">Referência legal</span><input name="referencia" className="input" required placeholder="Art. 2º, caput, Lei 7.960/89" /></label>
          <label className="space-y-1"><span className="label">Lei</span><select name="diplomaId" className="input" required>{diplomas.map((d) => <option key={d.id} value={d.id}>{rotuloLei(d)}</option>)}</select></label>
          {selDisc}
          <label className="space-y-1 md:col-span-2"><span className="label">Observação</span><input name="observacao" className="input" /></label>
          <div className="md:col-span-3"><button className="btn btn-primary">Adicionar à tabela</button></div>
        </form>
      )}
      {aba === "doutrina" && (
        <form action={salvarDoutrina} className="card grid gap-3 md:grid-cols-2">
          <label className="space-y-1"><span className="label">Assunto</span><input name="assunto" className="input" required /></label>
          {selDisc}
          <label className="space-y-1 md:col-span-2"><span className="label">Conceito</span><textarea name="conceito" rows={4} className="input" required /></label>
          <label className="space-y-1"><span className="label">Assertiva ilustrativa (autoral)</span><input name="assertiva" className="input" /></label>
          <label className="space-y-1"><span className="label">Gabarito da assertiva</span><select name="gabarito" className="input"><option value="">—</option><option value="C">Certo</option><option value="E">Errado</option></select></label>
          <label className="space-y-1 md:col-span-2"><span className="label">Entendimento adotado pelas bancas (somente se verificado em questões cadastradas)</span><input name="entendimentoBanca" className="input" /></label>
          <label className="space-y-1"><span className="label">Referência (autor/obra — apenas se verificável)</span><input name="referencia" className="input" /></label>
          <label className="space-y-1"><span className="label">Expressões-chave (vírgula)</span><input name="destaques" className="input" /></label>
          <label className="space-y-1 md:col-span-2"><span className="label">Comentário</span><input name="comentario" className="input" /></label>
          <div><button className="btn btn-primary">Cadastrar</button></div>
        </form>
      )}
      {aba === "flashcards" && (
        <form action={salvarFlashcardPublico} className="card grid gap-3 md:grid-cols-2">
          <label className="space-y-1"><span className="label">Baralho</span><input name="deck" className="input" defaultValue="Geral" /></label>
          <label className="space-y-1"><span className="label">Tipo</span><select name="tipo" className="input">{["LEI", "JURISPRUDENCIA", "PRAZO", "DOUTRINA"].map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="space-y-1 md:col-span-2"><span className="label">Frente</span><input name="frente" className="input" required /></label>
          <label className="space-y-1 md:col-span-2"><span className="label">Verso</span><textarea name="verso" rows={3} className="input" required /></label>
          <label className="space-y-1"><span className="label">Fundamento</span><input name="fundamento" className="input" /></label>
          <label className="space-y-1"><span className="label">Disciplina</span><select name="disciplinaId" className="input"><option value="">—</option>{disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}</select></label>
          <div><button className="btn btn-primary">Criar cartão</button></div>
        </form>
      )}
    </div>
  );
}

async function Juris({ selDisc }: { selDisc: React.ReactNode }) {
  const js = await prisma.jurisprudencia.findMany({ orderBy: [{ tribunal: "asc" }, { titulo: "asc" }] });
  return (
    <div className="space-y-6">
      <Section title="Situação dos entendimentos">
        <div className="card-flat overflow-x-auto"><table className="table">
          <thead><tr><th>Entendimento</th><th>Referência conferida</th><th>Situação</th></tr></thead>
          <tbody>{js.map((j) => (
            <tr key={j.id}><td>{j.tribunal} — {j.titulo}</td><td>{fmtData(j.dataReferencia)}</td>
              <td><form action={atualizarSituacaoJuris} className="flex flex-wrap gap-1"><input type="hidden" name="id" value={j.id} />
                <select name="situacao" defaultValue={j.situacao} className="input w-auto">{SITUACOES.map((x) => <option key={x}>{x}</option>)}</select>
                <input name="nota" className="input w-48" placeholder="Nota (ex.: superada pelo Tema X)" defaultValue={j.situacao === "VIGENTE" ? "" : j.situacaoNota ?? ""} />
                <button className="btn btn-sm">Salvar</button></form></td></tr>
          ))}</tbody>
        </table></div>
      </Section>
      <Section title="Cadastrar julgado ou súmula">
        <form action={salvarJurisprudencia} className="card grid gap-3 md:grid-cols-3">
          <label className="space-y-1"><span className="label">Tipo</span><select name="tipo" className="input"><option value="JULGADO">Julgado</option><option value="SUMULA">Súmula</option><option value="SUMULA_VINCULANTE">Súmula vinculante</option></select></label>
          <label className="space-y-1"><span className="label">Tribunal</span><select name="tribunal" className="input"><option>STF</option><option>STJ</option></select></label>
          <label className="space-y-1"><span className="label">Número</span><input name="numero" className="input" /></label>
          <label className="space-y-1 md:col-span-2"><span className="label">Título</span><input name="titulo" className="input" required /></label>
          {selDisc}
          <label className="space-y-1 md:col-span-3"><span className="label">Tese / entendimento</span><textarea name="entendimento" rows={3} className="input" required /></label>
          <label className="space-y-1 md:col-span-3"><span className="label">Resumo</span><textarea name="resumo" rows={2} className="input" required /></label>
          <label className="space-y-1"><span className="label">Processo</span><input name="processo" className="input" /></label>
          <label className="space-y-1"><span className="label">Relator</span><input name="relator" className="input" /></label>
          <label className="space-y-1"><span className="label">Data do julgamento</span><input type="date" name="dataJulgamento" className="input" /></label>
          <label className="space-y-1"><span className="label">Informativo</span><input name="informativo" className="input" /></label>
          <label className="space-y-1"><span className="label">Tema (RG/repetitivo)</span><input name="temaNumero" className="input" /></label>
          <label className="space-y-1"><span className="label">Assunto</span><input name="assunto" className="input" /></label>
          <label className="space-y-1 md:col-span-2"><span className="label">URL oficial (obrigatória)</span><input name="fonteUrl" className="input" required /></label>
          <div className="flex items-end gap-3 text-sm"><label><input type="checkbox" name="rg" /> Repercussão geral</label><label><input type="checkbox" name="repetitivo" /> Repetitivo</label></div>
          <div className="md:col-span-3"><button className="btn btn-primary">Cadastrar</button></div>
        </form>
      </Section>
    </div>
  );
}
