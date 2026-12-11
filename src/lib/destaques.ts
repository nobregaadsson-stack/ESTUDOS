// Sistema de destaques da Legislação Decodificada.
// IMPORTANTE: todo destaque é derivado das questões cadastradas e vinculadas ao dispositivo.
// Nada é marcado sem uma questão que o fundamente; o tooltip informa quantas questões geraram o destaque.
import { findLoose, NUMERIC_RE } from "./text";
import type { Alteracao } from "./types";

export type Range = {
  ini: number; fim: number; cls: "hl-red" | "hl-blue" | "hl-gold" | "hl-green" | "hl-user"; titulo: string;
  /** questao = derivado de questões cadastradas; padrao = detecção por palavra-chave no texto; busca = resultado de busca */
  fonte?: "questao" | "padrao" | "busca";
  /** posição no texto completo do dispositivo (preservada quando o intervalo é recortado por linha) */
  abs?: [number, number];
};
export type QuestaoDestaque = { fundamentoId: string | null; fundamentoTrecho: string | null; alteracoes: Alteracao[] };

const PRIORIDADE: Record<Range["cls"], number> = { "hl-red": 4, "hl-user": 3, "hl-gold": 2, "hl-green": 2, "hl-blue": 1 };

export function calcularDestaques(disps: { id: string; texto: string }[], questoes: QuestaoDestaque[]): Map<string, Range[]> {
  const out = new Map<string, Range[]>();
  const porDisp = new Map<string, QuestaoDestaque[]>();
  questoes.forEach((q) => { if (q.fundamentoId) porDisp.set(q.fundamentoId, [...(porDisp.get(q.fundamentoId) ?? []), q]); });
  for (const d of disps) {
    const qs = porDisp.get(d.id);
    if (!qs?.length) continue;
    const contagem = new Map<string, { ini: number; fim: number; red: number; blue: number }>();
    for (const q of qs) {
      const relevante = q.alteracoes.some((a) => a.relevante);
      const pos = q.fundamentoTrecho ? findLoose(d.texto, q.fundamentoTrecho) : null;
      if (pos) {
        const k = `${pos[0]}-${pos[1]}`;
        const c = contagem.get(k) ?? { ini: pos[0], fim: pos[1], red: 0, blue: 0 };
        if (relevante) c.red++; else c.blue++;
        contagem.set(k, c);
      }
      for (const a of q.alteracoes) {
        if (!a.relevante || !a.original || a.original.includes("...")) continue;
        const p = findLoose(d.texto, a.original);
        if (!p) continue;
        const k = `${p[0]}-${p[1]}`;
        const c = contagem.get(k) ?? { ini: p[0], fim: p[1], red: 0, blue: 0 };
        c.red++;
        contagem.set(k, c);
      }
    }
    const ranges: Range[] = [];
    for (const c of contagem.values()) {
      if (c.red) ranges.push({ ini: c.ini, fim: c.fim, cls: "hl-red", fonte: "questao", titulo: `Pegadinha recorrente: ${c.red} questão(ões) alteraram este trecho` });
      else ranges.push({ ini: c.ini, fim: c.fim, cls: "hl-blue", fonte: "questao", titulo: `Expressão cobrada em ${c.blue} questão(ões)` });
    }
    // números, prazos e frações — só dentro de dispositivos efetivamente cobrados
    const emNota = foraDeNota(d.texto);
    for (const m of d.texto.matchAll(NUMERIC_RE)) {
      const txt = m[0].trim();
      if (!txt || /^\d+$/.test(txt) && txt.length < 2) continue;
      const ini = m.index! + m[0].indexOf(txt);
      if (emNota(ini)) continue;
      ranges.push({ ini, fim: ini + txt.length, cls: "hl-gold", fonte: "questao", titulo: `Número/prazo em dispositivo cobrado em ${qs.length} questão(ões)` });
    }
    out.set(d.id, ranges);
  }
  return out;
}

export type Segmento = { texto: string; cls?: Range["cls"]; titulo?: string; fonte?: Range["fonte"]; abs?: [number, number]; ref?: Range };

export function segmentar(texto: string, ranges: Range[] = []): Segmento[] {
  if (!ranges.length) return [{ texto }];
  const cls: (Range | null)[] = new Array(texto.length).fill(null);
  for (const r of ranges) for (let i = Math.max(0, r.ini); i < Math.min(texto.length, r.fim); i++) {
    if (!cls[i] || PRIORIDADE[r.cls] > PRIORIDADE[cls[i]!.cls]) cls[i] = r;
  }
  const segs: Segmento[] = [];
  let cur: Segmento | null = null;
  for (let i = 0; i < texto.length; i++) {
    const r = cls[i];
    if (!cur || cur.ref !== (r ?? undefined)) { cur = { texto: "", cls: r?.cls, titulo: r?.titulo, fonte: r?.fonte, abs: r?.abs, ref: r ?? undefined }; segs.push(cur); }
    cur.texto += texto[i];
  }
  return segs;
}

