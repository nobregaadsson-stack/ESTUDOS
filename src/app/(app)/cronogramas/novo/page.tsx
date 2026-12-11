import { redirect } from "next/navigation";

// O formulário agora é a própria página /cronogramas; esta rota só mantém links antigos funcionando.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();
  redirect(qs ? `/cronogramas?${qs}` : "/cronogramas");
}
