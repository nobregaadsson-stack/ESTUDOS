import { RecuperarForm } from "@/components/auth-forms";
export const metadata = { title: "Recuperar senha" };
export default function Page() {
  return (<><h1 className="mb-1 text-2xl font-semibold">Recuperar senha</h1><p className="mb-6 text-sm muted">Enviaremos um link de redefinição.</p><RecuperarForm /></>);
}
