#!/usr/bin/env python3
"""
Converte uma pasta de provas + gabaritos (PDF, bancas variadas) em JSON para o
importador do Lex Estudo (scripts/import-questoes.mjs / Admin > Questões > Importar).

Uso:
  python -I scripts/provas_pdf.py <pasta-com-pdfs> <pasta-de-saida>

Convenção de nomes (a mesma do site de onde os PDFs foram baixados):
  <banca>-<ano>-<orgao>-<cargo...>-prova.pdf  /  ...-gabarito.pdf
Os metadados (banca, órgão, ano) vêm do cadastro PROVAS abaixo, não de adivinhação.

Regras de segurança do conteúdo:
  - Só entra questão com enunciado, 5 alternativas e gabarito definido; anuladas ficam de fora.
  - Questões que dependem de texto-base/figura/tabela que o PDF não traz em texto são excluídas.
  - Disciplina vem do cabeçalho da prova; sem cabeçalho, de palavras-chave (e na dúvida a questão é excluída).
"""
import json, re, sys, os, unicodedata, collections
import pdfplumber

# ---------------------------------------------------------------- cadastro
PROVAS = [
    dict(id="cesgranrio-pcap-2026", banca="CESGRANRIO", orgao="PCAP", ano=2026, estilo="numlinha", gab="cesgranrio",
         prova="cesgranrio-2026-pc-ap-delegado-de-policia-civil-prova.pdf", gabarito="cesgranrio-2026-pc-ap-delegado-de-policia-civil-gabarito.pdf",
         fim_prova1=80),
    dict(id="fgv-pcmg-2025", banca="FGV", orgao="PCMG", ano=2025, estilo="numlinha", gab="tabela", tipo=1,
         prova="fgv-2025-pc-mg-delegado-de-policia-substituto-prova.pdf", gabarito="fgv-2025-pc-mg-delegado-de-policia-substituto-gabarito.pdf"),
    dict(id="fgv-pcpi-2026", banca="FGV", orgao="PCPI", ano=2026, estilo="numlinha", gab="tabela", tipo=1,
         prova="fgv-2026-pc-pi-delegado-de-policia-prova.pdf", gabarito="fgv-2026-pc-pi-delegado-de-policia-gabarito.pdf"),
    dict(id="fgv-pcpr-2026", banca="FGV", orgao="PCPR", ano=2026, estilo="numlinha", gab="tabela", tipo=1, preliminar=True,
         prova="fgv-2026-pc-pr-delegado-de-policia-prova.pdf", gabarito="fgv-2026-pc-pr-delegado-de-policia-gabarito.pdf"),
    dict(id="aocp-pcba-2026", banca="AOCP", orgao="PCBA", ano=2026, estilo="numlinha", gab="vertical",
         prova="instituto-aocp-2026-pc-ba-delegado-de-policia-prova.pdf", gabarito="instituto-aocp-2026-pc-ba-delegado-de-policia-gabarito.pdf"),
    dict(id="cebraspe-pcce-2025", banca="CEBRASPE", orgao="PCCE", ano=2025, estilo="questao", gab="cebraspe",
         prova="cespe-cebraspe-2025-pc-ce-delegado-de-policia-civil-prova.pdf", gabarito="cespe-cebraspe-2025-pc-ce-delegado-de-policia-civil-gabarito.pdf"),
    dict(id="cebraspe-pf-2025", banca="CEBRASPE", orgao="PF", ano=2025, estilo="itens", gab="cebraspe", cargo="Delegado de Polícia Federal",
         prova="cespe-cebraspe-2025-policia-federal-delegado-de-policia-federal-prova.pdf", gabarito="cespe-cebraspe-2025-policia-federal-delegado-de-policia-federal-gabarito.pdf"),
    dict(id="cebraspe-pcpe-2024", banca="CEBRASPE", orgao="PCPE", ano=2024, estilo="questao", gab="justificativa",
         prova="cespe-cebraspe-2024-pc-pe-delegado-de-policia-prova.pdf", gabarito=None),
    # ---- lote 2 (pasta Delegado de Policia, dez/2026)
    dict(id="cebraspe-pf-2021", banca="CEBRASPE", orgao="PF", ano=2021, estilo="itens", gab="cebraspe", cargo="Delegado de Polícia Federal",
         prova="cespe-cebraspe-2021-policia-federal-delegado-de-policia-federal-prova.pdf", gabarito="cespe-cebraspe-2021-policia-federal-delegado-de-policia-federal-gabarito.pdf"),
    dict(id="cebraspe-pcpb-2022", banca="CEBRASPE", orgao="PCPB", ano=2022, estilo="questao", gab="cebraspe", preliminar=True,
         prova="cespe-cebraspe-2022-pc-pb-delegado-de-policia-civil-prova.pdf", gabarito="cespe-cebraspe-2022-pc-pb-delegado-de-policia-civil-gabarito.pdf"),
    dict(id="cebraspe-pcro-2022", banca="CEBRASPE", orgao="PCRO", ano=2022, estilo="questao", gab="cebraspe",
         prova="cespe-cebraspe-2022-pc-ro-delegado-de-policia-prova.pdf", gabarito="cespe-cebraspe-2022-pc-ro-delegado-de-policia-gabarito.pdf"),
    dict(id="fgv-pcrn-2021", banca="FGV", orgao="PCRN", ano=2021, estilo="numlinha", gab="tabela_cargo", tipo=1, cargo_re="Delegado",
         prova="fgv-2021-pc-rn-delegado-de-policia-civil-substituto-prova.pdf", gabarito="fgv-2021-pc-rn-delegado-de-policia-civil-substituto-gabarito.pdf"),
    dict(id="fgv-pcam-2022", banca="FGV", orgao="PCAM", ano=2022, estilo="numlinha", gab="tabela", tipo=1,
         prova="fgv-2022-pc-am-delegado-de-policia-edital-n-01-prova.pdf", gabarito="fgv-2022-pc-am-delegado-de-policia-edital-n-01-gabarito.pdf"),
    dict(id="fgv-pcsc-2024", banca="FGV", orgao="PCSC", ano=2024, estilo="numlinha", gab="tabela", tipo=1,
         prova="fgv-2024-pc-sc-delegado-prova.pdf", gabarito="fgv-2024-pc-sc-delegado-gabarito.pdf"),
    dict(id="aocp-pcpa-2021", banca="AOCP", orgao="PCPA", ano=2021, estilo="numlinha", gab="tabela", tipo=1, pag=(0, 35),
         prova="instituto-aocp-2021-pc-pa-delegado-de-policia-civil-prova.pdf", gabarito="instituto-aocp-2021-pc-pa-delegado-de-policia-civil-gabarito.pdf"),
    dict(id="aocp-pcgo-2022", banca="AOCP", orgao="PCGO", ano=2022, estilo="numlinha", num="codigo", gab="aocp_go", preliminar=True,
         prova="instituto-aocp-2022-pc-go-delegado-de-policia-substituto-prova.pdf", gabarito="instituto-aocp-2022-pc-go-delegado-de-policia-substituto-gabarito.pdf"),
    dict(id="vunesp-pcrr-2022", num="inline", banca="VUNESP", orgao="PCRR", ano=2022, estilo="numlinha", gab="vunesp", preliminar=True, inicio=r"CARGO: DELEGADO DE POL.CIA CIVIL\s*\n",
         prova="vunesp-2022-pc-rr-delegado-de-policia-civil-prova.pdf", gabarito="vunesp-2022-pc-rr-delegado-de-policia-civil-gabarito.pdf"),
    dict(id="vunesp-pcsp-2022", num="inline", banca="VUNESP", orgao="PCSP", ano=2022, estilo="numlinha", gab="vunesp", inicio=r"VERS.O 1\s*\n",
         prova="vunesp-2022-pc-sp-delegado-de-policia-prova.pdf", gabarito="vunesp-2022-pc-sp-delegado-de-policia-gabarito.pdf"),
]

