import { PrismaClient } from "@prisma/client";

const g = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = g.prisma ?? new PrismaClient({ log: ["error"] });
if (process.env.NODE_ENV !== "production") g.prisma = prisma;

export function json<T>(s: string | null | undefined, fallback: T): T {
  if (!s) return fallback;
  try { return JSON.parse(s) as T; } catch { return fallback; }
}

export async function audit(userId: string | null, acao: string, entidade: string, entidadeId?: string, detalhes?: unknown) {
  try {
    await prisma.auditLog.create({
      data: { userId, acao, entidade, entidadeId, detalhes: detalhes ? JSON.stringify(detalhes).slice(0, 4000) : null },
    });
  } catch (e) {
    console.error("[audit] falha ao registrar log", e);
  }
}
