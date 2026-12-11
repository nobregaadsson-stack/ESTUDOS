// Parser de textos legais em formato simples (um dispositivo por linha).
// Formato aceito (o mesmo usado na importação do painel administrativo):
//   ## TÍTULO I | DOS CRIMES CONTRA A PESSOA   -> nó estrutural (PARTE/LIVRO/TÍTULO/CAPÍTULO/SEÇÃO/SUBSEÇÃO)
//   Homicídio simples                          -> epígrafe (rubrica) do próximo dispositivo
//   Art. 121. Matar alguem:                    -> artigo
//   Pena - reclusão, de seis a vinte anos.     -> anexado ao dispositivo anterior
//   § 1º ... / Parágrafo único. ...            -> parágrafo
//   I - ... / I-A - ...                        -> inciso (do último parágrafo; se não houver, do caput)
//   a) ...                                     -> alínea
//   + texto                                    -> continuação do dispositivo anterior (tabelas, textos citados, notas)
import { normalize, semNotas } from "./text";

export type ParsedNode = {
  tmp: number;
  parentTmp: number | null;
  artigoTmp: number | null;
  tipo: string;
  rotulo: string;
  chave: string;
  numeroArtigo: number | null;
  texto: string;
  rubrica: string | null;
  revogado: boolean;
  ordem: number;
};

const ESTRUTURA: Record<string, number> = { PARTE: 0, LIVRO: 1, TITULO: 2, CAPITULO: 3, SECAO: 4, SUBSECAO: 5 };

const RE_ART = /^Art\.\s*(\d{1,3}(?:\.\d{3})+(?!\d)|\d+)\s*(?:[º°o](?=[\s.\-–-]|$))?(?:-([A-Z]))?\s*\.?\s*[-–—]?\s*(.*)$/;
const RE_UNICO = /^Art(?:igo)?\.?\s*[úu]nico\s*\.?\s*[-–—]?\s*(.*)$/i;
const RE_PAR = /^§\s*(\d+)\s*(?:[º°o](?=[\s.\-–-]|$))?(?:-([A-Z]))?\s*\.?\s*[-–—]?\s*(.*)$/;
const RE_PU = /^Parágrafo único\s*\.?\s*[-–—]?\s*(.*)$/i;
const RE_INC = /^([IVXLC]+(?:-[A-Z])?)\s*[-–—]\s*(.*)$/;
const RE_ALI = /^([a-z])\)\s*(.*)$/;
const RE_PENA = /^Pena\s*[-–—]/;
const RE_CONT = /^\+\s+(.*)$/;

function ord(n: number) { return n < 10 ? `${n}º` : `${n}`; }

export function limparLinha(s: string): string {
  return s
    .replace(/ /g, " ")
    .replace(/\s+/g, " ")
    .replace(/\(revogad[oa]\)\.?\s*\(Revogado\)\.?/i, "(Revogado)")
    .replace(/([:;])\.$/, "$1")
    .replace(/\.\.$/, ".")
    .trim();
}