PROVAS_INV = [
    dict(id="cesgranrio-pcap-inv-2026", banca="CESGRANRIO", orgao="PCAP", ano=2026, cargo="Oficial Investigador de Polícia", estilo="numlinha", gab="cesgranrio", pagina=1, fim_prova1=80,
         prova="cesgranrio-2026-pc-ap-oficial-investigador-de-policia-civil-prova.pdf", gabarito="cesgranrio-2026-pc-ap-oficial-investigador-de-policia-civil-gabarito.pdf"),
    dict(id="cebraspe-pcse-esc-2021", banca="CEBRASPE", orgao="PCSE", ano=2021, cargo="Escrivão de Polícia", estilo="itens", gab="cebraspe",
         prova="cespe-cebraspe-2021-pc-se-escrivao-de-policia-prova.pdf", gabarito="cespe-cebraspe-2021-pc-se-escrivao-de-policia-gabarito.pdf"),
    dict(id="cebraspe-pcpb-agente-2022", banca="CEBRASPE", orgao="PCPB", ano=2022, cargo="Agente de Investigação", estilo="questao", gab="cebraspe",
         prova="cespe-cebraspe-2022-pc-pb-agente-de-investigacao-prova.pdf", gabarito="cespe-cebraspe-2022-pc-pb-agente-de-investigacao-gabarito.pdf"),
    dict(id="cebraspe-pcro-esc-2022", banca="CEBRASPE", orgao="PCRO", ano=2022, cargo="Escrivão de Polícia", estilo="questao", gab="cebraspe",
         prova="cespe-cebraspe-2022-pc-ro-escrivao-de-policia-prova.pdf", gabarito="cespe-cebraspe-2022-pc-ro-escrivao-de-policia-gabarito.pdf"),
    dict(id="cebraspe-pcpe-esc-2024", banca="CEBRASPE", orgao="PCPE", ano=2024, cargo="Escrivão de Polícia", estilo="questao", gab="justificativa",
         prova="cespe-cebraspe-2024-pc-pe-escrivao-de-policia-prova.pdf", gabarito=None),
    dict(id="cebraspe-pf-esc-2025", banca="CEBRASPE", orgao="PF", ano=2025, cargo="Escrivão de Polícia Federal", estilo="itens", gab="cebraspe",
         prova="cespe-cebraspe-2025-policia-federal-escrivao-de-policia-federal-prova.pdf", gabarito="cespe-cebraspe-2025-policia-federal-escrivao-de-policia-federal-gabarito.pdf"),
    dict(id="fgv-pcam-inv-2022", banca="FGV", orgao="PCAM", ano=2022, cargo="Investigador de Polícia", estilo="numlinha", gab="tabela", tipo=1,
         prova="fgv-2022-pc-am-investigador-de-policia-prova.pdf", gabarito="fgv-2022-pc-am-investigador-de-policia-gabarito.pdf"),
    dict(id="fgv-pcpi-inv-2026", banca="FGV", orgao="PCPI", ano=2026, cargo="Oficial Investigador de Polícia", estilo="numlinha", gab="tabela_cargo", tipo=1, cargo_re="Oficial Investigador",
         prova="fgv-2026-pc-pi-oficial-investigador-prova.pdf", gabarito="fgv-2026-pc-pi-oficial-investigador-gabarito.pdf"),
    dict(id="ibade-pces-inv-2026", modo="linhas", num="questao", banca="IBADE", orgao="PCES", ano=2026, cargo="Oficial Investigador de Polícia", estilo="numlinha", gab="colon", secao=r"PROVA 1\s*\n",
         prova="ibade-2026-pc-es-oficial-investigador-de-policia-prova.pdf", gabarito="ibade-2026-pc-es-oficial-investigador-de-policia-gabarito.pdf"),
    dict(id="idecan-pcsc-esc-2026", modo="linhas", num="inline", banca="IDECAN", orgao="PCSC", ano=2026, cargo="Escrivão de Polícia", estilo="numlinha", gab="colon", secao=r"PROVA TIPO A\s*\n",
         prova="idecan-2026-pc-sc-escrivao-de-policia-civil-prova.pdf", gabarito="idecan-2026-pc-sc-escrivao-de-policia-civil-gabarito.pdf"),
    dict(id="aocp-pcgo-esc-2023", banca="AOCP", orgao="PCGO", ano=2023, cargo="Escrivão de Polícia", estilo="numlinha", gab="aocp_go",
         prova="instituto-aocp-2023-pc-go-escrivao-de-policia-da-3-classe-prova.pdf", gabarito="instituto-aocp-2023-pc-go-escrivao-de-policia-da-3-classe-gabarito.pdf"),
    dict(id="aocp-pcba-inv-2026", banca="AOCP", orgao="PCBA", ano=2026, cargo="Investigador de Polícia", estilo="numlinha", gab="vertical",
         prova="instituto-aocp-2026-pc-ba-investigador-de-policia-civil-prova.pdf", gabarito="instituto-aocp-2026-pc-ba-investigador-de-policia-civil-gabarito.pdf"),
    dict(id="uece-pcce-inv-2025", num="inline", banca="UECE-CEV", orgao="PCCE", ano=2025, cargo="Oficial Investigador de Polícia", estilo="numlinha", gab="tabela", tipo=1,
         prova="uece-cev-2025-pc-ce-oficial-investigador-de-policia-civil-prova.pdf", gabarito="uece-cev-2025-pc-ce-oficial-investigador-de-policia-civil-gabarito.pdf"),
    dict(id="vunesp-pcrr-esc-2022", num="inline", banca="VUNESP", orgao="PCRR", ano=2022, cargo="Escrivão de Polícia", estilo="numlinha", gab="vunesp", inicio=r"PROVA OBJETIVA\s*\nESCRIVÃO DE POLÍCIA CIVIL\s*\n",
         prova="vunesp-2022-pc-rr-escrivao-de-policia-civil-prova.pdf", gabarito="vunesp-2022-pc-rr-escrivao-de-policia-civil-gabarito.pdf"),
]

