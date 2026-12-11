#!/usr/bin/env python3
"""
Converte PDFs de provas CEBRASPE/CESPE em JSON/CSV importável pelo admin do Lex Estudo.

Uso:
  python scripts/cebraspe_pdf.py prova.pdf gabarito.pdf \
      --banca CEBRASPE --ano 2026 --orgao PCDF \
      --cargo "Delegado de Policia" --disciplina dp \
      --fonte "https://www.cebraspe.org.br/concursos/pc_df_26_delegado" \
      --saida questoes.json

  Ou com gabarito inline (sem PDF separado):
      --gabarito-inline "1:C,2:E,3:C,4:A,5:B"

Dependencias:
  pip install pdfplumber

Formato de saida:
  JSON compativel com Admin > Questoes > Importar em lote (formato JSON)
  CSV somente para provas Certo/Errado (CE)

Notas:
  - Itens anulados (marcados com X no gabarito) sao exportados com comentario "ANULADO".
  - O campo 'disciplina' e inferido do cabecalho do bloco (GRUPO / TIPO), quando encontrado.
  - Revise SEMPRE antes de importar como PUBLICADA.
"""

import argparse
import csv
import json
import re
import sys
from pathlib import Path
from typing import NamedTuple

try:
    import pdfplumber
except ImportError:
    sys.exit("Erro: pdfplumber nao encontrado.\nInstale com:  pip install pdfplumber")

# Mapeamento de palavras-chave de disciplina para slugs do sistema
_DISC_MAP: list[tuple[re.Pattern, str]] = [
    (re.compile(r"penal|crimina", re.I), "dp"),
    (re.compile(r"processual\s*penal|processo\s*penal|cpp", re.I), "dpp"),
    (re.compile(r"constitucional|dcf\b", re.I), "dc"),
    (re.compile(r"administrativo", re.I), "dadm"),
    (re.compile(r"processual\s*civil|processo\s*civil|dpc", re.I), "dpc"),
    (re.compile(r"\bcivil\b", re.I), "dciv"),
    (re.compile(r"tribut", re.I), "dtrib"),
    (re.compile(r"eleitoral", re.I), "deleit"),
    (re.compile(r"empresarial|comercial", re.I), "demp"),
    (re.compile(r"direitos?\s*humanos|dh\b", re.I), "dh"),
    (re.compile(r"ambiental", re.I), "damb"),
    (re.compile(r"consumidor", re.I), "dcons"),
    (re.compile(r"legisla|estatuto|lei\s+(n[°o]|federal)|digital|agrario", re.I), "leg"),
]

def _slug_disciplina(texto: str) -> str:
    for pat, slug in _DISC_MAP:
        if pat.search(texto):
            return slug
    return ""


# ---------------------------------------------------------------------------
# Extracao de texto de PDFs multi-coluna
# ---------------------------------------------------------------------------

def _extrair_texto_pagina(page) -> str:
    words = page.extract_words(x_tolerance=3, y_tolerance=3)
    if not words:
        return ""
    largura = page.width
    esquerda = [w for w in words if w["x1"] < largura * 0.52]
    direita  = [w for w in words if w["x0"] > largura * 0.48]
    dois_col = len(esquerda) > 10 and len(direita) > 10
    if dois_col:
        col_e = page.crop((0, 0, largura * 0.50, page.height))
        col_d = page.crop((largura * 0.50, 0, largura, page.height))
        return (col_e.extract_text(x_tolerance=3, y_tolerance=3) or "") + "\n" + (col_d.extract_text(x_tolerance=3, y_tolerance=3) or "")
    return page.extract_text(x_tolerance=3, y_tolerance=3) or ""


def extrair_texto_pdf(caminho: str) -> str:
    linhas = []
    with pdfplumber.open(caminho) as pdf:
        for page in pdf.pages:
            linhas.append(_extrair_texto_pagina(page))
    return "\n".join(linhas)


# ---------------------------------------------------------------------------
# Parser do gabarito (formato tabular CEBRASPE)
# ---------------------------------------------------------------------------
# Formato:
#   Item/Questao   1  2  3 ... 10  11 ...
#   Gabarito       E  C  E ... X   C  ...

