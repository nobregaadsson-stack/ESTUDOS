"use client";
import { useRouter } from "next/navigation";
import { Timer } from "lucide-react";
import type { DadosSessao } from "@/lib/cronometro";
import { useCronometro } from "./provider";

/** Inicia o cronômetro já preenchido (usado nas atividades do cronograma). */
export function BotaoCronometrar({ dados }: { dados: DadosSessao }) {
  const { sessao, iniciar, ocupado } = useCronometro();
  const router = useRouter();
  return (
    <button type="button" className="btn btn-sm btn-ghost" disabled={ocupado} title={sessao ? "Já há um cronômetro aberto" : "Cronometrar esta atividade"} aria-label="Cronometrar esta atividade"
      onClick={async () => { if (sessao) router.push("/cronometro"); else await iniciar(dados); }}>
      <Timer size={14} />
    </button>
  );
}