PROVAS_INV += [
    # ---- lote 3 (pasta Provas/novos, dez/2026): Agente / Investigador
    dict(id="cebraspe-pcdf-ag-2021", banca="CEBRASPE", orgao="PCDF", ano=2021, cargo="Agente de Polícia", estilo="itens", gab="cebraspe",
         prova="cespe-cebraspe-2021-pc-df-agente-de-policia-da-carreira-de-policia-civil-do-distrito-federal-prova.pdf", gabarito="cespe-cebraspe-2021-pc-df-agente-de-policia-da-carreira-de-policia-civil-do-distrito-federal-gabarito.pdf"),
    dict(id="cebraspe-pcse-ag-2021", banca="CEBRASPE", orgao="PCSE", ano=2021, cargo="Agente de Polícia Judiciária", estilo="itens", gab="cebraspe",
         prova="cespe-cebraspe-2021-pc-se-agente-de-policia-judiciaria-prova.pdf", gabarito="cespe-cebraspe-2021-pc-se-agente-de-policia-judiciaria-gabarito.pdf"),
    dict(id="cebraspe-pf-ag-2021", banca="CEBRASPE", orgao="PF", ano=2021, cargo="Agente de Polícia Federal", estilo="itens", gab="cebraspe",
         prova="cespe-cebraspe-2021-policia-federal-agente-de-policia-federal-prova.pdf", gabarito="cespe-cebraspe-2021-policia-federal-agente-de-policia-federal-gabarito.pdf"),
    dict(id="cebraspe-pcro-ag-2022", banca="CEBRASPE", orgao="PCRO", ano=2022, cargo="Agente de Polícia", estilo="questao", gab="cebraspe",
         prova="cespe-cebraspe-2022-pc-ro-agente-de-policia-prova.pdf", gabarito="cespe-cebraspe-2022-pc-ro-agente-de-policia-gabarito.pdf"),
    dict(id="cebraspe-pcpe-ag-2024", banca="CEBRASPE", orgao="PCPE", ano=2024, cargo="Agente de Polícia", estilo="questao", gab="justificativa",
         prova="cespe-cebraspe-2024-pc-pe-agente-de-policia-prova.pdf", gabarito=None),
    dict(id="cebraspe-pf-ag-2025", banca="CEBRASPE", orgao="PF", ano=2025, cargo="Agente de Polícia Federal", estilo="itens", gab="cebraspe",
         prova="cespe-cebraspe-2025-policia-federal-agente-de-policia-federal-prova.pdf", gabarito="cespe-cebraspe-2025-policia-federal-agente-de-policia-federal-gabarito.pdf"),
    dict(id="fgv-pcrj-inv-2022", banca="FGV", orgao="PCRJ", ano=2022, cargo="Investigador Policial de 3ª Classe", estilo="numlinha", gab="tabela", tipo=1,
         prova="fgv-2022-pc-rj-investigador-policial-de-3-classe-prova.pdf", gabarito="fgv-2022-pc-rj-investigador-policial-de-3-classe-gabarito.pdf"),
    dict(id="fgv-pcmg-inv-2024", banca="FGV", orgao="PCMG", ano=2024, cargo="Investigador de Polícia", estilo="numlinha", gab="tabela", tipo=1,
         prova="fgv-2024-pc-mg-investigador-de-policia-i-prova.pdf", gabarito="fgv-2024-pc-mg-investigador-de-policia-i-gabarito.pdf"),
    dict(id="fgv-pcpr-ag-2026", banca="FGV", orgao="PCPR", ano=2026, cargo="Agente de Polícia Judiciária", estilo="numlinha", gab="tabela_cargo", tipo=1, cargo_re="AGENTE DE POL", preliminar=True,
         prova="fgv-2026-pc-pr-agente-de-policia-judiciaria-prova.pdf", gabarito="fgv-2026-pc-pr-agente-de-policia-judiciaria-gabarito.pdf"),
    dict(id="fumarc-pcmg-inv-2021", modo="linhas", num="questao", nalt=4, banca="FUMARC", orgao="PCMG", ano=2021, cargo="Investigador de Polícia", estilo="numlinha", gab="fumarc", tipo=1,
         prova="fumarc-2021-pc-mg-investigador-de-policia-i-prova.pdf", gabarito="fumarc-2021-pc-mg-investigador-de-policia-i-gabarito.pdf"),
    dict(id="ibfc-pcba-inv-2022", num="inline", minusc=True, banca="IBFC", orgao="PCBA", ano=2022, cargo="Investigador de Polícia", estilo="numlinha", gab="ibfc",
         prova="ibfc-2022-pc-ba-investigador-de-policia-civil-prova.pdf", gabarito="ibfc-2022-pc-ba-investigador-de-policia-civil-gabarito.pdf"),
    dict(id="aocp-pcgo-ag-2022", banca="AOCP", orgao="PCGO", ano=2022, cargo="Agente de Polícia", estilo="numlinha", gab="aocp_go", preliminar=True,
         prova="instituto-aocp-2022-pc-go-agente-de-policia-prova.pdf", gabarito="instituto-aocp-2022-pc-go-agente-de-policia-gabarito.pdf"),
    dict(id="vunesp-pcsp-inv-2022", num="inline", banca="VUNESP", orgao="PCSP", ano=2022, cargo="Investigador de Polícia", estilo="numlinha", gab="vunesp", inicio=r"VERS.O \d\s*\n",
         prova="vunesp-2022-pc-sp-investigador-de-policia-prova.pdf", gabarito="vunesp-2022-pc-sp-investigador-de-policia-gabarito.pdf"),
    dict(id="vunesp-pcsp-inv-2023", num="inline", banca="VUNESP", orgao="PCSP", ano=2023, cargo="Investigador de Polícia", estilo="numlinha", gab="vunesp", inicio=r"VERS.O \d\s*\n",
         prova="vunesp-2023-pc-sp-investigador-de-policia-prova.pdf", gabarito="vunesp-2023-pc-sp-investigador-de-policia-gabarito.pdf"),
]

