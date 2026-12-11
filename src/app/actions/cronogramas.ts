"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma, audit } from "@/lib/db";
import { gerarCronograma, reprogramarPendentes, type ConfigCronograma } from "@/lib/cronograma";
import { addDias, diaKey } from "@/lib/dates";
import { dataDeKey } from "@/lib/cronograma-ui";
import { verificarConquistas } from "@/lib/estudo";

export type EstadoForm = { erro?: string } | undefined;

export async function criarCronograma(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const user = await requireUser();
  const disciplinas = fd.getAll("disc").map(String).map((id) => ({
    disciplinaId: id,
    peso: Math.max(0.5, Number(fd.get(`peso_${id}`) || 1)),
    nivel: Number(fd.get(`nivel_${id}`) || 2),
    prioritaria: fd.get(`prio_${id}`) === "on",
  }));
  const diplomas = fd.getAll("dip").map(String).map((id) => ({
    diplomaId: id,
    de: fd.get(`de_${id}`) ? Number(fd.get(`de_${id}`)) : null,
    ate: fd.get(`ate_${id}`) ? Number(fd.get(`ate_${id}`)) : null,
  }));
  const diasSemana = fd.getAll("dia").map(Number);
  const tipo = fd.get("tipo") === "RETA_FINAL" ? "RETA_FINAL" : "EXTENSIVO";
  const cfg: ConfigCronograma = {
    nome: String(fd.get("nome") || (tipo === "RETA_FINAL" ? "Reta Final" : "Projeto Extensivo")).slice(0, 120),
    tipo,
    concursoId: String(fd.get("concursoId") || "") || null,
    bancaId: String(fd.get("bancaId") || "") || null,
    dataInicio: String(fd.get("dataInicio") || diaKey()),
    dataProva: String(fd.get("dataProva") || "") || null,
    diasReta: fd.get("diasReta") ? Number(fd.get("diasReta")) : null,
    horasDia: Math.min(16, Math.max(0.5, Number(fd.get("horasDia") || 3))),
    diasSemana,
    disciplinas,
    diplomas,
    ciclosRevisao: fd.getAll("ciclo").map(Number).filter((n) => n > 0),
  };
  if (!diplomas.length) return { erro: "Selecione ao menos uma lei com texto disponível." };
  if (!diasSemana.length) return { erro: "Selecione ao menos um dia da semana." };
  if (cfg.dataProva && cfg.dataProva <= cfg.dataInicio) return { erro: "A data da prova deve ser posterior ao início." };
  // disciplinas das leis escolhidas entram com peso padrão se não marcadas
  const dips = await prisma.diploma.findMany({ where: { id: { in: diplomas.map((d) => d.diplomaId) } }, select: { disciplinaId: true } });
  for (const d of dips) if (!cfg.disciplinas.some((x) => x.disciplinaId === d.disciplinaId)) cfg.disciplinas.push({ disciplinaId: d.disciplinaId, peso: 1, nivel: 2, prioritaria: false });
  let id: string;
  try {
    const c = await gerarCronograma(user.id, cfg);
    id = c.id;
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Falha ao gerar o cronograma." };
  }
  // salva preferências no perfil
  await prisma.perfilEstudo.upsert({
    where: { userId: user.id },
    create: { userId: user.id, horasDia: cfg.horasDia, diasSemana: diasSemana.join(","), concursoId: cfg.concursoId, bancaId: cfg.bancaId, nivelJson: JSON.stringify(Object.fromEntries(cfg.disciplinas.map((d) => [d.disciplinaId, d.nivel]))) },
    update: { horasDia: cfg.horasDia, diasSemana: diasSemana.join(","), concursoId: cfg.concursoId, bancaId: cfg.bancaId, nivelJson: JSON.stringify(Object.fromEntries(cfg.disciplinas.map((d) => [d.disciplinaId, d.nivel]))) },
  });
  await audit(user.id, "CRIAR", "Cronograma", id, { tipo: cfg.tipo });
  revalidatePath("/");
  redirect(`/cronogramas/${id}`);
}

async function minha(atividadeId: string) {
  const user = await requireUser();
  const a = await prisma.atividade.findFirst({ where: { id: atividadeId, cronograma: { userId: user.id } } });
  if (!a) throw new Error("Atividade não encontrada.");
  return { user, a };
}

export async function definirStatusAtividade(fd: FormData) {
  const id = String(fd.get("id"));
  const status = String(fd.get("status"));
  if (!["PENDENTE", "EM_ANDAMENTO", "CONCLUIDA", "NAO_REALIZADA"].includes(status)) return;
  const { a, user } = await minha(id);
  await prisma.atividade.update({ where: { id }, data: { status, concluidaEm: status === "CONCLUIDA" ? new Date() : null, progresso: status === "CONCLUIDA" ? Math.max(a.progresso, a.meta) : a.progresso } });
  if (status === "CONCLUIDA") await verificarConquistas(user.id);
  revalidatePath(`/cronogramas/${a.cronogramaId}`);
  revalidatePath("/");
}

export async function reprogramar(fd: FormData) {
  const user = await requireUser();
  const id = String(fd.get("id"));
  const n = await reprogramarPendentes(user.id, id);
  await audit(user.id, "REPROGRAMAR", "Cronograma", id, { atividades: n });
  revalidatePath(`/cronogramas/${id}`);
  revalidatePath("/");
}

export async function ativarCronograma(fd: FormData) {
  const user = await requireUser();
  const id = String(fd.get("id"));
  await prisma.cronograma.updateMany({ where: { userId: user.id }, data: { ativo: false } });
  await prisma.cronograma.updateMany({ where: { id, userId: user.id }, data: { ativo: true } });
  revalidatePath("/cronogramas");
  revalidatePath("/");
}