/** Retorna um teste "esta posição está dentro de uma nota editorial (Redação dada pela Lei…)?". */
export function foraDeNota(texto: string): (i: number) => boolean {
  const notas: [number, number][] = [...texto.matchAll(NOTA_RE)].map((m) => [m.index!, m.index! + m[0].length]);
  return (i) => notas.some(([a, b]) => i >= a && i < b);
}

// ── Destaques por palavra-chave (padrões do próprio texto da lei) ─────────────────────────────
// Não dependem de estatística: sinalizam termos que, por natureza, costumam ser trocados ou inseridos
// em assertivas incorretas. São rotulados como "detecção automática" e podem ser ocultados na leitura.
const L = "(?<![\\p{L}\\p{N}])", R = "(?![\\p{L}\\p{N}])";
const rx = (alts: string) => new RegExp(`${L}(?:${alts})${R}`, "giu");
const PADROES: { cls: Range["cls"]; re: RegExp; titulo: string }[] = [
  { cls: "hl-red", re: rx("salvo|exceto|ressalvad[oa]s?|ressalvando|a n[ãa]o ser|sem preju[ií]zo|n[ãa]o se aplica|n[ãa]o se aplicam|n[ãa]o constitui(?: crime)?|n[ãa]o constituem|n[ãa]o se pune|n[ãa]o h[áa] crime|[ée] isento de pena|isento de pena|n[ãa]o [ée] punív(?:el|eis)"), titulo: "Padrão do texto — exceção: as bancas costumam omitir ou estender a exceção" },
  { cls: "hl-blue", re: rx("sempre|nunca|jamais|somente|apenas|exclusivamente|obrigatoriamente|independentemente|necessariamente|em qualquer hip[óo]tese|em nenhuma hip[óo]tese|em nenhum caso"), titulo: "Padrão do texto — termo absoluto/restritivo: costuma ser trocado ou inserido em assertivas incorretas" },
  { cls: "hl-green", re: rx("desde que|mediante|em caso de|no caso de|havendo|fundadas raz[õo]es|autoriza[çc][ãa]o judicial|requerimento|representa[çc][ãa]o|quando necess[áa]ri[oa]|se o fato|se resulta|com o fim de|com a finalidade de|a crit[ée]rio"), titulo: "Padrão do texto — requisito ou condição legal" },
];
const NOTA_RE = /\((?:Reda[çc][ãa]o|Inclu[ií]d|Acrescid|Vide|Revogad|Vig[êe]ncia|Renumerad|Express[ãa]o|Produ[çc][ãa]o|Inciso|Al[ií]nea|Par[áa]grafo|Artigo|Item|Declarad|Vetad|Mantid|Regulament|Suspens|Convertid|Transformad|Retificad|Revigorad|Promulga|Pena com|Caput|Reda)[^()]*(?:\([^()]*\)[^()]*)*\)/giu;
const ANTES_NUM_RE = /(?:art|arts|artigo|artigos|lei|decreto|n[ºo°]|§|inciso|incisos|al[ií]nea)\.?\s*$/iu;

export function destaquesPadrao(texto: string): Range[] {
  const emNota = foraDeNota(texto);
  const out: Range[] = [];
  for (const p of PADROES) for (const m of texto.matchAll(p.re)) {
    if (emNota(m.index!)) continue;
    out.push({ ini: m.index!, fim: m.index! + m[0].length, cls: p.cls, fonte: "padrao", titulo: p.titulo });
  }
  for (const m of texto.matchAll(NUMERIC_RE)) {
    const txt = m[0].trim();
    if (!txt) continue;
    const ini = m.index! + m[0].indexOf(txt);
    if (emNota(ini)) continue;
    const temUnidade = /[a-zA-Zçã%(]/.test(txt) || txt.includes("/");
    if (!temUnidade && (/^\d+$/.test(txt) && txt.length < 2 || ANTES_NUM_RE.test(texto.slice(Math.max(0, ini - 12), ini)))) continue;
    if (!temUnidade && ANTES_NUM_RE.test(texto.slice(Math.max(0, ini - 12), ini))) continue;
    out.push({ ini, fim: ini + txt.length, cls: "hl-gold", fonte: "padrao", titulo: "Padrão do texto — prazo, quantidade ou fração (pena, idade, percentual)" });
  }
  return out;
}
