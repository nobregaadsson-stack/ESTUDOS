import { CARREIRAS } from "@/lib/constants";
import { salvarConcurso } from "@/app/actions/concursos";

type C = { id?: string; orgao?: string; cargo?: string; carreira?: string; bancaId?: string | null; ano?: number | null; dataEdital?: string; dataProva?: string; vagas?: number | null; uf?: string | null; observacoes?: string | null };
export function ConcursoForm({ c, bancas }: { c?: C; bancas: { id: string; sigla: string }[] }) {
  return (
    <form action={salvarConcurso} className="card grid gap-3 md:grid-cols-3">
      {c?.id && <input type="hidden" name="id" value={c.id} />}
      <label className="space-y-1 md:col-span-2"><span className="label">Órgão</span><input name="orgao" className="input" defaultValue={c?.orgao} required placeholder="Ex.: Polícia Civil do Estado X" /></label>
      <label className="space-y-1"><span className="label">Carreira</span><select name="carreira" className="input" defaultValue={c?.carreira ?? "OUTRA"}>{Object.entries(CARREIRAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="space-y-1 md:col-span-2"><span className="label">Cargo</span><input name="cargo" className="input" defaultValue={c?.cargo} required /></label>
      <label className="space-y-1"><span className="label">Banca</span><select name="bancaId" className="input" defaultValue={c?.bancaId ?? ""}><option value="">—</option>{bancas.map((b) => <option key={b.id} value={b.id}>{b.sigla}</option>)}</select></label>
      <label className="space-y-1"><span className="label">Ano</span><input name="ano" type="number" className="input" defaultValue={c?.ano ?? ""} /></label>
      <label className="space-y-1"><span className="label">Data do edital</span><input name="dataEdital" type="date" className="input" defaultValue={c?.dataEdital} /></label>
      <label className="space-y-1"><span className="label">Data da prova</span><input name="dataProva" type="date" className="input" defaultValue={c?.dataProva} /></label>
      <label className="space-y-1"><span className="label">Vagas</span><input name="vagas" type="number" className="input" defaultValue={c?.vagas ?? ""} /></label>
      <label className="space-y-1"><span className="label">UF</span><input name="uf" maxLength={2} className="input" defaultValue={c?.uf ?? ""} /></label>
      <label className="space-y-1 md:col-span-3"><span className="label">Observações</span><input name="observacoes" className="input" defaultValue={c?.observacoes ?? ""} /></label>
      <div className="md:col-span-3"><button className="btn btn-primary">{c?.id ? "Salvar alterações" : "Cadastrar concurso"}</button></div>
    </form>
  );
}
