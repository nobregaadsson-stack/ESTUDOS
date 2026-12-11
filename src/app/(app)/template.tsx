// Re-montado a cada navegação: anima a entrada do conteúdo (fade + 8px + blur, 250ms).
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
