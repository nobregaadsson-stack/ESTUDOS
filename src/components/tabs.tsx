"use client";
import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";

// Abas com indicador deslizante (receita "tabs sliding" de transitions.dev: 250ms, ease-out suave).
export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [ind, setInd] = useState<{ x: number; w: number } | null>(null);
  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(active)}"]`);
    if (el) setInd({ x: el.offsetLeft, w: el.offsetWidth });
  }, [active, items.length]);
  return (
    <div ref={wrap} className="relative mb-5 flex gap-1 overflow-x-auto border-b [scrollbar-width:none]" style={{ borderColor: "var(--border)" }} role="tablist">
      {items.map((i) => (
        <Link key={i.key} data-key={i.key} href={i.href} role="tab" aria-selected={i.key === active} className={`tab shrink-0 !rounded-b-none pb-2.5 ${i.key === active ? "tab-active" : ""}`}>{i.label}</Link>
      ))}
      {ind && <span className="tabs-indicator" style={{ left: 0, width: ind.w, transform: `translateX(${ind.x}px)` }} aria-hidden />}
    </div>
  );
}
