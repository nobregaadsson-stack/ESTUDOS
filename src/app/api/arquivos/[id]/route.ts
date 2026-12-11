import { getUser, isStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { lerArquivo } from "@/lib/uploads";

// Entrega PDFs da biblioteca/editais somente a quem tem acesso.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await getUser();
  if (!u) return new Response("Não autenticado", { status: 401 });
  let rel: string | null = null;
  const m = await prisma.material.findUnique({ where: { id } });
  if (m && (m.publico || m.ownerId === u.id || isStaff(u))) rel = m.arquivoUrl;
  if (!m) {
    const e = await prisma.edital.findUnique({ where: { id } });
    if (e) rel = e.arquivoUrl;
  }
  if (!rel) return new Response("Não encontrado", { status: 404 });
  try {
    const buf = await lerArquivo(rel);
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": "inline", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return new Response("Arquivo indisponível", { status: 404 });
  }
}
