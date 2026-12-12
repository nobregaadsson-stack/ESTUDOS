# 🪿Concursos

Plataforma de estudo para concursos públicos (carreiras jurídicas, policiais, administrativas e fiscais) centrada na **lei seca**: cada questão é vinculada ao dispositivo legal que a fundamenta, e os destaques, o Raio-X e as recomendações são calculados a partir das questões e respostas realmente cadastradas.

## Requisitos

- Node.js 20 ou superior
- npm 10 ou superior

## Instalação

```bash
npm install
cp .env.example .env        # ajuste os valores
npx prisma dev --name lex-teste --detach   # PostgreSQL local de teste (ou use a URL de um Neon/Supabase)
npm run db:push             # cria as tabelas no PostgreSQL
npm run db:seed             # carrega leis, questões inéditas, súmulas, flashcards e contas de teste
npm run dev                 # http://localhost:3000
```

Com npm 11, os scripts de instalação ficam bloqueados por padrão. Se o Prisma reclamar de engine ausente:

```bash
npm install-scripts approve @prisma/client prisma @prisma/engines esbuild
npm rebuild
```

Produção: `npm run build` e `npm start`.

> ⚠️ `npm run db:seed` **apaga e recria o conteúdo da plataforma** (leis, questões, jurisprudência, flashcards públicos) e o progresso de estudo ligado a ele (respostas, revisões, anotações, atividades de cronograma). Contas, concursos e simulados são preservados. `npm run db:reset` recria o banco inteiro. Use ambos apenas em desenvolvimento.

## Contas de teste (criadas pelo seed)

| Perfil | E-mail | Senha |
|---|---|---|
| Administrador | `admin@lexestudo.local` | valor de `SEED_ADMIN_PASSWORD` (padrão `Admin@12345`) |
| Editor de conteúdo | `editor@lexestudo.local` | mesmo valor do administrador |
| Estudante | `aluno@lexestudo.local` | valor de `SEED_ALUNO_PASSWORD` (padrão `Aluno@12345`) |

Troque essas senhas (ou defina as variáveis antes do seed) em qualquer ambiente acessível por terceiros.

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `DATABASE_URL` | PostgreSQL usado pelo app (na Vercel, a URL com pooler) |
| `DIRECT_URL` | PostgreSQL sem pooler, usado por `db:push` e pelos scripts |
| `APP_URL` | Endereço público do site, usado nos links de recuperação de senha |
| `UPLOAD_DIR` | Pasta de PDFs antigos gravados em disco. Uploads novos ficam no banco (tabela `Arquivo`) |

A recuperação de senha registra o link no console do servidor (não há envio de e-mail configurado). Para produção, integre um provedor de e-mail em `src/app/actions/auth.ts` (`solicitarRecuperacao`).

## Módulos

| Módulo | Rota |
|---|---|
| Painel do dia, metas, revisões, recomendações | `/` |
| Vade Mecum de Questões (por lei → artigo → dispositivo) | `/vade-mecum` |
| Banco de questões com filtros e modos (sequencial, aleatório, erros, revisão, não respondidas) | `/questoes` |
| Cadernos | `/cadernos` |
| Legislação Decodificada (cores, negrito, anotações, marca-texto, impressão) | `/legislacao` |
| Raio-X da lei seca (incidência por artigo, ano, banca, carreira) | `/raio-x` |
| Jurisprudência, Doutrina, Prazos e números | `/jurisprudencia`, `/doutrina`, `/tabelas` |
| Flashcards com repetição espaçada (SM-2) | `/flashcards` |
| Cronogramas — Projeto extensivo e Reta Final, revisões 24h/7d/30d, reprogramação | `/cronogramas` |
| Simulados cronometrados com salvamento automático | `/simulados` |
| Desafios, conquistas e certificados | `/desafios` |
| Histórico e estatísticas | `/estatisticas` |
| Ranking e pódio mensal | `/ranking` |
| Biblioteca (PDFs, resumos, pastas) | `/biblioteca` |
| Concursos e importação de edital em PDF | `/concursos` |
| Pesquisa global com sinônimos | `/busca` |
| Configurações, exportação e exclusão de dados (LGPD) | `/configuracoes` |
| Painel administrativo (legislação versionada, revisão de questões, conteúdo, usuários, auditoria) | `/admin` |

## Acervo de legislação federal (ctresb/leis)

