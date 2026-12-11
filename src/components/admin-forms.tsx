"use client";
import { useActionState, useState } from "react";
import { criarVersao, salvarQuestaoForm, importarQuestoes } from "@/app/actions/admin";

type Op = { v: string; l: string };
type St = { erro?: string; ok?: string } | undefined;
const Msg = ({ s }: { s: St }) => (s ? <p className={`whitespace-pre-line rounded-lg px-3 py-2 text-sm ${s.erro ? "badge-red" : "badge-green"}`}>{s.erro ?? s.ok}</p> : null);

export function VersaoForm({ diplomaId, textoAtual }: { diplomaId: string; textoAtual: string }) {
  const [s, action, pending] = useActionState(criarVersao, undefined);
  return (
    <form action={action} className="card space-y-3">
      <input type="hidden" name="diplomaId" value={diplomaId} />
      <Msg s={s} />
      <p className="text-xs muted">Cole o texto consolidado (oficial) no formato: cabeçalhos estruturais “## TÍTULO I | Rubrica”, linhas “Art. 1º …”, “§ 1º …”, “Parágrafo único. …”, incisos “I - …”, alíneas “a) …”. O texto atual vem preenchido para edição. A nova versão fica PENDENTE até a aprovação.</p>
      <textarea name="texto" rows={16} className="input font-mono text-xs" defaultValue={textoAtual} required />
      <div className="grid gap-3 md:grid-cols-3">
        <label className="space-y-1"><span className="label">Fonte oficial (URL)</span><input name="fonte" className="input" placeholder="https://www.planalto.gov.br/…" /></label>
        <label className="space-y-1"><span className="label">Vigência da alteração</span><input type="date" name="dataVigencia" className="input" /></label>
        <label className="space-y-1"><span className="label">Notas (lei alteradora etc.)</span><input name="notas" className="input" /></label>
      </div>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Comparando…" : "Gerar versão e comparar"}</button>
    </form>
  );
}

export function QuestaoForm({ disciplinas, leis, bancas }: { disciplinas: Op[]; leis: Op[]; bancas: Op[] }) {
  const [s, action, pending] = useActionState(salvarQuestaoForm, undefined);
  const [tipo, setTipo] = useState("CE");
  const [origem, setOrigem] = useState("INEDITA");
  const sel = (name: string, label: string, ops: Op[], req = false) => <label className="space-y-1"><span className="label">{label}</span><select name={name} className="input" required={req}><option value="">—</option>{ops.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select></label>;
  return (
    <form action={action} className="card grid gap-3 md:grid-cols-3">
      <div className="md:col-span-3"><Msg s={s} /></div>
      <label className="space-y-1"><span className="label">Tipo</span><select name="tipo" className="input" value={tipo} onChange={(e) => setTipo(e.target.value)}><option value="CE">Certo/Errado</option><option value="ME">Múltipla escolha</option></select></label>
      <label className="space-y-1"><span className="label">Origem</span><select name="origem" className="input" value={origem} onChange={(e) => setOrigem(e.target.value)}><option value="INEDITA">Inédita (autoral)</option><option value="CONCURSO">Aplicada em concurso</option></select></label>
      <label className="space-y-1"><span className="label">Status</span><select name="status" className="input"><option value="PUBLICADA">Publicada</option><option value="PENDENTE_REVISAO">Pendente de revisão</option></select></label>
      {origem === "CONCURSO" && <>
        {sel("banca", "Banca *", bancas, true)}
        <label className="space-y-1"><span className="label">Ano *</span><input name="ano" type="number" className="input" required /></label>
        <label className="space-y-1"><span className="label">Fonte verificável *</span><input name="fonte" className="input" required placeholder="Prova / caderno / URL oficial" /></label>
        <label className="space-y-1"><span className="label">Órgão</span><input name="orgao" className="input" /></label>
        <label className="space-y-1"><span className="label">Cargo</span><input name="cargo" className="input" /></label>
        <label className="space-y-1"><span className="label">Licença / direito de uso</span><input name="licenca" className="input" /></label>
      </>}
      <label className="space-y-1 md:col-span-3"><span className="label">Enunciado / comando</span><textarea name="enunciado" rows={2} className="input" /></label>
      {tipo === "CE" ? <>
        <label className="space-y-1 md:col-span-2"><span className="label">Assertiva</span><textarea name="assertiva" rows={3} className="input" required /></label>
        <label className="space-y-1"><span className="label">Gabarito</span><select name="gabarito" className="input" required><option value="C">Certo</option><option value="E">Errado</option></select></label>
      </> : <>
        {["A", "B", "C", "D", "E"].map((l) => <label key={l} className="space-y-1 md:col-span-3"><span className="label">Alternativa {l} <input type="radio" name="correta" value={l} required className="ml-2" /> correta</span><input name={`alt_${l}`} className="input" /></label>)}
      </>}
      {sel("disciplina", "Disciplina", disciplinas, true)}
      <label className="space-y-1"><span className="label">Lei (slug; sugestões dos principais)</span><input name="lei" list="leis-sugeridas" className="input" placeholder="ex.: cp, lei-8112-1990" /><datalist id="leis-sugeridas">{leis.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</datalist></label>
      <label className="space-y-1"><span className="label">Dispositivo (chave)</span><input name="dispositivo" className="input" placeholder="art121.p2.iIV" /></label>
      <label className="space-y-1 md:col-span-3"><span className="label">Trecho literal que fundamenta</span><input name="trecho" className="input" /></label>
      <label className="space-y-1 md:col-span-2"><span className="label">Comentário</span><textarea name="comentario" rows={2} className="input" /></label>
      <label className="space-y-1"><span className="label">Pegadinha</span><textarea name="pegadinha" rows={2} className="input" /></label>
      <label className="space-y-1 md:col-span-2"><span className="label">Assuntos (separados por vírgula)</span><input name="temas" className="input" /></label>
      <div className="md:col-span-3"><button className="btn btn-primary" disabled={pending}>Cadastrar questão</button></div>
    </form>
  );
}

const EXEMPLO_JSON = `[
  {
    "tipo": "CE", "origem": "INEDITA", "disciplina": "dp", "lei": "cp", "dispositivo": "art155",
    "assertiva": "…", "gabarito": "E", "trecho": "…", "comentario": "…", "dificuldade": 2, "temas": ["Furto"]
  }
]`;

export function ImportarForm() {
  const [s, action, pending] = useActionState(importarQuestoes, undefined);
  return (
    <form action={action} className="card space-y-3">
      <Msg s={s} />
      <div className="flex flex-wrap gap-3">
        <label className="space-y-1"><span className="label">Formato</span><select name="formato" className="input"><option value="json">JSON</option><option value="csv">CSV (;) — somente Certo/Errado</option></select></label>
        <label className="space-y-1"><span className="label">Status ao importar</span><select name="status" className="input"><option value="PENDENTE_REVISAO">Pendente de revisão</option><option value="PUBLICADA">Publicada</option></select></label>
      </div>
      <textarea name="dados" rows={10} className="input font-mono text-xs" placeholder={EXEMPLO_JSON} required />
      <p className="text-xs muted">CSV: cabeçalho <code>assertiva;gabarito;origem;disciplina;lei;dispositivo;trecho;banca;ano;fonte;comentario;dificuldade;temas</code> (temas separados por |). Questões de CONCURSO exigem banca, ano e fonte. Trechos de fundamento são conferidos contra o texto da lei.</p>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Importando…" : "Importar"}</button>
    </form>
  );
}
