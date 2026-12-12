import type { StatusSessao } from "@/lib/cronometro";

export const ROTULO_STATUS: Record<StatusSessao | "INATIVO", string> = { INATIVO: "Inativo", EM_ANDAMENTO: "Em andamento", PAUSADO: "Pausado", FINALIZADO: "Finalizado" };
const COR = { INATIVO: "var(--text-3)", EM_ANDAMENTO: "var(--good)", PAUSADO: "var(--warn)", FINALIZADO: "var(--ink)" } as const;

export function PontoStatus({ status }: { status: keyof typeof COR }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${status === "EM_ANDAMENTO" ? "cron-ativo" : ""}`} style={{ background: COR[status] }} aria-hidden />;
}
