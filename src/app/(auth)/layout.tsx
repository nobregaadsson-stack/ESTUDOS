import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getUser()) redirect("/");
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden flex-col justify-between p-10 lg:flex" style={{ background: "var(--side-bg)", color: "var(--side-text)" }}>
        <div className="flex items-center gap-2 text-lg font-semibold text-white">🪿Concursos</div>
        <div className="max-w-md space-y-4">
          <h2 className="text-3xl font-semibold leading-tight text-white">Leia a lei. Resolva questões. Revise o que a banca cobra.</h2>
          <ul className="space-y-2 text-sm">
            <li>📖 Lei seca com destaques derivados das questões cadastradas</li>
            <li>✍️ Questões vinculadas a cada artigo, parágrafo e inciso</li>
            <li>🔁 Revisões programadas e flashcards com repetição espaçada</li>
            <li>📅 Cronogramas que se ajustam ao seu ritmo</li>
          </ul>
        </div>
        <p className="text-xs opacity-60">Textos legais com indicação de fonte oficial e data de atualização.</p>
      </div>
      <div className="flex items-center justify-center p-6"><div className="w-full max-w-sm">{children}</div></div>
    </div>
  );
}
