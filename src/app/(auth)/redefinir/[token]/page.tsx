import { RedefinirForm } from "@/components/auth-forms";
export const metadata = { title: "Redefinir senha" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (<><h1 className="mb-6 text-2xl font-semibold">Nova senha</h1><RedefinirForm token={token} /></>);
}