def parsear_gabarito_pdf(caminho: str) -> dict[int, str]:
    # Gabarito CEBRASPE usa tabela de largura inteira (nao 2 colunas).
    # Usar extract_text simples evita que a divisao de colunas quebre a tabela.
    linhas = []
    with pdfplumber.open(caminho) as pdf:
        for page in pdf.pages:
            linhas.append(page.extract_text(x_tolerance=3, y_tolerance=3) or "")
    return _parsear_gabarito_texto("\n".join(linhas))


def _parsear_gabarito_texto(texto: str) -> dict[int, str]:
    gabarito: dict[int, str] = {}
    linhas = texto.split("\n")

    # Padrao tabular: linha "Item/Questao N N N..." seguida de linha "Gabarito X X X..."
    re_cabec = re.compile(r"^(?:item|quest[aã]o)\s+([\d\s]+)$", re.IGNORECASE)
    re_resp  = re.compile(r"^gabarito\s+([A-EXa-ex\s]+)$", re.IGNORECASE)

    numeros_pendentes: list[int] = []
    for linha in linhas:
        linha = linha.strip()
        m_cab = re_cabec.match(linha)
        if m_cab:
            numeros_pendentes = [int(n) for n in re.findall(r"\d+", m_cab.group(1))]
            continue
        m_resp = re_resp.match(linha)
        if m_resp and numeros_pendentes:
            respostas = m_resp.group(1).split()
            for num, resp in zip(numeros_pendentes, respostas):
                gabarito[num] = resp.upper()  # 'X' = anulado
            numeros_pendentes = []
            continue
        # Resetar se linha nao e resposta nem cabecalho
        if numeros_pendentes and linha and not re.match(r"^[\d\s]+$", linha):
            numeros_pendentes = []

    # Fallback: padrao em linha unica "1 C", "1 - C", "01. E"
    if not gabarito:
        for m in re.finditer(r"\b(\d{1,3})\s*[-.)]\s*([A-EXa-ex])\b", texto):
            gabarito[int(m.group(1))] = m.group(2).upper()

    return gabarito


def parsear_gabarito_inline(inline: str) -> dict[int, str]:
    gabarito: dict[int, str] = {}
    for m in re.finditer(r"(\d{1,3})\s*[:.\-]\s*([A-EXa-ex])", inline, re.IGNORECASE):
        gabarito[int(m.group(1))] = m.group(2).upper()
    return gabarito


# ---------------------------------------------------------------------------
# Deteccao do tipo de prova (CE ou ME)
# ---------------------------------------------------------------------------

def detectar_tipo(texto: str) -> str:
    """Retorna 'CE' ou 'ME' baseado no texto da prova."""
    if re.search(r"julgue\s+o\s+item|julgue\s+os\s+itens|certo\s+ou\s+errado", texto[:2000], re.I):
        return "CE"
    if re.search(r"marque.{0,30}unica\s+op[cç][aã]o|letra\s+correta", texto[:2000], re.I):
        return "ME"
    # Verificar se alternativas A/B/C/D/E aparecem com frequencia
    alts = re.findall(r"^\s*[A-E]\s+", texto, re.MULTILINE)
    if len(alts) > 20:
        return "ME"
    return "CE"


# ---------------------------------------------------------------------------
# Parser de itens CE (Certo / Errado)
# ---------------------------------------------------------------------------

_RE_INSTRUCAO = re.compile(
    r"^(julgue|com\s+base|a\s+respeito|acerca|em\s+rela[cç][aã]o|considerando|tendo\s+em\s+vista"
    r"|no\s+que\s+(se\s+refere|diz\s+respeito)|quanto\s+[aà]|no\s+tocante|referente|relativo|sobre)",
    re.IGNORECASE,
)

# Numeros de item na prova CE — linha comecando com 1-3 digitos
_RE_NUM_CE = re.compile(r"^\s*[•·]?\s*(\d{1,3})\s+(.+)$")

# Cabecalhos de grupo/disciplina: "GRUPO I — DIREITO PENAL" ou "CONHECIMENTOS GERAIS"
_RE_GRUPO = re.compile(
    r"^(?:GRUPO\s+[IVX\d]+|CONHECIMENTOS?\s+(?:GERAIS|ESPEC[IÍ]FICOS?)|[A-Z\s]{5,}(?:E\s+)?[A-Z\s]{5,})\s*[-—]?\s*(.*)$"
)


