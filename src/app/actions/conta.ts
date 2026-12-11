"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser, verifyPassword, destroySession } from "@/lib/auth";
import { prisma, audit } from "@/lib/db";
import { apagarArquivo } from "@/lib/uploads";
import type { FormState } from "./auth";

export async function salvarPerfil(_: FormState, fd: FormData): Promise<FormState> {
  const u = await requireUser();
  const name = String(fd.get("name") || "").trim().slice(0, 100);
  const nickRaw = String(fd.get("nickname") || "").trim();
  if (!name) return { error: "Informe seu nome." };
  if (nickRaw && !/^[\p{L}\p{N}_.-]{3,24}$/u.test(nickRaw)) return { error: "Apelido: 3 a 24 caracteres (letras, números, _ . -)." };
  if (nickRaw && (await prisma.user.findFirst({ where: { nickname: nickRaw, id: { not: u.id } } }))) return { error: "Este apelido já está em uso." };
  const cor = (k: string) => { const v = String(fd.get(k) || ""); return /^#[0-9a-f]{6}$/i.test(v) ? v : undefined; };
  const hl = Object.fromEntries((["hl-red", "hl-blue", "hl-gold", "hl-user"] as const).map((k) => [k, cor(k)]).filter(([, v]) => v));
  const theme = ["light", "dark", "system"].includes(String(fd.get("theme"))) ? String(fd.get("theme")) : "system";
  const int = (k: string, min: number, max: number, def: number) => Math.min(max, Math.max(min, Number(fd.get(k) || def)));
  await prisma.user.update({
    where: { id: u.id },
    data: {
      name, nickname: nickRaw || null, theme, showInRanking: fd.get("showInRanking") === "on",
      highlightJson: fd.get("resetCores") === "on" ? "{}" : JSON.stringify(hl),
      metaQuestoesDia: int("metaQuestoesDia", 1, 1000, 30), metaMinutosDia: int("metaMinutosDia", 10, 1440, 120), metaArtigosDia: int("metaArtigosDia", 1, 500, 20),
    },
  });
  revalidatePath("/", "layout");
  return { ok: "Preferências salvas." };
}

export async function excluirConta(_: FormState, fd: FormData): Promise<FormState> {
  const u = await requireUser();
  if (String(fd.get("confirmacao")) !== "EXCLUIR") return { error: "Digite EXCLUIR para confirmar." };
  if (!(await verifyPassword(String(fd.get("senha") || ""), u.passwordHash))) return { error: "Senha incorreta." };
  if (u.role === "ADMIN" && (await prisma.user.count({ where: { role: "ADMIN", ativo: true } })) <= 1) return { error: "Você é o único administrador. Promova outro usuário antes de excluir a conta." };
  const arquivos = await prisma.material.findMany({ where: { ownerId: u.id, arquivoUrl: { not: null } }, select: { arquivoUrl: true } });
  await audit(null, "EXCLUIR_CONTA", "User", u.id, { motivo: "Solicitação do titular (LGPD art. 18, VI)" });
  await destroySession();
  await prisma.user.delete({ where: { id: u.id } });
  for (const a of arquivos) if (a.arquivoUrl) await apagarArquivo(a.arquivoUrl);
  redirect("/login?excluida=1");
}

export async function marcarNotificacoes(fd: FormData) {
  const u = await requireUser();
  const id = String(fd.get("id") || "");
  await prisma.notificacao.updateMany({ where: { userId: u.id, ...(id ? { id } : {}) }, data: { lida: true } });
  revalidatePath("/notificacoes");
  revalidatePath("/", "layout");
}
