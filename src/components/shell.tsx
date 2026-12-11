"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  House, BookOpenText, ScrollText, ScanSearch, Hash, ListChecks, Timer, Layers, Trophy, Gavel, GraduationCap,
  CalendarDays, ChartLine, Medal, Landmark, Settings, ShieldCheck, ChevronDown, PanelLeftClose, PanelLeftOpen,
  Menu, X, Search, Sun, Moon, Bell, LogOut, UserRound, type LucideIcon,
} from "lucide-react";

type Item = { href: string; label: string; icon: LucideIcon; staff?: boolean; admin?: boolean };
type Grupo = { id: string; titulo?: string; icon?: LucideIcon; itens: Item[] };

const GRUPOS: Grupo[] = [
  { id: "inicio", itens: [{ href: "/", label: "Início", icon: House }] },
  { id: "lei", titulo: "Legislação", icon: BookOpenText, itens: [
    { href: "/vade-mecum", label: "Vade Mecum", icon: BookOpenText },
    { href: "/legislacao", label: "Legislação Decodificada", icon: ScrollText },
    { href: "/raio-x", label: "Raio-X", icon: ScanSearch },
    { href: "/tabelas", label: "Prazos e números", icon: Hash },
  ] },
  { id: "pratica", titulo: "Praticar", icon: ListChecks, itens: [
    { href: "/questoes", label: "Questões", icon: ListChecks },
    { href: "/simulados", label: "Simulados", icon: Timer },
    { href: "/flashcards", label: "Flashcards", icon: Layers },
    { href: "/desafios", label: "Desafios", icon: Trophy },
  ] },
  { id: "conteudo", titulo: "Conteúdo", icon: Gavel, itens: [
    { href: "/jurisprudencia", label: "Jurisprudência", icon: Gavel },
    { href: "/doutrina", label: "Doutrina", icon: GraduationCap },
  ] },
  { id: "plano", titulo: "Planejamento", icon: CalendarDays, itens: [
    { href: "/cronogramas", label: "Cronogramas", icon: CalendarDays },
    { href: "/estatisticas", label: "Estatísticas", icon: ChartLine },
    { href: "/ranking", label: "Ranking", icon: Medal },
  ] },
  { id: "conta", itens: [
    { href: "/concursos", label: "Concursos", icon: Landmark, admin: true },
    { href: "/configuracoes", label: "Configurações", icon: Settings },
    { href: "/admin", label: "Painel administrativo", icon: ShieldCheck, staff: true },
  ] },
];

const ativo = (path: string, href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(href + "/"));

