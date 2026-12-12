import { Tabs } from "@/components/ui";

export function AbasCronometro({ ativa }: { ativa: "cronometro" | "historico" | "estatisticas" }) {
  return <Tabs active={ativa} items={[
    { key: "cronometro", label: "Cronômetro", href: "/cronometro" },
    { key: "historico", label: "Histórico de Estudos", href: "/cronometro/historico" },
    { key: "estatisticas", label: "Estatísticas de tempo", href: "/cronometro/estatisticas" },
  ]} />;
}
