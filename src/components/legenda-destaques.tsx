// Legenda das cores do leitor de legislação. Os destaques vermelho, azul e dourado são derivados
// das questões publicadas vinculadas à lei; sem questões, a lei aparece sem eles.
export function LegendaDestaques({ questoes, className = "", automatico = false }: { questoes?: number; className?: string; automatico?: boolean }) {
  return (
    <div className={`card flex flex-wrap items-center gap-x-4 gap-y-1 text-sm ${className}`}>
      <span><mark className="hl-red">vermelho</mark> trecho alterado/pegadinha em questões</span>
      <span><mark className="hl-blue">azul</mark> expressão cobrada</span>
      <span><mark className="hl-gold">dourado</mark> prazos e números em dispositivos cobrados</span>
      {automatico && <span><mark className="hl-green">verde</mark> requisitos e condições</span>}
      <span><mark className="hl-user">amarelo</mark> seu marca-texto</span>
      {automatico && <span className="w-full text-xs muted">Nesta parte da lei, além dos destaques vindos das questões, o texto recebe marcação automática por palavra-chave (exceções, termos absolutos, requisitos, penas e prazos), indicada como “automático”. Clique em qualquer trecho destacado para ver as questões que o cobraram.</span>}
      {questoes !== undefined && (
        <span className="w-full text-xs muted">
          {questoes > 0
            ? `Destaques calculados a partir de ${questoes} questão(ões) publicada(s) com fundamento nesta lei.`
            : "Ainda não há questões publicadas com fundamento nesta lei: os destaques coloridos aparecem automaticamente quando forem cadastradas. O marca-texto já pode ser usado."}
        </span>
      )}
    </div>
  );
}
