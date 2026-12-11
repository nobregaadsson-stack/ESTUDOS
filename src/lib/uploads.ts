import "server-only";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const DIR = path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./uploads");
const MAX = 20 * 1024 * 1024;

export async function salvarPdf(file: File, pasta: string) {
  if (file.size > MAX) throw new Error("Arquivo acima de 20 MB.");
  const buf = Buffer.from(await file.arrayBuffer());
  if (buf.subarray(0, 5).toString() !== "%PDF-") throw new Error("O arquivo enviado não é um PDF válido.");
  const sub = pasta.replace(/[^a-zA-Z0-9_-]/g, "");
  await mkdir(path.join(DIR, sub), { recursive: true });
  const nome = `${randomUUID()}.pdf`;
  await writeFile(path.join(DIR, sub, nome), buf);
  return { rel: `${sub}/${nome}`, buf };
}

function seguro(rel: string) {
  const p = path.resolve(DIR, rel);
  if (!p.startsWith(DIR + path.sep)) throw new Error("Caminho inválido.");
  return p;
}
export const lerArquivo = (rel: string) => readFile(seguro(rel));
export const apagarArquivo = (rel: string) => unlink(seguro(rel)).catch(() => {});
