import { RegistroForm } from "@/components/auth-forms";
export const metadata = { title: "Criar conta" };
export default function Page() {
  return (<><h1 className="mb-1 text-2xl font-semibold">Criar conta</h1><p className="mb-6 text-sm muted">Gratuito. Seus dados ficam sob seu controle.</p><RegistroForm /></>);
}
