import { LoginForm } from "@/components/auth-forms";
export const metadata = { title: "Entrar" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; redefinida?: string; excluida?: string }> }) {
  const sp = await searchParams;
  return (<><h1 className="mb-1 text-2xl font-semibold">Entrar</h1><p className="mb-6 text-sm muted">Continue seus estudos de onde parou.</p><LoginForm next={sp.next} aviso={sp.redefinida ? "Senha redefinida. Faça login." : sp.excluida ? "Sua conta e seus dados foram excluídos." : undefined} /></>);
}
