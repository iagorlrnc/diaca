# DIACA — Secretaria Acadêmica

Plataforma web institucional que substitui a planilha **DIACA 2026 — Secretaria Acadêmica**, com Postgres (Supabase) como fonte única de verdade, controle de acesso por papéis (RLS), auditoria completa, calendário próprio, modo grade editável e importação assistida da planilha atual.

## Stack principal

- **Framework:** Next.js 16 (App Router + Turbopack), React 19, TypeScript (`strict`)
- **UI:** Tailwind CSS v4, shadcn/ui (Radix), `lucide-react`, tema claro e escuro
- **Backend:** Supabase (Postgres, Auth, Storage, Realtime e RLS) com `@supabase/ssr`
- **Dados e gráficos:** TanStack Query, react-hook-form, zod, `date-fns` (`pt-BR`), Recharts, SheetJS (`xlsx`)
- **Qualidade:** ESLint, Prettier, Vitest + PGlite (testes reais de migrations, triggers, views e RLS)

## Passo a passo de instalação e implantação

### 1. Criar o projeto no Supabase

1. Crie um novo projeto em [supabase.com](https://supabase.com).
2. Em **Authentication → Providers → Email**, mantenha o login por e-mail/senha ativado e **desative novos cadastros públicos** (*Allow new users to sign up* = desligado), pois usuários são convidados exclusivamente pelo administrador.
3. Em **Authentication → URL Configuration**, adicione a URL do sistema (ex.: `http://localhost:3000/**` e o domínio de produção) em *Redirect URLs*.

### 2. Configurar variáveis de ambiente

Copie `.env.example` para `.env.local` e preencha os valores obtidos em **Project Settings → API**:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon-ou-publishable
SUPABASE_SERVICE_ROLE_KEY=sua-chave-service-role
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

> **Segurança:** nunca exponha `SUPABASE_SERVICE_ROLE_KEY` com prefixo `NEXT_PUBLIC_`. Ela é utilizada apenas na Server Action de convite de usuários e nos scripts CLI.

### 3. Aplicar as migrations

Aplique os arquivos em `supabase/migrations/` na ordem numérica (`0001_schema.sql` até `0007_interface.sql`):

- **Com a Supabase CLI:**
  ```bash
  npx supabase link --project-ref <id-do-projeto>
  npx supabase db push
  ```
- **Ou manualmente:** execute cada arquivo `0001` a `0007` no **SQL Editor** do painel do Supabase, nessa ordem.

Para regenerar os tipos TypeScript diretamente do projeto conectado:

```bash
npm run db:tipos
```

Para validar localmente se todas as migrations aplicam do zero (usando Postgres embutido via PGlite, sem precisar de Docker):

```bash
npm run db:verificar
```

### 4. Criar o primeiro usuário administrador

1. No painel do Supabase, acesse **Authentication → Users → Add user → Create new user**.
2. Informe o e-mail institucional e uma senha com pelo menos 10 caracteres (marque *Auto Confirm User*).
3. O trigger `on_auth_user_created` promove automaticamente o **primeiro usuário cadastrado** ao papel `admin`. Os usuários convidados posteriormente por `/admin/usuarios` entram como `leitor` ou no papel escolhido pelo administrador.

### 5. Carregar feriados e (opcional) dados de desenvolvimento

- **Feriados nacionais e do Tocantins (produção e desenvolvimento):**
  - Pela interface: acesse **Administração → Configurações → Feriados** e clique em **Carregar feriados nacionais e TO (2026)**.
  - Ou via CLI:
    ```bash
    npm run feriados -- 2026
    ```
- **Seed de desenvolvimento (opcional — apenas ambiente DEV, nunca produção):**
  - Execute `supabase/seed.sql` no banco de desenvolvimento. Todos os registros fictícios usam o prefixo `[DEV]` e números SEI iniciados por `99.`.

### 6. Importar a planilha DIACA 2026

A importação usa o mesmo analisador puro (`src/features/importacao/parser.ts`) tanto pela interface quanto pela linha de comando, e recusa reimportar origens já gravadas:

- **Pela interface (recomendado):** faça login como `admin`, acesse **Administração → Importar planilha** (`/admin/importacao`) e siga os 4 passos (Envio → Pré-análise → Revisão → Confirmação).
- **Via CLI:**
  ```bash
  # 1) Simulação (não grava nada, exibe resumo e conferência da Consolidação)
  npm run importar -- "DIACA 2026_Secretaria Academica.xlsx" 2026

  # 2) Aplicação definitiva em transação única
  npm run importar -- "DIACA 2026_Secretaria Academica.xlsx" 2026 --aplicar
  ```

### 7. Executar localmente e verificar qualidade

```bash
npm install
npm run dev          # Desenvolvimento com Turbopack (http://localhost:3000)
npm run typecheck    # Checagem TypeScript (strict)
npm run lint         # ESLint
npm run test         # Testes unitários, parser e banco (PGlite)
npm run build        # Build de produção com Turbopack
```

## Módulos da plataforma

- **Painel (`/painel`):** indicadores do mês e acumulados no ano, gráficos e listas operacionais com atualização por Realtime.
- **Calendário (`/calendario`):** visualizações Mês, Semana, Dia e Agenda, camadas filtráveis, barras multi-dia com contador de participantes, aviso de conflito, faixa "Sem data definida", arrastar para criar/mover, exportação `.ics` e impressão A4 paisagem.
- **Solicitações (`/solicitacoes`) e Registros acadêmicos (`/registros`):** filtros na URL, filtros salvos, ações em massa, formulário em drawer com aviso de SEI duplicado e conflitos, lançamento em lote e **modo grade editável** com colagem do Excel (`Ctrl+V`) e desfazer (`Ctrl+Z`).
- **Cancelamentos (`/cancelamentos`):** assistente em etapas, proteção contra duplicidade, desfazer (gestor/admin) e cancelamento em lote de evento inteiro.
- **Atendimentos (`/atendimentos`) e Quantitativo (`/quantitativo`):** contador rápido diário (Interno/Externo), lançamentos detalhados e análises por mês, evento (com lista de presença), pessoa, público e tipo.
- **Processos SEI (`/processos`), Consolidação (`/consolidacao`) e Relatórios (`/relatorios`):** linha do tempo por SEI, matriz anual idêntica à aba Consolidação com detalhamento por célula e exportação no layout original, e 6 relatórios com XLSX, CSV e impressão A4.
- **Cadastros (`/eventos` e `/pessoas`):** CRUD completo, busca sem acento, fusão de duplicados com sugestões por similaridade, anexos (bucket privado com URLs assinadas) e histórico auditado.
- **Administração (`/admin/*`):** importação assistida, usuários e perfis, auditoria com diff campo a campo e configurações.

## Documentação adicional

Consulte [docs/DECISOES.md](docs/DECISOES.md) para o registro das decisões técnicas, justificativas das migrations complementares, fontes legais dos feriados e itens fora do escopo da v1.
