import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { buscarGlobal, CATEGORIAS_BUSCA } from "@/lib/busca";
import { PageHeader, Tabs, Empty } from "@/components/ui";

export const metadata = { title: "Pesquisa" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; cat?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  const q = (sp.q ?? "").trim().slice(0, 200);
  const todos = q ? await buscarGlobal(q, { userId: u.id }) : [];
  const res = sp.cat ? todos.filter((r) => r.tipo === sp.cat) : todos;
  const cont = (c: string) => todos.filter((r) => r.tipo === c).length;
  return (
    <div className="space-y-4">
      <PageHeader title="Pesquisa global" subtitle="Busca por palavras e sinônimos em artigos, questões, súmulas, julgados, doutrina, flashcards e tabelas." />
      <form className="flex gap-2"><input name="q" defaultValue={q} className="input" placeholder="Ex.: prisão temporária, feminicídio, art. 157, prazo do inquérito" autoFocus />{sp.cat && <input type="hidden" name="cat" value={sp.cat} />}<button className="btn btn-primary">Pesquisar</button></form>
      {q && (
        <>
          <Tabs active={sp.cat ?? ""} items={[{ key: "", label: `Tudo (${todos.length})`, href: `?q=${encodeURIComponent(q)}` }, ...Object.entries(CATEGORIAS_BUSCA).filter(([k]) => cont(k)).map(([k, l]) => ({ key: k, label: `${l} (${cont(k)})`, href: `?q=${encodeURIComponent(q)}&cat=${k}` }))]} />
          {res.length === 0 ? <Empty title="Nada encontrado">Tente outro termo ou um sinônimo. A busca considera variações sem acento.</Empty> : (
            <ul className="space-y-2">{res.map((r) => (
              <li key={`${r.tipo}-${r.id}`} className="card">
                <div className="flex flex-wrap items-center gap-2"><span className="badge">{CATEGORIAS_BUSCA[r.tipo]}</span><Link href={r.href} className="font-medium hover:underline">{r.titulo}</Link></div>
                <p className="mt-1 text-sm muted">{r.trecho}</p>
              </li>
            ))}</ul>
          )}
        </>
      )}
    </div>
  );
}
