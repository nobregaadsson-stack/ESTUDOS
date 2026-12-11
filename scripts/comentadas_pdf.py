#!/usr/bin/env python3
"""
Extrai enunciado + alternativas + gabarito de PDFs de "provas comentadas" (Estratégia Carreiras Jurídicas).

Regra de direitos autorais: o TEXTO DOS COMENTÁRIOS NUNCA É GUARDADO. Os comentários servem só para ler o
gabarito (extraoficial) de cada questão; o JSON de saída contém apenas o que é da prova (enunciado/alternativas).

Uso: python -I scripts/comentadas_pdf.py <pasta-com-pdfs> <pasta-saida>
"""
import json, re, sys, os, unicodedata
import pdfplumber

ANO_META = {
  "Prova-comentada-PC-SP-1.pdf": dict(id="pcsp-del-2023", orgao="PCSP", ano=2023, cargo="Delegado de Polícia", banca="VUNESP", estilo="me"),
  "Prova-comentada-PC-RS.pdf":   dict(id="pcrs-del-2025", orgao="PCRS", ano=2025, cargo="Delegado de Polícia", banca="FUNDATEC", estilo="me"),
  "Prova-comentada-PC-MA.pdf":   dict(id="pcma-del-2026", orgao="PCMA", ano=2026, cargo="Delegado de Polícia", banca=None, estilo="me"),
  "Prova-comentada-PC-DF.pdf":   dict(id="pcdf-del-2026", orgao="PCDF", ano=2026, cargo="Delegado de Polícia", banca="CEBRASPE", estilo="ce"),
  "Material-da-aula-9.pdf":      dict(id="pcal-del-2023", orgao="PCAL", ano=2023, cargo="Delegado de Polícia", banca="CEBRASPE", estilo="ce"),
}

def norm(s): return unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower()

RUIDO = [r"^cj\.estrategia\.com.*$", r"^<<<PAG \d+>>>$", r"^\d{1,3}$", r"^\d{1,3}\s*\n?\d{1,3}$", r"^Estrat.gia Carreira.*$", r"^Prova.? Comentada.*Prof\..*$", r"^Provas Comentadas.*$",
         r"^AProPvaRs.*$", r"^PROVA COMENTADA$", r"^P C [A-Z]+$", r"^.{0,3}OL.CIA .{0,3}IVIL.*$", r"^www\..*$"]
def limpa(txt):
    out = []
    for ln in txt.split("\n"):
        l = ln.strip()
        if not l: continue
        if any(re.match(r, l) for r in RUIDO): continue
        out.append(l)
    return out

def paginas(f):
    with pdfplumber.open(f) as p:
        return "\n".join(f"<<<PAG {i+1}>>>\n" + (pg.extract_text() or "") for i, pg in enumerate(p.pages))

def blocos(txt):
    """[(numero, texto_bruto)] a partir de 'QUESTÃO NN' (com ou sem ponto)."""
    ms = list(re.finditer(r"(?mi)^\s*QUEST[ÃA]O\.?\s+(\d{1,3})\b\.?", txt))
    res, sec, ant = [], 1, 0
    for i, m in enumerate(ms):
        n = int(m.group(1))
        if n < ant and n <= 3: sec += 1          # numeração recomeçou: outra seção da prova
        elif n == ant: n = ant + 1                # numeração repetida no material (erro de digitação)
        ant = n
        fim = ms[i+1].start() if i + 1 < len(ms) else len(txt)
        res.append((sec, n, txt[m.end():fim]))
    return res

def gabarito_me(com):
    pats = [r"(?:resposta|alternativa) (?:correta|certa)(?: a ser assinalada)? (?:é|e|foi)? ?(?:a )?(?:letra )?\(?([A-E])\)?\b", r"gabarito(?: oficial| extraoficial| preliminar)?[^.\n]{0,40}letra\s+\(?([A-E])\b",
            r"[Aa] alternativa\s+\(?([A-E])\)?\s+(?:est[áa]|é)\s+(?:correta|a correta)", r"Gabarito\s*[:\-]?\s*\(?([A-E])\)"]
    com = " ".join(limpa(com))
    for p in pats:
        m = re.search(p, com)
        if m: return m.group(1).upper()
    m = re.search(r"letra\s+\(?([A-E])\b", com[:400])
    return m.group(1).upper() if m else None


