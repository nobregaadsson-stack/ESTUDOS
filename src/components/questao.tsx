"use client";
import { DiffTexto } from "./diff";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { responder, toggleFavorito, listarCadernos, adicionarAoCaderno, comentarQuestao, listarComentarios, type Correcao } from "@/app/actions/questoes";
import type { QuestaoView } from "@/lib/questoes";
import { ORIGEM_QUESTAO, TIPO_ALTERACAO } from "@/lib/constants";

export function QuestaoCard({ q, modo, indice, total }: { q: QuestaoView; modo: string; indice?: number; total?: number }) {
  const [sel, setSel] = useState<string | null>(null);
  const [res, setRes] = useState<Correcao | null>(null);
  const [fav, setFav] = useState(q.favorito);
  const [pending, start] = useTransition();
  const t0 = useRef(Date.now());
  const origem = ORIGEM_QUESTAO[q.origem];

  const enviar = (r: string) => {
    setSel(r);
    start(async () => setRes(await responder(q.id, r, (Date.now() - t0.current) / 1000, modo)));
  };
  const refazer = () => { setRes(null); setSel(null); t0.current = Date.now(); };

  return (
    <article className="card space-y-4" id={`q-${q.id}`}>
      <header className="flex flex-wrap items-center gap-2 text-xs">
        {indice !== undefined && <span className="font-semibold">Questão {indice + 1}{total ? ` de ${total}` : ""}</span>}
        <span className={`badge ${origem.cls}`} title={origem.desc}>{origem.label}</span>
        {q.banca && <span className="badge">{q.banca}</span>}
        {q.ano && <span className="badge">{q.ano}</span>}
        {q.concurso && <span className="badge">{q.concurso}</span>}
        {q.cargo && <span className="badge">{q.cargo}</span>}
        <span className="badge">{q.disciplina}</span>
        {q.dispositivo && <span className="badge badge-blue">{q.diploma} · {q.dispositivo}</span>}
        {q.historico.total > 0 && <span className={`badge ${q.historico.ultima ? "badge-green" : "badge-red"}`}>Você: {q.historico.acertos}/{q.historico.total} acertos</span>}
        <button className="ml-auto text-base" title={fav ? "Remover dos favoritos" : "Favoritar"} aria-label="Favoritar questão" onClick={async () => setFav(await toggleFavorito("QUESTAO", q.id))}>{fav ? "★" : "☆"}</button>
      </header>

      <div className="space-y-2">
        {q.tipo === "CE" && <p className="text-sm muted">{q.enunciado}</p>}
        <p className="law text-[1.02rem]">{q.tipo === "CE" ? q.assertiva : q.enunciado}</p>
      </div>

      {q.tipo === "CE" ? (
        <div className="flex gap-2">
          {(["C", "E"] as const).map((op) => {
            const isSel = sel === op, isGab = res?.gabarito === op;
            const style = res ? (isGab ? { borderColor: "var(--good)", background: "color-mix(in srgb, var(--good) 12%, transparent)" } : isSel ? { borderColor: "var(--bad)", background: "color-mix(in srgb, var(--bad) 10%, transparent)" } : {}) : {};
            return <button key={op} className="btn min-w-28 font-semibold" style={style} disabled={!!res || pending} onClick={() => enviar(op)}>{op === "C" ? "CERTO" : "ERRADO"}</button>;
          })}
        </div>
      ) : (
        <div className="space-y-2">
          {q.alternativas.map((a) => {
            const isSel = sel === a.letra, isGab = res?.gabarito === a.letra;
            const style = res ? (isGab ? { borderColor: "var(--good)", background: "color-mix(in srgb, var(--good) 10%, transparent)" } : isSel ? { borderColor: "var(--bad)", background: "color-mix(in srgb, var(--bad) 8%, transparent)" } : {}) : {};
            return (
              <button key={a.letra} disabled={!!res || pending} onClick={() => enviar(a.letra)} className="flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors hover:bg-[var(--surface-2)]" style={{ borderColor: "var(--border)", ...style }}>
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border text-xs font-bold" style={{ borderColor: "var(--border)" }}>{a.letra}</span><span>{a.texto}</span>
              </button>
            );
          })}
        </div>
      )}
      {pending && <p className="text-sm faint">Corrigindo…</p>}
      {res && <Feedback res={res} q={q} onRefazer={refazer} />}
      <Ferramentas q={q} />
    </article>
  );
}

