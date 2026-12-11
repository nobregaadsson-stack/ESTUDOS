// Conversão das normas do acervo "ctresb/leis" (Markdown com cabeçalho YAML) para o formato
// de texto do parser (um dispositivo por linha). Só depende de string → string: testável e sem I/O.


export const ORIGEM_ACERVO = "Acervo ctresb/leis (github.com/ctresb/leis), a partir de fontes oficiais";
export type MetaNorma = {
  titulo: string;
  tipo: string; // "Lei Ordinária" | "Lei Complementar" | "Lei Delegada" | "Decreto-Lei" | …
  numero: string;
  data: string | null; // AAAA-MM-DD
  ano: number | null;
  ementa: string | null;
  situacao: string | null;
  revogada: boolean;
  versaoTexto: string | null;
  publicacao: string | null;
  urn: string | null;
  fonte: string | null;
  baixadoEm: string | null;
};

export function lerFrontmatter(md: string): { meta: Record<string, string>; corpo: string } {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, corpo: md };
  const meta: Record<string, string> = {};
  for (const linha of m[1].split(/\r?\n/)) {
    const kv = linha.match(/^([a-z_]+):\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim().replace(/\s+#.*$/, "");
    if (/^".*"$/.test(v)) v = v.slice(1, -1).replace(/\\"/g, '"');
    meta[kv[1]] = v;
  }
  return { meta, corpo: md.slice(m[0].length) };
}

export function metaDaNorma(meta: Record<string, string>): MetaNorma {
  const data = /^\d{4}-\d{2}-\d{2}$/.test(meta.data ?? "") ? meta.data : null;
  const ano = Number(meta.ano) || (data ? Number(data.slice(0, 4)) : null) || null;
  return {
    titulo: meta.titulo ?? "", tipo: meta.tipo ?? "", numero: meta.numero ?? "", data, ano,
    ementa: meta.ementa || null, situacao: meta.situacao || null, revogada: meta.revogada === "true",
    versaoTexto: meta.versao_texto || null, publicacao: meta.publicacao || null, urn: meta.urn || null,
    fonte: meta.fonte || null, baixadoEm: meta.baixado_em || null,
  };
}

const RE_DISPOSITIVO = /^(Art\.\s*\d|Art(?:igo)?\.?\s*[úu]nico|§\s*\d|Parágrafo único|[IVXLC]+(?:-[A-Z])?\s*[-–—]\s|[a-z]\)\s|Pena\s*[-–—])/i;
const RE_ASSINATURA = /^(Brasília|Rio de Janeiro|Palácio|Capital Federal|Petrópolis)\b.{0,80}\b(1[89]\d{2}|20\d{2})\b/;

// Grafias antigas ou irregulares: "Ar. 1º", "Artigo 1º", "Art 1º", "ART. 1º" → "Art. 1º".
function normalizarArtigo(t: string): string {
  return t
    .replace(/^(Art\.?\s*)[lI](?=\d)/, "$11") // "Art. l97": letra L no lugar do 1 (erro de digitação na fonte)
    .replace(/^(?:Ar\.|Artigo|Art(?=\s+\d)|ART\.)\s*(?=\d)/, "Art. ");
}

function limparInline(s: string): string {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "") // imagens
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links → texto
    .replace(/<[^>]+>/g, " ") // HTML residual
    .replace(/\\([\\`*_{}[\]()#+\-.!|>~])/g, "$1") // escapes do Markdown
    .replace(/~~/g, "")
    .replace(/\*\*/g, "")
    .replace(/(^|[\s(“"])\*(?=\S)/g, "$1")
    .replace(/(?<=\S)\*(?=[\s).,;:”"]|$)/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Converte o corpo Markdown de uma norma no formato do parser:
 *  - cabeçalhos (##…######) → "## RÓTULO | Rubrica";
 *  - parágrafo todo em negrito que não é dispositivo → epígrafe (linha livre);
 *  - artigos, parágrafos, incisos, alíneas e "Pena -" → linhas próprias;
 *  - demais parágrafos (notas, tabelas, textos citados) → "+ " (continuação do dispositivo anterior);
 *  - preâmbulo (antes do primeiro cabeçalho ou artigo) e bloco de assinaturas são descartados.
 */
export function mdParaFormato(corpo: string): string {
  const linhas = corpo.replace(/\r\n?/g, "\n").split("\n");
  // Agrupa em parágrafos (linhas consecutivas não vazias); cabeçalhos e linhas de tabela ficam isolados.
  const pars: string[] = [];
  let buf: string[] = [];
  const flush = () => { if (buf.length) pars.push(buf.join(" ")); buf = []; };
  for (const l of linhas) {
    const t = l.trim();
    if (!t) { flush(); continue; }
    if (/^#{1,6}\s/.test(t) || t.startsWith("|")) { flush(); pars.push(t); continue; }
    const linha = t.replace(/^>\s?/, "");
    if (buf.length && RE_DISPOSITIVO.test(normalizarArtigo(limparInline(linha)))) flush();
    buf.push(linha);
  }
  flush();

  const out: string[] = [];
  let iniciou = false;
  let assinatura = false;
  let tituloPulado = false;
  const ehArtigo = (p: string | undefined) => !!p && /^(Art\.\s*\d|Art(?:igo)?\.?\s*[úu]nico)/i.test(normalizarArtigo(limparInline(p)));
  for (let i = 0; i < pars.length; i++) {
    const p = pars[i];
    if (/^#\s/.test(p) && !tituloPulado) { tituloPulado = true; continue; } // título do arquivo
    const cab = p.match(/^#{1,6}\s+(.*)$/);
    if (cab) {
      const txt = limparInline(cab[1]);
      if (!txt) continue;
      const [rot, ...rub] = txt.split(/\s+[—–-]\s+/);
      out.push(`## ${rot.replace(/\|/g, "/")}${rub.length ? " | " + rub.join(" — ").replace(/\|/g, "/") : ""}`);
      iniciou = true;
      assinatura = false;
      continue;
    }
    if (p.startsWith("|")) {
      if (!iniciou || assinatura || /^\|[\s:|-]+\|?$/.test(p)) continue; // linha separadora da tabela
      const cel = p.replace(/^\||\|$/g, "").split("|").map(limparInline).filter(Boolean);
      if (cel.length) out.push(`+ ${cel.join(" | ")}`);
      continue;
    }
    // Epígrafe: parágrafo todo em negrito, opcionalmente seguido só de uma nota entre parênteses.
    const negritoInteiro = /^\*\*[^*]+\*\*(\s*\*?\([^()]*(\([^()]*\)[^()]*)*\)\*?)?$/.test(p);
    const txt = normalizarArtigo(limparInline(p));
    if (!txt) continue;
    if (RE_DISPOSITIVO.test(txt)) {
      if (!/^Pena/i.test(txt) || iniciou) { out.push(txt); iniciou = true; assinatura = false; }
      continue;
    }
    if (!iniciou) continue; // preâmbulo: epígrafe da lei, ementa, fórmula de promulgação
    if (RE_ASSINATURA.test(txt)) { assinatura = true; continue; }
    if (assinatura) continue;
    // Epígrafe sem negrito: linha curta, sem pontuação final, imediatamente antes de um artigo.
    const epigrafeSimples = txt.length <= 90 && /^[A-ZÀ-Ú]/.test(txt) && !/[.;:,]$/.test(txt) && ehArtigo(pars[i + 1]);
    if ((negritoInteiro && txt.length <= 160) || epigrafeSimples) out.push(txt); // epígrafe do próximo dispositivo
    else out.push(`+ ${txt}`);
  }
  return out.join("\n");
}

// Texto corrido (sem cabeçalho YAML e sem o título do arquivo), para normas sem artigos identificáveis.
export function textoCorrido(corpo: string): string {
  return corpo.replace(/\r\n?/g, "\n").split(/\n\s*\n/).map((p) => limparInline(p.replace(/^#{1,6}\s+/gm, "").replace(/\n/g, " "))).filter(Boolean).slice(1).join("\n");
}

// ---- Metadados de catálogo ----

const TIPOS: Record<string, { tipo: string; sigla: string; slug: string; grupo: string }> = {
  "Lei Ordinária": { tipo: "LEI", sigla: "Lei", slug: "lei", grupo: "Leis ordinárias" },
  "Lei Complementar": { tipo: "LEI_COMPLEMENTAR", sigla: "LC", slug: "lc", grupo: "Leis complementares" },
  "Lei Delegada": { tipo: "LEI_DELEGADA", sigla: "Lei Delegada", slug: "ld", grupo: "Leis delegadas" },
  "Decreto-Lei": { tipo: "DECRETO_LEI", sigla: "DL", slug: "del", grupo: "Decretos-leis" },
};

export function infoTipo(tipo: string) {
  return TIPOS[tipo] ?? { tipo: "OUTRO", sigla: tipo, slug: "norma", grupo: "Outras normas" };
}

export function fmtNumero(numero: string): string {
  return /^\d+$/.test(numero) ? Number(numero).toLocaleString("pt-BR") : numero;
}

export function apelidoDe(m: MetaNorma): string {
  const t = infoTipo(m.tipo);
  return `${t.sigla} ${fmtNumero(m.numero)}${m.ano ? `/${m.ano}` : ""}`;
}

// Classificação aproximada por palavras da ementa — apenas para organizar o acervo;
// o administrador pode reclassificar. Não é usada para estatísticas de cobrança.
const REGRAS_DISC: [string, RegExp][] = [
  ["dpp", /processo penal|inqu[eé]rito policial|pris[aã]o (tempor|prevent)|intercepta[cç][aã]o telef|execu[cç][aã]o penal|identifica[cç][aã]o criminal/i],
  ["dp", /\bcrimes?\b|penal|\bpenas?\b|contraven[cç]|drogas|entorpecente|armas? de fogo|tortura|terroris|lavagem/i],
  ["deleit", /eleitora|elei[cç][oõ]es|partidos? pol[ií]tic|inelegibilidade/i],
  ["dtrib", /tribut|imposto|contribui[cç][aã]o social|\btaxas?\b|fiscal|icms|\bipi\b|imposto de renda/i],
  ["dpc", /processo civil|a[cç][aã]o civil p[uú]blica|juizados especiais|mandado de seguran[cç]a|arbitragem/i],
  ["damb", /ambiental|meio ambiente|florest|recursos h[ií]dricos|fauna|unidades de conserva|res[ií]duos/i],
  ["dcons", /consumidor/i],
  ["dh", /direitos humanos|crian[cç]a e do adolescente|pessoa idosa|\bidoso|pessoa com defici[eê]ncia|igualdade racial|ind[ií]gena|refugiad/i],
  ["demp", /falência|recupera[cç][aã]o judicial|sociedades? an[oô]nima|empresa|t[ií]tulos? de cr[eé]dito|propriedade industrial|registro (p[uú]blico de )?empresas|comercial|cooperativ/i],
  ["dadm", /servidor|licita[cç]|contratos? administrativ|administra[cç][aã]o p[uú]blica|improbidade|autarquia|concess[aã]o|cargos?|[oó]rg[aã]os? p[uú]blic|processo administrativo|acesso [aà] informa/i],
  ["dciv", /c[oó]digo civil|fam[ií]lia|casamento|div[oó]rcio|aliment|registros? p[uú]blicos|loca[cç][aã]o|condom[ií]nio|propriedade|sucess/i],
];

export function disciplinaPorEmenta(ementa: string | null): string {
  if (!ementa) return "leg";
  for (const [slug, re] of REGRAS_DISC) if (re.test(ementa)) return slug;
  return "leg";
}