def gabarito_ce(com):
    t = norm(" ".join(limpa(com))[:500])
    m = re.match(r"\s*(certo|errado)\b", t)
    if m: return "C" if m.group(1) == "certo" else "E"
    m = re.search(r"(?:assertiva|item|afirmativa|questao|proposicao|afirmacao|alternativa)\s+(?:esta|e|esta\s+sendo|foi)\s+(correta|incorreta|certa|errada|verdadeira|falsa|correto|incorreto|certo|errado|verdadeiro|falso)", t)
    if m: return "C" if m.group(1) in ("correta", "correto", "certa", "certo", "verdadeira", "verdadeiro") else "E"
    return None

def parse(f, meta):
    txt = paginas(f)
    res, falhas = [], []
    for sec, n, bruto in blocos(txt):
        if re.search(r"(?mi)^\s*Coment[áa]rios\.?\s*$", bruto):
            partes = re.split(r"(?mi)^\s*Coment[áa]rios\.?\s*$", bruto, maxsplit=1)
        else:
            partes = [bruto, ""]
        q, com = partes[0], partes[1]
        linhas = limpa(q)
        corpo = "\n".join(linhas)
        gab = gabarito_ce(com) if meta["estilo"] == "ce" else gabarito_me(com)
        item = dict(secao=sec, numero=n, gabarito=gab)
        cont = re.search(r"(?i)pass[ií]vel de (?:recurso|anula)|passivel de (?:recurso|anula)|(?:deve|poderia|pode) ser anulad|sugerimos (?:a )?(?:interposi|recurso)|cabe recurso|cabimento de recurso|(?:possui|tem) fundamento para recurso|gabarito (?:oficial )?(?:est[áa] )?(?:equivocado|incorreto|errado)|duas (?:alternativas|respostas) corretas|nenhuma (?:alternativa|resposta) (?:correta|est[áa])|gab\. preliminar", " ".join(limpa(com)))
        if cont: item["contestada"] = cont.group(0)
        if meta["estilo"] == "ce":
            a = re.sub(r"\s+", " ", corpo).strip()
            a = re.sub(r"\s*[^.?!]*\bjulgue\b[^.?!]*[.:]?\s*$", "", a, flags=re.I).strip()  # comando do bloco seguinte
            item["assertiva"] = a
            if re.search(r"(?i)pass[ií]vel de anula|gab\. preliminar|anulad|deve vir como", com): item["gabarito"] = None; item["obs"] = "gabarito contestado no material; excluída"
        else:
            # alternativas a)..e): procura em sequência, mesmo quando várias caem na mesma linha
            flat = " ".join(linhas)
            flat = re.sub(r"(\w)-\s+(?=[a-zà-ú])", r"\1-", flat)   # quebra de linha em palavra composta
            pos, ini = [], 0
            for L in "abcde":
                m = re.compile(r"(?:^|(?<=\s))%s\)\s" % L).search(flat, ini)
                if not m: break
                pos.append((L, m.start(), m.end())); ini = m.end()
            alts = {}
            if len(pos) == 5:
                for i, (L, i0, i1) in enumerate(pos):
                    alts[L] = re.sub(r"\s+", " ", flat[i1:(pos[i+1][1] if i < 4 else len(flat))]).strip()
                enun = flat[:pos[0][1]]
            else:
                enun = flat
            item["enunciado"] = re.sub(r"\s+", " ", enun).strip()
            item["alternativas"] = alts
        res.append(item)
    return res

if __name__ == "__main__":
    pasta, saida = sys.argv[1], sys.argv[2]
    os.makedirs(saida, exist_ok=True)
    for arq, meta in ANO_META.items():
        f = os.path.join(pasta, arq)
        if not os.path.exists(f): print("ausente:", arq); continue
        qs = parse(f, meta)
        json.dump(dict(meta=meta, fonte_arquivo=arq, questoes=qs), open(os.path.join(saida, meta["id"] + ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        sem = [q["numero"] for q in qs if not q["gabarito"]]
        cont = [(q["secao"], q["numero"]) for q in qs if q.get("contestada")]
        print("   contestadas:", cont)
        incomp = [q["numero"] for q in qs if meta["estilo"] == "me" and len(q["alternativas"]) != 5]
        nums = [(q["secao"], q["numero"]) for q in qs]
        print(f"{meta['id']}: {len(qs)} blocos (seções: {max(q['secao'] for q in qs)}) | sem gabarito: {sem} | alternativas != 5: {incomp[:40]} | duplicados: {len(nums)-len(set(nums))}")
