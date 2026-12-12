"use client";
// Mantém o cronômetro vivo em todas as páginas. A verdade é o banco; o navegador só calcula o tempo a
// partir dos horários recebidos. Sem conexão, pausar/retomar/finalizar ficam numa fila e são enviados depois.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { aplicarOperacao, calcular, type DadosSessao, type Operacao, type Sessao } from "@/lib/cronometro";
import { atualizarSessao, descartarSessao, estadoCronometro, iniciarSessao, operarSessao, salvarSessao, type RespostaCronometro } from "@/app/actions/cronometro";
import { Flutuante } from "./flutuante";
import { Resumo } from "./resumo";

export type Disciplina = { id: string; nome: string };
type Pendente = { id: string; op: Operacao; em: number };

type Api = {
  sessao: Sessao | null; tempos: { total: number; liquido: number; pausado: number }; disciplinas: Disciplina[];
  ocupado: boolean; aviso: string | null; pendentes: number;
  iniciar: (d: DadosSessao) => Promise<boolean>; operar: (op: Operacao) => void; atualizar: (d: DadosSessao) => Promise<void>;
  salvar: (d: DadosSessao) => Promise<void>; descartar: () => Promise<void>; abrirResumo: () => void;
};

const Contexto = createContext<Api | null>(null);
export function useCronometro() {
  const c = useContext(Contexto);
  if (!c) throw new Error("CronometroProvider ausente.");
  return c;
}

const FILA = "concursos:cron-fila";
const AVISO_ABAS = "concursos:cron-sync";
const SEM_CONEXAO = "Sem conexão. O tempo continua sendo calculado; a alteração será enviada quando a internet voltar.";

const lerFila = (): Pendente[] => { try { return JSON.parse(localStorage.getItem(FILA) ?? "[]"); } catch { return []; } };

