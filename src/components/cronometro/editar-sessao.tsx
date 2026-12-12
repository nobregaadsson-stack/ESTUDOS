"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { DadosSessao } from "@/lib/cronometro";
import { editarSessaoSalva, excluirSessaoSalva } from "@/app/actions/cronometro";
import { CamposSessao } from "./campos";
import { useCronometro } from "./provider";

export function EditarSessao({ id, inicial }: { id: string; inicial: DadosSessao }) {
  const { disciplinas } = useCronometro();
  const router = useRouter();
  const [dados, setDados] = useState(inicial);
  const [salvo, setSalvo] = useState(false);
  const [pendente, iniciar] = useTransition();
  return (
    <div className="space-y-3">
      <CamposSessao valores={dados} disciplinas={disciplinas} onMudar={(d) => { setDados((x) => ({ ...x, ...d })); setSalvo(false); }} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary" disabled={pendente} onClick={() => iniciar(async () => { await editarSessaoSalva(id, dados); setSalvo(true); router.refresh(); })}>Salvar alterações</button>
        {salvo && <span className="badge badge-green">Alterações salvas</span>}
        <button type="button" className="btn btn-danger ml-auto" disabled={pendente} onClick={() => { if (confirm("Excluir este registro? Esta ação não pode ser desfeita.")) iniciar(async () => { await excluirSessaoSalva(id); router.push("/cronometro/historico"); }); }}>Excluir registro</button>
      </div>
    </div>
  );
}