PROVAS_INV += [
    # ---- lote 4 (pasta Provas/novos, dez/2026): Escrivão
    dict(id="cebraspe-pcdf-esc-2021", banca="CEBRASPE", orgao="PCDF", ano=2021, cargo="Escrivão de Polícia", estilo="itens", gab="cebraspe",
         prova="cespe-cebraspe-2021-pc-df-escrivao-de-policia-da-carreira-de-policia-civil-do-distrito-federal-prova.pdf", gabarito="cespe-cebraspe-2021-pc-df-escrivao-de-policia-da-carreira-de-policia-civil-do-distrito-federal-gabarito.pdf"),
    dict(id="cebraspe-pf-esc-2021", banca="CEBRASPE", orgao="PF", ano=2021, cargo="Escrivão de Polícia Federal", estilo="itens", gab="cebraspe",
         prova="cespe-cebraspe-2021-policia-federal-escrivao-de-policia-federal-prova.pdf", gabarito="cespe-cebraspe-2021-policia-federal-escrivao-de-policia-federal-gabarito.pdf"),
    dict(id="fgv-pcam-esc-2022", banca="FGV", orgao="PCAM", ano=2022, cargo="Escrivão de Polícia de 4ª Classe", estilo="numlinha", gab="tabela", tipo=1,
         prova="fgv-2022-pc-am-escrivao-de-policia-4-classe-prova.pdf", gabarito="fgv-2022-pc-am-escrivao-de-policia-4-classe-gabarito.pdf"),
    dict(id="fumarc-pcmg-esc-2021", modo="linhas", num="questao", nalt=4, banca="FUMARC", orgao="PCMG", ano=2021, cargo="Escrivão de Polícia", estilo="numlinha", gab="fumarc", tipo=1,
         prova="fumarc-2021-pc-mg-escrivao-de-policia-i-prova.pdf", gabarito="fumarc-2021-pc-mg-escrivao-de-policia-i-gabarito.pdf"),
    dict(id="ibfc-pcba-esc-2022", num="inline", minusc=True, banca="IBFC", orgao="PCBA", ano=2022, cargo="Escrivão de Polícia", estilo="numlinha", gab="ibfc",
         prova="ibfc-2022-pc-ba-escrivao-da-policia-civil-prova.pdf", gabarito="ibfc-2022-pc-ba-escrivao-da-policia-civil-gabarito.pdf"),
    dict(id="aocp-pcpa-esc-2021", banca="AOCP", orgao="PCPA", ano=2021, cargo="Escrivão de Polícia", estilo="numlinha", gab="tabela", tipo=1, pag=(0, 23),
         prova="instituto-aocp-2021-pc-pa-escrivao-de-policia-civil-prova.pdf", gabarito="instituto-aocp-2021-pc-pa-escrivao-de-policia-civil-gabarito.pdf"),
    dict(id="aocp-pcba-esc-2026", banca="AOCP", orgao="PCBA", ano=2026, cargo="Escrivão de Polícia", estilo="numlinha", gab="vertical",
         prova="instituto-aocp-2026-pc-ba-escrivao-de-policia-civil-prova.pdf", gabarito="instituto-aocp-2026-pc-ba-escrivao-de-policia-civil-gabarito.pdf"),
    dict(id="vunesp-pcsp-esc-2022", num="inline", banca="VUNESP", orgao="PCSP", ano=2022, cargo="Escrivão de Polícia", estilo="numlinha", gab="vunesp", inicio=r"VERS.O \d\s*\n",
         prova="vunesp-2022-pc-sp-escrivao-de-policia-prova.pdf", gabarito="vunesp-2022-pc-sp-escrivao-de-policia-gabarito.pdf"),
    dict(id="vunesp-pcsp-esc-2023", num="inline", banca="VUNESP", orgao="PCSP", ano=2023, cargo="Escrivão de Polícia", estilo="numlinha", gab="vunesp", inicio=r"VERS.O \d\s*\n",
         prova="vunesp-2023-pc-sp-escrivao-prova.pdf", gabarito="vunesp-2023-pc-sp-escrivao-gabarito.pdf"),
    dict(id="idecan-pcce-esc-2021", modo="simples", num="inline", banca="IDECAN", orgao="PCCE", ano=2021, cargo="Escrivão de Polícia Civil", estilo="numlinha", gab="idecan_q", secao=r"ESCRIV.O DE POL.CIA CIVIL - TIPO B\s*\n",
         prova="idecan-2021-pc-ce-escrivao-de-policia-civil-prova.pdf", gabarito="idecan-2021-pc-ce-escrivao-de-policia-civil-gabarito.pdf"),
    dict(id="ufmt-pcmt-esc-2022", modo="linhas", num="questao", colch=True, banca="UFMT", orgao="PJCMT", ano=2022, cargo="Escrivão de Polícia", estilo="numlinha", gab="manual", preliminar=True,
         gabdict={1: 'C', 2: 'E', 3: 'B', 4: 'E', 5: 'A', 6: 'D', 7: 'C', 8: 'B', 9: 'E', 10: 'C', 11: 'D', 12: 'A', 13: 'E', 14: 'A', 15: 'C', 16: 'B', 17: 'E', 18: 'C', 19: 'C', 20: 'A', 21: 'D', 22: 'D', 23: 'E', 24: 'B', 25: 'A', 26: 'C', 27: 'E', 28: 'B', 29: 'D', 30: 'A', 31: 'E', 32: 'A', 33: 'A', 34: 'C', 35: 'B', 36: 'A', 37: 'D', 38: 'C', 39: 'E', 40: 'A', 41: 'B', 42: 'B', 43: 'E', 44: 'C', 45: 'A', 46: 'D', 47: 'E', 48: 'C', 49: 'D', 50: 'B', 51: 'E', 52: 'C', 53: 'D', 54: 'A', 55: 'C', 56: 'D', 57: 'D', 58: 'B', 59: 'A', 60: 'B'},
         prova="ufmt-2022-pjc-mt-escrivao-de-policia-e-investigador-de-policia-prova.pdf", gabarito=None),
    dict(id="fundatec-pprs-pp-2026", modo="linhas", num="questao", banca="FUNDATEC", orgao="PPRS", ano=2026, cargo="Policial Penal", estilo="numlinha", gab="dash", secao=r"24 - Policial Penal\s*\n", preliminar=True,
         prova="fundatec-2026-policia-penal-rs-policial-penal-prova.pdf", gabarito="fundatec-2026-policia-penal-rs-policial-penal-gabarito.pdf"),
    dict(id="aocp-sapsp-pp-2026", nalt=4, corte=r"^Leia o texto a seguir", banca="AOCP", orgao="SAP-SP", ano=2026, cargo="Policial Penal", estilo="numlinha", gab="tabela", tipo=1,
         prova="instituto-aocp-2026-sap-sp-policial-penal-prova.pdf", gabarito="instituto-aocp-2026-sap-sp-policial-penal-gabarito.pdf"),
    dict(id="ibfc-iapenac-pp-2023", nalt=4, num="inline", minusc=True, banca="IBFC", orgao="IAPEN-AC", ano=2023, cargo="Policial Penal", estilo="numlinha", gab="ibfc",
         prova="ibfc-2023-iapen-ac-agente-de-policia-penal-masculino-feminino-prova.pdf", gabarito="ibfc-2023-iapen-ac-agente-de-policia-penal-masculino-feminino-gabarito.pdf"),
    dict(id="ibfc-ppgo-pp-2024", num="inline", minusc=True, banca="IBFC", orgao="PPGO", ano=2024, cargo="Policial Penal", estilo="numlinha", gab="ibfc", preliminar=True,
         prova="ibfc-2024-policia-penal-go-policial-penal-prova.pdf", gabarito="ibfc-2024-policia-penal-go-policial-penal-gabarito.pdf"),
    dict(id="idecan-sapce-pp-2024", tolera=True, modo="linhas", num="inline", banca="IDECAN", orgao="SAP-CE", ano=2024, cargo="Policial Penal", estilo="numlinha", gab="colon", secao=r"PROVA TIPO B\s*\n",
         prova="idecan-2024-sap-ce-policial-penal-prova.pdf", gabarito="idecan-2024-sap-ce-policial-penal-gabarito.pdf"),
    dict(id="seadgo-pp-2024", nalt=4, corte=r"^1$", banca="SEAD-GO", orgao="SEAD-GO", ano=2024, cargo="Policial Penal de 2ª Classe (promoção por merecimento)", estilo="numlinha", gab="tabela", tipo=1,
         prova="sead-go-2024-sead-go-policial-penal-2-classe-merecimento-prova.pdf", gabarito="sead-go-2024-sead-go-policial-penal-2-classe-merecimento-gabarito.pdf"),
    dict(id="aocp-gdf-pp-2022", banca="AOCP", orgao="SEEC-DF", ano=2022, cargo="Policial Penal", estilo="itens", gab="tabela", tipo=1,
         prova="instituto-aocp-2022-governo-do-distrito-federal-policial-penal-prova.pdf", gabarito="instituto-aocp-2022-governo-do-distrito-federal-policial-penal-gabarito.pdf"),
]

def norm(s):
    return unicodedata.normalize("NFD", s or "").encode("ascii", "ignore").decode().lower()

# ---------------------------------------------------------------- extração
def page_text(pg):
    """Texto da página respeitando 2 colunas; linhas de largura total (títulos) ficam entre os blocos de colunas."""
    w = pg.width
    words = pg.extract_words(x_tolerance=2, y_tolerance=3, keep_blank_chars=False)
    if not words:
        return ""
    mid = w / 2
    left = [x for x in words if x["x1"] <= mid + 6]
    right = [x for x in words if x["x0"] >= mid - 6]
    cross = [x for x in words if x["x0"] < mid - 6 and x["x1"] > mid + 6]
    duas = len(left) > 20 and len(right) > 20 and len(cross) <= max(6, 0.08 * len(words))
    if not duas:
        return pg.extract_text(x_tolerance=2, y_tolerance=3) or ""
    # agrupa palavras em linhas por 'top'
    words = sorted(words, key=lambda x: (round(x["top"]), x["x0"]))
    linhas, atual, topo = [], [], None
    for x in words:
        if topo is None or abs(x["top"] - topo) <= 3:
            atual.append(x)
            topo = x["top"] if topo is None else topo
        else:
            linhas.append(atual)
            atual, topo = [x], x["top"]
    if atual:
        linhas.append(atual)
    out, col_e, col_d = [], [], []
    def flush():
        out.extend(col_e)
        out.extend(col_d)
        col_e.clear()
        col_d.clear()
    for ln in linhas:
        ln = sorted(ln, key=lambda x: x["x0"])
        txt = lambda ws: " ".join(x["text"] for x in ws)
        tem_e = any(x["x1"] <= mid + 6 for x in ln)
        tem_d = any(x["x0"] >= mid - 6 for x in ln)
        gaps = [b["x0"] - a["x1"] for a, b in zip(ln, ln[1:])]
        cruza = any(x["x0"] < mid - 6 and x["x1"] > mid + 6 for x in ln)
        if cruza or (tem_e and tem_d and gaps and max(gaps) < 9):
            flush()
            out.append(txt(ln))
        else:
            e = [x for x in ln if (x["x0"] + x["x1"]) / 2 < mid]
            d = [x for x in ln if (x["x0"] + x["x1"]) / 2 >= mid]
            if e:
                col_e.append(txt(e))
            if d:
                col_d.append(txt(d))
    flush()
    return "\n".join(out)

def page_text_simples(pg):
    """Divide no centro da página (esquerda inteira, depois direita) se poucas palavras cruzam o meio."""
    w = pg.width
    words = pg.extract_words(x_tolerance=2, y_tolerance=3)
    if not words:
        return ""
    mid = w / 2
    cross = [x for x in words if x["x0"] < mid - 6 and x["x1"] > mid + 6]
    if len(cross) > max(6, 0.08 * len(words)):
        return pg.extract_text(x_tolerance=2, y_tolerance=3) or ""
    t = []
    for box in ((0, 0, mid, pg.height), (mid, 0, w, pg.height)):
        t.append(pg.crop(box).extract_text(x_tolerance=2, y_tolerance=3) or "")
    return "\n".join(t)

