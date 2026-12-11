"use client";
import { useEffect, useRef } from "react";

/** <details> que fecha ao clicar fora, ao pressionar Esc e depois de enviar um formulário interno. */
export function MenuDetalhes({ rotulo, ariaLabel, children }: { rotulo: React.ReactNode; ariaLabel: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const fechar = () => { if (ref.current) ref.current.open = false; };
    const fora = (e: Event) => { if (ref.current?.open && !ref.current.contains(e.target as Node)) fechar(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") fechar(); };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", esc); };
  }, []);
  return (
    <details ref={ref} className="relative" onSubmit={() => setTimeout(() => { if (ref.current) ref.current.open = false; }, 0)}>
      <summary className="btn btn-sm btn-ghost cursor-pointer list-none" aria-label={ariaLabel}>{rotulo}</summary>
      {children}
    </details>
  );
}
