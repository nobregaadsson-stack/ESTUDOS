"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { salvarSimulado, finalizarSimulado } from "@/app/actions/simulados";

export type QSim = { id: string; tipo: string; enunciado: string; assertiva: string | null; alternativas: { letra: string; texto: string }[]; disciplina: string; ref: string | null; origem: string };

const fmt = (s: number) => { const t = Math.max(0, Math.floor(s)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60; return `${h ? `${h}:` : ""}${String(m).padStart(2, "0")}:${String(x).padStart(2, "0")}`; };

export function SimuladoRunner({ id, titulo, questoes, respostasIni, marcadasIni, duracaoMin, tempoIni }: {
  id: string; titulo: string; questoes: QSim[]; respostasIni: Record<string, string>; marcadasIni: string[]; duracaoMin: number | null; tempoIni: number;
}) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [resp, setResp] = useState(respostasIni);
  const [marc, setMarc] = useState<string[]>(marcadasIni);
  const [tempo, setTempo] = useState(tempoIni);
  const [salvo, setSalvo] = useState<"ok" | "salvando" | "erro">("ok");
  const [pending, start] = useTransition();
  const estado = useRef({ resp, marc, tempo });
  estado.current = { resp, marc, tempo };
  const sujo = useRef(false);
  const finalizando = useRef(false);

  const salvar = useCallback(async () => {
    if (!sujo.current || finalizando.current) return;
    sujo.current = false; setSalvo("salvando");
    try { await salvarSimulado(id, estado.current.resp, estado.current.marc, estado.current.tempo); setSalvo("ok"); } catch { setSalvo("erro"); sujo.current = true; }
  }, [id]);

  const finalizar = useCallback((auto = false) => {
    if (finalizando.current) return;
    const faltam = questoes.length - Object.keys(estado.current.resp).length;
    if (!auto && !confirm(faltam ? `Há ${faltam} questão(ões) sem resposta. Finalizar mesmo assim?` : "Finalizar o simulado e ver o resultado?")) return;
    finalizando.current = true;
    start(async () => { await finalizarSimulado(id, estado.current.resp, estado.current.marc, estado.current.tempo); router.refresh(); });
  }, [id, questoes.length, router]);

  useEffect(() => {
    const t = setInterval(() => { setTempo((x) => x + 1); }, 1000);
    const s = setInterval(() => { sujo.current = true; salvar(); }, 20000);
    const oculto = () => { if (document.visibilityState === "hidden") { sujo.current = true; salvar(); } };
    document.addEventListener("visibilitychange", oculto);
    return () => { clearInterval(t); clearInterval(s); document.removeEventListener("visibilitychange", oculto); };
  }, [salvar]);

  const restante = duracaoMin ? duracaoMin * 60 - tempo : null;
  useEffect(() => { if (restante !== null && restante <= 0) finalizar(true); }, [restante, finalizar]);

  const q = questoes[i];
  const escolher = (v: string) => { setResp((r) => ({ ...r, [q.id]: v })); sujo.current = true; setTimeout(salvar, 300); };
  const limpar = () => { setResp((r) => { const n = { ...r }; delete n[q.id]; return n; }); sujo.current = true; setTimeout(salvar, 300); };
  const toggleMarca = () => { setMarc((m) => (m.includes(q.id) ? m.filter((x) => x !== q.id) : [...m, q.id])); sujo.current = true; };
  const opcoes = q.tipo === "CE" ? [{ letra: "C", texto: "Certo" }, { letra: "E", texto: "Errado" }] : q.alternativas;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        <div className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs muted">
            <span>Questão {i + 1} de {questoes.length} · {q.disciplina}{q.ref ? ` · ${q.ref}` : ""}</span>
            {q.origem === "IA" && <span className="badge badge-purple">GERADA POR INTELIGÊNCIA ARTIFICIAL</span>}
            {q.origem === "INEDITA" && <span className="badge badge-gray">Inédita (autoral)</span>}
          </div>
          <p className="whitespace-pre-line leading-relaxed">{q.enunciado}</p>
          {q.assertiva && <p className="rounded-lg p-3 font-serif leading-relaxed" style={{ background: "var(--surface-2)" }}>{q.assertiva}</p>}
          <div className="space-y-2" role="radiogroup">
            {opcoes.map((o) => (
              <button key={o.letra} type="button" role="radio" aria-checked={resp[q.id] === o.letra} onClick={() => escolher(o.letra)}
                className="flex w-full items-start gap-3 rounded-lg border px-3 py-2 text-left text-sm transition"
                style={{ borderColor: resp[q.id] === o.letra ? "var(--accent)" : "var(--border)", background: resp[q.id] === o.letra ? "var(--accent-soft)" : "var(--surface)" }}>
                <span className="font-semibold">{q.tipo === "CE" ? "" : `${o.letra})`}</span><span>{o.texto}</span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-sm" onClick={() => setI(Math.max(0, i - 1))} disabled={i === 0}>← Anterior</button>
            <button className="btn btn-sm" onClick={() => setI(Math.min(questoes.length - 1, i + 1))} disabled={i === questoes.length - 1}>Próxima →</button>
            <button className="btn btn-sm" onClick={toggleMarca}><Star size={14} fill={marc.includes(q.id) ? "currentColor" : "none"} style={{ color: marc.includes(q.id) ? "var(--warn)" : undefined }} />{marc.includes(q.id) ? "Desmarcar revisão" : "Marcar para revisar"}</button>
            {resp[q.id] && <button className="btn btn-sm btn-ghost" onClick={limpar}>Limpar resposta</button>}
          </div>
        </div>
      </div>
      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="card space-y-2 text-center">
          <div className="text-xs font-semibold muted">{restante !== null ? "Tempo restante" : "Tempo decorrido"}</div>
          <div className="text-3xl font-semibold tabular-nums" style={{ color: restante !== null && restante < 300 ? "var(--bad)" : undefined }}>{fmt(restante ?? tempo)}</div>
          <div className="text-xs faint">{salvo === "salvando" ? "Salvando…" : salvo === "erro" ? "Falha ao salvar — tentaremos de novo" : "Progresso salvo automaticamente"}</div>
        </div>
        <div className="card space-y-3">
          <div className="text-sm font-semibold">{titulo}</div>
          <div className="grid grid-cols-6 gap-1.5">
            {questoes.map((x, k) => (
              <button key={x.id} onClick={() => setI(k)} aria-label={`Questão ${k + 1}`}
                className="relative rounded-md border py-1 text-xs tabular-nums"
                style={{ borderColor: k === i ? "var(--accent)" : "var(--border)", background: resp[x.id] ? "var(--accent-soft)" : "var(--surface)", fontWeight: k === i ? 700 : 400 }}>
                {k + 1}{marc.includes(x.id) && <Star size={11} fill="currentColor" className="absolute -right-1 -top-1" style={{ color: "var(--warn)" }} />}
              </button>
            ))}
          </div>
          <div className="text-xs muted">{Object.keys(resp).length} respondidas · {marc.length} marcadas</div>
          <button className="btn btn-primary w-full" onClick={() => finalizar(false)} disabled={pending}>{pending ? "Corrigindo…" : "Finalizar simulado"}</button>
        </div>
      </aside>
    </div>
  );
}
