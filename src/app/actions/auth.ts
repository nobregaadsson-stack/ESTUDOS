"use server";
import { redirect } from "next/navigation";
import { randomBytes } from "crypto";
import { prisma, audit } from "@/lib/db";
import { createSession, destroySession, hashPassword, verifyPassword, sha256, requireUser } from "@/lib/auth";

export type FormState = { error?: string; ok?: string } | undefined;

const tentativas = new Map<string, { n: number; ate: number }>();

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const senha = String(fd.get("senha") ?? "");
  const t = tentativas.get(email);
  if (t && t.n >= 5 && t.ate > Date.now()) return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
  const u = await prisma.user.findUnique({ where: { email } });
  if (!u || !u.ativo || !(await verifyPassword(senha, u.passwordHash))) {
    tentativas.set(email, { n: (t?.n ?? 0) + 1, ate: Date.now() + 5 * 60000 });
    return { error: "E-mail ou senha inválidos." };
  }
  tentativas.delete(email);
  await createSession(u.id);
  await audit(u.id, "LOGIN", "User", u.id);
  redirect(String(fd.get("next") || "/"));
}

export async function registrar(_: FormState, fd: FormData): Promise<FormState> {
  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const senha = String(fd.get("senha") ?? "");
  const nickname = String(fd.get("nickname") ?? "").trim() || null;
  if (!fd.get("lgpd")) return { error: "É necessário aceitar a política de privacidade (LGPD)." };
  if (name.length < 2 || !/^\S+@\S+\.\S+$/.test(email)) return { error: "Informe nome e e-mail válidos." };
  if (senha.length < 8 || !/\d/.test(senha) || !/[A-Za-z]/.test(senha)) return { error: "A senha deve ter ao menos 8 caracteres, com letras e números." };
  if (await prisma.user.findUnique({ where: { email } })) return { error: "Já existe uma conta com este e-mail." };
  if (nickname && (await prisma.user.findUnique({ where: { nickname } }))) return { error: "Este apelido já está em uso." };
  const u = await prisma.user.create({ data: { name, email, nickname, passwordHash: await hashPassword(senha), consentLgpdAt: new Date() } });
  await audit(u.id, "REGISTRO", "User", u.id);
  await createSession(u.id);
  redirect("/configuracoes?boasvindas=1");
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function solicitarRecuperacao(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const u = await prisma.user.findUnique({ where: { email } });
  if (u) {
    const token = randomBytes(24).toString("hex");
    await prisma.passwordReset.create({ data: { userId: u.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 3600000) } });
    const link = `${process.env.APP_URL ?? "http://localhost:3000"}/redefinir/${token}`;
    // Sem servidor de e-mail configurado, o link é registrado no log do servidor.
    // Em produção, integre um provedor (SMTP/Resend/Supabase Auth) em src/lib/email.ts.
    console.info(`[recuperação de senha] ${email}: ${link}`);
    await audit(u.id, "SOLICITOU_RECUPERACAO", "User", u.id);
  }
  return { ok: "Se o e-mail estiver cadastrado, enviaremos um link de redefinição válido por 1 hora." };
}

export async function redefinirSenha(_: FormState, fd: FormData): Promise<FormState> {
  const token = String(fd.get("token") ?? "");
  const senha = String(fd.get("senha") ?? "");
  if (senha.length < 8 || !/\d/.test(senha) || !/[A-Za-z]/.test(senha)) return { error: "A senha deve ter ao menos 8 caracteres, com letras e números." };
  const r = await prisma.passwordReset.findUnique({ where: { tokenHash: sha256(token) } });
  if (!r || r.usedAt || r.expiresAt < new Date()) return { error: "Link inválido ou expirado." };
  await prisma.$transaction([
    prisma.user.update({ where: { id: r.userId }, data: { passwordHash: await hashPassword(senha) } }),
    prisma.passwordReset.update({ where: { id: r.id }, data: { usedAt: new Date() } }),
    prisma.session.deleteMany({ where: { userId: r.userId } }),
  ]);
  await audit(r.userId, "REDEFINIU_SENHA", "User", r.userId);
  redirect("/login?redefinida=1");
}

export async function alterarSenha(_: FormState, fd: FormData): Promise<FormState> {
  const u = await requireUser();
  const atual = String(fd.get("atual") ?? ""), nova = String(fd.get("nova") ?? "");
  if (!(await verifyPassword(atual, u.passwordHash))) return { error: "Senha atual incorreta." };
  if (nova.length < 8 || !/\d/.test(nova) || !/[A-Za-z]/.test(nova)) return { error: "A nova senha deve ter ao menos 8 caracteres, com letras e números." };
  await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(nova) } });
  await audit(u.id, "ALTEROU_SENHA", "User", u.id);
  return { ok: "Senha alterada." };
}