def extrair(path, colunas=True, modo="linhas", pag=None):
    """pag=(ini, fim): só essas páginas (PDF com várias versões/cadernos de prova no mesmo arquivo)."""
    with pdfplumber.open(path) as pdf:
        pgs = pdf.pages[pag[0]:pag[1]] if pag else pdf.pages
        if not colunas:
            return [p.extract_text(x_tolerance=2, y_tolerance=3) or "" for p in pgs]
        f = page_text if modo == "linhas" else page_text_simples
        return [f(p) for p in pgs]

def limpar(paginas):
    """Remove cabeçalhos/rodapés repetidos em muitas páginas."""
    cont = collections.Counter()
    for t in paginas:
        for l in set(x.strip() for x in t.split("\n")):
            cont[l] += 1
    lim = max(4, int(len(paginas) * 0.4))
    lixo = {l for l, c in cont.items() if c >= lim and not re.fullmatch(r"\d{1,3}", l) and not re.match(r"^\(?[A-E]\)", l) and not l.startswith("||") and not l.startswith("Questão")}
    out = []
    for t in paginas:
        out += [l.strip() for l in t.split("\n") if l.strip() and l.strip() not in lixo]
    return out

# ---------------------------------------------------------------- disciplinas
def disc_de_cabecalho(l):
    """Retorna (reconhecido, slug|None). slug None = disciplina fora do escopo do app."""
    if l.rstrip().endswith((".", ",", ";", ":")):
        return (False, None)
    n = norm(l).strip(" .:-")
    if len(n) > 75 or not n:
        return (False, None)
    fora = r"(lingua portuguesa|portugues|raciocinio|informatica|estatistica|contabilidade|geografia|historia|ingles|atualidades|conhecimentos gerais|etica|nocoes de [a-z]+|matematica|conhecimentos basicos|conhecimentos especificos)( [a-z]+){0,5}"
    if re.fullmatch(fora, n) and "direito" not in n and l.strip()[:1].isupper():
        return (True, "FORA" if "especificos" not in n else None)
    toks = re.split(r"[ /,]+", n)
    ok = {"direito","direitos","legislacao","penal","processual","civil","empresarial","tributario","ambiental","humanos","constitucional","administrativo",
          "e","de","do","da","extravagante","complementar","estadual","institucional","gestao","publica","especial","eleitoral","consumidor","medicina","legal",
          "criminologia","ciencias","forenses","conhecimentos","regionais","organica","da","policia","civil","nacional","nocoes","nocao","dos","e","especifica","especial","penal","extravagante"}
    if not (toks[0] in ("direito","direitos","legislacao","medicina","criminologia","ciencias","processual","nocoes","nocao","conhecimentos") and all(t in ok for t in toks)):
        return (False, None)
    if "penal" in n and "processual penal" in n and re.search(r"penal e processual penal|direito penal e legislacao penal|penal.*processual penal", n) and not n.startswith("direito processual") and "legislacao processual" not in n:
        return (True, "MISTO:dp,dpp")
    if n in ("nocoes de direito", "nocoes de direito e legislacao", "conhecimentos juridicos"):
        return (True, None)
    if "processual penal" in n:
        return (True, "dpp")
    if "penal" in n and "legislacao" in n and "processual" in n:
        return (True, "leg")
    if "penal" in n:
        return (True, "dp")
    if "constitucional" in n:
        return (True, "dc")
    if "administrativo" in n:
        return (True, "dadm")
    if "tributario" in n:
        return (True, "dtrib")
    if "ambiental" in n:
        return (True, "damb")
    if "humanos" in n:
        return (True, "dh")
    if "processual civil" in n:
        return (True, "dpc")
    if "empresarial" in n:
        return (True, "demp")
    if "civil" in n:
        return (True, "dciv")
    if "eleitoral" in n:
        return (True, "deleit")
    if "consumidor" in n:
        return (True, "dcons")
    if "medicina legal" in n or "ciencias forenses" in n:
        return (True, "medlegal")
    if "criminologia" in n:
        return (True, "crim")
    if re.search(r"estadual|institucional|regionais|organica", n):
        return (True, "instit")
    return (False, None)

# classificador por palavras-chave (provas sem cabeçalho de disciplina)
KW = {
    "dc": r"poder executivo|poder legislativo|processo legislativo|ordem social|acao popular|mandado de seguranca|constituicao federal|stf|controle de constitucionalidade|poder constituinte|direitos fundamentais|emenda constitucional|habeas data|mandado de seguranca|adi\b|adpf|federacao|competencia legislativa",
    "dp": r"crimes? (contra|de|ambiental)|codigo penal|tipicidade|ilicitude|culpabilidade|\bdolo\b|\bdoloso|crime de|crime culposo|tentativa|concurso de crimes|latrocinio|homicidio|\bfurto|\broubo|estelionato|peculato|extorsao|corrupcao (ativa|passiva)|prescricao da pretensao|excludente de|lesao corporal|injuria|calunia|difamacao|\bpena de|pena privativa|\bautoria\b|participacao|erro de (tipo|proibicao)|legitima defesa|estado de necessidade",
    "dpp": r"processo penal|interrogatorio do acusado|competencia da justica federal|codigo de processo penal|inquerito policial|prisao preventiva|prisao em flagrante|acao penal|denuncia|queixa|audiencia de custodia|prova ilicita|medidas cautelares|tribunal do juri|competencia (territorial|por prerrogativa)|nulidade|habeas corpus|cadeia de custodia",
    "dadm": r"administracao publica|ato administrativo|licitacao|contrato administrativo|servidor publico|improbidade|poder de policia|responsabilidade civil do estado|processo administrativo|lei n\.?.? ?14\.133",
    "damb": r"meio ambiente|ambiental|ambientais|lei n\.?.? ?9\.605",
    "dh": r"uso da forca|armas de fogo|direitos humanos|estatuto dos refugiados|genocidio|convencao americana|corte interamericana|tratado internacional de direitos|tortura",
    "dciv": r"posse|propriedade|responsabilidade civil|codigo civil|negocio juridico|obrigacoes|contrato de|posse\b|propriedade|prescricao e decadencia",
    "dpc": r"codigo de processo civil|processo civil|tutela provisoria",
    "leg": r"lei n\.?.? ?(11\.343|8\.072|12\.850|9\.613|13\.869|11\.340|10\.826|9\.296|12\.037|7\.210|9\.455|13\.964|8\.069)|lei de drogas|crimes hediondos|organizacao criminosa|lavagem de dinheiro|abuso de autoridade|maria da penha|estatuto do desarmamento",
    "medlegal": r"medicina legal|perito|necropsia|lesao corporal|tanatologia|cadaver|toxicologia",
    "crim": r"criminologia|vitimologia|labelling|escola de chicago|anomia",
    "dtrib": r"tributari|tributo|\bicms|imposto|sistema tributario|credito tributario|\bctn\b",
    "demp": r"sociedade[s]?\b|recuperacao (judicial|extrajudicial)|falencia|titulos de credito",
}
def classificar(txt, estrito=True):
    n = norm(txt)
    pont = {k: len(re.findall(p, n)) for k, p in KW.items()}
    melhor = sorted(pont.items(), key=lambda kv: -kv[1])
    if estrito:
        if melhor[0][1] < 2 or melhor[0][1] < 2 * melhor[1][1]:
            return None
    elif melhor[0][1] < 1 or melhor[0][1] == melhor[1][1]:
        return None
    return melhor[0][0]

# ---------------------------------------------------------------- parsers de prova
DEP_EXTERNA = re.compile(
    r"\b(de acordo com o texto|segundo o texto|conforme o texto|no texto|do texto|pelo texto|ao texto|texto (a seguir|acima|abaixo|[ivx]+\b|\d)|"
    r"o texto|leitura do|figura|imagem|gr[aá]fico|charge|tirinha|infogr[aá]fico|mapa|tabela (abaixo|a seguir)|quadro (abaixo|a seguir)|a seguir, extra[ií]do|trecho (abaixo|a seguir) |no fragmento|do fragmento|na tirinha)", re.I)

def desemendar(s):
    s = re.sub(r"(\w)-\s+([a-zà-ú])", r"\1\2", s)  # hifenização silábica
    return re.sub(r"\s+", " ", s).strip()

