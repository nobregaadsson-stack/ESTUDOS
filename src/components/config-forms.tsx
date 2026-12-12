"use client";
import { useActionState, useEffect } from "react";
import { salvarPerfil, excluirConta } from "@/app/actions/conta";
import { alterarSenha, type FormState } from "@/app/actions/auth";

function Msg({ s }: { s: FormState }) {
  if (!s) return null;
  return <p className={`rounded-lg px-3 py-2 text-sm ${s.error ? "badge-red" : "badge-green"}`}>{s.error ?? s.ok}</p>;
}

type P = { name: string; nickname: string | null; theme: string; showInRanking: boolean; metaQuestoesDia: number; metaMinutosDia: number; metaArtigosDia: number; hl: Record<string, string> };
const CORES = [["hl-red", "Alterações relevantes / pegadinhas", "#fde2e2"], ["hl-blue", "Trechos cobrados", "#dcebff"], ["hl-gold", "Números e prazos", "#fbeec7"], ["hl-user", "Seu marca-texto", "#fff3a3"]] as const;

export function PerfilForm({ p }: { p: P }) {
  const [s, action, pending] = useActionState(salvarPerfil, undefined);
  useEffect(() => {
    if (!s?.ok) return;
    const t = (document.querySelector("select[name=theme]") as HTMLSelectElement | null)?.value;
    try { if (t === "system") localStorage.removeItem("lex-theme"); else if (t) localStorage.setItem("lex-theme", t); } catch {}
    const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
  }, [s]);
  return (
    <form action={action} className="card grid gap-3 md:grid-cols-2">
      <div className="md:col-span-2"><Msg s={s} /></div>
      <label className="space-y-1"><span className="label">Nome</span><input name="name" className="input" defaultValue={p.name} required /></label>
      <label className="space-y-1"><span className="label">Apelido público (ranking)</span><input name="nickname" className="input" defaultValue={p.nickname ?? ""} placeholder="Sem apelido, aparece como “Estudante XXXX”" /></label>
      <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" name="showInRanking" defaultChecked={p.showInRanking} /> Participar do ranking (somente apelido, pontos e aproveitamento são exibidos)</label>
      <label className="space-y-1"><span className="label">Tema</span><select name="theme" className="input" defaultValue={p.theme}><option value="system">Seguir o sistema</option><option value="light">Claro</option><option value="dark">Escuro</option></select></label>
      <div />
      <label className="space-y-1"><span className="label">Meta de questões por dia</span><input type="number" name="metaQuestoesDia" className="input" defaultValue={p.metaQuestoesDia} min={1} /></label>
      <label className="space-y-1"><span className="label">Meta de artigos por dia</span><input type="number" name="metaArtigosDia" className="input" defaultValue={p.metaArtigosDia} min={1} /></label>
      <label className="space-y-1"><span className="label">Meta de minutos por dia (0 = sem meta)</span><input type="number" name="metaMinutosDia" className="input" defaultValue={p.metaMinutosDia} min={0} /></label>
      <fieldset className="space-y-2 md:col-span-2"><legend className="label">Cores dos destaques na lei</legend>
        <div className="grid gap-2 sm:grid-cols-2">{CORES.map(([k, l, def]) => (
          <label key={k} className="flex items-center gap-2 text-sm"><input type="color" name={k} defaultValue={p.hl[k] ?? def} className="h-8 w-12 rounded border" /> {l}</label>
        ))}</div>
        <label className="flex items-center gap-2 text-xs muted"><input type="checkbox" name="resetCores" /> Restaurar cores padrão</label>
      </fieldset>
      <div className="md:col-span-2"><button className="btn btn-primary" disabled={pending}>Salvar</button></div>
    </form>
  );
}

export function SenhaForm() {
  const [s, action, pending] = useActionState(alterarSenha, undefined);
  return (
    <form action={action} className="card grid gap-3 md:grid-cols-3">
      <div className="md:col-span-3"><Msg s={s} /></div>
      <label className="space-y-1"><span className="label">Senha atual</span><input type="password" name="atual" className="input" required autoComplete="current-password" /></label>
      <label className="space-y-1"><span className="label">Nova senha</span><input type="password" name="nova" className="input" required minLength={8} autoComplete="new-password" /></label>
      <div className="flex items-end"><button className="btn" disabled={pending}>Alterar senha</button></div>
    </form>
  );
}

export function ExcluirContaForm() {
  const [s, action, pending] = useActionState(excluirConta, undefined);
  return (
    <form action={action} className="card space-y-3" style={{ borderColor: "var(--bad)" }}>
      <Msg s={s} />
      <p className="text-sm">A exclusão remove permanentemente sua conta, histórico, estatísticas, cronogramas, anotações, flashcards pessoais e arquivos enviados. Não pode ser desfeita. Exporte seus dados antes, se quiser guardá-los.</p>
      <div className="grid gap-3 md:grid-cols-3">
        <label className="space-y-1"><span className="label">Digite EXCLUIR</span><input name="confirmacao" className="input" required /></label>
        <label className="space-y-1"><span className="label">Sua senha</span><input type="password" name="senha" className="input" required autoComplete="current-password" /></label>
        <div className="flex items-end"><button className="btn btn-danger" disabled={pending}>Excluir minha conta</button></div>
      </div>
    </form>
  );
}
