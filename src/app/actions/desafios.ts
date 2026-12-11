"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { addDias, inicioDoDia } from "@/lib/dates";
import { TIPOS_DESAFIO } from "@/lib/desafios";

export async function participar(fd: FormData) {
  const u = await requireUser();
  const d = await prisma.desafio.findFirst({ where: { id: String(fd.get("id")), OR: [{ publico: true }, { criadorId: u.id }] } });
  if (!d) return;
  const ativo = await prisma.desafioParticipacao.findFirst({ where: { desafioId: d.id, userId: u.id, status: "ATIVO" } });
  if (ativo) return;
  const inicio = inicioDoDia();
  await prisma.desafioParticipacao.create({ data: { desafioId: d.id, userId: u.id, inicio, fim: new Date(addDias(inicio, d.dias).getTime() - 1) } });
  revalidatePath("/desafios");
}

export async function abandonar(fd: FormData) {
  const u = await requireUser();
  await prisma.desafioParticipacao.updateMany({ where: { id: String(fd.get("id")), userId: u.id, status: "ATIVO" }, data: { status: "ABANDONADO" } });
  revalidatePath("/desafios");
}

export async function criarDesafio(fd: FormData) {
  const u = await requireUser();
  const tipo = String(fd.get("tipo"));
  if (!TIPOS_DESAFIO[tipo]) return;
  const dias = Math.min(365, Math.max(1, Number(fd.get("dias") || 7)));
  const metaDiaria = TIPOS_DESAFIO[tipo].diaria ? Math.max(1, Number(fd.get("metaDiaria") || 10)) : null;
  const meta = TIPOS_DESAFIO[tipo].diaria ? dias : Math.max(1, Number(fd.get("meta") || 10));
  const titulo = String(fd.get("titulo") || "").trim().slice(0, 100) || `${TIPOS_DESAFIO[tipo].label} — ${dias} dias`;
  const d = await prisma.desafio.create({ data: { titulo, descricao: String(fd.get("descricao") || "").slice(0, 300) || null, tipo, meta, metaDiaria, dias, disciplinaId: String(fd.get("disciplinaId") || "") || null, publico: fd.get("publico") === "on", criadorId: u.id } });
  const inicio = inicioDoDia();
  await prisma.desafioParticipacao.create({ data: { desafioId: d.id, userId: u.id, inicio, fim: new Date(addDias(inicio, dias).getTime() - 1) } });
  revalidatePath("/desafios");
}
