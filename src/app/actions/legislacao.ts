"use server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { registrarLeitura, registrarGenerico } from "@/lib/estudo";

export async function marcarLido(artigoId: string) {
  const user = await requireUser();
  await registrarLeitura(user.id, artigoId);
  return true;
}

export async function salvarAnotacao(dispositivoId: string, texto: string, id?: string) {
  const user = await requireUser();
  const t = texto.trim().slice(0, 5000);
  if (!t) return null;
  if (id) {
    const a = await prisma.anotacao.findFirst({ where: { id, userId: user.id } });
    if (!a) return null;
    return prisma.anotacao.update({ where: { id }, data: { texto: t } });
  }
  return prisma.anotacao.create({ data: { userId: user.id, dispositivoId, texto: t } });
}

export async function excluirAnotacao(id: string) {
  const user = await requireUser();
  await prisma.anotacao.deleteMany({ where: { id, userId: user.id } });
}

export async function salvarDestaque(dispositivoId: string, trecho: string, slug: string) {
  const user = await requireUser();
  const t = trecho.trim();
  if (t.length < 2 || t.length > 1000) return;
  await prisma.destaqueUsuario.create({ data: { userId: user.id, dispositivoId, trecho: t } });
  revalidatePath(`/legislacao/${slug}`);
}

export async function limparDestaques(dispositivoId: string, slug: string) {
  const user = await requireUser();
  await prisma.destaqueUsuario.deleteMany({ where: { userId: user.id, dispositivoId } });
  revalidatePath(`/legislacao/${slug}`);
}

export async function concluirRevisao(id: string) {
  const user = await requireUser();
  const r = await prisma.revisaoProgramada.findFirst({ where: { id, userId: user.id } });
  if (!r) return;
  await prisma.revisaoProgramada.update({ where: { id }, data: { concluidaEm: new Date() } });
  if (r.dispositivoId) await registrarLeitura(user.id, r.dispositivoId, 2);
  else await registrarGenerico(user.id, "MAPA", r.refId, 3);
  revalidatePath("/cronogramas");
}
