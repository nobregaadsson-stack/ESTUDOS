import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, actions, crumbs }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; crumbs?: { href: string; label: string }[] }) {
  return (
    <div className="mb-7">
      {crumbs && (
        <nav className="mb-2 flex flex-wrap items-center gap-1 text-xs faint">
          {crumbs.map((c, i) => (<span key={i} className="flex items-center gap-1">{i > 0 && <span>›</span>}<Link href={c.href} className="hover:underline">{c.label}</Link></span>))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[26px] font-bold leading-tight tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 max-w-3xl text-sm muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Stat({ label, value, hint, tone, icon }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "good" | "bad" | "warn"; icon?: ReactNode }) {
  const color = tone === "good" ? "var(--good)" : tone === "bad" ? "var(--bad)" : tone === "warn" ? "var(--warn)" : undefined;
  return (
    <div className="card card-hover">
      <div className="flex items-center gap-2 text-[13px] font-medium muted">
        {icon && <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: "var(--surface-2)", color: "var(--text-2)" }} aria-hidden>{icon}</span>}
        <span>{label}</span>
      </div>
      <div className="mt-2 text-[26px] font-bold leading-none tracking-tight tabular-nums" style={{ color }}>{value}</div>
      {hint && <div className="mt-2.5 text-xs faint">{hint}</div>}
    </div>
  );
}

export function Progress({ value, max = 100, tone }: { value: number; max?: number; tone?: string }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "var(--surface-3)" }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="bar-grow h-full rounded-full" style={{ width: `${pct}%`, background: tone ?? "var(--accent)", transition: "width 500ms var(--ease-out)" }} />
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 py-12 text-center" style={{ borderStyle: "dashed", boxShadow: "none" }}>
      <div className="mb-1 grid h-11 w-11 place-items-center rounded-full text-lg" style={{ background: "var(--surface-2)" }} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon-ganso.png" width={30} height={30} alt="" />
      </div>
      <div className="text-base font-semibold">{title}</div>
      {children && <div className="max-w-lg text-sm muted">{children}</div>}
      {action}
    </div>
  );
}

export function Section({ title, actions, children, id }: { title: ReactNode; actions?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="space-y-3.5" id={id}>
      <div className="flex items-center justify-between gap-2"><h2 className="text-[17px] font-bold tracking-tight">{title}</h2>{actions}</div>
      {children}
    </section>
  );
}

export { Tabs } from "./tabs";

export const pct = (x: number | null | undefined) => (x === null || x === undefined || Number.isNaN(x) ? "—" : `${Math.round(x * 100)}%`);
