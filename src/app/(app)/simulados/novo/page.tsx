import { requireUser } from "@/lib/auth";
import { opcoesFiltro } from "@/lib/questoes";
import { PageHeader } from "@/components/ui";
import { SimuladoForm } from "@/components/simulado-form";
import { rotuloLei } from "@/lib/rotulo-lei";

export const metadata = { title: "Novo simulado" };

export default async function Page() {
  await requireUser();
  const o = await opcoesFiltro();
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Novo simulado" crumbs={[{ href: "/simulados", label: "Simulados" }]} subtitle="As questões são sorteadas da base publicada conforme os filtros. O gabarito só aparece ao finalizar." />
      <SimuladoForm leis={o.diplomas.map((d) => ({ v: d.slug, l: rotuloLei(d) }))} disciplinas={o.disciplinas.map((d) => ({ v: d.id, l: d.nome }))}
        bancas={o.bancas.map((b) => ({ v: b.id, l: b.sigla }))} temas={o.temas.map((t) => ({ v: t.id, l: t.nome }))} />
    </div>
  );
}
