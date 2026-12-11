import { requireRole } from "@/lib/auth";

// Área restrita ao administrador (menu, páginas e ações).
export default async function ConcursosLayout({ children }: { children: React.ReactNode }) {
  await requireRole();
  return <>{children}</>;
}
