"use client";
import { useEffect, useState } from "react";
import { ATIVIDADES_ESTUDO, type DadosSessao } from "@/lib/cronometro";
import { temasDaDisciplina } from "@/app/actions/cronometro";
import type { Disciplina } from "./provider";

/** Disciplina, assunto, atividade e observação. "onMudar" é chamado ao escolher ou ao sair do campo. */
export function CamposSessao({ valores, onMudar, disciplinas, semObservacao = false }: { valores: DadosSessao; onMudar: (d: DadosSessao) => void; disciplinas: Disciplina[]; semObservacao?: boolean }) {
  const [assunto, setAssunto] = useState(valores.assunto ?? "");
  const [obs, setObs] = useState(valores.observacao ?? "");
  const [temas, setTemas] = useState<string[]>([]);
  useEffect(() => setAssunto(valores.assunto ?? ""), [valores.assunto]);
  useEffect(() => setObs(valores.observacao ?? ""), [valores.observacao]);
  useEffect(() => {
    let atual = true;
    setTemas([]);
    if (valores.disciplinaId) temasDaDisciplina(valores.disciplinaId).then((t) => { if (atual) setTemas(t); }).catch(() => {});
    return () => { atual = false; };
  }, [valores.disciplinaId]);
  return (
    <div className="grid gap-3 text-left sm:grid-cols-2">
      <label><span className="label">Disciplina</span>
        <select className="select" value={valores.disciplinaId ?? ""} onChange={(e) => onMudar({ disciplinaId: e.target.value || null })}>
          <option value="">Não informada</option>
          {disciplinas.map((d) => <option key={d.id} value={d.id}>{d.nome}</option>)}
        </select>
      </label>
      <label><span className="label">Atividade</span>
        <select className="select" value={valores.atividade ?? ""} onChange={(e) => onMudar({ atividade: e.target.value || null })}>
          <option value="">Não informada</option>
          {Object.entries(ATIVIDADES_ESTUDO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="sm:col-span-2"><span className="label">Assunto</span>
        <input className="input" list="cron-temas" maxLength={200} value={assunto} placeholder="Ex.: crimes contra a pessoa" onChange={(e) => setAssunto(e.target.value)} onBlur={() => assunto !== (valores.assunto ?? "") && onMudar({ assunto })} />
        <datalist id="cron-temas">{temas.map((t) => <option key={t} value={t} />)}</datalist>
      </label>
      {!semObservacao && (
        <label className="sm:col-span-2"><span className="label">Observação (opcional)</span>
          <textarea className="textarea" rows={2} maxLength={2000} value={obs} onChange={(e) => setObs(e.target.value)} onBlur={() => obs !== (valores.observacao ?? "") && onMudar({ observacao: obs })} />
        </label>
      )}
    </div>
  );
}
