# Publicação na Vercel

O app roda na Vercel com um banco **PostgreSQL** hospedado (Neon ou Supabase). A Vercel não tem disco
persistente, por isso o antigo arquivo SQLite (`prisma/dev.db`) não vai junto: os dados são copiados
para o Postgres uma única vez, do seu computador.

## 1. Criar o banco PostgreSQL

Escolha a região **São Paulo** (AWS `sa-east-1`), a mesma das funções da Vercel (`gru1`, definida em
`vercel.json`). Banco e app longe um do outro deixam cada página bem mais lenta.

O banco completo ocupa cerca de **640 MB** no Postgres, acima do limite gratuito de Neon e Supabase
(0,5 GB). É preciso um plano pago (Neon Launch ou Supabase Pro).

Anote duas URLs de conexão:

| Variável | Neon | Supabase |
|---|---|---|
| `DATABASE_URL` (app, com pooler) | URL com `-pooler` no host, acrescida de `&pgbouncer=true` | "Transaction pooler" (porta 6543), acrescida de `?pgbouncer=true` |
| `DIRECT_URL` (scripts) | URL sem `-pooler` | "Session pooler" (porta 5432; a "Direct connection" só funciona em redes IPv6) |

## 2. Copiar os dados do SQLite para o Postgres (no seu computador)

No `.env` local, troque temporariamente `DATABASE_URL` e `DIRECT_URL` pelas URLs do passo 1 e rode:

```powershell
npm run db:push
```

```powershell
npm run db:migrar-sqlite
```

O primeiro cria as tabelas; o segundo copia tudo de `prisma/dev.db` (usuários, questões, flashcards,
leis, histórico…) e cria o índice de busca. Ele recusa rodar se o banco de destino já tiver usuários
(use `--forcar` para apagar e copiar de novo). Leva de alguns minutos a meia hora, conforme a internet.

## 3. Criar o projeto na Vercel

1. Em vercel.com → **Add New → Project**, importe o repositório `ESTUDOS` do GitHub.
2. Em **Environment Variables**, cadastre:
   - `DATABASE_URL` e `DIRECT_URL` (do passo 1);
   - `APP_URL` com o endereço do site (ex.: `https://seu-app.vercel.app`), usado nos links de recuperação de senha.
3. Clique em **Deploy**. O build roda `prisma generate && next build`; não mexe no banco.

Cada `git push` na `main` publica uma nova versão; outras branches geram versões de prévia.

## Atualizações que mudam o banco

Quando uma versão nova traz tabelas ou colunas (como o cronômetro de estudos), aplique o esquema no
banco de produção **antes** de enviar a `main`, com `DATABASE_URL` e `DIRECT_URL` apontando para ele:
`npm run db:push`.

## Cuidados

- **Não rode `npx prisma db push` direto**: ele apagaria o índice de busca. Use `npm run db:push`,
  que remove e recria o índice em volta da alteração.
- **Contas padrão**: se o banco veio do seed, troque as senhas de `admin@lexestudo.local`,
  `editor@lexestudo.local` e `aluno@lexestudo.local` antes de divulgar o site.
- **PDFs de edital**: na Vercel cada envio aceita no máximo 4 MB (limite das funções). Os arquivos
  ficam no próprio banco (tabela `Arquivo`).
- **Recuperação de senha**: não há envio de e-mail configurado; o link sai só no log da função
  (Vercel → projeto → Logs).
- **Backup**: o arquivo SQLite antigo e `C:\Users\Adsson\lex-estudo-backup\` continuam valendo como
  cópia do estado anterior à migração.
