type Lei = { nome: string; apelido?: string | null; ementa?: string | null };

// Leis do acervo importado só têm número ("Lei nº 12.016 de 07/08/2009"); o assunto está na ementa.
const SO_NUMERO = /^(Lei|Decreto|Decreto-Lei|Lei Complementar|Medida Provisória)\s*(n[ºo°.]\s*)?[\d.]+\s*(\/|\bde\b)/i;

function resumoEmenta(e: string): string {
  let t = e.split(/[;]| e dá outras| que /i)[0].trim().replace(/^Dispõe sobre\s+(o|a|os|as)?\s*/i, "").replace(/[.,\s]+$/, "");
  if (t.length > 55) t = t.slice(0, 55).replace(/\s+\S*$/, "").replace(/(\s+(d[aeo]s?|e|para|contra|a|o|as|os|em|no|na))+$/i, "") + "…";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// "Código Penal (Decreto-Lei nº 2.848/1940)" + "CP" → "Código Penal (CP)".
// Sem sigla de verdade (ex.: "Abuso de Autoridade", "Lei 9.296/96") mostra só o nome, sem redundância.
// Se o rótulo for só o número da lei, acrescenta o assunto (ementa) quando disponível.
export function rotuloLei(d: Lei): string {
  const r = rotuloBase(d);
  return d.ementa && SO_NUMERO.test(r) ? `${r} — ${resumoEmenta(d.ementa)}` : r;
}

function rotuloBase(d: Lei): string {
  const base = d.nome.replace(/\s*\([^()]*\)\s*$/, "").trim();
  if (!d.apelido) return d.nome;
  if (base === d.nome) return d.apelido;
  if (d.nome.endsWith(`(${d.apelido})`)) return d.nome;
  const sigla = /^[A-Z]{2,}$/.test(d.apelido);
  return sigla && base.toLowerCase() !== d.apelido.toLowerCase() ? `${base} (${d.apelido})` : base;
}