export function CronometroProvider({ inicial, agoraServidor, disciplinas, children }: { inicial: Sessao | null; agoraServidor: number; disciplinas: Disciplina[]; children: React.ReactNode }) {
  const router = useRouter();
  const [base, setBase] = useState<Sessao | null>(inicial);
  const [fila, setFila] = useState<Pendente[]>([]);
  const [agora, setAgora] = useState(agoraServidor);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [resumoAberto, setResumoAberto] = useState(false);
  const deslocamento = useRef(0); // relógio do servidor menos o do aparelho
  const pedido = useRef(0), aplicado = useRef(0); // descarta respostas atrasadas
  const enviando = useRef<Promise<void> | null>(null); // envio da fila em andamento

  const relogio = () => Date.now() + deslocamento.current;
  const gravarFila = (f: Pendente[]) => { localStorage.setItem(FILA, JSON.stringify(f)); setFila(f); };

  const receber = useCallback((n: number, r: RespostaCronometro) => {
    if (n < aplicado.current) return;
    aplicado.current = n;
    deslocamento.current = r.agora - Date.now();
    setBase(r.sessao);
    setAgora(r.agora);
    setAviso(r.erro ?? null);
  }, []);

  const avisarAbas = () => localStorage.setItem(AVISO_ABAS, String(Date.now()));

  const enviarFila = useCallback((): Promise<void> => {
    // quem chamar durante um envio espera o mesmo envio terminar
    enviando.current ??= (async () => {
      try {
        for (let f = lerFila(); f.length; f = lerFila()) {
          const n = ++pedido.current;
          const p = f[0];
          const r = await operarSessao(p.id, p.op, p.em);
          receber(n, r);
          gravarFila(lerFila().slice(1));
          avisarAbas();
        }
      } catch {
        setAviso(SEM_CONEXAO);
      }
    })().finally(() => { enviando.current = null; });
    return enviando.current;
  }, [receber]);

  const sincronizar = useCallback(async () => {
    if (lerFila().length) return enviarFila();
    const n = ++pedido.current;
    try { receber(n, await estadoCronometro()); } catch { setAviso(SEM_CONEXAO); }
  }, [enviarFila, receber]);

  // Ao abrir: acerta o relógio, envia o que ficou na fila e mostra o resumo pendente.
  useEffect(() => {
    deslocamento.current = agoraServidor - Date.now();
    setFila(lerFila());
    sincronizar();
    if (inicial?.status === "FINALIZADO") setResumoAberto(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const voltar = () => { if (document.visibilityState === "visible") { setAgora(relogio()); sincronizar(); } };
    const outraAba = (e: StorageEvent) => { if (e.key === AVISO_ABAS) sincronizar(); if (e.key === FILA) setFila(lerFila()); };
    document.addEventListener("visibilitychange", voltar);
    window.addEventListener("focus", voltar);
    window.addEventListener("online", voltar);
    window.addEventListener("storage", outraAba);
    return () => { document.removeEventListener("visibilitychange", voltar); window.removeEventListener("focus", voltar); window.removeEventListener("online", voltar); window.removeEventListener("storage", outraAba); };
  }, [sincronizar]);

  // Sessão como o aluno a vê: a do servidor mais o que ainda está na fila.
  const sessao = base ? fila.filter((p) => p.id === base.id).reduce((s, p) => aplicarOperacao(s, p.op, p.em), base) : null;
  const rodando = sessao?.status === "EM_ANDAMENTO";

  // O intervalo só redesenha a tela; o tempo sai sempre da diferença entre horários.
  useEffect(() => {
    if (!rodando) return;
    setAgora(relogio());
    const t = setInterval(() => setAgora(relogio()), 500);
    return () => clearInterval(t);
  }, [rodando]);

  // Sincroniza com outros aparelhos enquanto há sessão aberta.
  const temSessao = !!sessao;
  useEffect(() => {
    if (!temSessao && !fila.length) return;
    const t = setInterval(() => { if (document.visibilityState === "visible") sincronizar(); }, 30_000);
    return () => clearInterval(t);
  }, [temSessao, fila.length, sincronizar]);

  async function pedir(acao: () => Promise<RespostaCronometro>, falha: string, bloquear = true) {
    if (bloquear) setOcupado(true);
    const n = ++pedido.current;
    try { receber(n, await acao()); avisarAbas(); return true; }
    catch { setAviso(falha); return false; }
    finally { if (bloquear) setOcupado(false); }
  }

  const api: Api = {
    sessao, disciplinas, ocupado, aviso, pendentes: fila.length,
    tempos: sessao ? calcular(sessao, agora) : { total: 0, liquido: 0, pausado: 0 },
    iniciar: (d) => pedir(() => iniciarSessao(d), "Sem conexão: não foi possível iniciar o cronômetro."),
    operar: (op) => {
      if (!sessao) return;
      gravarFila([...lerFila(), { id: sessao.id, op, em: relogio() }]);
      setAgora(relogio());
      if (op === "finalizar") setResumoAberto(true);
      enviarFila();
    },
    atualizar: async (d) => {
      if (!sessao) return;
      setBase((b) => (b ? ({ ...b, ...d } as Sessao) : b)); // mostra na hora; não bloqueia os botões
      await pedir(() => atualizarSessao(sessao.id, d), "Sem conexão: a informação não foi salva. Tente de novo.", false);
    },
    salvar: async (d) => {
      if (!sessao) return;
      await enviarFila();
      if (lerFila().length) return;
      if (await pedir(() => salvarSessao(sessao.id, d), "Sem conexão: a sessão continua guardada; tente salvar de novo.")) { setResumoAberto(false); router.refresh(); }
    },
    descartar: async () => {
      if (!sessao) return;
      gravarFila(lerFila().filter((p) => p.id !== sessao.id));
      if (await pedir(() => descartarSessao(sessao.id), "Sem conexão: não foi possível descartar.")) { setResumoAberto(false); router.refresh(); }
    },
    abrirResumo: () => setResumoAberto(true),
  };

  return (
    <Contexto.Provider value={api}>
      {children}
      <Flutuante />
      {resumoAberto && sessao?.status === "FINALIZADO" && <Resumo onFechar={() => setResumoAberto(false)} />}
    </Contexto.Provider>
  );
}
