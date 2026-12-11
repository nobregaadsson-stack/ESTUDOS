"use client";
import { useActionState } from "react";
import { importarEdital } from "@/app/actions/concursos";

export function EditalUpload({ concursoId }: { concursoId: string }) {
  const [estado, action, pending] = useActionState(importarEdital, undefined);
  return (
    <form action={action} className="card space-y-3">
      <input type="hidden" name="concursoId" value={concursoId} />
      {estado?.erro && <p className="rounded-lg px-3 py-2 text-sm badge-red">{estado.erro}</p>}
      <label className="block space-y-1"><span className="label">PDF do edital (até 20 MB)</span><input type="file" name="arquivo" accept="application/pdf" className="input" required /></label>
      <p className="text-xs faint">Os dados extraídos não são aplicados diretamente: você revisa e confirma cada disciplina e lei antes.</p>
      <button className="btn btn-primary" disabled={pending}>{pending ? "Lendo o edital…" : "Importar edital"}</button>
    </form>
  );
}
