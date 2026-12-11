"use client";
import { useActionState } from "react";
import Link from "next/link";
import { login, registrar, solicitarRecuperacao, redefinirSenha, type FormState } from "@/app/actions/auth";

function Msg({ s }: { s: FormState }) {
  if (!s) return null;
  if (s.error) return <p className="rounded-lg px-3 py-2 text-sm badge-red" role="alert">{s.error}</p>;
  if (s.ok) return <p className="rounded-lg px-3 py-2 text-sm badge-green">{s.ok}</p>;
  return null;
}

export function LoginForm({ next, aviso }: { next?: string; aviso?: string }) {
  const [s, act, pending] = useActionState(login, undefined);
  return (
    <form action={act} className="space-y-4">
      {aviso && <p className="rounded-lg px-3 py-2 text-sm badge-green">{aviso}</p>}
      <Msg s={s} />
      <input type="hidden" name="next" value={next ?? "/"} />
      <div><label className="label" htmlFor="email">E-mail</label><input id="email" name="email" type="email" required autoComplete="email" className="input" /></div>
      <div><label className="label" htmlFor="senha">Senha</label><input id="senha" name="senha" type="password" required autoComplete="current-password" className="input" /></div>
      <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Entrando…" : "Entrar"}</button>
      <div className="flex justify-between text-sm"><Link href="/recuperar" className="link">Esqueci a senha</Link><Link href="/registro" className="link">Criar conta</Link></div>
    </form>
  );
}

export function RegistroForm() {
  const [s, act, pending] = useActionState(registrar, undefined);
  return (
    <form action={act} className="space-y-4">
      <Msg s={s} />
      <div><label className="label">Nome</label><input name="name" required className="input" autoComplete="name" /></div>
      <div><label className="label">Apelido público (ranking)</label><input name="nickname" className="input" placeholder="opcional — não exibimos seu nome" /></div>
      <div><label className="label">E-mail</label><input name="email" type="email" required className="input" autoComplete="email" /></div>
      <div><label className="label">Senha</label><input name="senha" type="password" required minLength={8} className="input" autoComplete="new-password" /><p className="mt-1 text-xs faint">Mínimo de 8 caracteres, com letras e números.</p></div>
      <label className="flex items-start gap-2 text-sm muted"><input type="checkbox" name="lgpd" className="mt-1" /> <span>Li e concordo com o tratamento dos meus dados para fins de estudo e estatística, conforme a LGPD. Posso exportar ou excluir meus dados a qualquer momento em Configurações.</span></label>
      <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Criando…" : "Criar conta"}</button>
      <p className="text-center text-sm">Já tem conta? <Link href="/login" className="link">Entrar</Link></p>
    </form>
  );
}

export function RecuperarForm() {
  const [s, act, pending] = useActionState(solicitarRecuperacao, undefined);
  return (
    <form action={act} className="space-y-4">
      <Msg s={s} />
      <div><label className="label">E-mail da conta</label><input name="email" type="email" required className="input" /></div>
      <button className="btn btn-primary w-full" disabled={pending}>Enviar link de redefinição</button>
      <p className="text-center text-sm"><Link href="/login" className="link">Voltar ao login</Link></p>
    </form>
  );
}

export function RedefinirForm({ token }: { token: string }) {
  const [s, act, pending] = useActionState(redefinirSenha, undefined);
  return (
    <form action={act} className="space-y-4">
      <Msg s={s} />
      <input type="hidden" name="token" value={token} />
      <div><label className="label">Nova senha</label><input name="senha" type="password" required minLength={8} className="input" /></div>
      <button className="btn btn-primary w-full" disabled={pending}>Redefinir senha</button>
    </form>
  );
}
