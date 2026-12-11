"""Converte o PDF oficial "Jurisprudência em Teses" (STJ) em JSON para importação.
Uso: python -I scripts/jt_stj.py <texto extraído.txt> <saida.json> [ramos...]
O texto vem de pdfplumber, com marcador '=====P<n>=====' por página."""
import re, sys, json, unicodedata

# ramo do documento -> slug da disciplina da plataforma (None = classificar pelo título, só penal/processual penal)
DISC = {"DIREITO PENAL": "dp", "DIREITO PROCESSUAL PENAL": "dpp", "DIREITO PENAL E PROCESSUAL PENAL": None, "DIREITO ADMINISTRATIVO": "dadm", "DIREITO CIVIL": "dciv",
        "DIREITO PROCESSUAL CIVIL": "dpc", "DIREITO TRIBUTÁRIO": "dtrib", "DIREITO DO CONSUMIDOR": "dcons", "DIREITO EMPRESARIAL": "demp", "DIREITO AMBIENTAL": "damb",
        "DIREITO DA CRIANÇA E DO ADOLESCENTE": "leg", "DIREITO PREVIDENCIÁRIO": "leg", "DIREITO REGISTRAL": "dciv"}
ramos_ok = set(sys.argv[3:]) or set(DISC)
txt = open(sys.argv[1], encoding="utf-8").read()
out = sys.argv[2]

def norm(s): return unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()

HDR = re.compile(r"^(DIREITO [A-ZÀ-Ú ]+?) EDI[ÇC][ÃA]O N\. (\d+): (.+)$")
HDR1 = re.compile(r"^EDI[ÇC][ÃA]O N\. (\d+): (.+)$")
RUIDO = [r"^scon\.stj\.jus\.br", r"^Jurisprud[êe]ncia$", r"^em Teses$", r"^Edi[çc][ãa]o n\. \d+ Bras[ií]lia", r"^As teses apresentadas", r"^atualizada at[ée]", r"^Este peri[óo]dico", r"^=====P\d+=====$", r"^SUM[ÁA]RIO$"]
MESES = {m: i + 1 for i, m in enumerate("janeiro fevereiro março abril maio junho julho agosto setembro outubro novembro dezembro".split())}

eds = {}  # n -> dict(ramo, titulo, linhas, data)
atual = None
for pg in re.split(r"\n=====P\d+=====\n", txt):
    linhas = pg.split("\n")
    if not linhas: continue
    i = 0
    m = None
    # cabeçalho no topo da página (pode estar após o texto "Jurisprudência em Teses" na 1ª página da edição)
    for j, l in enumerate(linhas[:12]):
        m = HDR.match(l.strip()) or None
        m1 = HDR1.match(l.strip()) if not m else None
        if m or m1: i = j; break
    else:
        m1 = None
    if not (m or m1):
        if atual: eds[atual]["linhas"] += linhas
        continue
    if m: ramo, n, tit = m.group(1), int(m.group(2)), m.group(3).strip()
    else: ramo, n, tit = None, int(m1.group(1)), m1.group(2).strip()
    # título quebrado em duas linhas (continuação toda em maiúsculas)
    k = i + 1
    while k < len(linhas) and linhas[k].strip() and not re.search(r"[a-zà-ú]", linhas[k]) and not re.match(r"^\d+\. ", linhas[k]) and len(tit) < 160:
        tit += " " + linhas[k].strip(); k += 1
    atual = n
    e = eds.setdefault(n, dict(ramo=ramo, titulo=tit, linhas=[], data=None))
    if ramo and not e["ramo"]: e["ramo"] = ramo
    mdt = re.search(r"Edi[çc][ãa]o n\. %d Bras[ií]lia,? (\d+) de (\w+) de (\d{4})" % n, pg)
    if mdt and mdt.group(2).lower() in MESES: e["data"] = f"{mdt.group(3)}-{MESES[mdt.group(2).lower()]:02d}-{int(mdt.group(1)):02d}"
    e["linhas"] += linhas[:i] + linhas[k:]

def limpa(linhas):
    r = []
    for l in linhas:
        s = l.strip()
        if not s or any(re.match(p, s, re.I) for p in RUIDO): continue
        if HDR.match(s): continue
        r.append(s)
    return r