function NavLink({ item, path, mini }: { item: Item; path: string; mini: boolean }) {
  const on = ativo(path, item.href);
  const Icon = item.icon;
  return (
    <Link href={item.href} title={mini ? item.label : undefined} aria-current={on ? "page" : undefined}
      className={`group relative flex items-center gap-3 rounded-[10px] px-3 py-2 text-[13.5px] font-medium transition-colors duration-150 hover:bg-white/5 ${mini ? "justify-center" : ""}`}
      style={{ background: on ? "var(--side-active-bg)" : undefined, color: on ? "var(--side-active)" : "var(--side-text)" }}>
      {on && <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full" style={{ background: "var(--accent)" }} aria-hidden />}
      <Icon size={18} strokeWidth={1.8} className="shrink-0 transition-transform duration-200 group-hover:scale-110" aria-hidden />
      {!mini && <span className="truncate transition-colors group-hover:text-white">{item.label}</span>}
    </Link>
  );
}

function Nav({ staff, admin, mini }: { staff: boolean; admin: boolean; mini: boolean }) {
  const path = usePathname();
  const grupos = GRUPOS.map((g) => ({ ...g, itens: g.itens.filter((n) => (!n.staff || staff) && (!n.admin || admin)) })).filter((g) => g.itens.length);
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try { setAbertos(JSON.parse(localStorage.getItem("lex-nav") ?? "{}")); } catch {}
  }, []);
  const alternar = (id: string, atual: boolean) => {
    const n = { ...abertos, [id]: !atual };
    setAbertos(n);
    try { localStorage.setItem("lex-nav", JSON.stringify(n)); } catch {}
  };
  return (
    <nav className="flex flex-col gap-1 px-3 pb-6">
      {grupos.map((g) => {
        if (!g.titulo || mini) return (
          <div key={g.id} className={`flex flex-col gap-0.5 ${g.id === "conta" ? "mt-3 border-t pt-3" : ""} ${mini && g.titulo ? "mt-1 border-t pt-2" : ""}`} style={{ borderColor: "rgba(255,255,255,.07)" }}>
            {g.itens.map((i) => <NavLink key={i.href} item={i} path={path} mini={mini} />)}
          </div>
        );
        const temAtivo = g.itens.some((i) => ativo(path, i.href));
        const open = abertos[g.id] ?? true;
        const GIcon = g.icon!;
        return (
          <div key={g.id} className="mt-1">
            <button type="button" onClick={() => alternar(g.id, open)} aria-expanded={open}
              className="flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-[13.5px] font-semibold transition-colors duration-150 hover:bg-white/5"
              style={{ color: temAtivo ? "#fff" : "var(--side-text)" }}>
              <GIcon size={18} strokeWidth={1.8} aria-hidden />
              <span className="flex-1 text-left">{g.titulo}</span>
              <ChevronDown size={16} className="chevron opacity-70" data-open={open} aria-hidden />
            </button>
            <div className="accordion" data-open={open} inert={!open}>
              <div>
                <div className="ml-[21px] mt-0.5 flex flex-col gap-0.5 border-l pl-2" style={{ borderColor: "rgba(255,255,255,.08)" }}>
                  {g.itens.map((i) => <NavLink key={i.href} item={i} path={path} mini={false} />)}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </nav>
  );
}

// Marca própria: cabeça de ganso em traço simples (o emoji 🪿 não é desenhado em várias versões do Windows).
export function GansoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden>
      <path d="M11 29c0-5 1.5-8.5 4.5-11.5C18 15 19.5 13.5 19.5 11" stroke="#fff" strokeWidth="5.5" strokeLinecap="round" />
      <circle cx="19.5" cy="9.5" r="5.2" fill="#fff" />
      <path d="M23.8 7.6 30 9.8l-6.1 2.4z" fill="#101828" />
      <circle cx="20.6" cy="8.4" r="1.25" fill="#101828" />
    </svg>
  );
}

function Logo({ mini }: { mini: boolean }) {
  return (
    <Link href="/" className={`flex items-center gap-2.5 text-[17px] font-extrabold tracking-tight ${mini ? "justify-center" : ""}`} style={{ color: "#fff" }} aria-label="🪿Concursos, início">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px]" style={{ background: "var(--accent)", boxShadow: "0 4px 14px -4px var(--accent)" }} aria-hidden><GansoMark /></span>
      {!mini && <span>Concursos</span>}
    </Link>
  );
}

export function Sidebar({ staff, admin }: { staff: boolean; admin: boolean }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [mini, setMini] = useState(false);
  useEffect(() => setMini(document.documentElement.dataset.side === "mini"), []);
  useEffect(() => setOpen(false), [path]);
  const alternarMini = () => {
    const m = !mini;
    setMini(m);
    if (m) document.documentElement.dataset.side = "mini"; else delete document.documentElement.dataset.side;
    try { localStorage.setItem("lex-side", m ? "mini" : "full"); } catch {}
  };
  return (
    <>
      <button className="btn btn-ghost btn-icon fixed left-2 top-3 z-40 lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menu"><Menu size={20} /></button>
      <aside className="fixed inset-y-0 left-0 z-30 hidden flex-col overflow-x-hidden lg:flex" style={{ width: "var(--side-w)", background: "linear-gradient(180deg, var(--side-bg-2), var(--side-bg) 240px)", transition: "width 300ms var(--ease-out)" }}>
        <div className={`flex items-center px-4 pb-4 pt-5 ${mini ? "flex-col gap-3" : "justify-between"}`}>
          <Logo mini={mini} />
          <button onClick={alternarMini} className="rounded-lg p-1.5 transition-colors hover:bg-white/10" style={{ color: "var(--side-text)" }} aria-label={mini ? "Expandir menu" : "Recolher menu"} title={mini ? "Expandir menu" : "Recolher menu"}>
            {mini ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,.14)_transparent]"><Nav staff={staff} admin={admin} mini={mini} /></div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" onClick={() => setOpen(false)}>
          <div className="fade-in absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
          <aside className="drawer-in absolute inset-y-0 left-0 flex w-72 flex-col overflow-y-auto" style={{ background: "var(--side-bg)" }} onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 pb-4 pt-5"><Logo mini={false} /><button onClick={() => setOpen(false)} className="rounded-lg p-1.5 hover:bg-white/10" style={{ color: "var(--side-text)" }} aria-label="Fechar menu"><X size={18} /></button></div>
            <Nav staff={staff} admin={admin} mini={false} />
          </aside>
        </div>
      )}
    </>
  );
}

