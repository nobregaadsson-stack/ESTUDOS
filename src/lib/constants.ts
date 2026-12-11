export const ROLES = { STUDENT: "Estudante", EDITOR: "Editor de conteúdo", ADMIN: "Administrador" } as const;

export const ORIGEM_QUESTAO: Record<string, { label: string; cls: string; desc: string }> = {
  CONCURSO: { label: "Aplicada em concurso", cls: "badge-green", desc: "Questão efetivamente aplicada, com banca e concurso identificados." },
  INEDITA: { label: "Inédita (plataforma)", cls: "badge-blue", desc: "Elaborada pela equipe da plataforma. Não foi aplicada em concurso." },
  IA: { label: "Gerada por IA", cls: "badge-purple", desc: "Gerada por inteligência artificial e revisada. Não foi aplicada em concurso." },
};

export const TIPO_ALTERACAO: Record<string, string> = {
  SUBSTITUICAO: "Palavra substituída",
  SUPRESSAO: "Palavra suprimida",
  ACRESCIMO: "Expressão acrescentada",
  PRAZO: "Prazo alterado",
  EXCECAO: "Exceção modificada",
  COMPETENCIA: "Competência alterada",
  REQUISITO: "Condição ou requisito incorreto",
  NUMERO: "Número/quantidade alterado",
};

export const CARREIRAS: Record<string, string> = {
  DELEGADO: "Delegado de Polícia", AGENTE: "Agente de Polícia", ESCRIVAO: "Escrivão", PERITO: "Perito Criminal", POLICIAL_PENAL: "Policial Penal",
  MAGISTRATURA: "Magistratura", MP: "Ministério Público", DEFENSORIA: "Defensoria Pública", PROCURADORIA: "Procuradorias",
  TRIBUNAIS: "Tribunais", FISCAL: "Carreiras fiscais", OUTRA: "Outras",
};

export const TIPOS_ATIVIDADE: Record<string, { label: string; icon: string }> = {
  LEITURA: { label: "Leitura da lei", icon: "📖" },
  QUESTOES: { label: "Questões", icon: "✍️" },
  MAPA: { label: "Mapa mental", icon: "🧠" },
  FLASHCARDS: { label: "Flashcards", icon: "🗂️" },
  JURISPRUDENCIA: { label: "Jurisprudência", icon: "⚖️" },
  REVISAO: { label: "Revisão", icon: "🔁" },
  SIMULADO: { label: "Simulado", icon: "⏱️" },
};

export const STATUS_ATIVIDADE: Record<string, { label: string; cls: string }> = {
  PENDENTE: { label: "Pendente", cls: "badge-gray" },
  EM_ANDAMENTO: { label: "Em andamento", cls: "badge-blue" },
  CONCLUIDA: { label: "Concluída", cls: "badge-green" },
  NAO_REALIZADA: { label: "Não realizada", cls: "badge-red" },
  REPROGRAMADA: { label: "Reprogramada", cls: "badge-amber" },
};

export const CATEGORIAS_TABELA: Record<string, string> = {
  PRAZO_PROCESSUAL: "Prazo processual", PRAZO_ADMINISTRATIVO: "Prazo administrativo", PENA: "Pena (mín./máx.)",
  IDADE: "Idade", PERCENTUAL: "Percentual", QUANTIDADE: "Quantidade", VALOR: "Valor", LIMITE: "Limite legal",
  FRACAO: "Fração de pena / aumento", PRESCRICAO: "Prazo prescricional", REQUISITO_TEMPORAL: "Requisito temporal", QUORUM: "Competência e quórum",
};

export const INCIDENCIA = [
  { min: 0.75, label: "Muito alta incidência", cls: "badge-red" },
  { min: 0.5, label: "Alta incidência", cls: "badge-amber" },
  { min: 0.25, label: "Média incidência", cls: "badge-blue" },
  { min: 0.0001, label: "Baixa incidência", cls: "badge-gray" },
];

export function classificarIncidencia(qtd: number, max: number) {
  if (!qtd || !max) return { label: "Sem incidência identificada na base", cls: "badge-outline" };
  const r = qtd / max;
  return INCIDENCIA.find((i) => r >= i.min) ?? INCIDENCIA[3];
}

export const DESEMPENHO = (acc: number | null, n: number) => {
  if (acc === null || n === 0) return { label: "Sem dados", cls: "perf-none" };
  if (acc >= 0.75) return { label: "Domínio satisfatório", cls: "perf-green" };
  if (acc >= 0.55) return { label: "Necessita revisão", cls: "perf-yellow" };
  return { label: "Dificuldade significativa", cls: "perf-red" };
};
export function linkAtividade(a: { tipo: string; diploma: { slug: string } | null; artigoIni: number | null; artigoFim: number | null; disciplinaId: string | null; id: string }) {
  const range = a.artigoIni ? `&de=${a.artigoIni}&ate=${a.artigoFim}` : "";
  switch (a.tipo) {
    case "LEITURA": return a.diploma ? `/legislacao/${a.diploma.slug}?atividade=${a.id}${range}` : "/legislacao";
    case "QUESTOES": case "REVISAO": return `/questoes?${a.diploma ? `lei=${a.diploma.slug}` : `disciplina=${a.disciplinaId ?? ""}`}${range}${a.tipo === "REVISAO" ? "&modo=revisao" : ""}`;
    case "FLASHCARDS": return "/flashcards/revisar";
    case "MAPA": return "/mapas";
    case "JURISPRUDENCIA": return "/jurisprudencia";
    case "SIMULADO": return "/simulados/novo";
    default: return "/";
  }
}
