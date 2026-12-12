import "server-only";
import { readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";

// Os PDFs ficam no banco (modelo Arquivo): a Vercel não tem disco persistente.
// Arquivos antigos gravados em disco (UPLOAD_DIR) continuam legíveis.
const DIR = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./uploads");
// Na Vercel o corpo de uma requisição para função é limitado a 4,5 MB.
const MAX = process.env.VERCEL ? 4 * 1024 * 1024 : 20 * 1024 * 1024;
const PREFIXO = "db:";

export async function salvarPdf(file: File, pasta: string) {
  if (file.size > MAX) throw new Error(`Arquivo acima de ${MAX / 1024 / 1024} MB.`);
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.subarray(0, 5).toString() !== "%PDF-") throw new Error("O arquivo enviado não é um PDF válido.");
  const a = await prisma.arquivo.create({ data: { pasta: pasta.replace(/[^a-zA-Z0-9_-]/g, ""), tamanho: buf.length, dados: buf }, select: { id: true } });
  return { rel: `${PREFIXO}${a.id}`, buf };
}

function seguro(rel: string) {
  const p = path.resolve(DIR, rel);
  if (!p.startsWith(DIR + path.sep)) throw new Error("Caminho inválido.");
  return p;
}

export async function lerArquivo(rel: string): Promise<Buffer> {
  if (rel.startsWith(PREFIXO)) {
    const a = await prisma.arquivo.findUnique({ where: { id: rel.slice(PREFIXO.length) }, select: { dados: true } });
    if (!a) throw new Error("Arquivo não encontrado.");
    return Buffer.from(a.dados);
  }
  return readFile(seguro(rel));
}

export async function apagarArquivo(rel: string) {
  if (rel.startsWith(PREFIXO)) await prisma.arquivo.deleteMany({ where: { id: rel.slice(PREFIXO.length) } });
  else await unlink(seguro(rel)).catch(() => {});
}
