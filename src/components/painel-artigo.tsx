import Link from "next/link";
import { Gavel } from "lucide-react";
import { criarCartao } from "@/app/actions/flashcards";
import { fmtData } from "@/lib/dates";

export type PontoAtencao = { cls: string; texto: string; auto: boolean };

/** "Raio-X do artigo": incidência em questões, desempenho pessoal, pontos de atenção e atalhos. */
export function PainelArtigo({ slug, artigoId, rotulo, disciplinaId, incidencia, total, bancaTop, aproveitamento, tentativas, ultimaLeitura, pontos, jurisprudencias, flashcards }: {
  slug: string; artigoId: string; rotulo: string; disciplinaId: string;
  incidencia: { label: string; cls: string }; total: number; bancaTop: { sigla: string; n: number } | null;
  aproveitamento: number | null; tentativas: number; ultimaLeitura: Date | null; pontos: PontoAtencao[];
  jurisprudencias: { id: string; titulo: string }[]; flashcards: number;
}) {
  const dias = ultimaLeitura ? Math.floor((Date.now() - ultimaLeitura.getTime()) / 86400000) : null;
  const cores: Record<string, string> = { "hl-red": "var(--hl-red-b)", "hl-blue": "var(--hl-blue-b)", "hl-gold": "var(--hl-gold-b)", "hl-green": "var(--hl-green-b)" };
  return (
    <aside className="no-print space-y-3 font-sans text-sm" aria-label={`Raio-X do ${rotulo}`}>
      <div className="card-flat space-y-1.5 p-3">
        <div className="text-xs font-semibold muted">Raio-X do artigo</div>
        <dl className="space-y-1 text-xs">
          <div className="flex justify-between gap-2"><dt className="muted">Questões cadastradas</dt><dd className="font-semibold">{total}</dd></div>
          <div className="flex justify-between gap-2"><dt className="muted">Banca que mais cobrou</dt><dd className="font-semibold">{bancaTop ? `${bancaTop.sigla} (${bancaTop.n})` : "—"}</dd></div>
          <div className="flex justify-between gap-2"><dt className="muted">Incidência</dt><dd><span className={`badge ${incidencia.cls}`}>{incidencia.label}</span></dd></div>
          <div className="flex justify-between gap-2"><dt className="muted">Seu aproveitamento</dt><dd className="font-semibold">{aproveitamento === null ? "sem respostas" : `${Math.round(aproveitamento * 100)}% (${tentativas})`}</dd></div>
          <div className="flex justify-between gap-2"><dt className="muted">Última revisão</dt><dd className="font-semibold" title={ultimaLeitura ? fmtData(ultimaLeitura) : undefined}>{dias === null ? "nunca lido" : dias === 0 ? "hoje" : `há ${dias} dia(s)`}</dd></div>
        </dl>
      </div>

      {pontos.length > 0 && (
        <div className="card-flat space-y-1.5 p-3">
          <div className="text-xs font-semibold muted">Pontos de atenção</div>
          <ul className="space-y-1 text-xs">
            {pontos.map((p, i) => (
              <li key={i} className="flex gap-2"><span className="dot mt-1 shrink-0" style={{ background: cores[p.cls] }} /><span>{p.texto}{p.auto && <span className="faint"> · automático</span>}</span></li>
            ))}
          </ul>
          <p className="text-[11px] faint">Clique em um trecho destacado no texto para ver as questões que o cobraram.</p>
        </div>
      )}

      <div className="card-flat space-y-1.5 p-3">
        <div className="text-xs font-semibold muted">Atalhos</div>
        <div className="flex flex-col gap-1 text-xs">
          {total > 0 ? <Link href={`/vade-mecum/${slug}/${artigoId}`} className="link">Ver questões deste artigo ({total})</Link> : <span className="faint">Sem questões cadastradas</span>}
          {jurisprudencias.length > 0 ? jurisprudencias.slice(0, 3).map((j) => <Link key={j.id} href={`/jurisprudencia/${j.id}`} className="link truncate" title={j.titulo}><Gavel size={12} className="mr-1 inline" />{j.titulo}</Link>) : <span className="faint">Sem jurisprudência vinculada</span>}
          {jurisprudencias.length > 3 && <span className="faint">+{jurisprudencias.length - 3} julgado(s)</span>}
          {flashcards > 0 && <Link href="/flashcards" className="link">Flashcards deste artigo ({flashcards})</Link>}
        </div>
        <details className="pt-1">
          <summary className="link cursor-pointer text-xs">＋ Criar flashcard</summary>
          <form action={criarCartao} className="mt-2 space-y-1.5">
            <input type="hidden" name="dispositivoId" value={artigoId} /><input type="hidden" name="disciplinaId" value={disciplinaId} /><input type="hidden" name="tipo" value="LEI" />
            <input type="hidden" name="fundamento" value={rotulo} />
            <input name="frente" className="input" placeholder={`Pergunta sobre o ${rotulo}`} required />
            <textarea name="verso" className="textarea" rows={2} placeholder="Resposta" required />
            <button className="btn btn-sm w-full">Salvar flashcard</button>
          </form>
        </details>
      </div>
    </aside>
  );
}
