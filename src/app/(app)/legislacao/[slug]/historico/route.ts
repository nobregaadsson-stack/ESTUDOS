import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { prisma, json } from "@/lib/db";
import { findLoose, normalize } from "@/lib/text";
import type { Alteracao } from "@/lib/types";

// Histórico de cobrança de um trecho: questões publicadas vinculadas ao dispositivo que exploraram aquele trecho
// (pelo trecho fundamentador, por alteração relevante ou por conter a própria expressão no texto da assertiva).
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const u = await requireUser();
  const url = new URL(req.url);
  const d = url.searchParams.get("d") ?? "";
  const ini = Number(url.searchParams.get("ini")), fim = Number(url.searchParams.get("fim"));
  const disp = await prisma.dispositivo.findFirst({ where: { id: d, diploma: { slug } }, select: { id: true, texto: true, rotulo: true, artigoId: true } });
  if (!disp || !Number.isFinite(ini) || !Number.isFinite(fim) || fim <= ini) return NextResponse.json({ erro: "Trecho inválido" }, { status: 400 });
  const expressao = disp.texto.slice(ini, fim);
  const nExp = normalize(expressao);
  const sobrepoe = (p: [number, number] | null) => !!p && p[0] < fim && p[1] > ini;

  const qs = await prisma.questao.findMany({
    where: { status: "PUBLICADA", OR: [{ fundamentoId: d }, { dispositivos: { some: { dispositivoId: d } } }] },
    select: {
      id: true, origem: true, ano: true, tipo: true, enunciado: true, assertiva: true, gabaritoCE: true, comentario: true, pegadinha: true,
      fundamentoTrecho: true, alteracoesJson: true, banca: { select: { sigla: true } }, concurso: { select: { orgao: true, cargo: true } },
      alternativas: { select: { letra: true, texto: true, correta: true } },
      respostas: { where: { userId: u.id }, select: { correta: true } },
    },
    take: 300,
  });
  const itens = [];
  for (const q of qs) {
    const alts = json<Alteracao[]>(q.alteracoesJson, []);
    const alteracoes = alts.filter((a) => a.original && !a.original.includes("...") && sobrepoe(findLoose(disp.texto, a.original)));
    const porTrecho = !!q.fundamentoTrecho && sobrepoe(findLoose(disp.texto, q.fundamentoTrecho));
    const texto = q.assertiva ?? q.enunciado;
    const contem = nExp.length >= 4 && normalize(`${q.enunciado} ${q.assertiva ?? ""} ${q.alternativas.map((a) => a.texto).join(" ")}`).includes(nExp);
    if (!alteracoes.length && !porTrecho && !contem) continue;
    itens.push({
      id: q.id, origem: q.origem, banca: q.banca?.sigla ?? null, ano: q.ano, concurso: q.concurso ? `${q.concurso.orgao} — ${q.concurso.cargo}` : null,
      texto: texto.length > 420 ? texto.slice(0, 420) + "…" : texto, gabarito: q.tipo === "CE" ? (q.gabaritoCE === "C" ? "Certo" : "Errado") : q.alternativas.find((a) => a.correta)?.letra ?? null,
      motivo: alteracoes.length ? "alterou o trecho" : porTrecho ? "fundamenta no trecho" : "menciona a expressão",
      alteracoes: alteracoes.slice(0, 3).map((a) => ({ original: a.original, alterado: a.alterado, explicacao: a.explicacao })),
      comentario: q.comentario ? (q.comentario.length > 500 ? q.comentario.slice(0, 500) + "…" : q.comentario) : null, pegadinha: q.pegadinha,
      acertou: q.respostas.length ? q.respostas.filter((r) => r.correta).length / q.respostas.length : null, tentativas: q.respostas.length,
    });
  }
  itens.sort((a, b) => (a.origem === "CONCURSO" ? 0 : 1) - (b.origem === "CONCURSO" ? 0 : 1) || (b.ano ?? 0) - (a.ano ?? 0));
  const resp = itens.filter((i) => i.tentativas > 0);
  const tent = resp.reduce((s, i) => s + i.tentativas, 0), ac = resp.reduce((s, i) => s + (i.acertou ?? 0) * i.tentativas, 0);
  const bancas: Record<string, number> = {};
  itens.forEach((i) => { if (i.banca) bancas[i.banca] = (bancas[i.banca] ?? 0) + 1; });
  return NextResponse.json({
    expressao, dispositivo: disp.rotulo, total: itens.length, bancas, aproveitamento: tent ? ac / tent : null, tentativas: tent,
    anos: [...new Set(itens.map((i) => i.ano).filter(Boolean))].sort(), itens: itens.slice(0, 15),
  });
}