A plataforma importa a Constituição e as **leis federais** (ordinárias, complementares, delegadas e decretos-leis) do repositório [ctresb/leis](https://github.com/ctresb/leis), que converte textos de fontes oficiais (Planalto, normas.leg.br) para Markdown. Decretos e atos de órgãos reguladores não são importados. Os textos normativos são atos oficiais, sem proteção autoral (Lei 9.610/98, art. 8º, I); o código do repositório é MIT.

```bash
# baixar só as pastas necessárias (~800 MB), sem as normas estaduais e municipais
git clone --depth 1 --filter=blob:none --no-checkout https://github.com/ctresb/leis.git ../leis
cd ../leis
git sparse-checkout init --cone --sparse-index
git sparse-checkout set federal/leis-ordinarias federal/leis-complementares federal/leis-delegadas federal/decretos-lei
git checkout main
cd -

npm run leis:importar -- ../leis --simular   # só mede (normas, dispositivos, falhas de estrutura)
npm run leis:importar -- ../leis             # grava (~4 minutos)
npm run leis:importar -- ../leis --atualizar # depois de um git pull: textos alterados viram versões pendentes
```

Regras da importação:

- Diploma novo, ou do catálogo ainda sem texto: o texto é gravado e publicado.
- Diploma que já tinha texto na plataforma (CF, CP, CPP, Leis 7.960 e 8.072 do conteúdo inicial): o texto do acervo entra como **versão pendente** em Admin → Legislação, com o diff. Nada é publicado por cima de texto existente sem aprovação.
- Cada norma guarda a redação informada pela fonte. Só uma parte do acervo é **texto compilado (vigente)**; as demais são o texto original ou a republicação, sem as alterações posteriores consolidadas. O leitor mostra essa informação e um aviso, e normas revogadas são sinalizadas.
- Normas sem artigos reconhecíveis (sobretudo do século XIX) são gravadas como um bloco "Texto integral".
- A classificação por disciplina das normas novas é aproximada (palavras da ementa) e serve só para organizar o acervo.
- `npm run db:seed` apaga os diplomas; rode a importação de novo depois dele.

O catálogo (`/legislacao`) mostra os diplomas principais e uma busca por número ou ementa em todo o acervo. Nas telas de cronograma e de edital é possível incluir qualquer lei pelo número (ex.: "Lei 8.112/1990", "LC 101/2000", "DL 3.689/1941").

## Atualização legislativa

1. Em **Admin → Legislação → (diploma)**, cole o texto consolidado oficial e gere uma nova versão.
2. A versão fica **PENDENTE**; o painel mostra o diff palavra a palavra (incluídos, alterados, revogados) e quantas questões serão afetadas.
3. Ao **aprovar**, os dispositivos são atualizados preservando ids (questões, anotações e estatísticas continuam vinculadas), os suprimidos são marcados como revogados, as questões afetadas são sinalizadas para revisão (as com fundamento revogado ficam **DESATUALIZADAS**) e os alunos que já leram os artigos recebem uma notificação.

Formato do texto: cabeçalhos estruturais `## TÍTULO I | Rubrica`, epígrafe em linha própria, `Art. 1º …`, `§ 1º …`, `Parágrafo único. …`, incisos `I - …`, alíneas `a) …`. Linhas `Pena - …` são anexadas ao dispositivo anterior. Exemplos em `prisma/data/`.

## Importação de questões

Admin → Questões → Importar em lote aceita JSON ou CSV (`;`). Questões com `origem: "CONCURSO"` exigem banca, ano e fonte verificável; o trecho de fundamento é conferido contra o texto da lei. Exemplo JSON:

```json
[{ "tipo": "CE", "origem": "INEDITA", "disciplina": "dp", "lei": "cp", "dispositivo": "art155",
   "assertiva": "…", "gabarito": "E", "trecho": "…", "comentario": "…", "dificuldade": 2, "temas": ["Furto"] }]
```

## Publicação (Vercel + PostgreSQL)

Passo a passo em [docs/DEPLOY.md](docs/DEPLOY.md), incluindo a cópia dos dados do antigo banco SQLite (`npm run db:migrar-sqlite`).

Enums são armazenados como texto e estruturas como JSON em colunas `String`. As buscas usam colunas `busca` já normalizadas (minúsculas e sem acento); a pesquisa global usa um índice GIN de texto completo (`src/lib/indice-busca.ts`), que o `npm run db:push` remove e recria (o Prisma não o conhece). **Não rode `npx prisma db push` direto**: use `npm run db:push`.

## Conteúdo, licenças e limites

- **Ícone**: ganso do [Noto Emoji](https://github.com/googlefonts/noto-emoji) (Google), licença Apache 2.0.

- **Textos legais**: o conteúdo inicial (seed) traz trechos selecionados de CF, CP, CPP e Leis 7.960/89 e 8.072/90, do Planalto. O acervo federal completo vem do repositório ctresb/leis (ver seção própria), com a indicação de redação compilada ou original em cada norma.
- **Questões**: as 46 questões do seed são **inéditas**, elaboradas para a plataforma, sem atribuição a banca ou concurso. Questões reais de concurso devem ser importadas com fonte e licença.
- **Raio-X e destaques** contam, por padrão, apenas questões de concurso cadastradas. Ausência de questões na base **não** significa ausência de cobrança em provas reais — a interface informa isso.
- **Jurisprudência**: cada entendimento traz a data em que a situação foi conferida e o link do portal oficial; atualize a situação (superada, cancelada etc.) no painel administrativo.
- **LGPD**: consentimento registrado no cadastro, exportação completa dos dados (`/api/meus-dados`), exclusão da conta pelo próprio titular, ranking apenas por apelido e opção de não participar.

## Scripts

| Comando | Ação |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` / `npm start` | Build e execução de produção |
| `npm run typecheck` | Verificação de tipos |
| `npm run db:push` | Aplica o esquema ao banco |
| `npm run db:seed` | Recarrega o conteúdo inicial |
| `npm run db:reset` | Recria o banco do zero e roda o seed |