function Feedback({ res, q, onRefazer }: { res: Correcao; q: QuestaoView; onRefazer: () => void }) {
  const f = res.fundamento;
  return (
    <div className="space-y-4 rounded-lg border p-4" style={{ borderColor: res.correta ? "var(--good)" : "var(--bad)" }}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-lg font-semibold" style={{ color: res.correta ? "var(--good)" : "var(--bad)" }}>{res.correta ? "✔ Você acertou" : "✘ Você errou"}</span>
        <span className="text-sm muted">Gabarito: <strong>{q.tipo === "CE" ? (res.gabarito === "C" ? "CERTO" : "ERRADO") : res.gabarito}</strong></span>
        <span className="text-xs faint">Seu histórico nesta questão: {res.historico.acertos}/{res.historico.total}</span>
        <button className="btn btn-sm ml-auto" onClick={onRefazer}>Refazer</button>
      </div>

      {f && (
        <div>
          <div className="mb-1 text-xs font-semibold uppercase tracking-wide muted">Fundamento legal — {f.diploma}, {f.rotulo}</div>
          <blockquote className="law rounded-lg p-3 text-[0.98rem]" style={{ background: "var(--surface-2)" }}>
            {f.trechoIni !== null && f.trechoFim !== null ? (<>{f.texto.slice(0, f.trechoIni)}<mark className={res.alteracoes.some((a) => a.relevante) ? "hl-red" : "hl-blue"}>{f.texto.slice(f.trechoIni, f.trechoFim)}</mark>{f.texto.slice(f.trechoFim)}</>) : f.texto}
          </blockquote>
          {res.trecho && f.trechoIni === null && <p className="mt-1 text-sm"><span className="muted">Trecho que fundamenta: </span><mark className="hl-blue">{res.trecho}</mark></p>}
          <Link href={`/legislacao/${f.slug}#${f.artigoId}`} className="link mt-1 inline-block text-xs">Abrir na Legislação Decodificada →</Link>
        </div>
      )}

      {res.alteracoes.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wide muted">Alterações na literalidade</div>
          {res.alteracoes.map((a, i) => (
            <div key={i} className="rounded-lg border p-3 text-sm" style={{ borderColor: "var(--border)" }}>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="badge">{TIPO_ALTERACAO[a.tipo] ?? a.tipo}</span>
                <span className={`badge ${a.relevante ? "badge-red" : "badge-green"}`}>{a.relevante ? "Juridicamente relevante" : "Meramente redacional"}</span>
              </div>
              <p className="law text-[0.95rem]">
                <DiffTexto ops={a.diff} legendas={{ del: "Texto da lei", ins: "Texto da assertiva" }} />
              </p>
              <p className="mt-1 muted">{a.explicacao}</p>
            </div>
          ))}
          <p className="text-xs faint"><del className="diff-del">riscado</del> = texto da lei · <ins className="diff-ins">destacado</ins> = como apareceu na assertiva</p>
        </div>
      )}

      {res.pegadinha && <div className="text-sm"><span className="font-semibold">⚠ Pegadinha: </span>{res.pegadinha}</div>}
      {res.comentario && <div className="text-sm"><span className="font-semibold">Comentário: </span>{res.comentario}</div>}
      {q.tipo === "ME" && res.alternativas.some((a) => a.explicacao) && (
        <ul className="list-disc space-y-1 pl-5 text-sm">{res.alternativas.filter((a) => a.explicacao).map((a) => <li key={a.letra}><strong>{a.letra}:</strong> {a.explicacao}</li>)}</ul>
      )}
      {res.jurisprudencias.length > 0 && (
        <div className="text-sm"><span className="font-semibold">Jurisprudência relacionada: </span>{res.jurisprudencias.map((j, i) => <span key={j.id}>{i > 0 && " · "}<Link className="link" href={`/jurisprudencia/${j.id}`}>{j.tribunal} {j.numero} — {j.titulo}</Link></span>)}</div>
      )}
      <p className="text-xs faint">Origem: {ORIGEM_QUESTAO[res.origem].label}{res.banca ? ` · Banca: ${res.banca}` : ""}{res.concurso ? ` · ${res.concurso}` : ""}{res.ano ? ` · ${res.ano}` : ""}{res.fonte ? ` · Fonte: ${res.fonte}` : ""}</p>
    </div>
  );
}

