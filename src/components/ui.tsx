import Link from "next/link";
import type { ReactNode } from "react";

export function PageHeader({ title, subtitle, actions, crumbs }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; crumbs?: { href: string; label: string }[] }) {
  return (
    <div className="mb-6">
      {crumbs && (
        <nav className="mb-2 flex flex-wrap items-center gap-1 text-xs faint">
          {crumbs.map((c, i) => (<span key={i} className="flex items-center gap-1">{i > 0 && <span>›</span>}<Link href={c.href} className="hover:underline">{c.label}</Link></span>))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1 text-sm muted">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "good" | "bad" | "warn" }) {
  const color = tone === "good" ? "var(--good)" : tone === "bad" ? "var(--bad)" : tone === "warn" ? "var(--warn)" : undefined;
  return (
    <div className="card">
      <div className="text-xs font-semibold uppercase tracking-wide muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums" style={{ color }}>{value}</div>
      {hint && <div className="mt-1 text-xs faint">{hint}</div>}
    </div>
  );
}

export function Progress({ value, max = 100, tone }: { value: number; max?: number; tone?: string }) {
  const pct = max ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: "var(--surface-2)" }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: tone ?? "var(--accent)" }} />
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 py-10 text-center">
      <div className="text-base font-semibold">{title}</div>
      {children && <div className="max-w-lg text-sm muted">{children}</div>}
      {action}
    </div>
  );
}

export function Section({ title, actions, children, id }: { title: ReactNode; actions?: ReactNode; children: ReactNode; id?: string }) {
  return (
    <section className="space-y-3" id={id}>
      <div className="flex items-center justify-between gap-2"><h2 className="text-base font-semibold">{title}</h2>{actions}</div>
      {children}
    </section>
  );
}

export function Tabs({ items, active }: { items: { href: string; label: string; key: string }[]; active: string }) {
  return (
    <div className="mb-4 flex flex-wrap gap-1">
      {items.map((i) => (<Link key={i.key} href={i.href} className={`tab ${i.key === active ? "tab-active" : ""}`}>{i.label}</Link>))}
    </div>
  );
}

export const pct = (x: number | null | undefined) => (x === null || x === undefined || Number.isNaN(x) ? "—" : `${Math.round(x * 100)}%`);