def _normalizar_ce(texto: str) -> str:
    texto = re.sub(r"\n+", "\n", texto.strip())
    linhas = texto.split("\n")
    resultado: list[str] = []
    for l in linhas:
        if resultado and not _RE_NUM_CE.match(l) and not l.strip().startswith(("•", "·")):
            resultado[-1] = resultado[-1].rstrip() + " " + l.strip()
        else:
            resultado.append(l)
    return "\n".join(l.strip() for l in resultado if l.strip())


def parsear_prova_ce(texto: str) -> list[tuple[int, str, str, str]]:
    """Retorna lista de (numero, disciplina_detectada, enunciado_comum, assertiva)."""
    texto = _normalizar_ce(texto)
    linhas = texto.split("\n")

    itens: list[tuple[int, str, str, str]] = []
    enunciado_atual = ""
    disc_atual = ""
    buffer_item: list[str] = []
    numero_atual: int | None = None

    def _fechar():
        nonlocal numero_atual, buffer_item
        if numero_atual is not None and buffer_item:
            itens.append((numero_atual, disc_atual, enunciado_atual, " ".join(buffer_item).strip()))
        numero_atual = None
        buffer_item = []

    for linha in linhas:
        m_grp = _RE_GRUPO.match(linha)
        m_num = _RE_NUM_CE.match(linha)
        if m_grp and not m_num:
            # Linha de cabecalho de grupo
            _fechar()
            disc_tentativa = _slug_disciplina(linha)
            if disc_tentativa:
                disc_atual = disc_tentativa
            enunciado_atual = ""
            continue
        if m_num:
            _fechar()
            numero_atual = int(m_num.group(1))
            buffer_item = [m_num.group(2)]
        elif numero_atual is not None:
            buffer_item.append(linha)
        elif _RE_INSTRUCAO.match(linha):
            _fechar()
            enunciado_atual = linha
        elif enunciado_atual and not m_grp:
            enunciado_atual += " " + linha

    _fechar()
    return itens


# ---------------------------------------------------------------------------
# Parser de itens ME (Multipla Escolha)
# ---------------------------------------------------------------------------

_RE_NUM_ME = re.compile(r"^\s*(?:[Qq]uest[aã]o\s+)?(\d{1,3})\s*(?:<[^>]+>)?\s*(.*)$")
_RE_ALT    = re.compile(r"^\s*([A-E])\s+(.+)$")


def parsear_prova_me(texto: str) -> list[tuple[int, str, str, list[tuple[str, str]]]]:
    """
    Retorna lista de (numero, disciplina_detectada, enunciado, [(letra, texto_alternativa)]).
    """
    linhas = [l.rstrip() for l in texto.split("\n")]
    itens: list[tuple[int, str, str, list[tuple[str, str]]]] = []
    disc_atual = ""
    num_atual: int | None = None
    texto_q: list[str] = []
    alts: list[tuple[str, str]] = []
    alt_ativa: str | None = None
    alt_buf: list[str] = []

    def _fechar_alt():
        nonlocal alt_ativa, alt_buf
        if alt_ativa and alt_buf:
            alts.append((alt_ativa, " ".join(alt_buf).strip()))
        alt_ativa = None
        alt_buf = []

    def _fechar_item():
        nonlocal num_atual, texto_q, alts
        _fechar_alt()
        if num_atual is not None:
            itens.append((num_atual, disc_atual, " ".join(texto_q).strip(), list(alts)))
        num_atual = None
        texto_q = []
        alts = []

    for linha in linhas:
        m_grp = _RE_GRUPO.match(linha)
        m_num = _RE_NUM_ME.match(linha)
        m_alt = _RE_ALT.match(linha)

        if m_grp and not m_alt:
            d = _slug_disciplina(linha)
            if d:
                disc_atual = d
            continue

        if m_alt and num_atual is not None:
            # Alternativa A/B/C/D/E
            _fechar_alt()
            alt_ativa = m_alt.group(1)
            alt_buf = [m_alt.group(2)] if m_alt.group(2) else []
            continue

        if alt_ativa and num_atual is not None:
            # Verificar se nova questao comeca
            if m_num and m_num.group(1) and int(m_num.group(1)) == (num_atual or 0) + 1:
                _fechar_item()
                num_atual = int(m_num.group(1))
                texto_q = [m_num.group(2)] if m_num.group(2) else []
            else:
                alt_buf.append(linha.strip())
            continue

        if m_num and m_num.group(1):
            num = int(m_num.group(1))
            # Heuristica: numero sequencial a partir de 1 ou continuacao
            if num_atual is None or abs(num - num_atual) <= 2:
                _fechar_item()
                num_atual = num
                txt = m_num.group(2).strip()
                texto_q = [txt] if txt else []
                continue

        if num_atual is not None and not m_alt:
            texto_q.append(linha.strip())

    _fechar_item()
    return itens