function Ferramentas({ q }: { q: QuestaoView }) {
  const [aba, setAba] = useState<"" | "caderno" | "comentarios">("");
  return (
    <div className="border-t pt-3 text-sm" style={{ borderColor: "var(--border)" }}>
      <div className="flex flex-wrap gap-2">
        <button className="btn btn-sm btn-ghost" onClick={() => setAba(aba === "caderno" ? "" : "caderno")}>📒 Adicionar ao caderno</button>
        <button className="btn btn-sm btn-ghost" onClick={() => setAba(aba === "comentarios" ? "" : "comentarios")}>💬 Comentários ({q.comentarios})</button>
        {q.artigoId && q.diplomaSlug && <Link className="btn btn-sm btn-ghost" href={`/vade-mecum/${q.diplomaSlug}/${q.artigoId}`}>📖 Questões deste artigo</Link>}
      </div>
      {aba === "caderno" && <AddCaderno questaoId={q.id} />}
      {aba === "comentarios" && <Comentarios questaoId={q.id} />}
    </div>
  );
}

function AddCaderno({ questaoId }: { questaoId: string }) {
  const [cads, setCads] = useState<{ id: string; nome: string }[] | null>(null);
  const [msg, setMsg] = useState("");
  const [novo, setNovo] = useState("");
  useEffect(() => { listarCadernos().then(setCads); }, []);
  const add = async (id: string | null) => { const r = await adicionarAoCaderno(id, questaoId, novo); setMsg(r.ok ? `Adicionada ao caderno "${r.nome ?? novo}".` : "Não foi possível adicionar."); };
  return (
    <div className="mt-3 space-y-2">
      {cads === null ? <p className="faint">Carregando…</p> : (
        <div className="flex flex-wrap gap-2">{cads.map((c) => <button key={c.id} className="btn btn-sm" onClick={() => add(c.id)}>{c.nome}</button>)}</div>
      )}
      <div className="flex gap-2"><input className="input" placeholder="Novo caderno…" value={novo} onChange={(e) => setNovo(e.target.value)} /><button className="btn btn-sm" disabled={!novo.trim()} onClick={() => add(null)}>Criar e adicionar</button></div>
      {msg && <p className="text-xs" style={{ color: "var(--good)" }}>{msg}</p>}
    </div>
  );
}

function Comentarios({ questaoId }: { questaoId: string }) {
  const [cs, setCs] = useState<Awaited<ReturnType<typeof listarComentarios>> | null>(null);
  const [txt, setTxt] = useState("");
  useEffect(() => { listarComentarios(questaoId).then(setCs); }, [questaoId]);
  return (
    <div className="mt-3 space-y-2">
      {cs?.length === 0 && <p className="faint">Nenhum comentário ainda.</p>}
      {cs?.map((c) => <div key={c.id} className="rounded-lg p-2" style={{ background: "var(--surface-2)" }}><span className="font-semibold">{c.autor}</span>{c.oficial && <span className="badge badge-blue ml-1">Equipe</span>}<p>{c.texto}</p></div>)}
      <div className="flex gap-2"><input className="input" value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Escreva um comentário…" /><button className="btn btn-sm" onClick={async () => { const c = await comentarQuestao(questaoId, txt); if (c) { setCs([...(cs ?? []), c]); setTxt(""); } }}>Enviar</button></div>
    </div>
  );
}
