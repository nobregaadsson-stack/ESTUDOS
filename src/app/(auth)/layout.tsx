import { redirect } from "next/navigation";
import { BookOpenText, PenLine, RotateCcw, CalendarDays } from "lucide-react";
import { getUser } from "@/lib/auth";
import { GansoMark } from "@/components/shell";

const PONTOS = [
  [BookOpenText, "Lei seca com destaques derivados das questões cadastradas"],
  [PenLine, "Questões vinculadas a cada artigo, parágrafo e inciso"],
  [RotateCcw, "Revisões programadas e flashcards com repetição espaçada"],
  [CalendarDays, "Cronogramas que se ajustam ao seu ritmo"],
] as const;

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getUser()) redirect("/");
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden p-12 lg:flex" style={{ background: "linear-gradient(160deg, var(--side-bg-2), var(--side-bg) 55%)", color: "var(--side-text)" }}>
        <div className="pointer-events-none absolute -bottom-32 -right-24 h-96 w-96 rounded-full opacity-30 blur-3xl" style={{ background: "var(--accent)" }} aria-hidden />
        <div className="relative flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-white">
          <span className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: "var(--accent)" }}><GansoMark size={24} /></span>Concursos
        </div>
        <div className="stagger relative max-w-md space-y-6">
          <h2 className="text-4xl font-extrabold leading-[1.1] tracking-tight text-white">Leia a lei. Resolva questões. Revise o que a banca cobra.</h2>
          <ul className="stagger space-y-3 text-[15px]">
            {PONTOS.map(([I, t]) => (
              <li key={t} className="flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/[.06] text-white"><I size={17} /></span>{t}</li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs opacity-60">Textos legais com indicação de fonte oficial e data de atualização.</p>
      </div>
      <div className="flex items-center justify-center p-6"><div className="page-enter w-full max-w-sm">{children}</div></div>
    </div>
  );
}