export async function excluirCronograma(fd: FormData) {
  const user = await requireUser();
  const id = String(fd.get("id"));
  await prisma.cronograma.deleteMany({ where: { id, userId: user.id } });
  await audit(user.id, "EXCLUIR", "Cronograma", id);
  revalidatePath("/cronogramas");
  redirect("/cronogramas");
}

export async function concluirRevisaoForm(fd: FormData) {
  const { concluirRevisao } = await import("./legislacao");
  await concluirRevisao(String(fd.get("id")));
}

// ── Edição do cronograma e das atividades ───────────────────────────────────

async function meuCronograma(id: string) {
  const user = await requireUser();
  const c = await prisma.cronograma.findFirst({ where: { id, userId: user.id } });
  if (!c) throw new Error("Cronograma não encontrado.");
  return { user, c };
}

function atualizar(cronogramaId: string) {
  revalidatePath(`/cronogramas/${cronogramaId}`);
  revalidatePath("/cronogramas");
  revalidatePath("/");
}

export async function editarCronograma(fd: FormData) {
  const { user, c } = await meuCronograma(String(fd.get("id")));
  const nome = String(fd.get("nome") || "").trim().slice(0, 120) || c.nome;
  const dataProva = dataDeKey(String(fd.get("dataProva") || ""));
  const horas = Number(fd.get("horasDia"));
  await prisma.cronograma.update({ where: { id: c.id }, data: { nome, dataProva, ...(horas >= 0.5 && horas <= 16 ? { horasDia: horas } : {}) } });
  await audit(user.id, "EDITAR", "Cronograma", c.id, { nome });
  atualizar(c.id);
}

export async function adiarAtividade(fd: FormData) {
  const { a } = await minha(String(fd.get("id")));
  const dias = Math.min(30, Math.max(1, Number(fd.get("dias") || 1)));
  if (a.status === "CONCLUIDA" || a.status === "REPROGRAMADA") return;
  await prisma.atividade.update({ where: { id: a.id }, data: { data: addDias(a.data, dias), status: a.status === "NAO_REALIZADA" ? "PENDENTE" : a.status } });
  atualizar(a.cronogramaId);
}

export async function moverAtividade(fd: FormData) {
  const { a } = await minha(String(fd.get("id")));
  const d = dataDeKey(String(fd.get("data") || ""));
  if (!d || a.status === "REPROGRAMADA") return;
  await prisma.atividade.update({ where: { id: a.id }, data: { data: d, status: a.status === "NAO_REALIZADA" ? "PENDENTE" : a.status } });
  atualizar(a.cronogramaId);
}

export async function registrarProgresso(fd: FormData) {
  const { a, user } = await minha(String(fd.get("id")));
  if (a.status === "REPROGRAMADA") return;
  const prog = Math.max(0, Math.round(Number(fd.get("progresso") || 0)));
  const completa = a.meta > 0 && prog >= a.meta;
  const status = completa ? "CONCLUIDA" : prog > 0 ? "EM_ANDAMENTO" : "PENDENTE";
  await prisma.atividade.update({ where: { id: a.id }, data: { progresso: a.meta > 0 ? Math.min(prog, a.meta) : prog, status, concluidaEm: completa ? new Date() : null } });
  if (completa) await verificarConquistas(user.id);
  atualizar(a.cronogramaId);
}

export async function adicionarAtividade(fd: FormData) {
  const { c } = await meuCronograma(String(fd.get("cronogramaId")));
  const titulo = String(fd.get("titulo") || "").trim().slice(0, 160);
  const tipo = String(fd.get("tipo") || "LEITURA");
  const data = dataDeKey(String(fd.get("data") || ""));
  if (!titulo || !data || !["LEITURA", "QUESTOES", "MAPA", "FLASHCARDS", "JURISPRUDENCIA", "REVISAO", "SIMULADO"].includes(tipo)) return;
  const disciplinaId = String(fd.get("disciplinaId") || "") || null;
  await prisma.atividade.create({ data: {
    cronogramaId: c.id, data, dataOriginal: data, tipo, titulo, descricao: String(fd.get("descricao") || "").trim().slice(0, 500) || null,
    minutos: Math.min(480, Math.max(5, Math.round(Number(fd.get("minutos") || 30)))), meta: Math.max(0, Math.round(Number(fd.get("meta") || 0))), disciplinaId,
  } });
  atualizar(c.id);
}

export async function excluirAtividade(fd: FormData) {
  const { a, user } = await minha(String(fd.get("id")));
  await prisma.atividade.delete({ where: { id: a.id } });
  await audit(user.id, "EXCLUIR", "Atividade", a.id, { titulo: a.titulo });
  atualizar(a.cronogramaId);
}

/** Tempo medido pelo cronômetro: soma nos minutos estudados do dia e marca a atividade como em andamento. */
export async function registrarTempoEstudo(minutos: number, atividadeId?: string | null) {
  const user = await requireUser();
  const min = Math.min(600, Math.max(0, Math.round(minutos)));
  if (min < 1) return;
  const dia = diaKey();
  await prisma.estatisticaDiaria.upsert({ where: { userId_dia: { userId: user.id, dia } }, create: { userId: user.id, dia, minutos: min }, update: { minutos: { increment: min } } });
  if (atividadeId) {
    const a = await prisma.atividade.findFirst({ where: { id: atividadeId, cronograma: { userId: user.id } } });
    if (a && a.status === "PENDENTE") await prisma.atividade.update({ where: { id: a.id }, data: { status: "EM_ANDAMENTO" } });
    if (a) atualizar(a.cronogramaId);
  }
  revalidatePath("/cronogramas");
  revalidatePath("/estatisticas");
}
