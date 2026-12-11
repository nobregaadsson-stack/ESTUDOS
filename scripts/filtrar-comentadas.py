#!/usr/bin/env python3
"""Aplica filtros de segurança às questões extraídas de provas comentadas e gera <saida>/todas.json (ordem estável)."""
import json, re, sys, os, glob
DEP = re.compile(r"\b(de acordo com o texto|segundo o texto|conforme o texto|no texto|do texto|pelo texto|ao texto|texto (a seguir|acima|abaixo|[ivx]+\b|\d)|"
    r"o texto|leitura do|figura|imagem|gr[aá]fico|charge|tirinha|infogr[aá]fico|mapa|tabela (abaixo|a seguir)|quadro (abaixo|a seguir)|a seguir, extra[ií]do|trecho (abaixo|a seguir) |no fragmento|do fragmento|na tirinha|"
    r"no par[aá]grafo|no (primeiro|segundo|terceiro|quarto|quinto|sexto) par[aá]grafo|no trecho|do trecho|desse trecho|nesse trecho|"
    r"CG\d[A-Z]\d|texto base|texto motivador|situa[cç][aã]o hipot[eé]tica (acima|anterior|precedente)|(nessa|nesse|essa|esse) (situa[cç][aã]o|caso|cen[aá]rio)\b)", re.I)
INICIO_DEP = re.compile(r"^(Nessa|Nesse|Em rela[cç][aã]o a ess|Com base nessa|Com base nesse|Considerando ess|Considerando a situa[cç][aã]o (acima|descrita|precedente)|Em face dessa)", re.I)
FORCAR_EXCLUIR = {"pcal-del-2023": {(1,28),(1,81),(1,115),(1,116),(1,117)}}
ent, saida = sys.argv[1], sys.argv[2]
todas, stats = [], {}
for f in sorted(glob.glob(os.path.join(ent, "*.json"))):
    j = json.load(open(f, encoding="utf-8")); m = j["meta"]; st = {"total": 0, "sem_gabarito": 0, "contestada": 0, "dependente": 0, "alternativas": 0, "ok": 0}
    for q in j["questoes"]:
        st["total"] += 1
        key = (q["secao"], q["numero"])
        if m["id"] == "pcal-del-2023" and q["secao"] != 1: continue
        if not q["gabarito"]: st["sem_gabarito"] += 1; continue
        if q.get("contestada") or key in FORCAR_EXCLUIR.get(m["id"], set()): st["contestada"] += 1; continue
        txt = q.get("assertiva") or (q["enunciado"] + " " + " ".join(q["alternativas"].values()))
        enun = q.get("assertiva") or q["enunciado"]
        if DEP.search(enun) or INICIO_DEP.search(enun) or len(enun) < 25: st["dependente"] += 1; continue
        if "alternativas" in q and (len(q["alternativas"]) != 5 or any(not v for v in q["alternativas"].values())): st["alternativas"] += 1; continue
        todas.append(dict(prova=m["id"], secao=q["secao"], numero=q["numero"], gabarito=q["gabarito"], **{k: q[k] for k in ("assertiva", "enunciado", "alternativas") if k in q}))
        st["ok"] += 1
    stats[m["id"]] = st
json.dump(todas, open(os.path.join(saida, "todas.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for k, v in stats.items(): print(k, v)
print("TOTAL aproveitadas:", len(todas))
