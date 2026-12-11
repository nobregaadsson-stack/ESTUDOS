"use client";
import { useActionState } from "react";
import { criarSimulado } from "@/app/actions/simulados";

type Op = { v: string; l: string };
export function SimuladoForm({ leis, disciplinas, bancas, temas }: { leis: Op[]; disciplinas: Op[]; bancas: Op[]; temas: Op[] }) {
  const [estado, action, pending] = useActionState(criarSimulado, undefined);
  const sel = (name: string, label: string, ops: Op[], vazio = "Todas") => (
    <label className="space-y-1"><span className="label">{label}</span>
      <select name={name} className="input"><option value="">{vazio}</option>{ops.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
    </label>
  );
  return (
    <form action={action} className="card grid gap-4 md:grid-cols-2">
      {estado?.erro && <p className="rounded-lg px-3 py-2 text-sm badge-red md:col-span-2">{estado.erro}</p>}
      <label className="space-y-1 md:col-span-2"><span className="label">Título</span><input name="titulo" className="input" placeholder="Ex.: Simulado de Direito Penal" /></label>
      <label className="space-y-1"><span className="label">Número de questões</span><input name="quantidade" type="number" min={5} max={120} defaultValue={20} className="input" /></label>
      <label className="space-y-1"><span className="label">Tempo limite</span>
        <select name="duracao" className="input" defaultValue="40"><option value="0">Sem limite (cronômetro progressivo)</option>{[15, 30, 40, 60, 90, 120, 180, 240].map((m) => <option key={m} value={m}>{m} minutos</option>)}</select>
      </label>
      {sel("lei", "Lei", leis)}
      {sel("disciplina", "Disciplina", disciplinas)}
      {sel("banca", "Banca", bancas)}
      {sel("tema", "Assunto", temas, "Todos")}
      <label className="space-y-1"><span className="label">Dificuldade</span>
        <select name="dificuldade" className="input"><option value="">Todas</option><option value="1">Fácil</option><option value="2">Média</option><option value="3">Difícil</option></select>
      </label>
      <label className="space-y-1"><span className="label">Situação</span>
        <select name="situacao" className="input"><option value="">Todas</option><option value="nao-respondidas">Não respondidas</option><option value="erradas">Que errei</option><option value="certas">Que acertei</option></select>
      </label>
      <label className="space-y-1"><span className="label">Origem</span>
        <select name="origem" className="input"><option value="">Todas</option><option value="CONCURSO">Somente de concursos</option><option value="INEDITA">Somente inéditas</option><option value="IA">Somente geradas por IA (revisadas)</option></select>
      </label>
      <div className="md:col-span-2"><button className="btn btn-primary" disabled={pending}>{pending ? "Montando…" : "Iniciar simulado"}</button></div>
    </form>
  );
}
