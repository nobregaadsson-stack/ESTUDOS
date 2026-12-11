"use client";
import Link from "next/link";
import { Layers, Printer, Star, Timer } from "lucide-react";
import { useMemo, useState } from "react";
import { cartaoDaTabela } from "@/app/actions/flashcards";
import { toggleFavorito } from "@/app/actions/questoes";
import { normalize } from "@/lib/text";

export type ItemTabela = { id: string; categoria: string; categoriaLabel: string; assunto: string; valor: string; referencia: string; diploma: string; disciplina: string; href: string | null; favorito: boolean };

export function TabelasClient({ itens }: { itens: ItemTabela[] }) {
  const [q, setQ] = useState("");
  const [dip, setDip] = useState("");
  const [cat, setCat] = useState("");
  const [ocultar, setOcultar] = useState(false);
  const [revelados, setRevelados] = useState<Set<string>>(new Set());
  const [favs, setFavs] = useState(new Set(itens.filter((i) => i.favorito).map((i) => i.id)));
  const [soFav, setSoFav] = useState(false);
  const [msg, setMsg] = useState("");
  const [quiz, setQuiz] = useState<null | { idx: number[]; pos: number; opcoes: string[]; acertos: number; resp: string | null }>(null);

  const filtrados = useMemo(() => itens.filter((i) => (!dip || i.diploma === dip) && (!cat || i.categoria === cat) && (!soFav || favs.has(i.id)) && (!q || normalize(`${i.assunto} ${i.valor} ${i.referencia}`).includes(normalize(q)))), [itens, q, dip, cat, soFav, favs]);
  const porDisc = new Map<string, ItemTabela[]>();
  filtrados.forEach((i) => porDisc.set(i.disciplina, [...(porDisc.get(i.disciplina) ?? []), i]));

  const novaPergunta = (idx: number[], pos: number) => {
    const certo = filtrados[idx[pos]];
    const outros = [...new Set(filtrados.filter((x) => x.id !== certo.id && x.valor !== certo.valor).map((x) => x.valor))].sort(() => Math.random() - 0.5).slice(0, 3);
    return [...outros, certo.valor].sort(() => Math.random() - 0.5);
  };
  const iniciarQuiz = () => {
    const idx = filtrados.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, Math.min(10, filtrados.length));
    setQuiz({ idx, pos: 0, opcoes: novaPergunta(idx, 0), acertos: 0, resp: null });
  };

  if (quiz) {
    const fim = quiz.pos >= quiz.idx.length;
    const item = !fim ? filtrados[quiz.idx[quiz.pos]] : null;
    return (
      <div className="card mx-auto max-w-xl space-y-4">
        <div className="flex justify-between text-sm muted"><span>Simulado de números e prazos</span><span>{Math.min(quiz.pos + 1, quiz.idx.length)}/{quiz.idx.length}</span></div>
        {fim ? (
          <div className="py-6 text-center"><div className="text-2xl font-semibold">{quiz.acertos}/{quiz.idx.length}</div><p className="muted">acertos</p><button className="btn mt-4" onClick={() => setQuiz(null)}>Voltar às tabelas</button></div>
        ) : item && (
          <>
            <p className="law text-lg">{item.assunto}</p>
            <div className="grid gap-2">{quiz.opcoes.map((o) => {
              const ok = quiz.resp && o === item.valor, bad = quiz.resp === o && o !== item.valor;
              return <button key={o} disabled={!!quiz.resp} className="btn justify-start" style={ok ? { borderColor: "var(--good)" } : bad ? { borderColor: "var(--bad)" } : {}} onClick={() => setQuiz({ ...quiz, resp: o, acertos: quiz.acertos + (o === item.valor ? 1 : 0) })}>{o}</button>;
            })}</div>
            {quiz.resp && <><p className="text-sm muted">Fundamento: {item.referencia}</p><button className="btn btn-primary" onClick={() => { const pos = quiz.pos + 1; setQuiz({ ...quiz, pos, resp: null, opcoes: pos < quiz.idx.length ? novaPergunta(quiz.idx, pos) : [] }); }}>Próxima</button></>}
          </>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card no-print grid grid-cols-2 gap-3 md:grid-cols-6">
        <input className="input col-span-2" placeholder="Pesquisar…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="select" value={dip} onChange={(e) => setDip(e.target.value)}><option value="">Todos os diplomas</option>{[...new Set(itens.map((i) => i.diploma))].map((d) => <option key={d}>{d}</option>)}</select>
        <select className="select" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">Todos os assuntos</option>{[...new Map(itens.map((i) => [i.categoria, i.categoriaLabel]))].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ocultar} onChange={(e) => { setOcultar(e.target.checked); setRevelados(new Set()); }} /> Ocultar respostas</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={soFav} onChange={(e) => setSoFav(e.target.checked)} /> Só favoritos</label>
        <div className="col-span-2 flex flex-wrap gap-2 md:col-span-6">
          <button className="btn" onClick={iniciarQuiz} disabled={filtrados.length < 2}><Timer size={15} />Simulado de números e prazos</button>
          <button className="btn" onClick={() => window.print()}><Printer size={15} />Exportar PDF</button>
          {msg && <span className="self-center text-sm" style={{ color: "var(--good)" }}>{msg}</span>}
        </div>
      </div>
      {[...porDisc].map(([disc, rows]) => (
        <section key={disc} className="space-y-2">
          <h2 className="text-[15px] font-bold tracking-tight">{disc}</h2>
          <div className="card-flat overflow-x-auto">
            <table className="table">
              <thead><tr><th>Assunto</th><th>Prazo ou quantidade</th><th>Dispositivo</th><th className="no-print"></th></tr></thead>
              <tbody>{rows.map((i) => (
                <tr key={i.id}>
                  <td><span className="badge mr-2">{i.categoriaLabel}</span>{i.assunto}</td>
                  <td className="font-semibold">{ocultar && !revelados.has(i.id) ? <button className="btn btn-sm no-print" onClick={() => setRevelados(new Set([...revelados, i.id]))}>mostrar</button> : i.valor}</td>
                  <td className="text-xs">{i.href ? <Link className="link" href={i.href}>{i.referencia}</Link> : i.referencia}</td>
                  <td className="no-print whitespace-nowrap text-right">
                    <button className="btn btn-sm btn-ghost" title="Favoritar" onClick={async () => { const on = await toggleFavorito("TABELA", i.id); const s = new Set(favs); if (on) s.add(i.id); else s.delete(i.id); setFavs(s); }}><Star size={15} fill={favs.has(i.id) ? "currentColor" : "none"} style={{ color: favs.has(i.id) ? "var(--warn)" : undefined }} /></button>
                    <button className="btn btn-sm btn-ghost" title="Transformar em flashcard" onClick={async () => { const r = await cartaoDaTabela(i.id); setMsg(r.existente ? "Este item já está nos seus flashcards." : "Flashcard criado no baralho “Minhas tabelas”."); }}><Layers size={15} /></button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}