# ---------------------------------------------------------------------------
# Geracao dos dados de saida
# ---------------------------------------------------------------------------

def _montar_ce(itens_ce, gabarito, *, banca, ano, orgao, cargo, disciplina_padrao, fonte):
    saida = []
    for num, disc_det, enunciado, assertiva in itens_ce:
        gab = gabarito.get(num, "")
        disc = disc_det or disciplina_padrao
        # Provas comentadas trazem "JUSTIFICATIVA - Certo/Errado. ..." colada ao item.
        comentario = ""
        m = re.match(r"^(.*?)\s*JUSTIFICATIVA\s*[-:]\s*(.*)$", assertiva, re.S | re.I)
        if m:
            assertiva = m.group(1).strip()
            just = re.sub(r"\s*</?FimJust>\s*", " ", m.group(2)).strip()
            v = re.match(r"(Certo|Errado)\b", just, re.I)
            # Justificativa que contradiz o gabarito definitivo (item alterado em recurso) nao e importada.
            if not (v and gab in ("C", "E") and v.group(1)[0].upper() != gab):
                comentario = "Justificativa do Cebraspe: " + just
        anulado = gab == "X"
        saida.append({
            "tipo": "CE",
            "origem": "CONCURSO",
            "disciplina": disc,
            "enunciado": enunciado or "",
            "assertiva": assertiva,
            "gabarito": "" if anulado else gab,
            "banca": banca,
            "ano": ano,
            "cargo": cargo,
            "fonte": fonte,
            "comentario": comentario,
            "temas": [],
            "_num": num,
            "_anulado": anulado,
        })
    return saida


def _montar_me(itens_me, gabarito, *, banca, ano, orgao, cargo, disciplina_padrao, fonte):
    saida = []
    for num, disc_det, enunciado, alts in itens_me:
        gab = gabarito.get(num, "")
        disc = disc_det or disciplina_padrao
        anulado = gab == "X"
        # Deduplicar alternativas por letra — manter a ultima ocorrencia (a real),
        # pois o parser pode capturar o fim do enunciado como uma alternativa falsa.
        seen: dict[str, str] = {}
        for l, t in alts:
            seen[l] = t
        alt_obj = [
            {"letra": l, "texto": t, "correta": (l == gab and not anulado)}
            for l, t in seen.items()
        ]
        saida.append({
            "tipo": "ME",
            "origem": "CONCURSO",
            "disciplina": disc,
            "enunciado": enunciado or "",
            "alternativas": alt_obj,
            "banca": banca,
            "ano": ano,
            "fonte": fonte,
            "cargo": cargo,
            "temas": [],
            "_num": num,
            "_anulado": anulado,
        })
    return saida