export function parseLegislacao(raw: string): ParsedNode[] {
  const linhas = raw.split(/\r?\n/).map(limparLinha).filter(Boolean);
  const nodes: ParsedNode[] = [];
  let tmp = 0;
  const estrutura: ParsedNode[] = []; // pilha estrutural
  let art: ParsedNode | null = null;
  let par: ParsedNode | null = null;
  let inc: ParsedNode | null = null;
  let last: ParsedNode | null = null;
  let rubrica: string | null = null;
  const chaves = new Set<string>();

  const add = (n: Omit<ParsedNode, "tmp" | "ordem">) => {
    let chave = n.chave;
    let k = 2;
    while (chaves.has(chave)) chave = `${n.chave}_${k++}`;
    chaves.add(chave);
    const node: ParsedNode = { ...n, chave, tmp: ++tmp, ordem: tmp };
    nodes.push(node);
    last = node;
    rubrica = null;
    return node;
  };
  // Revogado/vetado: texto que começa por "(Revogado…" ou que é só uma nota "(… revogado pela Lei …)".
  const isRev = (t: string) => /^[\s.(]*(revogad|vetad)/i.test(t) || /^\((?:[^()]|\([^()]*\))*\b(revogad[oa]s?|vetad[oa]s?)\b(?:[^()]|\([^()]*\))*\)\.?$/i.test(t.split("\n")[0].trim());

  for (const linha of linhas) {
    if (linha.startsWith("##")) {
      const [rot, rub] = linha.replace(/^##\s*/, "").split("|").map((s) => s.trim());
      const palavra = normalize(rot.split(" ")[0]).toUpperCase();
      const nivel = ESTRUTURA[palavra] ?? 5;
      while (estrutura.length && ESTRUTURA[estrutura[estrutura.length - 1].tipo] >= nivel) estrutura.pop();
      const parent = estrutura[estrutura.length - 1] ?? null;
      const n = add({
        parentTmp: parent?.tmp ?? null, artigoTmp: null, tipo: palavra in ESTRUTURA ? palavra : "SECAO",
        rotulo: rot, chave: (parent ? parent.chave + "." : "") + normalize(rot).replace(/[^a-z0-9]+/g, ""),
        numeroArtigo: null, texto: "", rubrica: rub || null, revogado: false,
      });
      estrutura.push(n);
      art = par = inc = null;
      continue;
    }
    let m: RegExpMatchArray | null;
    if ((m = linha.match(RE_ART))) {
      const num = parseInt(m[1].replace(/\./g, ""), 10);
      const suf = m[2] ? `-${m[2]}` : "";
      const parent = estrutura[estrutura.length - 1] ?? null;
      art = add({
        parentTmp: parent?.tmp ?? null, artigoTmp: null, tipo: "ARTIGO", rotulo: `Art. ${ord(num)}${suf}`,
        chave: `art${num}${m[2] ?? ""}`, numeroArtigo: num, texto: m[3], rubrica, revogado: isRev(m[3]),
      });
      par = inc = null;
      continue;
    }
    if ((m = linha.match(RE_UNICO))) {
      const parent = estrutura[estrutura.length - 1] ?? null;
      art = add({
        parentTmp: parent?.tmp ?? null, artigoTmp: null, tipo: "ARTIGO", rotulo: "Artigo único",
        chave: "artUnico", numeroArtigo: 1, texto: m[1], rubrica, revogado: isRev(m[1]),
      });
      par = inc = null;
      continue;
    }
    if (art && ((m = linha.match(RE_PAR)) || (m = linha.match(RE_PU)))) {
      const unico = m.length === 2;
      const rot = unico ? "Parágrafo único" : `§ ${ord(parseInt(m[1], 10))}${m[2] ? "-" + m[2] : ""}`;
      const ch = unico ? "pu" : `p${m[1]}${m[2] ?? ""}`;
      const texto = unico ? m[1] : m[3];
      par = add({
        parentTmp: art.tmp, artigoTmp: art.tmp, tipo: "PARAGRAFO", rotulo: rot, chave: `${art.chave}.${ch}`,
        numeroArtigo: art.numeroArtigo, texto, rubrica, revogado: isRev(texto),
      });
      inc = null;
      continue;
    }
    if (art && (m = linha.match(RE_INC))) {
      const pai = par ?? art;
      inc = add({
        parentTmp: pai.tmp, artigoTmp: art.tmp, tipo: "INCISO", rotulo: m[1], chave: `${pai.chave}.i${m[1]}`,
        numeroArtigo: art.numeroArtigo, texto: m[2], rubrica, revogado: isRev(m[2]),
      });
      continue;
    }
    if (art && (m = linha.match(RE_ALI))) {
      const pai = inc ?? par ?? art;
      add({
        parentTmp: pai.tmp, artigoTmp: art.tmp, tipo: "ALINEA", rotulo: `${m[1]})`, chave: `${pai.chave}.${m[1]}`,
        numeroArtigo: art.numeroArtigo, texto: m[2], rubrica, revogado: isRev(m[2]),
      });
      continue;
    }
    if (RE_PENA.test(linha) && last) {
      (last as ParsedNode).texto += "\n" + linha;
      continue;
    }
    if ((m = linha.match(RE_CONT))) {
      if (last) (last as ParsedNode).texto += ((last as ParsedNode).texto ? "\n" : "") + m[1];
      continue;
    }
    // Linha livre: epígrafe do próximo dispositivo.
    rubrica = linha;
  }
  return nodes;
}

// Serializa nós (do banco ou do parser) de volta ao formato textual — usado no versionamento.
export function serializar(nodes: { tipo: string; rotulo: string; texto: string; rubrica: string | null }[]): string {
  const out: string[] = [];
  for (const n of nodes) {
    if (n.tipo in ESTRUTURA) { out.push(`## ${n.rotulo}${n.rubrica ? " | " + n.rubrica : ""}`); continue; }
    if (n.rubrica) out.push(n.rubrica);
    const [primeira, ...resto] = n.texto.split("\n");
    const sep = n.tipo === "INCISO" ? " - " : " ";
    const rot = n.tipo === "ARTIGO" || (n.tipo === "PARAGRAFO" && n.rotulo === "Parágrafo único") ? n.rotulo + "." : n.rotulo;
    out.push(`${rot}${sep}${primeira}`.trim());
    out.push(...resto.map((l) => (RE_PENA.test(l) ? l : `+ ${l}`)));
  }
  return out.join("\n");
}

export type DiffLegis = {
  incluidos: { chave: string; rotulo: string; texto: string }[];
  revogados: { chave: string; rotulo: string; texto: string }[];
  alterados: { chave: string; rotulo: string; antes: string; depois: string }[];
  /** Dispositivos cujo texto mudou só nas notas da fonte ou na grafia (não afetam questões). */
  soNotas?: number;
};

export function diffVersoes(antes: ParsedNode[], depois: ParsedNode[]): DiffLegis {
  const mapA = new Map(antes.filter((n) => !(n.tipo in ESTRUTURA)).map((n) => [n.chave, n]));
  const mapD = new Map(depois.filter((n) => !(n.tipo in ESTRUTURA)).map((n) => [n.chave, n]));
  const r: DiffLegis = { incluidos: [], revogados: [], alterados: [], soNotas: 0 };
  for (const [k, d] of mapD) {
    const a = mapA.get(k);
    if (!a) r.incluidos.push({ chave: k, rotulo: d.rotulo, texto: d.texto });
    else if (d.revogado && !a.revogado) r.revogados.push({ chave: k, rotulo: d.rotulo, texto: a.texto });
    else if (semNotas(a.texto) !== semNotas(d.texto)) r.alterados.push({ chave: k, rotulo: d.rotulo, antes: a.texto, depois: d.texto });
    else if (normalize(a.texto) !== normalize(d.texto)) r.soNotas!++;
  }
  for (const [k, a] of mapA) if (!mapD.has(k)) r.revogados.push({ chave: k, rotulo: a.rotulo, texto: a.texto });
  return r;
}

export function rotuloCompleto(chave: string): string {
  // art121.p2.iIV.a -> Art. 121, § 2º, IV, a
  const partes = chave.split(".");
  return partes
    .map((p) => {
      let m;
      if ((m = p.match(/^art(\d+)([A-Z]?)$/))) return `Art. ${ord(+m[1])}${m[2] ? "-" + m[2] : ""}`;
      if (p === "pu") return "parágrafo único";
      if (p === "artUnico") return "Artigo único";
      if ((m = p.match(/^p(\d+)([A-Z]?)$/))) return `§ ${ord(+m[1])}${m[2] ? "-" + m[2] : ""}`;
      if ((m = p.match(/^i(.+)$/))) return `inciso ${m[1]}`;
      if (/^[a-z]$/.test(p)) return `alínea "${p}"`;
      return p;
    })
    .join(", ");
}
