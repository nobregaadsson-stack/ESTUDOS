import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { json } from "@/lib/db";
import { fmtData } from "@/lib/dates";
import { ROLES } from "@/lib/constants";
import { PageHeader, Section } from "@/components/ui";
import { PerfilForm, SenhaForm, ExcluirContaForm } from "@/components/config-forms";

export const metadata = { title: "Configurações" };

export default async function Page({ searchParams }: { searchParams: Promise<{ boasvindas?: string }> }) {
  const sp = await searchParams;
  const u = await requireUser();
  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <PageHeader title="Configurações" subtitle={`${u.email} · ${ROLES[u.role as keyof typeof ROLES] ?? u.role} · conta criada em ${fmtData(u.createdAt)}`} />
      {sp.boasvindas && (
        <div className="card space-y-2 text-sm" style={{ borderColor: "var(--accent)" }}>
          <div className="font-semibold">Bem-vindo(a)! Três passos para começar:</div>
          <ol className="list-decimal space-y-1 pl-5">
            <li>Escolha um apelido e suas metas diárias abaixo.</li>
            {u.role === "ADMIN" && <li><Link className="link" href="/concursos">Cadastre ou escolha seu concurso</Link> e, se tiver o edital, importe o PDF.</li>}
            <li><Link className="link" href="/cronogramas">Gere seu cronograma</Link> — o painel inicial passa a mostrar as atividades do dia.</li>
          </ol>
        </div>
      )}
      <Section title="Perfil, metas e aparência"><PerfilForm p={{ name: u.name, nickname: u.nickname, theme: u.theme, showInRanking: u.showInRanking, metaQuestoesDia: u.metaQuestoesDia, metaMinutosDia: u.metaMinutosDia, metaArtigosDia: u.metaArtigosDia, hl: json(u.highlightJson, {}) }} /></Section>
      <Section title="Segurança"><SenhaForm /></Section>
      <Section title="Privacidade e dados pessoais (LGPD)">
        <div className="card space-y-2 text-sm">
          <p>Tratamos apenas os dados necessários para o funcionamento da plataforma: nome, e-mail, senha (armazenada com hash bcrypt) e o seu histórico de estudo. Consentimento registrado em {fmtData(u.consentLgpdAt)}.</p>
          <p className="muted">Perguntas enviadas ao Assistente de IA são processadas por provedor externo sem seu nome ou e-mail. No ranking aparece apenas o apelido.</p>
          <a className="btn" href="/api/meus-dados">Baixar meus dados (JSON)</a>
        </div>
        <ExcluirContaForm />
      </Section>
    </div>
  );
}
