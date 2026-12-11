import Link from "next/link";
import { requireRole } from "@/lib/auth";

const ITENS = [["/admin", "Visão geral"], ["/admin/legislacao", "Legislação"], ["/admin/questoes", "Questões"], ["/admin/flashcards", "Flashcards"], ["/admin/conteudo", "Conteúdo"], ["/admin/usuarios", "Usuários"], ["/admin/auditoria", "Auditoria"]];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireRole("ADMIN", "EDITOR");
  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap gap-1 border-b pb-3" style={{ borderColor: "var(--border)" }}>
        {ITENS.filter(([h]) => u.role === "ADMIN" || h !== "/admin/usuarios").map(([h, l]) => <Link key={h} href={h} className="tab">{l}</Link>)}
        <span className="ml-auto self-center text-xs muted">Perfil: {u.role === "ADMIN" ? "Administrador" : "Editor de conteúdo"}</span>
      </nav>
      {children}
    </div>
  );
}
