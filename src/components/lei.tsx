import { segmentar, type Range } from "@/lib/destaques";

export type NoLei = { id: string; tipo: string; rotulo: string; texto: string; rubrica: string | null; revogado: boolean; numeroArtigo: number | null; parentId: string | null };

const indent: Record<string, string> = { INCISO: "law-inciso", ALINEA: "law-alinea", ITEM: "law-alinea" };

export function TextoDispositivo({ texto, ranges, modo, dispId }: { texto: string; ranges?: Range[]; modo?: string; dispId?: string }) {
  const linhas = texto.split("\n");
  let offset = 0;
  return (
    <>
      {linhas.map((l, i) => {
        const ini = offset;
        offset += l.length + 1;
        const rs = modo === "original" || modo === "impressao" ? [] : (ranges ?? []).map((r) => ({ ...r, abs: r.abs ?? ([r.ini, r.fim] as [number, number]), ini: r.ini - ini, fim: r.fim - ini })).filter((r) => r.fim > 0 && r.ini < l.length);
        const segs = segmentar(l, rs);
        const conteudo = segs.map((s, j) => (s.cls ? (() => {
          const clicavel = dispId && s.abs && s.fonte !== "busca" && s.cls !== "hl-user";
          return <mark key={j} className={`${s.cls}${s.fonte === "padrao" ? " hl-auto" : ""}`} title={clicavel ? `${s.titulo} — clique para ver o histórico de cobrança` : s.titulo} {...(clicavel ? { "data-hist": `${dispId}|${s.abs![0]}|${s.abs![1]}`, tabIndex: 0, role: "button" } : {})}>{s.texto}</mark>;
        })() : <span key={j}>{s.texto}</span>));
        return i === 0 ? <span key={i}>{conteudo}</span> : <span key={i} className="law-pena">{conteudo}</span>;
      })}
    </>
  );
}

export function LinhaDispositivo({ n, ranges, modo, extra }: { n: NoLei; ranges?: Range[]; modo?: string; extra?: React.ReactNode }) {
  const sep = n.tipo === "INCISO" ? " – " : " ";
  return (
    <>
      {n.rubrica && n.tipo !== "ARTIGO" && <div className="law-rubrica">{n.rubrica}</div>}
      <p id={n.id} className={`law-art py-0.5 ${indent[n.tipo] ?? ""} ${n.revogado ? "law-revogado" : ""}`}>
        <span className="law-rotulo">{n.rotulo}</span>{sep}
        <TextoDispositivo texto={n.texto} ranges={ranges} modo={modo} dispId={n.id} />
        {extra}
      </p>
    </>
  );
}