ALT_P = re.compile(r"^\(?([A-E])\)\s*(.*)$")
ALT_COLCH = re.compile(r"^\[([A-E])\]\s*(.*)$")  # UFMT: "[A] ..."
ALT_M = re.compile(r"^\(?([a-eA-E])\)\s*(.*)$")  # IBFC: "a) ..."
ALT_C = re.compile(r"^([A-E])\s+(\S.*)$")

def desdobra_alt_2col(lines):
    """IBFC: às vezes duas alternativas dividem a linha ('a) ... d) ...'); separa e põe em ordem a, b, c, d, e."""
    par = re.compile(r"^([a-e])\) (.+?)\s+([a-e])\) (.+)$")
    ini = re.compile(r"^[a-e]\) ")
    out, i = [], 0
    while i < len(lines):
        if ini.match(lines[i]) and any(par.match(l) for l in lines[i:i + 5] if ini.match(l)):
            bloco = []
            while i < len(lines) and ini.match(lines[i]):
                m = par.match(lines[i])
                bloco += [f"{m.group(1)}) {m.group(2)}", f"{m.group(3)}) {m.group(4)}"] if m else [lines[i]]
                i += 1
            out += sorted(bloco, key=lambda l: l[0])
        else:
            out.append(lines[i])
            i += 1
    return out

def parse_numlinha(lines, alt_re=ALT_P, hif=True, num="alone", fim="E", tolera=False):
    qs, cur, esp, disc, pend = [], None, 1, None, None
    miss = set()
    for l in lines:
        # cabeçalho de disciplina (só vale perto de início de questão: antes da próxima numeração)
        rec, slug = disc_de_cabecalho(l)
        if rec and (cur is None or (fim in [a[0] for a in cur["alts"]])):
            pend = ("dis", slug)
            if cur is not None and cur.get("_alt_atual") is not None:
                pass
            continue
        mnum = None
        if num == "alone" and re.fullmatch(r"\d{1,3}", l):
            mnum = (int(l), "")
        elif num == "questao":
            mm = re.match(r"^QUEST[ÃA]O\s+0*(\d{1,3})\s*(.*)$", l, re.I)
            mnum = (int(mm.group(1)), mm.group(2)) if mm else None
        elif num == "codigo":  # AOCP-GO: "1 (DELDPEN1_01)"
            mm = re.match(r"^0*(\d{1,3})\s+\([A-Z0-9_]+\)\s*$", l)
            mnum = (int(mm.group(1)), "") if mm else None
        elif num == "inline":
            mm = re.match(r"^0*(\d{1,3})[.)]\s+(\S.*)$", l)
            mnum = (int(mm.group(1)), mm.group(2)) if mm else None
        completa = cur is None or fim in [a[0] for a in cur["alts"]]
        if mnum and completa and (mnum[0] == esp or (tolera and (mnum[0] in miss or mnum[0] == esp + 1))):
            if cur:
                qs.append(cur)
            if pend:
                disc = pend[1]
                pend = None
            n = mnum[0]
            if n in miss:
                miss.discard(n)
            elif n == esp + 1:
                miss.add(esp)
                esp += 2
            else:
                esp += 1
            cur = dict(num=n, stem=[mnum[1]] if mnum[1] else [], alts=[], disc=disc)
            continue
        if cur is None:
            continue
        m = alt_re.match(l)
        prox = chr(ord("A") + len(cur["alts"]))
        if m and m.group(1).upper() == prox:
            cur["alts"].append([prox, [m.group(2)]])
        elif cur["alts"]:
            cur["alts"][-1][1].append(l)
        else:
            cur["stem"].append(l)
    if cur:
        qs.append(cur)
    out = []
    for q in qs:
        out.append(dict(num=q["num"], disc=q["disc"], enun=desemendar(" ".join(q["stem"])) if not hif else desemendar(" ".join(q["stem"])),
                        alts=[(a, desemendar(" ".join(t))) for a, t in q["alts"]]))
    return out

def parse_questao(lines):
    """CEBRASPE múltipla escolha: 'Questão N', alternativas 'A texto'. Suporta justificativas (prova comentada)."""
    blocos, cur, disc, esp = [], None, None, 1
    for l in lines:
        rec, slug = disc_de_cabecalho(l)
        if rec and (cur is None or cur["alts_ini"] or cur["just"]):
            disc = slug
            continue
        m = re.fullmatch(r"Questão (\d{1,3})", l)
        if m and int(m.group(1)) == esp:
            if cur:
                blocos.append(cur)
            cur = dict(num=esp, lin=[], just=[], disc=disc, alts_ini=False, em_just=False)
            esp += 1
            continue
        if cur is None:
            continue
        if l.startswith("||JUSTIFICATIVAS||"):
            cur["em_just"] = True
            continue
        (cur["just"] if cur["em_just"] else cur["lin"]).append(l)
        if not cur["em_just"] and re.match(r"^B\s", l):
            cur["alts_ini"] = True
    if cur:
        blocos.append(cur)
    out = []
    for b in blocos:
        lin = b["lin"]
        iB = next((i for i, l in enumerate(lin) if re.match(r"^B\s", l)), None)
        iA = max((i for i, l in enumerate(lin) if re.match(r"^A\s", l) and iB is not None and i < iB), default=None)
        alts, stem = [], lin
        if iA is not None:
            stem = lin[:iA]
            for l in lin[iA:]:
                m = ALT_C.match(l)
                prox = chr(ord("A") + len(alts))
                if m and m.group(1) == prox:
                    alts.append([prox, [m.group(2)]])
                elif alts:
                    alts[-1][1].append(l)
        out.append(dict(num=b["num"], disc=b["disc"], enun=desemendar(" ".join(stem)),
                        alts=[(a, desemendar(" ".join(t))) for a, t in alts], just=" ".join(b["just"])))
    return out

def parse_itens(lines):
    """CEBRASPE certo/errado: 'N texto'; comandos 'julgue os itens ...' aparecem ao final do item anterior."""
    brutos, cur, esp = [], None, 1
    for l in lines:
        m = re.match(r"^(\d{1,3}) (\S.*)$", l)
        if m and int(m.group(1)) == esp:
            if cur:
                brutos.append(cur)
            cur = [m.group(2)]
            esp += 1
        elif cur is not None:
            cur.append(l)
    if cur:
        brutos.append(cur)
    itens, cmd, bloco = [], "", 0
    for n, ls in enumerate(brutos, 1):
        j = next((i for i, l in enumerate(ls) if re.search(r"julgue o[s]? iten", l, re.I)), None)
        novo = None
        if j is not None:
            k = j
            while k > 0 and not ls[k - 1].rstrip().endswith((".", ";")):
                k -= 1
            f = j
            while f + 1 < len(ls) and not ls[f].rstrip().endswith((".", ":")):
                f += 1
            novo = " ".join(ls[k:f + 1])
            ls = ls[:k] + ls[f + 1:]
        itens.append(dict(num=n, txt=ls, cmd=cmd, bloco=bloco))
        if novo:
            cmd, bloco = novo, bloco + 1
    return itens

# ---------------------------------------------------------------- gabaritos
def gab_cebraspe(paginas):
    g = {}
    nums = []
    for t in paginas:
        for l in t.split("\n"):
            l = re.sub(r"(\s+0)+$", "", l.strip())  # preenchimento "0 0 0" no fim das linhas (PB/RO)
            m = re.match(r"^(?:item|quest[aã]o)\s+([\d\s]+)$", l, re.I)
            if m:
                nums = [int(x) for x in m.group(1).split()]
                continue
            m = re.match(r"^gabarito\s+([A-EXa-ex\s]+)$", l, re.I)
            if m and nums:
                for n, r in zip(nums, m.group(1).split()):
                    g[n] = r.upper()
                nums = []
    return g

