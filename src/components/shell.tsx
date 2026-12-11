"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const NAV: { href: string; label: string; icon: string; staff?: boolean; admin?: boolean }[] = [
  { href: "/", label: "Início", icon: "🏠" },
  { href: "/vade-mecum", label: "Vade Mecum", icon: "✍️" },
  { href: "/questoes", label: "Questões", icon: "❓" },
  { href: "/legislacao", label: "Legislação Decodificada", icon: "📖" },
  { href: "/raio-x", label: "Raio-X", icon: "📊" },
  { href: "/jurisprudencia", label: "Jurisprudência", icon: "⚖️" },
  { href: "/doutrina", label: "Doutrina", icon: "🎓" },
  { href: "/tabelas", label: "Prazos e números", icon: "🔢" },
  { href: "/flashcards", label: "Flashcards", icon: "🗂️" },
  { href: "/cronogramas", label: "Cronogramas", icon: "📅" },
  { href: "/simulados", label: "Simulados", icon: "⏱️" },
  { href: "/desafios", label: "Desafios", icon: "🏆" },
  { href: "/estatisticas", label: "Estatísticas", icon: "📈" },
  { href: "/ranking", label: "Ranking", icon: "🥇" },
  { href: "/concursos", label: "Concursos", icon: "🏛️", admin: true },
  { href: "/configuracoes", label: "Configurações", icon: "⚙️" },
  { href: "/admin", label: "Painel Administrativo", icon: "🛠️", staff: true },
];

export function Sidebar({ staff, admin }: { staff: boolean; admin: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const items = NAV.filter((n) => (!n.staff || staff) && (!n.admin || admin));
  const nav = (
    <nav className="flex flex-col gap-0.5 p-3 text-sm">
      {items.map((n) => {
        const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors"
            style={{ background: active ? "var(--side-active)" : undefined, color: active ? "#fff" : "var(--side-text)" }}>
            <span className="w-5 text-center" aria-hidden>{n.icon}</span>{n.label}
          </Link>
        );
      })}
    </nav>
  );
  return (
    <>
      <button className="btn btn-ghost fixed left-2 top-2.5 z-40 lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menu">☰</button>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 overflow-y-auto lg:block" style={{ background: "var(--side-bg)" }}>
        <Logo />{nav}
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/50" />
          <aside className="absolute inset-y-0 left-0 w-72 overflow-y-auto" style={{ background: "var(--side-bg)" }} onClick={(e) => e.stopPropagation()}>
            <Logo />{nav}
          </aside>
        </div>
      )}
    </>
  );
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 px-5 pb-2 pt-5 text-base font-semibold" style={{ color: "#fff" }}>
      🪿Concursos
    </Link>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  return (
    <button className="btn btn-ghost" aria-label="Alternar tema claro/escuro" title="Alternar tema" onClick={() => {
      const d = !document.documentElement.classList.contains("dark");
      document.documentElement.classList.toggle("dark", d);
      try { localStorage.setItem("lex-theme", d ? "dark" : "light"); } catch {}
      setDark(d);
    }}>{dark ? "☀️" : "🌙"}</button>
  );
}

export function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form className="w-full max-w-md" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/busca?q=${encodeURIComponent(q.trim())}`); }}>
      <input value={q} onChange={(e) => setQ(e.target.value)} className="input" placeholder="Pesquisar artigos, questões, súmulas…" aria-label="Pesquisa global" />
    </form>
  );
}