export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  return (
    <button className="btn btn-ghost btn-icon" aria-label="Alternar tema claro/escuro" title="Alternar tema" onClick={() => {
      const d = !document.documentElement.classList.contains("dark");
      document.documentElement.classList.toggle("dark", d);
      try { localStorage.setItem("lex-theme", d ? "dark" : "light"); } catch {}
      setDark(d);
    }}>
      <span key={String(dark)} className="fade-in inline-flex">{dark ? <Sun size={18} /> : <Moon size={18} />}</span>
    </button>
  );
}

export function NotificationBell({ count }: { count: number }) {
  return (
    <Link href="/notificacoes" className="btn btn-ghost btn-icon relative" aria-label={`Notificações${count ? ` (${count} não lidas)` : ""}`}>
      <Bell size={18} />
      {count > 0 && <span className="absolute right-0.5 top-0.5 grid min-w-[16px] place-items-center rounded-full px-1 text-[10px] font-bold leading-4 text-white" style={{ background: "var(--accent)" }}>{count > 9 ? "9+" : count}</span>}
    </Link>
  );
}

export function UserMenu({ nome, inicial, logout }: { nome: string; inicial: string; logout: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const fora = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", fora); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2.5 transition-colors hover:bg-[var(--surface-2)]" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
        <span className="grid h-8 w-8 place-items-center rounded-full text-sm font-bold" style={{ background: "var(--ink-soft)", color: "var(--ink)" }}>{inicial}</span>
        <span className="hidden text-sm font-semibold sm:inline">{nome}</span>
        <ChevronDown size={14} className="chevron muted" data-open={open} />
      </button>
      {open && (
        <div role="menu" className="menu-pop absolute right-0 z-40 mt-2 w-52 rounded-xl border p-1.5" style={{ background: "var(--surface)", borderColor: "var(--border)", boxShadow: "var(--shadow-lg)" }}>
          <Link role="menuitem" href="/configuracoes" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-[var(--surface-2)]"><Settings size={16} className="muted" />Configurações</Link>
          <Link role="menuitem" href="/estatisticas" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors hover:bg-[var(--surface-2)]"><UserRound size={16} className="muted" />Meu desempenho</Link>
          <div className="my-1 h-px" style={{ background: "var(--border)" }} />
          <form action={logout}><button role="menuitem" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-[var(--surface-2)]" style={{ color: "var(--bad)" }}><LogOut size={16} />Sair</button></form>
        </div>
      )}
    </div>
  );
}

export function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState("");
  return (
    <form className="relative w-full max-w-md" onSubmit={(e) => { e.preventDefault(); if (q.trim()) router.push(`/busca?q=${encodeURIComponent(q.trim())}`); }}>
      <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 faint" aria-hidden />
      <input value={q} onChange={(e) => setQ(e.target.value)} className="input !rounded-full !pl-9" style={{ background: "var(--surface-2)", borderColor: "transparent" }} placeholder="Pesquisar artigos, questões, súmulas…" aria-label="Pesquisa global" />
    </form>
  );
}
