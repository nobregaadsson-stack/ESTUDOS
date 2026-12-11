// Utilitários de texto: normalização para busca, tokenização e diff palavra a palavra.

export function normalize(s: string): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[“”"]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

// Texto normativo sem as notas editoriais da fonte ("(Redação dada pela Lei…)", "(Incluído…)", "(Vide…)")
// e sem diferenças só de grafia (aspas, "°"/"º", hífen de "habeas-corpus", espaço antes de pontuação).
// Serve para distinguir alteração real de texto de mudança só de anotação.
const RE_NOTA = /\((?:\s*"?caput"?\s*(?:do (?:artigo|paragrafo|inciso)\s*)?)?(?:com )?(?:redacao|primitiv|incluid|acrescid|revogad|vide|regulament|renumerad|vigencia|inciso|alinea|paragrafo|artigo|item|expressao|execucao|declarad|vetad|mantid|producao|revigorad|promulga|nr\b|ver\b|retificad|convertid|suspens|vigora|transformad|em vigor)[^()]*(?:\([^()]*\)[^()]*)*\)/g;
export function semNotas(s: string): string {
  return normalize(s)
    .replace(/[º°]/g, "o")
    .replace(RE_NOTA, " ")
    .replace(/["'`]/g, "")
    .replace(/habeas-(corpus|data)/g, "habeas $1")
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(s: string): string {
  return normalize(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

// Sinônimos/termos relacionados usados pela pesquisa global (expansível pelo admin futuramente).
const SINONIMOS: string[][] = [
  ["prisao preventiva", "preventiva", "art. 312", "segregacao cautelar"],
  ["prisao temporaria", "temporaria", "lei 7.960"],
  ["homicidio", "matar alguem", "crime contra a vida"],
  ["feminicidio", "condicao do sexo feminino"],
  ["furto", "subtrair coisa alheia movel"],
  ["roubo", "grave ameaca", "violencia a pessoa"],
  ["hediondo", "hediondos", "lei 8.072"],
  ["inviolabilidade do domicilio", "casa e asilo inviolavel", "domicilio"],
  ["habeas corpus", "habeas-corpus", "hc"],
  ["estupro", "dignidade sexual", "conjuncao carnal"],
];

export function expandirTermos(q: string): string[] {
  const n = normalize(q);
  const termos = new Set<string>([n]);
  for (const grupo of SINONIMOS) {
    if (grupo.some((g) => n.includes(g) || g.includes(n))) grupo.forEach((g) => termos.add(g));
  }
  return [...termos].filter((t) => t.length >= 2);
}

export type DiffOp = { op: "eq" | "del" | "ins"; text: string };

function tokenize(s: string): string[] {
  return s.match(/[\p{L}\p{N}ºª°§\/-]+|[^\s\p{L}\p{N}]/gu) ?? [];
}

// Diff de palavras (LCS) — compara a assertiva com o texto legal.
export function wordDiff(original: string, alterado: string): DiffOp[] {
  const a = tokenize(original);
  const b = tokenize(alterado);
  const na = a.map(normalize);
  const nb = b.map(normalize);
  const n = a.length, m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = na[i] === nb[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffOp[] = [];
  const push = (op: DiffOp["op"], t: string) => {
    const last = out[out.length - 1];
    if (last && last.op === op) last.text += " " + t;
    else out.push({ op, text: t });
  };
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (na[i] === nb[j]) { push("eq", a[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { push("del", a[i]); i++; }
    else { push("ins", b[j]); j++; }
  }
  while (i < n) push("del", a[i++]);
  while (j < m) push("ins", b[j++]);
  return out;
}

// Encontra a posição de um trecho no texto ignorando acentos/caixa/espaços.
export function findLoose(texto: string, trecho: string): [number, number] | null {
  if (!trecho) return null;
  const nt = normalize(trecho);
  if (!nt) return null;
  // mapa de índices do texto normalizado -> original
  let norm = "";
  const map: number[] = [];
  let prevSpace = false;
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const c = /\s/.test(ch) ? " " : ch;
    if (c === " ") { if (prevSpace) continue; prevSpace = true; } else prevSpace = false;
    for (const x of c) { norm += x; map.push(i); }
  }
  const idx = norm.indexOf(nt);
  if (idx < 0) return null;
  return [map[idx], map[idx + nt.length - 1] + 1];
}

// Expressões numéricas/temporais (prazos, frações, idades, penas) — usadas nos destaques "dourados".
export const NUMERIC_RE =
  /(\d+(?:[.,]\d+)?\s*(?:\/\s*\d+\s*)?(?:\([^)]{2,40}\))?\s*(?:dias?|horas?|anos?|meses|m[eê]s|%|por cento)?|\b(?:um|dois|tr[eê]s|seis|doze|vinte|trinta|quarenta)\s+(?:sexto|ter[cç]os?|a\s+\w+\s+anos|anos|dias)|\b(?:metade|dobro|triplo)\b)/gi;

export function resumo(s: string, n = 180): string {
  if (!s) return "";
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
}