def gab_tabela(paginas, tipo, cargo_re=None):
    """FGV: título 'Prova Tipo N' / '- N -', linha de números, linha de letras."""
    g, cur, nums = collections.defaultdict(dict), None, []
    for t in paginas:
        for l in t.split("\n"):
            l = l.strip()
            m = re.search(r"tipo\s*(\d)", l, re.I) or re.search(r"(?:\((?:DPC|EPC)\)|(?:POLICIAL|POL.CIA) PENAL)\s*-\s*PROVA\s*(\d)", l) or re.search(r"[-–]\s*(\d)\s*[-–]\s*turno", l, re.I) or re.search(r"gabarito definitivo\s*(\d)", l, re.I)
            if m and not re.fullmatch(r"[\d\s]+", l):
                cur = int(m.group(1)) if (not cargo_re or re.search(cargo_re, l, re.I)) else None
                nums = []
                continue
            if re.fullmatch(r"\d{1,3}( \d{1,3})*", l):
                nums = [int(x) for x in l.split()]
                continue
            if nums and re.fullmatch(r"[A-E*Xx]( [A-E*Xx])*", l) and cur:
                for n, r in zip(nums, l.split()):
                    g[cur][n] = r.upper()
                nums = []
    return g.get(tipo, {})

def gab_secao_colon(paginas, secao):
    """IBADE/IDECAN: 'NN: X' sob títulos 'PROVA 1' / 'PROVA TIPO A'. Anulada -> 'X'."""
    txt = "\n".join(paginas)
    m = re.search(secao, txt, re.I)
    if not m:
        return {}
    resto = txt[m.end():]
    fim = re.search(r"^\s*PROVA\s+(TIPO\s+)?[0-9A-Z]\b", resto, re.I | re.M)
    if fim:
        resto = resto[:fim.start()]
    g = {}
    for n, r in re.findall(r"(\d{1,3}):\s*([A-EXa-ex]|Anulada|ANULADA)", resto):
        g[int(n)] = "X" if r.lower().startswith(("a", "x")) and len(r) > 1 or r.upper() == "X" else r.upper()
    return g

def gab_idecan_q(paginas, secao):
    """IDECAN CE: blocos 'CARGO - TIPO X' com linhas 'Q01 .. Q10' seguidas das letras. '*' = anulada."""
    txt = "\n".join(paginas)
    m = re.search(secao, txt, re.I)
    if not m:
        return {}
    resto = txt[m.end():]
    fim = re.search(r"^\s*[A-ZÀ-Ú ]+ - TIPO [A-Z]\s*$", resto, re.M)
    if fim:
        resto = resto[:fim.start()]
    g, nums = {}, []
    for l in resto.split("\n"):
        l = l.strip()
        if re.fullmatch(r"Q\d{2,3}( Q\d{2,3})*", l):
            nums = [int(x[1:]) for x in l.split()]
        elif nums and re.fullmatch(r"[A-E*]( [A-E*])*", l):
            for n, r in zip(nums, l.split()):
                g[n] = "X" if r == "*" else r
            nums = []
    return g

def gab_dash(paginas, secao):
    """FUNDATEC: bloco 'NN - Cargo' seguido de linhas 'NN - X NN - X ...'. Anulada = 'Anulada'/'*'."""
    txt = "\n".join(paginas)
    m = re.search(secao, txt, re.I)
    if not m:
        return {}
    resto = txt[m.end():]
    fim = re.search(r"^\s*\d{1,2}\s*-\s*[A-Za-zÀ-ú]{4,}", resto, re.M)
    if fim:
        resto = resto[:fim.start()]
    return {int(n): r.upper() for n, r in re.findall(r"(\d{1,3})\s*-\s*([A-Ea-e]|\*|Anulada)", resto)}

def gab_pares_traco(paginas, inicio, fim_re=r"Data da aplica"):
    """VUNESP: seção por cargo, pares 'N - X' ('N' = anulada)."""
    txt = "\n".join(paginas)
    m = re.search(inicio, txt)
    if not m:
        return {}
    resto = txt[m.end():]
    f = re.search(fim_re, resto)
    resto = resto[:f.start()] if f else resto
    g = {}
    for n, r in re.findall(r"(\d{1,3}) - ([A-EN])\b", resto):
        g[int(n)] = "X" if r == "N" else r
    return g

def gab_aocp_go(paginas):
    g = {}
    for n, r in re.findall(r"\b(\d{1,3}) ([A-Ea-e])\b", "\n".join(paginas)):
        g[int(n)] = r.upper()
    return g

def gab_vertical(paginas):
    g, nums = {}, None
    toks = []
    for t in paginas:
        toks += [x.strip() for x in t.split("\n")]
    i = 0
    while i < len(toks) - 1:
        if re.fullmatch(r"\d{1,3}", toks[i]) and re.fullmatch(r"[A-E*]", toks[i + 1]):
            g[int(toks[i])] = toks[i + 1]
            i += 2
        elif re.fullmatch(r"[A-E*]", toks[i]) and i + 1 < len(toks) and re.fullmatch(r"\d{1,3}", toks[i + 1]) and (int(toks[i + 1]) - 1) not in g and int(toks[i + 1]) == 32:
            i += 1  # letra solta de página anterior (resposta da questão 31)
        else:
            i += 1
    return g

def gab_vertical_robusto(paginas):
    """AOCP: pares número/letra em linhas; uma letra pode cair no topo da página seguinte."""
    seq = []
    for t in paginas:
        for l in t.split("\n"):
            l = l.strip()
            if re.fullmatch(r"\d{1,3}", l) or re.fullmatch(r"[A-E]", l):
                seq.append(l)
    g, i, ultimo = {}, 0, 0
    esperado = 1
    while i < len(seq):
        if seq[i] == str(esperado) and i + 1 < len(seq) and re.fullmatch(r"[A-E]", seq[i + 1]):
            g[esperado] = seq[i + 1]
            esperado += 1
            i += 2
        elif seq[i] == str(esperado) and i + 1 < len(seq):
            # a letra veio antes do número (quebra de página): olhar para trás
            if i > 0 and re.fullmatch(r"[A-E]", seq[i - 1]) and (esperado - 1) not in g:
                g[esperado - 1] = seq[i - 1]
            i += 1
        else:
            i += 1
    return g

def gab_cesgranrio(paginas, fim, pagina=0):
    g = {}
    txt = paginas[pagina]
    if pagina == 0:
        txt = txt.split("PROVA 2")[0]
    for m in re.finditer(r"(\d{1,3}) - ([A-E])", txt):
        n = int(m.group(1))
        if n <= fim:
            g[n] = m.group(2)
    return g

def gab_fumarc(paginas, tipo=1):
    """FUMARC: seção 'Prova Tipo N' com pares 'n LETRA' em 5 colunas; NULA = anulada."""
    txt = "\n".join(paginas)
    m = re.search(rf"Prova Tipo {tipo}\b", txt)
    if not m:
        return {}
    resto = txt[m.end():]
    f = re.search(r"Prova Tipo \d|Registre-se", resto)
    resto = resto[:f.start()] if f else resto
    return {int(n): ("X" if r == "NULA" else r) for n, r in re.findall(r"\b(\d{1,3}) (A|B|C|D|E|NULA)\b", resto)}

def gab_ibfc(paginas):
    """IBFC: linha de números, depois título da disciplina e as letras (últimos k tokens de uma letra); * = anulada."""
    g, nums = {}, None
    def fecha(nums, toks):
        if nums and len(toks) >= len(nums):
            for n, r in zip(nums, toks[-len(nums):]):
                g[n] = "X" if r == "*" else r
    toks = []
    for t in paginas:
        for l in t.split("\n"):
            l = l.strip()
            if re.fullmatch(r"\d{1,3}( \d{1,3})*", l):
                fecha(nums, toks)
                nums, toks = [int(x) for x in l.split()], []
            else:
                toks += [x for x in l.split() if re.fullmatch(r"[A-E*]", x)]
    fecha(nums, toks)
    return g

def gab_justificativa(just):
    """Prova comentada: '||C|| – _CORRETA.' → letra correta."""
    cor = re.findall(r"\|\|([A-E])\|\|(?:\s*[–-]?\s*_?\s*|[^_|]{0,200}?_)(INCORRETA|CORRETA)", just, re.S)
    certas = [a for a, s in cor if s == "CORRETA"]
    return certas[0] if len(certas) == 1 else None