CLASS_DPP = re.compile(r"processo|processual|pris[ãa]o|prova|recurso|habeas|j[úu]ri|execu[çc][ãa]o penal|inqu[ée]rito|a[çc][ãa]o penal|compet[êe]ncia|cautelar|medidas|audi[êe]ncia|colabora|interceptac|nulidade|sentenc|dosimetria|pena|regime|liberdade|flagrante|j[úu]ri|execu[çc][ãa]o", re.I)
PEQ = {"de", "da", "do", "das", "dos", "e", "a", "o", "em", "na", "no", "nas", "nos", "para", "contra", "ao", "à", "com", "por", "ou"}
def bonito(t):
    ws = t.lower().split(" "); r = []
    for i, w in enumerate(ws):
        if re.fullmatch(r"[ivx]+", w) and i > 0: r.append(w.upper())
        elif w in PEQ and i > 0: r.append(w)
        elif w.startswith(("n.", "lei", "art")): r.append(w if w == "n." else w.capitalize())
        else: r.append(w[:1].upper() + w[1:])
    return " ".join(r)

saida = []; resumo = {}
for n, e in sorted(eds.items()):
    ramo = e["ramo"]
    if ramo not in ramos_ok or re.match(r"compilado", e["titulo"], re.I): continue
    L = limpa(e["linhas"])
    corpo = "\n".join(L)
    # separa teses: "N. texto" sequencial
    pos = []; esp = 1
    for mm in re.finditer(r"(?m)^(\d+)\. ", corpo):
        if int(mm.group(1)) == esp: pos.append(mm.start()); esp += 1
    for idx, ini in enumerate(pos):
        fim = pos[idx + 1] if idx + 1 < len(pos) else len(corpo)
        bloco = corpo[ini:fim].strip()
        mj = re.search(r"\n(Julgados?|Precedentes?):", bloco)
        tese_txt = bloco[: mj.start()] if mj else bloco
        jul = bloco[mj.start():].strip() if mj else ""
        tese_txt = re.sub(r"^\d+\. ", "", tese_txt)
        tese = re.sub(r"\s+", " ", tese_txt).strip()
        if len(tese) < 25: continue
        jul = re.sub(r"\s+", " ", jul).strip()
        resumo[ramo] = resumo.get(ramo, 0) + 1
        disc = DISC[ramo] or ("dpp" if CLASS_DPP.search(e["titulo"]) and not re.search(r"crimes?|delito|tr[áa]fico|furto|roubo|homic", e["titulo"], re.I) else "dp")
        sit, nota = "VIGENTE", None
        ms = re.search(r"\((?:\*\s*)?Tese (superada|revisada)[^)]*\)?|Tese (superada|revisada)[^.]*\.", tese, re.I)
        if ms:
            sit = "SUPERADA" if "superada" in ms.group(0).lower() else "VIGENTE"
            nota = ("Indicado no próprio documento do STJ: " if sit == "SUPERADA" else "Tese revisada, conforme o documento do STJ: ") + ms.group(0).strip(" ()")
        tema = re.search(r"TEMA (\d+)", tese, re.I)
        rep = bool(re.search(r"repetitiv|543-C|1\.036|art\. 1\.03[67]", tese, re.I)) or bool(tema and re.search(r"repetitiv|543-C", tese, re.I))
        j1 = re.search(r"(?:Julgados?|Precedentes?):\s*([A-Za-zçÇãÃõÕ\. ]+? \d+(?:\.\d+)?(?:/[A-Z]{2})?),?\s*Rel\.\s*(?:Min(?:istr[oa])?\.?)?\s*([^,;]+)", jul)
        saida.append(dict(
            tipo="JULGADO", tribunal="STJ", numero=f"JT {n}.{idx+1}", titulo=f"{bonito(e['titulo'])} — tese {idx+1}",
            ramo=ramo, disciplina=disc, edicao=n, tese_n=idx + 1, assunto=bonito(e["titulo"]),
            entendimento=tese, fundamentacao=jul or None, processo=(j1.group(1).strip() if j1 else None), relator=(j1.group(2).strip() if j1 else None),
            dataPublicacao=e["data"], repetitivo=rep, temaNumero=(tema.group(1) if tema else None), situacao=sit, situacaoNota=nota))
json.dump(saida, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(saida), resumo, "editions:", sum(1 for e in eds.values() if e["ramo"] in ramos_ok))
