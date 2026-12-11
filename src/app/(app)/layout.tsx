import { requireUser, isStaff } from "@/lib/auth";
import { prisma, json } from "@/lib/db";
import { Sidebar, ThemeToggle, SearchBox, NotificationBell, UserMenu } from "@/components/shell";
import { logout } from "@/app/actions/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const naoLidas = await prisma.notificacao.count({ where: { userId: user.id, lida: false } });
  const hl = json<Record<string, string>>(user.highlightJson, {});
  const style = Object.fromEntries(Object.entries(hl).filter(([k, v]) => /^hl-(red|blue|gold|user)$/.test(k) && /^#[0-9a-f]{6}$/i.test(v)).map(([k, v]) => [`--${k}`, v])) as React.CSSProperties;
  return (
    <div style={style}>
      <Sidebar staff={isStaff(user)} admin={user.role === "ADMIN"} />
      <div className="lg:pl-[var(--side-w)]" style={{ transition: "padding-left 300ms var(--ease-out)" }}>
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b px-4 py-3 pl-14 backdrop-blur-md lg:pl-8" style={{ borderColor: "var(--border)", background: "color-mix(in srgb, var(--surface) 82%, transparent)" }}>
          <SearchBox />
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationBell count={naoLidas} />
            <div className="mx-1 hidden h-6 w-px sm:block" style={{ background: "var(--border)" }} />
            <UserMenu nome={user.nickname ?? user.name.split(" ")[0]} inicial={user.name.slice(0, 1).toUpperCase()} logout={logout} />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-7 sm:px-8">{children}</main>
      </div>
    </div>
  );
}
