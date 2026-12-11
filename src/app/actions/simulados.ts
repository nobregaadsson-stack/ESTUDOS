"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma, json } from "@/lib/db";
import { buscarQuestoes, type FiltrosQuestao } from "@/lib/questoes";
import { registrarResposta, avancarAtividades } from "@/lib/estudo";

export async function criarSimulado(_: { erro?: string } | undefined, fd: FormData): Promise<{ erro?: string } | undefined> {
  const user = await requireUser();
  const n = Math.min(120, Math.max(5, Number(fd.get("quantidade") || 20)));
  const filtros: FiltrosQuestao = { modo: "aleatorio", limite: String(n) };
  for (const k of ["lei", "disciplina", "banca", "dificuldade", "origem", "tema", "situacao", "concurso"] as const) {
    const v = String(fd.get(k) || "");
    if (v) filtros[k] = v;
  }
  const { itens } = await buscarQuestoes(user.id, filtros);
  if (itens.length === 0) return { erro: "Nenhuma questão encontrada com esses filtros." };
  const duracao = Number(fd.get("duracao") || 0);
  const s = await prisma.simulado.create({
    data: {
      userId: user.id,
      titulo: String(fd.get("titulo") || `Simulado de ${new Date().toLocaleDateString("pt-BR")}`).slice(0, 120),
      configJson: JSON.stringify({ ...filtros, solicitadas: n }),
      questaoIds: JSON.stringify(itens.map((q) => q.id)),
      duracaoMin: duracao > 0 ? duracao : null,
    },
  });
  redirect(`/simulados/${s.id}`);
}

async function meu(id: string) {
  const user = await requireUser();
  const s = await prisma.simulado.findFirst({ where: { id, userId: user.id } });
  if (!s) throw new Error("Simulado não encontrado.");
  return { user, s };
}

export async function salvarSimulado(id: string, respostas: Record<string, string>, marcadas: string[], tempoSeg: number) {
  const { s } = await meu(id);
  if (s.status !== "EM_ANDAMENTO") return { ok: false };
  const ids = new Set(json<string[]>(s.questaoIds, []));
  const resp = Object.fromEntries(Object.entries(respostas).filter(([k, v]) => ids.has(k) && typeof v === "string" && v.length <= 2));
  await prisma.simulado.update({ where: { id }, data: { respostasJson: JSON.stringify(resp), marcadasJson: JSON.stringify(marcadas.filter((m) => ids.has(m))), tempoUsadoSeg: Math.max(s.tempoUsadoSeg, Math.round(tempoSeg)) } });
  return { ok: true };
}

export async function finalizarSimulado(id: string, respostas: Record<string, string>, marcadas: string[], tempoSeg: number) {
  const { user, s } = await meu(id);
  if (s.status === "FINALIZADO") return;
  await salvarSimulado(id, respostas, marcadas, tempoSeg);
  const atual = await prisma.simulado.findUniqueOrThrow({ where: { id } });
  const ids = json<string[]>(atual.questaoIds, []);
  const resp = json<Record<string, string>>(atual.respostasJson, {});
  const qs = await prisma.questao.findMany({ where: { id: { in: ids } }, select: { id: true, tipo: true, gabaritoCE: true, alternativas: { where: { correta: true }, select: { letra: true } } } });
  const gab = new Map(qs.map((q) => [q.id, q.tipo === "CE" ? q.gabaritoCE ?? "" : q.alternativas[0]?.letra ?? ""]));
  let acertos = 0;
  const respondidas = Object.keys(resp).length;
  const tempoMedio = respondidas ? atual.tempoUsadoSeg / respondidas : 60;
  for (const qid of ids) {
    const r = resp[qid];
    if (!r) continue;
    const correta = r === gab.get(qid);
    if (correta) acertos++;
    await registrarResposta({ userId: user.id, questaoId: qid, resposta: r, correta, tempoSeg: Math.round(tempoMedio), modo: "SIMULADO", simuladoId: id });
  }
  await prisma.simulado.update({ where: { id }, data: { status: "FINALIZADO", fim: new Date(), nota: ids.length ? acertos / ids.length : 0 } });
  await prisma.estudoLog.create({ data: { userId: user.id, tipo: "SIMULADO", refId: id, minutos: 0 } });
  await avancarAtividades(user.id, "SIMULADO", null, null);
  revalidatePath("/simulados");
  revalidatePath("/");
}

export async function excluirSimulado(fd: FormData) {
  const user = await requireUser();
  await prisma.simulado.deleteMany({ where: { id: String(fd.get("id")), userId: user.id, status: "EM_ANDAMENTO" } });
  revalidatePath("/simulados");
}
