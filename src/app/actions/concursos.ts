"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole, isStaff } from "@/lib/auth";
import { prisma, audit, json } from "@/lib/db";
import { resolverDiploma } from "@/lib/diplomas";
import { salvarPdf } from "@/lib/uploads";
import { textoDoPdf, propostaHeuristica, type PropostaEdital } from "@/lib/edital";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim() || null;
const n = (fd: FormData, k: string) => (fd.get(k) ? Number(fd.get(k)) : null);
const data = (v: string | null) => (v ? new Date(`${v}T00:00:00-03:00`) : null);

export async function salvarConcurso(fd: FormData) {
  const u = await requireRole();
  const id = s(fd, "id");
  const dados = {
    orgao: s(fd, "orgao") ?? "Órgão não informado", cargo: s(fd, "cargo") ?? "Cargo não informado", carreira: s(fd, "carreira") ?? "OUTRA",
    bancaId: s(fd, "bancaId"), ano: n(fd, "ano"), dataEdital: data(s(fd, "dataEdital")), dataProva: data(s(fd, "dataProva")), vagas: n(fd, "vagas"), uf: s(fd, "uf"), observacoes: s(fd, "observacoes"),
  };
  if (id) {
    if (!isStaff(u)) return;
    await prisma.concurso.update({ where: { id }, data: dados });
    await audit(u.id, "EDITAR", "Concurso", id);
    revalidatePath(`/concursos/${id}`);
    redirect(`/concursos/${id}`);
  }
  const c = await prisma.concurso.create({ data: dados });
  await audit(u.id, "CRIAR", "Concurso", c.id);
  redirect(`/concursos/${c.id}`);
}

export async function excluirConcurso(fd: FormData) {
  const u = await requireRole();
  if (!isStaff(u)) return;
  const id = String(fd.get("id"));
  await prisma.$transaction([
    prisma.questao.updateMany({ where: { concursoId: id }, data: { concursoId: null } }),
    prisma.cronograma.updateMany({ where: { concursoId: id }, data: { concursoId: null } }),
    prisma.material.updateMany({ where: { concursoId: id }, data: { concursoId: null } }),
    prisma.perfilEstudo.updateMany({ where: { concursoId: id }, data: { concursoId: null } }),
    prisma.doutrina.updateMany({ where: { concursoId: id }, data: { concursoId: null } }),
    prisma.concurso.delete({ where: { id } }),
  ]);
  await audit(u.id, "EXCLUIR", "Concurso", id);
  redirect("/concursos");
}

export async function definirMeuConcurso(fd: FormData) {
  const u = await requireRole();
  const id = String(fd.get("id"));
  const c = await prisma.concurso.findUnique({ where: { id } });
  if (!c) return;
  await prisma.perfilEstudo.upsert({ where: { userId: u.id }, create: { userId: u.id, concursoId: id, carreira: c.carreira, bancaId: c.bancaId }, update: { concursoId: id, carreira: c.carreira, bancaId: c.bancaId } });
  revalidatePath(`/concursos/${id}`);
}

export async function importarEdital(_: { erro?: string } | undefined, fd: FormData): Promise<{ erro?: string } | undefined> {
  const u = await requireRole();
  const concursoId = String(fd.get("concursoId"));
  const arq = fd.get("arquivo");
  if (!(arq instanceof File) || !arq.size) return { erro: "Selecione o PDF do edital." };
  let rel: string, texto: string;
  try {
    const sv = await salvarPdf(arq, "editais");
    rel = sv.rel;
    texto = (await textoDoPdf(sv.buf)).texto;
  } catch (e) { return { erro: e instanceof Error ? e.message : "Falha ao ler o PDF." }; }
  if (texto.trim().length < 200) return { erro: "Não foi possível extrair texto do PDF (pode ser um documento digitalizado sem OCR)." };
  const proposta: PropostaEdital = await propostaHeuristica(texto);
  const ed = await prisma.edital.create({ data: { concursoId, arquivoUrl: rel, textoExtraido: texto.slice(0, 500000), extracaoJson: JSON.stringify(proposta), status: "EXTRAIDO", createdById: u.id } });
  await audit(u.id, "IMPORTAR", "Edital", ed.id, { metodo: proposta.metodo });
  redirect(`/concursos/${concursoId}/edital/${ed.id}`);
}

export async function confirmarEdital(fd: FormData) {
  const u = await requireRole();
  const id = String(fd.get("editalId"));
  const ed = await prisma.edital.findUnique({ where: { id } });
  if (!ed || (ed.createdById !== u.id && !isStaff(u))) return;
  const discs = fd.getAll("disc").map(String).filter(Boolean);
  const leis = fd.getAll("lei").map(String).filter(Boolean);
  // Leis informadas por número (qualquer norma do acervo): "Lei 8.112/1990: 1-50"
  for (const linha of String(fd.get("outrasLeis") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 60)) {
    const [ref, arts] = linha.split(/:\s*(?:arts?\.?\s*)?/i);
    const d = await resolverDiploma(ref);
    if (!d) continue;
    if (!leis.includes(d.id)) leis.push(d.id);
    if (arts && !fd.get(`art_${d.id}`)) fd.set(`art_${d.id}`, arts.trim());
  }
  await prisma.$transaction([
    prisma.editalDisciplina.deleteMany({ where: { editalId: id } }),
    prisma.editalLei.deleteMany({ where: { editalId: id } }),
    ...[...new Set(discs)].map((d) => prisma.editalDisciplina.create({ data: { editalId: id, disciplinaId: d, peso: Number(fd.get(`peso_${d}`) || 1), numQuestoes: fd.get(`nq_${d}`) ? Number(fd.get(`nq_${d}`)) : null, conteudo: String(fd.get(`ct_${d}`) || "") || null } })),
    ...[...new Set(leis)].map((l) => prisma.editalLei.create({ data: { editalId: id, diplomaId: l, artigos: String(fd.get(`art_${l}`) || "") || null } })),
    prisma.edital.update({ where: { id }, data: { status: "CONFIRMADO", confirmadoEm: new Date() } }),
  ]);
  const dp = s(fd, "dataProva");
  const proposta = json<PropostaEdital | null>(ed.extracaoJson, null);
  const banca = proposta?.banca ? await prisma.banca.findUnique({ where: { sigla: proposta.banca.toUpperCase() } }) : null;
  const conc = await prisma.concurso.findUnique({ where: { id: ed.concursoId } });
  await prisma.concurso.update({ where: { id: ed.concursoId }, data: { ...(dp ? { dataProva: data(dp) } : {}), ...(banca && !conc?.bancaId ? { bancaId: banca.id } : {}) } });
  await audit(u.id, "CONFIRMAR", "Edital", id);
  revalidatePath(`/concursos/${ed.concursoId}`);
  redirect(`/concursos/${ed.concursoId}?confirmado=1`);
}
