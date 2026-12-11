import Link from "next/link";
import { requireUser, isStaff } from "@/lib/auth";
import { prisma, json } from "@/lib/db";
import { Sidebar, ThemeToggle, SearchBox } from "@/components/shell";
import { logout } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const naoLidas = await prisma.notificacao.count({ where: { userId: user.id, lida: false } });
  const hl = json<Record<string, string>>(user.highlightJson, {});
  const style = Object.fromEntries(Object.entries(hl).filter(([k, v]) => /^hl-(red|blue|gold|user)$/.test(k) && /^#[0-9a-f]{6}$/i.test(v)).map(([k, v]) => [`--${k}`, v])) as React.CSSProperties;
  return (
    <div style={style}>
      <Sidebar staff={isStaff(user)} admin={user.role === "ADMIN"} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b px-4 py-2.5 pl-14 backdrop-blur lg:pl-6" style={{ borderColor: "var(--border)", background: "color-mix(in srgb, var(--bg) 85%, transparent)" }}>
          <SearchBox />
          <div className="ml-auto flex items-center gap-1">
            <Link href="/notificacoes" className="btn btn-ghost relative" aria-label="Notificações">🔔{naoLidas > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full px-1.5 text-[10px] font-bold text-white" style={{ background: "var(--bad)" }}>{naoLidas}</span>}</Link>
            <ThemeToggle />
            <details className="relative">
              <summary className="btn btn-ghost list-none cursor-pointer"><span className="grid h-7 w-7 place-items-center rounded-full text-xs font-bold text-white" style={{ background: "var(--accent)" }}>{user.name.slice(0, 1).toUpperCase()}</span><span className="hidden sm:inline">{user.nickname ?? user.name.split(" ")[0]}</span></summary>
              <div className="card-flat absolute right-0 mt-2 w-48 p-1 shadow-lg">
                <Link href="/configuracoes" className="block rounded-md px-3 py-2 text-sm hover:bg-[var(--surface-2)]">Configurações</Link>
                <Link href="/estatisticas" className="block rounded-md px-3 py-2 text-sm hover:bg-[var(--surface-2)]">Meu desempenho</Link>
                <form action={logout}><button className="w-full rounded-md px-3 py-2 text-left text-sm hover:bg-[var(--surface-2)]">Sair</button></form>
              </div>
            </details>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