def gerar_saida(itens, tipo_prova, gabarito, saida_path, *, banca, ano, orgao, cargo, disciplina_padrao, fonte):
    sem_gab = 0
    if tipo_prova == "CE":
        dados = _montar_ce(itens, gabarito, banca=banca, ano=ano, orgao=orgao, cargo=cargo, disciplina_padrao=disciplina_padrao, fonte=fonte)
    else:
        dados = _montar_me(itens, gabarito, banca=banca, ano=ano, orgao=orgao, cargo=cargo, disciplina_padrao=disciplina_padrao, fonte=fonte)

    for d in dados:
        if not d.get("gabarito") and not d["_anulado"] and not any(a.get("correta") for a in d.get("alternativas", [])):
            sem_gab += 1

    # Remove campos internos
    exportar = [{k: v for k, v in d.items() if not k.startswith("_")} for d in dados]

    # Decide formato de saida
    path = Path(saida_path)
    if path.suffix.lower() == ".csv" and tipo_prova == "CE":
        # CSV somente CE
        CABECALHO = ["assertiva","gabarito","origem","disciplina","lei","dispositivo","trecho","banca","ano","fonte","comentario","dificuldade","temas"]
        with open(path, "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=CABECALHO, delimiter=";", extrasaction="ignore")
            w.writeheader()
            for d in exportar:
                d["temas"] = "|".join(d.get("temas") or [])
                d["lei"] = d.get("lei", "")
                d["dispositivo"] = d.get("dispositivo", "")
                d["trecho"] = d.get("trecho", "")
                w.writerow(d)
    else:
        # JSON (CE ou ME)
        if path.suffix.lower() == ".csv":
            path = path.with_suffix(".json")
            print(f"  Prova ME: exportando como JSON -> {path}")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(exportar, f, ensure_ascii=False, indent=2)

    return len(exportar), sem_gab, str(path)


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser(description="Converte PDF de prova CEBRASPE em JSON/CSV para o Lex Estudo.")
    ap.add_argument("prova",         help="PDF da prova")
    ap.add_argument("gabarito_pdf",  nargs="?", help="PDF do gabarito definitivo (opcional)")
    ap.add_argument("--gabarito-inline", metavar="'1:C,2:E,...'", help="Gabarito inline 'num:resp' por virgula")
    ap.add_argument("--banca",       default="CEBRASPE")
    ap.add_argument("--ano",         type=int, required=True)
    ap.add_argument("--orgao",       default="")
    ap.add_argument("--cargo",       default="")
    ap.add_argument("--disciplina",  default="dp", help="Slug padrao quando nao detectado automaticamente")
    ap.add_argument("--fonte",       required=True)
    ap.add_argument("--inicio",      type=int, default=1, help="Numero do primeiro item no PDF")
    ap.add_argument("--saida",       default="questoes.json")
    args = ap.parse_args()

    if not args.gabarito_pdf and not args.gabarito_inline:
        ap.error("Informe o PDF do gabarito ou use --gabarito-inline")
    if not Path(args.prova).exists():
        sys.exit(f"Erro: arquivo de prova nao encontrado: {args.prova}")
    if args.gabarito_pdf and not Path(args.gabarito_pdf).exists():
        sys.exit(f"Erro: arquivo de gabarito nao encontrado: {args.gabarito_pdf}")

    print(f"Extraindo texto de {args.prova} ...")
    texto_prova = extrair_texto_pdf(args.prova)

    tipo = detectar_tipo(texto_prova)
    print(f"  Tipo detectado: {tipo}")

    print("Parseando itens ...")
    if tipo == "CE":
        itens = parsear_prova_ce(texto_prova)
    else:
        itens = parsear_prova_me(texto_prova)
    print(f"  {len(itens)} item(ns) encontrado(s).")

    if args.gabarito_pdf:
        print(f"Lendo gabarito de {args.gabarito_pdf} ...")
        gabarito = parsear_gabarito_pdf(args.gabarito_pdf)
    else:
        gabarito = parsear_gabarito_inline(args.gabarito_inline)
    anulados = sum(1 for v in gabarito.values() if v == "X")
    print(f"  {len(gabarito)} resposta(s) no gabarito ({anulados} anulado(s)).")

    print(f"Gerando {args.saida} ...")
    total, sem_gab, path_final = gerar_saida(
        itens, tipo, gabarito, args.saida,
        banca=args.banca, ano=args.ano, orgao=args.orgao, cargo=args.cargo,
        disciplina_padrao=args.disciplina, fonte=args.fonte,
    )

    print(f"\nConcluido: {total} questao(oes) exportada(s) em {path_final}")
    if sem_gab:
        print(f"  AVISO: {sem_gab} item(ns) sem gabarito correspondente.")
    print("\nProximos passos:")
    print(f"  1. Revise o arquivo de saida e verifique disciplinas, assertivas e gabaritos.")
    print(f"  2. Preencha 'lei', 'dispositivo' e 'temas' para vincular a legislacao.")
    print(f"  3. Admin > Questoes > Importar em lote > formato JSON > cole o conteudo.")
    print(f"     Importe como 'Pendente de revisao' para conferir antes de publicar.")


if __name__ == "__main__":
    main()
