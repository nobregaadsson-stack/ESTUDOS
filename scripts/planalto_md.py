# Converte o HTML compilado do Planalto em Markdown no formato do acervo (cabeçalhos ## e parágrafos).
# Uso: python scripts/planalto_md.py pagina.htm saida.md ["Título"]  (sem título = Constituição, separando o ADCT)
# Texto riscado (redação anterior) é descartado; dispositivo riscado sem nova redação vira "(Revogado)".
import sys, re, html
from html.parser import HTMLParser

RE_ROT=re.compile(r"^(Art\.?\s*\d+(?:\.\d{3})*\s*[º°o]?(?:-[A-Z])?\.?|§\s*\d+\s*[º°o]?(?:-[A-Z])?\.?|Parágrafo único\.?|[IVXLCDM]+(?:-[A-Z])?\s*[-–—]|[a-z]\))(?=\s|$)")
def chave_rot(r): return re.sub(r"[\s.º°o\-–—)]","",r).lower()

class P(HTMLParser):
    def __init__(s):
        super().__init__(convert_charrefs=True); s.blocos=[]; s.buf=[]; s.strike=0; s.centro=False; s.skip=0; s.pilha=[]; s.todo=[]
    def handle_starttag(s, t, a):
        a=dict(a)
        if t=="strike" or t=="s" or t=="del" or "line-through" in (a.get("style") or "").replace(" ",""): s.strike+=1; s.pilha.append(t)
        elif t in ("span","font"): s.pilha.append("")
        if t in ("script","style","head"): s.skip+=1
        if t=="p":
            s.flush(); s.centro=(a.get("align") or "").lower()=="center"
        if t=="br": s.buf.append(" ")
    def handle_endtag(s, t):
        if t in ("strike","s","del"): s.strike=max(0,s.strike-1)
        elif t in ("span","font") and s.pilha:
            if s.pilha.pop(): s.strike=max(0,s.strike-1)
        if t in ("script","style","head"): s.skip=max(0,s.skip-1)
        if t=="p": s.flush()
    def handle_data(s, d):
        if s.skip: return
        s.todo.append(d)
        if not s.strike: s.buf.append(d)
    def flush(s):
        txt=re.sub(r"\s+"," ","".join(s.buf)).strip(); s.buf=[]
        tudo=re.sub(r"\s+"," ","".join(s.todo)).strip(); s.todo=[]
        m=RE_ROT.match(tudo)
        if txt and m and txt!=tudo and txt.startswith("(") and not RE_ROT.match(txt):
            txt=f"{m.group(0).strip()} {txt}"   # rótulo riscado + nota de revogação visível
        if txt: s.blocos.append((s.centro, txt))
        elif tudo:
            m=RE_ROT.match(tudo)
            if m: s.blocos.append(("riscado", m.group(0).strip()))

bruto=open(sys.argv[1],"rb").read()
try: texto=bruto.decode("utf-8")
except UnicodeDecodeError: texto=bruto.decode("cp1252", errors="replace")   # páginas do Planalto
p=P(); p.feed(texto); p.flush()
RE_EST=re.compile(r"^(TÍTULO|CAPÍTULO|SEÇÃO|SUBSEÇÃO|LIVRO|PARTE)\s+[IVXLCDM]+(-[A-Z])?\b",re.I)
out=[f"# {sys.argv[3] if len(sys.argv)>3 else 'Constituição da República Federativa do Brasil de 1988'}",""]
# Dispositivo riscado: some se a redação nova (mesmo rótulo) vem logo depois; senão fica como revogado.
b=[]
for k,(c,t) in enumerate(p.blocos):
    if c!="riscado": b.append((c,t)); continue
    prox=[x for x in p.blocos[k+1:k+6] if x[0]!="riscado"]
    m2=RE_ROT.match(prox[0][1]) if prox else None
    if prox and any((RE_ROT.match(x[1]) and chave_rot(RE_ROT.match(x[1]).group(0))==chave_rot(t)) for x in prox[:3]): continue
    b.append((False, f"{t} (Revogado)"))
i=0
adct=max([k for k,(c,t) in enumerate(b) if c and t.upper().startswith("ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS")] or [-1]) if len(sys.argv)<=3 else -1
while i<len(b):
    centro,t=b[i]
    if i==adct:
        out+=["# ATO DAS DISPOSIÇÕES CONSTITUCIONAIS TRANSITÓRIAS",""]; i+=1; continue
    m=RE_EST.match(t)
    if m and len(t)<160:
        rot=t; rub=""
        resto=t[m.end():].strip(" -–—")
        if resto: rot=t[:m.end()]; rub=resto
        elif i+1<len(b) and b[i+1][0] and not RE_EST.match(b[i+1][1]) and not re.match(r"^Art",b[i+1][1]):
            rub=b[i+1][1]; i+=1
        out+=[f"## {rot.strip()}{' — '+rub if rub else ''}",""]; i+=1; continue
    out+=[t,""]; i+=1
open(sys.argv[2],"w",encoding="utf-8").write("\n".join(out))
print(len(b),"blocos")