def fmt_just(just):
    s = re.sub(r"\|\|([A-E])\|\|(?:\s*[–-]?\s*_?\s*|[^_|]{0,200}?_)(INCORRETA|CORRETA)\.?", lambda m: f"\n{m.group(1)}) {'Correta' if m.group(2) == 'CORRETA' else 'Incorreta'}.", just, flags=re.S)
    s = s.replace("*/", "").replace("/*", "")
    return re.sub(r"[ \t]+", " ", s).strip()

# ---------------------------------------------------------------- montagem
CARGO = "Delegado de Polícia"

LOTE2 = {"cebraspe-pf-2021", "cebraspe-pcpb-2022", "cebraspe-pcro-2022", "fgv-pcrn-2021", "fgv-pcam-2022", "fgv-pcsc-2024",
         "aocp-pcpa-2021", "aocp-pcgo-2022", "vunesp-pcrr-2022", "vunesp-pcsp-2022"}
LOTE2 |= {x["id"] for x in PROVAS_INV[-32:]}

def montar(p, base):
    pr = extrair(os.path.join(base, p["prova"]), modo=p.get("modo", "simples"), pag=p.get("pag"))
    linhas = limpar(pr)
    if p.get("corte"):
        ic = next((i for i, l in enumerate(linhas) if re.search(p["corte"], l)), 0)
        linhas = linhas[ic:]
    gab = {}
    gp = extrair(os.path.join(base, p["gabarito"]), colunas=False) if p.get("gabarito") else None
    if p["gab"] == "cebraspe": gab = gab_cebraspe(gp)
    elif p["gab"] == "tabela": gab = gab_tabela(gp, p["tipo"])
    elif p["gab"] == "vertical": gab = gab_vertical_robusto(gp)
    elif p["gab"] == "cesgranrio": gab = gab_cesgranrio(gp, p["fim_prova1"], p.get("pagina", 0))
    elif p["gab"] == "tabela_cargo": gab = gab_tabela(gp, p["tipo"], p["cargo_re"])
    elif p["gab"] == "colon": gab = gab_secao_colon(gp, p["secao"])
    elif p["gab"] == "idecan_q": gab = gab_idecan_q(gp, p["secao"])
    elif p["gab"] == "vunesp": gab = gab_pares_traco(gp, p["inicio"])
    elif p["gab"] == "aocp_go": gab = gab_aocp_go(gp)
    elif p["gab"] == "fumarc": gab = gab_fumarc(gp, p.get("tipo", 1))
    elif p["gab"] == "ibfc": gab = gab_ibfc(gp)
    elif p["gab"] == "dash": gab = gab_dash(gp, p["secao"])
    elif p["gab"] == "manual": gab = p["gabdict"]
    stats = collections.Counter()
    saida = []
    cargo = p.get("cargo", CARGO)
    base_fonte_ano = p["ano"]
    fonte = f"Caderno de provas e gabarito oficiais — {p['banca']} / {p['orgao']} {p['ano']} (PDF)" + (" — gabarito PRELIMINAR: conferir o definitivo antes de publicar" if p.get("preliminar") else "")
    if p["estilo"] == "itens":
        its = parse_itens(linhas)
        agreg = collections.defaultdict(list)
        for it in its:
            agreg[it["bloco"]].append(" ".join(it["txt"]))
        cmds = {it["bloco"]: it["cmd"] for it in its}
        disc_bloco = {b: classificar(cmds[b], estrito=False) for b in agreg}
        for it in its:
            r = gab.get(it["num"])
            txt = desemendar(" ".join(it["txt"]))
            if r not in ("C", "E"):
                stats["sem_gabarito_ou_anulada"] += 1
                continue
            if DEP_EXTERNA.search(txt) or re.match(r"(Com base n|Na situa|A partir d|Considerando|Nessa|Com rela[cç][aã]o a ess|Em rela[cç][aã]o a ess)", it["cmd"]) or not it["cmd"] or re.search(r"Espa.o livre|--", it["cmd"]):
                stats["dep_externa"] += 1
                continue
            d = disc_bloco.get(it["bloco"])
            if not d:
                if p["id"] in LOTE2:
                    d = "gerais"; stats["disc_provisoria"] += 1
                else:
                    stats["sem_disciplina"] += 1
                    continue
            saida.append(dict(tipo="CE", origem="CONCURSO", disciplina=d, enunciado=desemendar(it["cmd"]) or "Julgue o item a seguir.",
                              assertiva=txt, gabarito=r, banca=p["banca"], ano=p["ano"], fonte=fonte, cargo=cargo,
                              concurso=dict(orgao=p["orgao"], cargo=cargo, ano=p["ano"]), temas=[]))
        return saida, stats
    qs = parse_questao(linhas) if p["estilo"] == "questao" else parse_numlinha(desdobra_alt_2col(linhas) if p.get("minusc") else linhas, alt_re=ALT_M if p.get("minusc") else (ALT_COLCH if p.get("colch") else ALT_P), num=p.get("num", "alone"), tolera=p.get("tolera", False), fim="ABCDE"[p.get("nalt", 5) - 1])
    for q in qs:
        stats["lidas"] += 1
        letras = [a for a, _ in q["alts"]]
        if letras != list("ABCDE"[:p.get("nalt", 5)]) or any(not t for _, t in q["alts"]) or len(q["enun"]) < 15:
            stats["malformada"] += 1
            continue
        com = None
        if p["gab"] == "justificativa":
            r = gab_justificativa(q.get("just", ""))
            com = fmt_just(q["just"]) if q.get("just") else None
        else:
            r = gab.get(q["num"])
        if r not in list("ABCDE"):
            stats["sem_gabarito_ou_anulada"] += 1
            continue
        if DEP_EXTERNA.search(q["enun"] + " " + " ".join(t for _, t in q["alts"])):
            stats["dep_externa"] += 1
            continue
        d = q["disc"] if q.get("disc") else classificar(q["enun"] + " " + " ".join(t for _, t in q["alts"]))
        if isinstance(d, str) and d.startswith("MISTO:"):
            cand = d[6:].split(",")
            d = classificar(q["enun"] + " " + " ".join(t for _, t in q["alts"]), estrito=False)
            if d not in cand:
                d = None
        if d is None or d in ("", "FORA"):
            if p["id"] in LOTE2:
                d = "gerais"; stats["disc_provisoria"] += 1
            else:
                stats["sem_disciplina_ou_fora_do_escopo"] += 1
                continue
        saida.append(dict(tipo="ME", origem="CONCURSO", disciplina=d, enunciado=q["enun"],
                          alternativas=[dict(letra=a, texto=t, correta=(a == r)) for a, t in q["alts"]],
                          banca=p["banca"], ano=p["ano"], fonte=fonte, cargo=cargo,
                          concurso=dict(orgao=p["orgao"], cargo=cargo, ano=p["ano"]), temas=[],
                          **({"comentario": com[:6000]} if com else {})))
    return saida, stats

def main():
    base, outdir = sys.argv[1], sys.argv[2]
    os.makedirs(outdir, exist_ok=True)
    so = sys.argv[3] if len(sys.argv) > 3 else None
    lista = PROVAS_INV if "--inv" in sys.argv else PROVAS
    sys.argv = [a for a in sys.argv if a != "--inv"]
    so = sys.argv[3] if len(sys.argv) > 3 else None
    for p in lista:
        if so and so not in p["id"]:
            continue
        try:
            dados, st = montar(p, base)
        except Exception as e:  # noqa
            print(f"{p['id']}: ERRO {e}")
            continue
        with open(os.path.join(outdir, p["id"] + ".json"), "w", encoding="utf-8") as f:
            json.dump(dados, f, ensure_ascii=False, indent=1)
        disc = collections.Counter(d["disciplina"] for d in dados)
        print(f"{p['id']}: {len(dados)} questões | {dict(st)} | {dict(disc)}" + (" | GABARITO PRELIMINAR" if p.get("preliminar") else ""))

if __name__ == "__main__":
    main()
