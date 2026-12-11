"use client";
import { useActionState, useState } from "react";
import { Check, Library, Target } from "lucide-react";
import { criarCronograma } from "@/app/actions/cronogramas";

type Disc = { id: string; nome: string };
type Dip = { id: string; nome: string; disciplinaId: string; artigos: number; min: number | null; max: number | null; cobertura: string | null };
type Opt = { id: string; nome: string };

const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const PASSOS = [
  { titulo: "Objetivo", dica: "Tipo de projeto e concurso" },
  { titulo: "Rotina", dica: "Datas, horas e dias de estudo" },
  { titulo: "Conteúdo", dica: "Leis e artigos" },
  { titulo: "Disciplinas", dica: "Peso, nível e revisões" },
];

export function CronogramaForm({ tipoInicial, disciplinas, diplomas, concursos, bancas, hoje, perfil, preset }: {
  tipoInicial: "EXTENSIVO" | "RETA_FINAL"; disciplinas: Disc[]; diplomas: Dip[]; concursos: (Opt & { dataProva: string | null; bancaId: string | null })[]; bancas: Opt[]; hoje: string;
  perfil: { horasDia: number; diasSemana: number[]; concursoId: string | null; bancaId: string | null; nivel: Record<string, number> };
  preset?: { concursoId: string; diplomas: { id: string; de: number | null; ate: number | null }[]; disciplinas: { id: string; peso: number }[] } | null;
}) {
  const [estado, action, pending] = useActionState(criarCronograma, undefined);
  const [passo, setPasso] = useState(0);
  const [tipo, setTipo] = useState(tipoInicial);
  const [concursoId, setConcursoId] = useState(preset?.concursoId ?? perfil.concursoId ?? "");
  const conc = concursos.find((c) => c.id === concursoId);
  const [bancaId, setBancaId] = useState(conc?.bancaId ?? perfil.bancaId ?? "");
  const [dataInicio, setDataInicio] = useState(hoje);
  const [dataProva, setDataProva] = useState(conc?.dataProva ?? "");
  const [horas, setHoras] = useState(perfil.horasDia);
  const [dias, setDias] = useState<number[]>(perfil.diasSemana);
  const presetDip = new Map(preset?.diplomas.map((d) => [d.id, d]) ?? []);
  const presetDisc = new Map(preset?.disciplinas.map((d) => [d.id, d.peso]) ?? []);
  const [sel, setSel] = useState<Set<string>>(new Set(preset ? preset.diplomas.map((d) => d.id) : diplomas.map((d) => d.id)));
  const [busca, setBusca] = useState("");
  const discUsadas = new Set(diplomas.filter((d) => sel.has(d.id)).map((d) => d.disciplinaId));

  function escolherConcurso(id: string) {
    setConcursoId(id);
    const c = concursos.find((x) => x.id === id);
    if (c?.dataProva) setDataProva(c.dataProva);
    if (c?.bancaId) setBancaId(c.bancaId);
  }
  const alternarDia = (i: number) => setDias((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i].sort()));

  // Resumo ao vivo
  const artigosSel = diplomas.filter((d) => sel.has(d.id)).reduce((s, d) => s + d.artigos, 0);
  const horasSemana = horas * dias.length;
  const diasAteProva = dataProva ? Math.ceil((new Date(`${dataProva}T00:00:00-03:00`).getTime() - new Date(`${dataInicio}T00:00:00-03:00`).getTime()) / 86400000) : null;
  const semanasAteProva = diasAteProva && diasAteProva > 0 ? diasAteProva / 7 : null;

  const problemas: string[] = [];
  if (!dias.length) problemas.push("Escolha ao menos um dia de estudo (passo Rotina).");
  if (!sel.size) problemas.push("Selecione ao menos uma lei (passo Conteúdo).");
  if (dataProva && dataProva <= dataInicio) problemas.push("A data da prova deve ser posterior ao início (passo Rotina).");
  const ultimo = passo === PASSOS.length - 1;
  const visivel = (n: number) => (passo === n ? "space-y-4" : "hidden");
  const leisFiltradas = diplomas.filter((d) => !busca || d.nome.toLowerCase().includes(busca.toLowerCase()));

  return (
    <form action={action} className="space-y-5" onKeyDown={(e) => { if (e.key === "Enter" && !ultimo && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
      {/* Indicador de passos */}
      <ol className="grid grid-cols-2 gap-2 md:grid-cols-4" aria-label="Etapas">
        {PASSOS.map((p, i) => (
          <li key={p.titulo}>
            <button type="button" onClick={() => setPasso(i)} className="card-flat flex w-full items-center gap-3 p-3 text-left" style={{ borderColor: i === passo ? "var(--accent)" : undefined, opacity: i > passo ? 0.75 : 1 }} aria-current={i === passo ? "step" : undefined}>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-semibold" style={{ background: i <= passo ? "var(--accent)" : "var(--surface-2)", color: i <= passo ? "#fff" : undefined }}>{i < passo ? <Check size={13} strokeWidth={3} /> : i + 1}</span>
              <span className="min-w-0"><span className="block text-sm font-semibold">{p.titulo}</span><span className="block truncate text-xs muted">{p.dica}</span></span>
            </button>
          </li>
        ))}
      </ol>

      {estado?.erro && <p className="rounded-lg px-3 py-2 text-sm badge-red">{estado.erro}</p>}

      <div className="grid gap-5 lg:grid-cols-[1fr_17rem]">
        <div>
          {/* 1 — Objetivo */}
          <div className={visivel(0)}>
            <div className="grid gap-3 md:grid-cols-2">
              {([["EXTENSIVO", Library, "Projeto extensivo", "Leitura completa das leis, intercalando disciplinas, com questões, flashcards e revisões. Ideal com meses de antecedência."], ["RETA_FINAL", Target, "Reta Final", "Foco nos artigos mais cobrados, com simulados periódicos e revisões rápidas. Ideal para as últimas semanas."]] as const).map(([v, ic, t, d]) => (
                <label key={v} className="card card-hover cursor-pointer space-y-1" style={{ borderColor: tipo === v ? "var(--accent)" : undefined, boxShadow: tipo === v ? "0 0 0 1px var(--accent)" : undefined }}>
                  <input type="radio" name="tipo" value={v} checked={tipo === v} onChange={() => setTipo(v)} className="sr-only" />
                  <span className="icon-tile mb-2" style={{ background: tipo === v ? "var(--accent-soft)" : "var(--surface-2)", color: tipo === v ? "var(--accent)" : "var(--text-2)" }}>{(() => { const I = ic; return <I size={19} />; })()}</span>
                  <div className="font-semibold">{t}</div>
                  <p className="text-xs muted">{d}</p>
                </label>
              ))}
            </div>
            <div className="card grid gap-4 md:grid-cols-2">
              <label className="space-y-1 md:col-span-2"><span className="label">Nome do cronograma</span><input name="nome" className="input" placeholder={tipo === "RETA_FINAL" ? "Reta Final" : "Projeto Extensivo"} maxLength={120} /></label>
              <label className="space-y-1"><span className="label">Concurso (opcional)</span>
                <select name="concursoId" className="input" value={concursoId} onChange={(e) => escolherConcurso(e.target.value)}>
                  <option value="">— Nenhum —</option>
                  {concursos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                <span className="text-xs faint">Ao escolher, a data da prova e a banca são preenchidas.</span>
              </label>
              <label className="space-y-1"><span className="label">Banca (prioriza a incidência dela)</span>
                <select name="bancaId" className="input" value={bancaId} onChange={(e) => setBancaId(e.target.value)}>
                  <option value="">Todas</option>
                  {bancas.map((b) => <option key={b.id} value={b.id}>{b.nome}</option>)}
                </select>
              </label>
            </div>
          </div>

          {/* 2 — Rotina */}
          <div className={visivel(1)}>
            <div className="card grid gap-4 md:grid-cols-2">
              <label className="space-y-1"><span className="label">Início</span><input type="date" name="dataInicio" className="input" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} required /></label>
              <label className="space-y-1"><span className="label">Data da prova {tipo === "EXTENSIVO" && "(opcional)"}</span><input type="date" name="dataProva" className="input" value={dataProva} onChange={(e) => setDataProva(e.target.value)} /></label>
              {tipo === "RETA_FINAL" && (
                <label className="space-y-1 md:col-span-2"><span className="label">Duração (usada se não houver data da prova)</span>
                  <select name="diasReta" className="input" defaultValue="30">{[7, 15, 30, 45, 60, 90].map((d) => <option key={d} value={d}>{d} dias</option>)}</select>
                </label>
              )}
              <label className="space-y-1 md:col-span-2"><span className="label">Horas de estudo por dia: <b>{horas}h</b></span>
                <input type="range" name="horasDia" min={0.5} max={12} step={0.5} value={horas} onChange={(e) => setHoras(Number(e.target.value))} className="w-full" />
                <span className="flex justify-between text-xs faint"><span>30 min</span><span>12h</span></span>
              </label>
              <fieldset className="space-y-2 md:col-span-2"><legend className="label">Dias de estudo</legend>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5, 6, 0].map((i) => (
                    <label key={i} className="chip cursor-pointer" style={dias.includes(i) ? { borderColor: "var(--accent)", background: "color-mix(in srgb, var(--accent) 15%, transparent)" } : undefined}>
                      <input type="checkbox" name="dia" value={i} checked={dias.includes(i)} onChange={() => alternarDia(i)} /> {DIAS[i]}
                    </label>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="muted">Atalhos:</span>
                  <button type="button" className="link" onClick={() => setDias([1, 2, 3, 4, 5])}>Segunda a sexta</button>
                  <button type="button" className="link" onClick={() => setDias([1, 2, 3, 4, 5, 6])}>Segunda a sábado</button>
                  <button type="button" className="link" onClick={() => setDias([0, 1, 2, 3, 4, 5, 6])}>Todos os dias</button>
                  <button type="button" className="link" onClick={() => setDias([0, 6])}>Fins de semana</button>
                </div>
              </fieldset>
            </div>
          </div>

          {/* 3 — Conteúdo */}
          <div className={visivel(2)}>
            <div className="card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div><div className="font-semibold">Leis e intervalos de artigos</div><p className="text-xs muted">Só aparecem diplomas com texto importado. Deixe o intervalo vazio para estudar todo o texto.</p></div>
                <div className="flex gap-2 text-xs">
                  <button type="button" className="btn btn-sm" onClick={() => setSel(new Set(diplomas.map((d) => d.id)))}>Marcar todas</button>
                  <button type="button" className="btn btn-sm" onClick={() => setSel(new Set())}>Limpar</button>
                </div>
              </div>
              <input className="input" placeholder="Filtrar leis…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Filtrar leis" />
              <div className="divide-y" style={{ borderColor: "var(--border)" }}>
                {diplomas.map((d) => {
                  const p = presetDip.get(d.id);
                  const marcada = sel.has(d.id);
                  return (
                    <div key={d.id} className={`flex-wrap items-center gap-3 py-2 ${leisFiltradas.includes(d) ? "flex" : "hidden"}`}>
                      <label className="flex min-w-60 flex-1 items-center gap-2">
                        <input type="checkbox" name="dip" value={d.id} checked={marcada} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(d.id); else n.delete(d.id); setSel(n); }} />
                        <span><span className="font-medium">{d.nome}</span> <span className="text-xs faint">{d.artigos} artigos{d.cobertura ? ` · ${d.cobertura}` : ""}</span></span>
                      </label>
                      <span className="flex items-center gap-1 text-xs" style={{ opacity: marcada ? 1 : 0.4 }}>art.<input name={`de_${d.id}`} type="number" className="input w-20" placeholder={String(d.min ?? "")} defaultValue={p?.de ?? ""} disabled={!marcada} /> a <input name={`ate_${d.id}`} type="number" className="input w-20" placeholder={String(d.max ?? "")} defaultValue={p?.ate ?? ""} disabled={!marcada} /></span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4 — Disciplinas e revisões */}
          <div className={visivel(3)}>
            <div className="card space-y-3">
              <div className="font-semibold">Disciplinas: peso, nível e prioridade</div>
              <p className="text-xs muted">Peso maior e nível iniciante aumentam a fatia de tempo da disciplina; prioritárias recebem 50% a mais.</p>
              <div className="overflow-x-auto">
                <table className="table">
                  <thead><tr><th>Disciplina</th><th>Peso</th><th>Seu nível</th><th>Prioritária</th></tr></thead>
                  <tbody>
                    {disciplinas.filter((d) => discUsadas.has(d.id)).map((d) => (
                      <tr key={d.id}>
                        <td><input type="hidden" name="disc" value={d.id} />{d.nome}</td>
                        <td><input name={`peso_${d.id}`} type="number" min={0.5} max={5} step={0.5} defaultValue={presetDisc.get(d.id) ?? 1} className="input w-20" /></td>
                        <td><select name={`nivel_${d.id}`} className="input" defaultValue={perfil.nivel[d.id] ?? 2}><option value={1}>Iniciante</option><option value={2}>Intermediário</option><option value={3}>Avançado</option></select></td>
                        <td><input type="checkbox" name={`prio_${d.id}`} /></td>
                      </tr>
                    ))}
                    {discUsadas.size === 0 && <tr><td colSpan={4} className="muted">Selecione leis no passo anterior para configurar as disciplinas.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="card space-y-2">
              <div className="font-semibold">Revisões espaçadas</div>
              <p className="text-xs muted">Após a primeira leitura de cada trecho, o cronograma agenda as revisões nos intervalos escolhidos.</p>
              <div className="flex flex-wrap gap-2">{[[1, "24 horas"], [7, "7 dias"], [30, "30 dias"]].map(([v, l]) => (
                <label key={v} className="chip"><input type="checkbox" name="ciclo" value={v} defaultChecked /> {l}</label>
              ))}</div>
            </div>
          </div>

          {/* Navegação */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <button type="button" className="btn" onClick={() => setPasso((p) => Math.max(0, p - 1))} disabled={passo === 0}>← Voltar</button>
            {ultimo ? (
              <button className="btn btn-primary" disabled={pending || problemas.length > 0}>{pending ? "Gerando…" : "Gerar cronograma"}</button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setPasso((p) => Math.min(PASSOS.length - 1, p + 1))}>Continuar →</button>
            )}
          </div>
          {ultimo && problemas.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs" style={{ color: "var(--bad)" }}>{problemas.map((p) => <li key={p}>{p}</li>)}</ul>}
        </div>

        {/* Resumo lateral */}
        <aside className="card h-fit space-y-3 text-sm lg:sticky lg:top-4">
          <div className="text-xs font-semibold muted">Resumo do plano</div>
          <dl className="space-y-2">
            <div className="flex justify-between gap-2"><dt className="muted">Tipo</dt><dd className="font-medium">{tipo === "RETA_FINAL" ? "Reta Final" : "Extensivo"}</dd></div>
            {conc && <div className="flex justify-between gap-2"><dt className="muted">Concurso</dt><dd className="truncate text-right font-medium" title={conc.nome}>{conc.nome}</dd></div>}
            <div className="flex justify-between gap-2"><dt className="muted">Dias/semana</dt><dd className="font-medium">{dias.length}</dd></div>
            <div className="flex justify-between gap-2"><dt className="muted">Horas/semana</dt><dd className="font-medium">{horasSemana}h</dd></div>
            {diasAteProva !== null && <div className="flex justify-between gap-2"><dt className="muted">Até a prova</dt><dd className="font-medium">{diasAteProva > 0 ? `${diasAteProva} dias` : "data inválida"}</dd></div>}
            {semanasAteProva && <div className="flex justify-between gap-2"><dt className="muted">Horas disponíveis</dt><dd className="font-medium">≈ {Math.round(semanasAteProva * horasSemana)}h</dd></div>}
            <div className="flex justify-between gap-2"><dt className="muted">Leis</dt><dd className="font-medium">{sel.size}</dd></div>
            <div className="flex justify-between gap-2"><dt className="muted">Artigos</dt><dd className="font-medium">{artigosSel}</dd></div>
          </dl>
          {problemas.length > 0 && <p className="rounded px-2 py-1 text-xs badge-amber">{problemas[0]}</p>}
        </aside>
      </div>
    </form>
  );
}
