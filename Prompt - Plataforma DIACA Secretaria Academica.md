# Prompt - Plataforma DIACA Secretaria Academica

Dec 8, 2026 · @Iagor

## Como usar este documento

Copie tudo a partir da linha **PROMPT PARA O AGENTE** até o fim do documento e cole no agente de IA (Claude Code, Cursor, Lovable ou similar), com um projeto vazio aberto. O texto foi escrito a partir da análise da planilha DIACA 2026 (13 abas: Consolidação e JAN a DEZ) e já traz o modelo de dados em SQL, os módulos da sidebar, o calendário, as regras de negócio e a importação dos dados atuais.

Antes de colar, deixe à mão: a URL e as chaves do projeto Supabase (anon/publishable e service role) e o e-mail do primeiro administrador.

**PROMPT PARA O AGENTE — copie daqui até o fim**

## 1. Papel, contexto e objetivo

Você é um engenheiro full-stack sênior. Construa do zero a plataforma web **DIACA — Secretaria Acadêmica**, que substitui a planilha "DIACA 2026 — Secretaria Acadêmica". Toda a interface, os textos, as mensagens de erro e os dados em português do Brasil (pt-BR).

**Contexto.** A Secretaria Acadêmica de um órgão público controla hoje o trabalho em uma planilha Excel. Pelo vocabulário (processo SEI, Conselheiros, Procuradores de Contas, Tribunais de Contas), o órgão é um Tribunal de Contas; use linguagem institucional e sóbria. A planilha registra:

- **Informação Acadêmica:** solicitações de servidores e autoridades para participar de eventos externos (congressos, cursos, seminários), cada uma ligada a um processo SEI.
- **Cancelamentos** dessas solicitações.
- **Registro de Documentação, Registro de Atividade Educacional e Análise de Documentação:** certificados, atividades educacionais e verificações de situação acadêmica.
- **Atendimentos** interno e externo (quantitativo de pessoas atendidas).
- **Consolidação** mensal e anual de tudo isso.

**Problemas da planilha que o sistema deve eliminar:** 12 abas copiadas e totais digitados à mão; blocos de linhas duplicados que inflam os somatórios; números de SEI fora do padrão; várias pessoas na mesma célula; datas e período do evento escritos dentro de texto livre; status quase nunca preenchido; nenhum calendário, histórico, anexo ou controle de acesso.

**Objetivo.** Um painel completo em que a equipe lança tudo diretamente, sem planilhas, com:

- cadastro de solicitações, registros acadêmicos, cancelamentos e atendimentos (quantitativo de pessoas);
- calendário de eventos, prazos e compromissos;
- consolidação mensal e anual calculada automaticamente, com exportação;
- sidebar com todas as funcionalidades necessárias à operação diária;
- perfis de acesso, auditoria e importação dos dados da planilha atual.

**Princípios de projeto**

- O Postgres é a única fonte de verdade. Nenhum total é digitado: todos saem de consultas e views.
- Lançar tem de ser mais rápido que na planilha: teclado primeiro, modo grade editável e colagem de linhas do Excel.
- Tudo é rastreável: quem criou, alterou, cancelou e quando.
- Dados pessoais mínimos e protegidos por RLS (LGPD).

**Como trabalhar**

- Execute por fases, na ordem da seção 10. Ao fim de cada fase rode `tsc --noEmit`, o lint e o build, e corrija tudo antes de seguir.
- Diante de ambiguidade, escolha a opção mais simples, siga em frente e registre a decisão em `docs/DECISOES.md`. Pergunte somente se algo bloquear o trabalho.
- Não invente dados reais. Dados de exemplo só no seed de desenvolvimento, claramente marcados.
- Nunca exponha a chave service role no cliente.
- Fora do escopo da v1: integração com o SEI (o sistema só guarda o número do processo), emissão de documentos oficiais e envio automático de e-mails.

## 2. Stack e arquitetura

Use exatamente a stack abaixo; o Turbopack é o bundler do Next.js e deve estar ativo em desenvolvimento e build.

| Camada | Escolha |
| --- | --- |
| Framework | Next.js estável mais recente (App Router), React 19, TypeScript em modo `strict` |
| Bundler | Turbopack: `next dev --turbopack` e `next build --turbopack` (na versão 16 já é o padrão) |
| Estilo | Tailwind CSS v4, shadcn/ui (Radix), lucide-react; tokens em variáveis CSS; tema claro e escuro |
| Backend | Supabase: Postgres, Auth, Storage, Realtime e RLS. Clientes com `@supabase/ssr` (browser, server e middleware) |
| Dados e formulários | TanStack Query, TanStack Table, react-hook-form, zod |
| Datas e gráficos | date-fns (locale pt-BR), recharts |
| Planilhas | xlsx (SheetJS) para importar e exportar |
| Extras de UI | sonner (toasts), cmdk (busca global Ctrl+K), @dnd-kit (arrastar no calendário, opcional) |
| Qualidade | ESLint, Prettier, Vitest (utilitários), Playwright (fluxo principal), tipos do banco via `supabase gen types typescript` |

**Estrutura de pastas**

```text
/
├─ supabase/
│  ├─ migrations/        # SQL versionado (schema, views, triggers, RLS)
│  └─ seed.sql           # catálogos e dados de exemplo de DEV
├─ docs/DECISOES.md
├─ scripts/importar-planilha.ts
└─ src/
   ├─ app/
   │  ├─ (auth)/login/
   │  └─ (app)/           # layout com sidebar + topbar
   │     ├─ painel/  calendario/  solicitacoes/  registros/
   │     ├─ cancelamentos/  atendimentos/  quantitativo/
   │     ├─ eventos/  pessoas/  processos/
   │     ├─ consolidacao/  relatorios/
   │     └─ admin/ (importacao, usuarios, auditoria, configuracoes)
   ├─ components/ui/       # shadcn
   ├─ components/layout/   # Sidebar, Topbar, CommandPalette
   ├─ features/<modulo>/   # components, queries, actions, schemas
   └─ lib/ (supabase/, datas.ts, sei.ts, nomes.ts, permissoes.ts)
```

**Convenções**

- Leituras em Server Components; mutações em Server Actions com validação zod e checagem de papel no servidor. A interface esconde o que o papel não pode fazer, mas quem protege é a RLS.
- Datas de negócio são `date` (sem fuso) no banco e aparecem como dd/MM/aaaa. "Hoje" usa America/Sao\_Paulo.
- Listas com paginação no servidor (25, 50 ou 100 por página). Filtros e ordenação ficam na URL, para o link ser compartilhável.
- Exclusão lógica (`deleted_at`) em solicitações, cancelamentos e atendimentos. Exclusão definitiva só por administrador e só em cadastros sem vínculo.
- Busca sem acento e sem diferenciar maiúsculas (extensões `unaccent` e `pg_trgm`).
- Variáveis de ambiente: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` (somente servidor). Crie `.env.example`.
- Acessibilidade WCAG AA: foco visível, rótulos em todos os campos, contraste, navegação por teclado, `aria-live` nos toasts.

## 3. Análise da planilha atual (base dos requisitos)

A planilha tem 13 abas: **Consolidação** e 12 abas mensais (JAN a DEZ) com layout idêntico. Em cada aba mensal, a linha 6 guarda os totais (`=SOMA(8:250)`) e as linhas 8 a 250 guardam os lançamentos. A aba Consolidação apenas lê esses totais (`=JAN!$J6`, `=JAN!$L6`, `=JAN!$C6`, `=JAN!$B6`).

**Colunas da aba mensal e destino no sistema**

| Col. | Cabeçalho | Conteúdo real | Destino no sistema |
| --- | --- | --- | --- |
| A | DATA | Data do atendimento; só usada em NOV e DEZ (formato dd/mm) | `atendimentos.data` e `solicitacoes.data_registro` |
| B | INTERNO | Atendimentos internos: total do mês digitado na 1ª linha (em NOV, valor por dia) | `atendimentos` com `publico = interno` |
| C | EXTERNO | Idem, público externo | `atendimentos` com `publico = externo` |
| D | N° | Sequencial dentro do mês (01, 02…), misturando texto e número | `solicitacoes.numero`, automático por mês |
| E | PROCESSO (SEI) | Nº do processo SEI, formato AA.NNNNNN-D, ex.: 26.000107-4 | `solicitacoes.processo_sei` |
| F | SOLICITANTE / INSTRUTOR | Uma ou várias pessoas por célula (quebra de linha, " e ", vírgula) | `pessoas` e `solicitacao_participantes` |
| G | Registro Documentação | 1 por registro | `tipo = registro_documentacao` |
| H | Reg Atividade Educacional | 1 por registro | `tipo = registro_atividade_educacional` |
| I | Análise de documentação | 1 por registro | `tipo = analise_documentacao` |
| J | Informação Acadêmica | Nº de pessoas da solicitação | `tipo = informacao_academica`; a contagem vem dos participantes |
| K | DESCRIÇÃO | Evento, período e cidade em texto livre | `eventos` (nome, datas, cidade/UF) e `solicitacoes.descricao` |
| L | CANCELAMENTO | Nº de pessoas canceladas, em linha própria que repete o SEI original | `cancelamentos` e `cancelamento_participantes` |
| M | STATUS / SITUAÇÃO | ENTREGUE, CANCELADO ou PENDENTE; só preenchido em MAR | `solicitacoes.status` |
| N | OBSERVAÇÕES | Nunca preenchida | `solicitacoes.observacoes` |

**Regras de cálculo que o sistema deve reproduzir**

1. **Informação Acadêmica conta pessoas**, não solicitações. Pessoas cuja solicitação foi cancelada depois continuam contadas no mês em que a solicitação foi registrada (em MAR, J = 19 inclui duas linhas com status CANCELADO).
2. **Cancelamento conta pessoas canceladas** e pertence ao mês da data do cancelamento, não ao da solicitação original.
3. **Registro de Documentação, Registro de Atividade Educacional e Análise de Documentação contam registros** (1 por linha), não pessoas.
4. **Subtotal "SECRETARIA ACADÊMICA" = Informação Acadêmica + Cancelamento** (volume de trabalho, não saldo). **"ATENDIMENTO" = Externo + Interno.**
5. A Consolidação original ignora G, H e I. O sistema deve incluí-los e, além disso, mostrar o saldo de pessoas ativas (participantes ainda não cancelados).

**Números de referência da Consolidação 2026** (a importação só está correta se o sistema reproduzir esta tabela)

| Mês | Informação Acadêmica | Cancelamento | Subtotal Secretaria | Atend. externo | Atend. interno |
| --- | --- | --- | --- | --- | --- |
| JAN | 3 | 0 | 3 | 17 | 4 |
| FEV | 12 | 0 | 12 | 3 | 2 |
| MAR | 19 | 5 | 24 | 4 | 2 |
| ABR | 13 | 3 | 16 | 76 | 11 |
| MAI | 24 | 1 | 25 | 11 | 6 |
| JUN | 18 | 1 | 19 | 18 | 9 |
| JUL | 43 | 1 | 44 | 6 | 17 |
| AGO | 28 | 0 | 28 | 22 | 27 |
| SET | 51 | 2 | 53 | 21 | 23 |
| OUT | 43 | 5 | 48 | 19 | 9 |
| NOV | 9 | 5 | 14 | 54 | 5 |
| DEZ | 2 | 2 | 4 | 2 | 0 |
| **Total** | **265** | **25** | **290** | **253** | **115** |

Além disso, NOV tem 3 Registros de Documentação, 6 Registros de Atividade Educacional e 4 Análises de Documentação. MAR tem, no bloco inferior (linhas 161 a 250), 4 Registros de Documentação e 3 de Atividade Educacional únicos.

**Problemas de qualidade encontrados e como tratar**

- **Bloco duplicado em MAR (linhas 161 a 250):** 78 linhas que são apenas 7 registros repetidos de 8 a 13 vezes. Por isso `G6 = 50` e `H6 = 28` estão inflados; os valores reais são 4 e 3. Importe os 7 registros únicos.
- **SEI:** 248 linhas com solicitante e 215 SEI distintos; cerca de 30 SEI aparecem mais de uma vez. Parte são cancelamentos que citam o SEI original (esperado) e parte são duplicidades reais (ex.: 26.004285-4 duas vezes em AGO; 26.004786-4 duas vezes em SET). Cinco SEI de AGO estão sem máscara (ex.: `26003952-7`). Normalize e sinalize duplicidades para revisão.
- **Várias pessoas por célula**, separadas por quebra de linha, " e ", vírgula ou espaços repetidos. O número da coluna J é a referência; se o número de nomes extraídos divergir de J, marque a linha para revisão.
- **Nomes inconsistentes:** "Conselheiro Severiano josé Costandrade de Aguiar" e "Severiano José Costandrade de Aguiar"; título (Conselheiro/a, Procurador de Contas) misturado ao nome. Separe título (`tipo`) de nome e sugira fusão de cadastros parecidos.
- **Evento repetido por pessoa:** o X Encontro Nacional dos Tribunais de Contas (ENTC) aparece em pelo menos 35 linhas, com várias grafias. Normalize para um evento único com muitos participantes, agrupando por similaridade com confirmação humana.
- **Cancelamento duplicado:** em SET (linha 21) o SEI 26.005126-8 tem J = 1 e L = 1 na mesma linha e volta a ser cancelado em OUT (linha 25). Detecte cancelamentos repetidos do mesmo SEI e peça confirmação.
- **STATUS** só existe em MAR; nas demais abas, o status é inferido (seção 9.2, regra 9), em geral: `cancelada` se houver cancelamento do SEI, senão `entregue`.
- **DESCRIÇÃO** segue o padrão "Nome do evento, a se realizar nos dias 18 a 22 de maio de 2026, na cidade de Belo Horizonte/MG." O sistema deve gerar esse texto a partir do evento e permitir editá-lo.

## 4. Modelo de dados (Supabase / Postgres)

Aplique o SQL desta seção como as migrations em `supabase/migrations/` (`0001_schema.sql`, `0002_logica.sql`, `0003_rls.sql`), nessa ordem (a 0004 está na seção 8). Ele é a referência do projeto: altere só o necessário e registre a mudança em `docs/DECISOES.md`. Depois gere os tipos com `supabase gen types typescript`.

**Relações principais**

- `eventos` 1—N `solicitacoes`: um evento reúne várias solicitações, cada uma com seu SEI.
- `solicitacoes` N—N `pessoas` por `solicitacao_participantes`; cada participante tem situação `ativo` ou `cancelado`.
- `solicitacoes` 1—N `cancelamentos`; `cancelamentos` N—N `solicitacao_participantes` por `cancelamento_participantes`.
- `atendimentos` guarda o quantitativo de pessoas atendidas (interno ou externo), com `pessoa_id` e `solicitacao_id` opcionais.
- `agenda_itens` guarda prazos, reuniões, lembretes e feriados. O calendário lê a view `vw_calendario`, que junta eventos, agenda e cancelamentos.
- `profiles` (papéis), `anexos`, `solicitacao_historico` e `audit_log` dão acesso, arquivos e rastreabilidade.

**Decisões de modelagem**

- O SEI tem máscara `AA.NNNNNN-D`, validada por CHECK.
- `numero` é o N° sequencial por mês, gerado por trigger (substitui a coluna D).
- `quantidade_pessoas` acompanha os participantes; quando os nomes de uma linha importada não puderem ser identificados, guarda o valor da coluna J.
- Cancelar nunca apaga a solicitação: muda o status, pode ser desfeito e fica no histórico.

### 4.1 Tipos e tabelas (`0001_schema.sql`)

```sql
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- Wrapper imutável (necessário para colunas geradas e índices)
create or replace function public.f_unaccent(text)
returns text language sql immutable parallel safe strict
set search_path = ''
as $$ select extensions.unaccent('extensions.unaccent'::regdictionary, $1) $$;

create type public.app_role as enum ('admin','gestor','atendente','leitor');
create type public.tipo_pessoa as enum ('conselheiro','procurador_contas','servidor','estagiario','externo','outro');
create type public.tipo_registro as enum ('informacao_academica','registro_documentacao','registro_atividade_educacional','analise_documentacao');
create type public.status_solicitacao as enum ('pendente','em_andamento','entregue','parcialmente_cancelada','cancelada');
create type public.tipo_evento as enum ('congresso','seminario','curso','capacitacao','encontro','oficina','forum','outro');
create type public.modalidade_evento as enum ('presencial','online','hibrido');
create type public.publico_atendimento as enum ('interno','externo');
create type public.canal_atendimento as enum ('presencial','telefone','email','sei','whatsapp','outro');
create type public.tipo_agenda as enum ('prazo','reuniao','lembrete','feriado','atividade_educacional','outro');

-- Usuários do sistema (1:1 com auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null unique,
  papel public.app_role not null default 'leitor',
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

-- Pessoas (solicitantes, instrutores, autoridades)
create table public.pessoas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(btrim(nome)) >= 3),
  nome_busca text generated always as (lower(public.f_unaccent(nome))) stored,
  tipo public.tipo_pessoa not null default 'servidor',
  cargo text,
  lotacao text,
  email text,
  telefone text,
  ativo boolean not null default true,
  observacoes text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index pessoas_nome_trgm on public.pessoas using gin (nome_busca extensions.gin_trgm_ops);

-- Eventos (congressos, cursos, seminários, atividades educacionais)
create table public.eventos (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  nome_busca text generated always as (lower(public.f_unaccent(nome))) stored,
  tipo public.tipo_evento not null default 'outro',
  modalidade public.modalidade_evento not null default 'presencial',
  organizador text,
  cidade text,
  uf text check (uf ~ '^[A-Z]{2}$'),
  pais text not null default 'Brasil',
  data_inicio date,            -- nula = data a definir (aparece em Sem data no calendário)
  data_fim date,
  sem_custo boolean not null default false,
  vagas integer check (vagas is null or vagas >= 0),
  link text,
  descricao text,
  cancelado boolean not null default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (data_fim is null or data_inicio is null or data_fim >= data_inicio)
);
create index eventos_nome_trgm on public.eventos using gin (nome_busca extensions.gin_trgm_ops);
create index eventos_datas on public.eventos (data_inicio, data_fim);

-- Solicitações e registros acadêmicos (colunas D, E, F, G a K e M da planilha)
create table public.solicitacoes (
  id uuid primary key default gen_random_uuid(),
  data_registro date not null default current_date,
  ano smallint generated always as (extract(year from data_registro)::smallint) stored,
  mes smallint generated always as (extract(month from data_registro)::smallint) stored,
  numero integer,                                   -- N° sequencial por mês (trigger)
  tipo public.tipo_registro not null default 'informacao_academica',
  processo_sei text not null check (processo_sei ~ '^\d{2}\.\d{6}-\d$'),
  evento_id uuid references public.eventos(id) on delete set null,
  descricao text not null,
  quantidade_pessoas integer not null default 1 check (quantidade_pessoas >= 0),
  status public.status_solicitacao not null default 'pendente',
  data_entrega date,
  responsavel_id uuid references public.profiles(id),
  observacoes text,
  origem_importacao text,                           -- ex.: 'DIACA2026:MAR:L12'
  deleted_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index solicitacoes_numero_mes on public.solicitacoes (ano, mes, numero) where deleted_at is null;
create index solicitacoes_sei on public.solicitacoes (processo_sei);
create index solicitacoes_evento on public.solicitacoes (evento_id);
create index solicitacoes_periodo on public.solicitacoes (ano, mes, tipo) where deleted_at is null;
create index solicitacoes_status on public.solicitacoes (status) where deleted_at is null;

create table public.solicitacao_participantes (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null references public.solicitacoes(id) on delete cascade,
  pessoa_id uuid not null references public.pessoas(id),
  situacao text not null default 'ativo' check (situacao in ('ativo','cancelado')),
  cancelado_em date,
  unique (solicitacao_id, pessoa_id)
);
create index participantes_pessoa on public.solicitacao_participantes (pessoa_id);

create table public.solicitacao_historico (
  id bigint generated always as identity primary key,
  solicitacao_id uuid not null references public.solicitacoes(id) on delete cascade,
  status_anterior public.status_solicitacao,
  status_novo public.status_solicitacao not null,
  comentario text,
  usuario_id uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Cancelamentos (coluna L da planilha)
create table public.motivos_cancelamento (
  id smallint generated always as identity primary key,
  nome text not null unique,
  ativo boolean not null default true
);

create table public.cancelamentos (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null references public.solicitacoes(id),
  processo_sei text not null,                       -- cópia do SEI no momento do cancelamento
  data_cancelamento date not null default current_date,
  motivo_id smallint references public.motivos_cancelamento(id),
  motivo_detalhe text,
  solicitado_por text,
  quantidade_pessoas integer not null default 1 check (quantidade_pessoas > 0),
  observacoes text,
  desfeito_em timestamptz,
  origem_importacao text,
  deleted_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index cancelamentos_data on public.cancelamentos (data_cancelamento) where deleted_at is null;
create index cancelamentos_sei on public.cancelamentos (processo_sei);

create table public.cancelamento_participantes (
  cancelamento_id uuid not null references public.cancelamentos(id) on delete cascade,
  participante_id uuid not null references public.solicitacao_participantes(id) on delete cascade,
  primary key (cancelamento_id, participante_id)
);

-- Atendimentos / quantitativo de pessoas (colunas A, B e C da planilha)
create table public.atendimentos (
  id uuid primary key default gen_random_uuid(),
  data date not null default current_date,
  publico public.publico_atendimento not null,
  quantidade integer not null default 1 check (quantidade > 0),
  canal public.canal_atendimento not null default 'presencial',
  assunto text,
  pessoa_id uuid references public.pessoas(id),
  solicitacao_id uuid references public.solicitacoes(id) on delete set null,
  consolidado boolean not null default false,       -- true = total mensal importado, sem detalhe diário
  observacoes text,
  origem_importacao text,
  deleted_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index atendimentos_data on public.atendimentos (data, publico) where deleted_at is null;

-- Agenda do calendário (prazos, reuniões, lembretes, feriados)
create table public.agenda_itens (
  id uuid primary key default gen_random_uuid(),
  titulo text not null,
  tipo public.tipo_agenda not null default 'lembrete',
  data_inicio date not null,
  data_fim date,
  dia_inteiro boolean not null default true,
  hora_inicio time,
  hora_fim time,
  local text,
  descricao text,
  evento_id uuid references public.eventos(id) on delete cascade,
  solicitacao_id uuid references public.solicitacoes(id) on delete cascade,
  cor text check (cor is null or cor ~ '^#[0-9A-Fa-f]{6}$'),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (data_fim is null or data_fim >= data_inicio)
);
create index agenda_datas on public.agenda_itens (data_inicio, data_fim);

-- Anexos (arquivos no Storage, bucket privado anexos)
create table public.anexos (
  id uuid primary key default gen_random_uuid(),
  entidade text not null check (entidade in ('solicitacao','cancelamento','evento','pessoa')),
  entidade_id uuid not null,
  storage_path text not null,
  nome_arquivo text not null,
  mime text,
  tamanho_bytes bigint,
  enviado_por uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index anexos_entidade on public.anexos (entidade, entidade_id);

-- Auditoria e configurações
create table public.audit_log (
  id bigint generated always as identity primary key,
  tabela text not null,
  registro_id uuid,
  acao text not null check (acao in ('INSERT','UPDATE','DELETE')),
  dados_antes jsonb,
  dados_depois jsonb,
  usuario_id uuid,
  created_at timestamptz not null default now()
);
create index audit_registro on public.audit_log (tabela, registro_id, created_at desc);

create table public.configuracoes (
  chave text primary key,
  valor jsonb not null,
  updated_at timestamptz not null default now()
);
```

### 4.2 Triggers, funções e views (`0002_logica.sql`)

As views usam `security_invoker = true`, então a RLS do usuário continua valendo. `vw_consolidacao_mensal` reproduz a aba Consolidação seguindo as regras da seção 3.

```sql
-- updated_at automático
create or replace function public.tg_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['pessoas','eventos','solicitacoes','cancelamentos','atendimentos','agenda_itens','configuracoes'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.tg_updated_at()', 'set_updated_at_' || t, t);
  end loop;
end $$;

-- N° sequencial por mês (coluna D da planilha), sem corrida entre usuários
create or replace function public.tg_solicitacao_numero() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.numero is null then
    perform pg_advisory_xact_lock(hashtext('solicitacao_numero_' || to_char(new.data_registro, 'YYYYMM')));
    select coalesce(max(s.numero), 0) + 1 into new.numero
      from public.solicitacoes s
     where s.ano = extract(year from new.data_registro)
       and s.mes = extract(month from new.data_registro);
  end if;
  return new;
end $$;

create trigger solicitacao_numero before insert on public.solicitacoes
for each row execute function public.tg_solicitacao_numero();

-- Quantidade de pessoas = nº de participantes (quando houver)
create or replace function public.tg_sync_qtd_pessoas() returns trigger
language plpgsql set search_path = '' as $$
declare v_sol uuid;
begin
  if tg_op = 'DELETE' then v_sol := old.solicitacao_id; else v_sol := new.solicitacao_id; end if;
  update public.solicitacoes s
     set quantidade_pessoas = c.n
    from (select count(*)::int as n from public.solicitacao_participantes where solicitacao_id = v_sol) c
   where s.id = v_sol and c.n > 0;
  return null;
end $$;

create trigger sync_qtd_pessoas after insert or delete on public.solicitacao_participantes
for each row execute function public.tg_sync_qtd_pessoas();

-- Histórico de status
create or replace function public.tg_historico_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.solicitacao_historico (solicitacao_id, status_novo, usuario_id)
    values (new.id, new.status, auth.uid());
  elsif new.status is distinct from old.status then
    insert into public.solicitacao_historico (solicitacao_id, status_anterior, status_novo, usuario_id)
    values (new.id, old.status, new.status, auth.uid());
  end if;
  return null;
end $$;

create trigger historico_status after insert or update of status on public.solicitacoes
for each row execute function public.tg_historico_status();

-- O primeiro usuário cadastrado vira administrador; os demais entram como leitor
create or replace function public.tg_novo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, nome, email, papel)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1)),
    new.email,
    case when exists (select 1 from public.profiles) then 'leitor'::public.app_role else 'admin'::public.app_role end
  );
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
for each row execute function public.tg_novo_usuario();

-- Status da solicitação a partir dos participantes cancelados
create or replace function public.recalcular_status_solicitacao(p_id uuid) returns void
language plpgsql set search_path = '' as $$
declare v_total int; v_canc int; v_atual public.status_solicitacao;
begin
  select count(*), count(*) filter (where situacao = 'cancelado') into v_total, v_canc
    from public.solicitacao_participantes where solicitacao_id = p_id;
  select status into v_atual from public.solicitacoes where id = p_id;
  if v_total > 0 and v_canc = v_total then
    update public.solicitacoes set status = 'cancelada' where id = p_id;
  elsif v_canc > 0 then
    update public.solicitacoes set status = 'parcialmente_cancelada' where id = p_id;
  elsif v_atual in ('cancelada', 'parcialmente_cancelada') then
    -- cancelamento desfeito: volta ao último status que não era de cancelamento
    update public.solicitacoes
       set status = coalesce((select h.status_novo
                                from public.solicitacao_historico h
                               where h.solicitacao_id = p_id
                                 and h.status_novo not in ('cancelada', 'parcialmente_cancelada')
                               order by h.id desc limit 1), 'pendente')
     where id = p_id;
  end if;
end $$;

-- Registrar cancelamento (transação única)
create or replace function public.registrar_cancelamento(
  p_solicitacao_id uuid,
  p_data date,
  p_participantes uuid[] default null,
  p_motivo_id smallint default null,
  p_detalhe text default null,
  p_solicitado_por text default null,
  p_observacoes text default null,
  p_quantidade integer default null
) returns uuid
language plpgsql set search_path = '' as $$
declare v_id uuid; v_sei text; v_qtd int;
begin
  select processo_sei into v_sei from public.solicitacoes
   where id = p_solicitacao_id and deleted_at is null;
  if v_sei is null then raise exception 'Solicitação não encontrada'; end if;

  v_qtd := coalesce(array_length(p_participantes, 1), p_quantidade, 1);

  insert into public.cancelamentos
    (solicitacao_id, processo_sei, data_cancelamento, motivo_id, motivo_detalhe, solicitado_por, quantidade_pessoas, observacoes, created_by)
  values
    (p_solicitacao_id, v_sei, p_data, p_motivo_id, p_detalhe, p_solicitado_por, v_qtd, p_observacoes, auth.uid())
  returning id into v_id;

  if p_participantes is not null then
    insert into public.cancelamento_participantes (cancelamento_id, participante_id)
      select v_id, x from unnest(p_participantes) as x;
    update public.solicitacao_participantes
       set situacao = 'cancelado', cancelado_em = p_data
     where id = any (p_participantes) and solicitacao_id = p_solicitacao_id;
    perform public.recalcular_status_solicitacao(p_solicitacao_id);
  else
    update public.solicitacoes set status = 'cancelada' where id = p_solicitacao_id;
  end if;
  return v_id;
end $$;

-- Desfazer cancelamento (reativa participantes e recalcula o status)
create or replace function public.desfazer_cancelamento(p_id uuid) returns void
language plpgsql set search_path = '' as $$
declare v_sol uuid;
begin
  update public.cancelamentos set desfeito_em = now()
   where id = p_id and desfeito_em is null
  returning solicitacao_id into v_sol;
  if v_sol is null then raise exception 'Cancelamento inexistente ou já desfeito'; end if;

  update public.solicitacao_participantes sp
     set situacao = 'ativo', cancelado_em = null
    from public.cancelamento_participantes cp
   where cp.cancelamento_id = p_id and cp.participante_id = sp.id;

  perform public.recalcular_status_solicitacao(v_sol);
end $$;

-- Auditoria genérica
create or replace function public.tg_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_antes jsonb; v_depois jsonb; v_id uuid;
begin
  if tg_op = 'DELETE' then
    v_antes := to_jsonb(old); v_id := (v_antes ->> 'id')::uuid;
  elsif tg_op = 'INSERT' then
    v_depois := to_jsonb(new); v_id := (v_depois ->> 'id')::uuid;
  else
    v_antes := to_jsonb(old); v_depois := to_jsonb(new); v_id := (v_depois ->> 'id')::uuid;
  end if;
  insert into public.audit_log (tabela, registro_id, acao, dados_antes, dados_depois, usuario_id)
  values (tg_table_name, v_id, tg_op, v_antes, v_depois, auth.uid());
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','pessoas','eventos','solicitacoes','cancelamentos','atendimentos','agenda_itens'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.tg_audit()', 'audit_' || t, t);
  end loop;
end $$;

-- ===== Views =====
create or replace view public.vw_solicitacoes_resumo with (security_invoker = true) as
select s.*,
       e.nome as evento_nome, e.data_inicio as evento_inicio, e.data_fim as evento_fim,
       e.cidade as evento_cidade, e.uf as evento_uf,
       coalesce(p.total, 0) as pessoas_total,
       coalesce(p.ativas, 0) as pessoas_ativas,
       coalesce(p.canceladas, 0) as pessoas_canceladas,
       p.nomes
from public.solicitacoes s
left join public.eventos e on e.id = s.evento_id
left join lateral (
  select count(*)::int as total,
         (count(*) filter (where sp.situacao = 'ativo'))::int as ativas,
         (count(*) filter (where sp.situacao = 'cancelado'))::int as canceladas,
         string_agg(pe.nome, ', ' order by pe.nome) as nomes
    from public.solicitacao_participantes sp
    join public.pessoas pe on pe.id = sp.pessoa_id
   where sp.solicitacao_id = s.id
) p on true
where s.deleted_at is null;

-- Reproduz a aba Consolidação (e acrescenta os registros G, H e I)
create or replace view public.vw_consolidacao_mensal with (security_invoker = true) as
with sol as (
  select ano::int as ano, mes::int as mes,
         coalesce(sum(quantidade_pessoas) filter (where tipo = 'informacao_academica'), 0)::int as informacao_academica,
         (count(*) filter (where tipo = 'registro_documentacao'))::int as registro_documentacao,
         (count(*) filter (where tipo = 'registro_atividade_educacional'))::int as registro_atividade_educacional,
         (count(*) filter (where tipo = 'analise_documentacao'))::int as analise_documentacao
    from public.solicitacoes
   where deleted_at is null
   group by 1, 2
), can as (
  select extract(year from data_cancelamento)::int as ano,
         extract(month from data_cancelamento)::int as mes,
         sum(quantidade_pessoas)::int as cancelamento
    from public.cancelamentos
   where deleted_at is null and desfeito_em is null
   group by 1, 2
), ate as (
  select extract(year from data)::int as ano,
         extract(month from data)::int as mes,
         coalesce(sum(quantidade) filter (where publico = 'externo'), 0)::int as atendimento_externo,
         coalesce(sum(quantidade) filter (where publico = 'interno'), 0)::int as atendimento_interno
    from public.atendimentos
   where deleted_at is null
   group by 1, 2
), chaves as (
  select ano, mes from sol union select ano, mes from can union select ano, mes from ate
)
select k.ano, k.mes,
       coalesce(sol.informacao_academica, 0) as informacao_academica,
       coalesce(can.cancelamento, 0) as cancelamento,
       coalesce(sol.informacao_academica, 0) + coalesce(can.cancelamento, 0) as subtotal_secretaria,
       coalesce(sol.registro_documentacao, 0) as registro_documentacao,
       coalesce(sol.registro_atividade_educacional, 0) as registro_atividade_educacional,
       coalesce(sol.analise_documentacao, 0) as analise_documentacao,
       coalesce(ate.atendimento_externo, 0) as atendimento_externo,
       coalesce(ate.atendimento_interno, 0) as atendimento_interno,
       coalesce(ate.atendimento_externo, 0) + coalesce(ate.atendimento_interno, 0) as atendimento_total
from chaves k
left join sol using (ano, mes)
left join can using (ano, mes)
left join ate using (ano, mes);

-- Fonte única do calendário
create or replace view public.vw_calendario with (security_invoker = true) as
select 'evento'::text as origem, e.id as origem_id, e.nome as titulo, e.tipo::text as categoria,
       e.data_inicio, coalesce(e.data_fim, e.data_inicio) as data_fim,
       true as dia_inteiro, null::time as hora_inicio, null::time as hora_fim,
       case when e.cancelado then 'cancelado' else 'ativo' end as situacao,
       (select count(*)::int
          from public.solicitacoes s
          join public.solicitacao_participantes sp on sp.solicitacao_id = s.id
         where s.evento_id = e.id and s.deleted_at is null and sp.situacao = 'ativo') as qtd_pessoas,
       concat_ws('/', e.cidade, e.uf) as local
  from public.eventos e
 where e.data_inicio is not null
union all
select 'agenda', a.id, a.titulo, a.tipo::text, a.data_inicio, coalesce(a.data_fim, a.data_inicio),
       a.dia_inteiro, a.hora_inicio, a.hora_fim, 'ativo', null::int, a.local
  from public.agenda_itens a
union all
select 'cancelamento', c.id, 'Cancelamento — SEI ' || c.processo_sei, 'cancelamento',
       c.data_cancelamento, c.data_cancelamento, true, null::time, null::time, 'ativo', c.quantidade_pessoas, null::text
  from public.cancelamentos c
 where c.deleted_at is null and c.desfeito_em is null;
```

### 4.3 RLS e catálogo inicial (`0003_rls.sql`)

```sql
create or replace function public.papel_atual() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select papel from public.profiles where id = auth.uid() and ativo
$$;

-- Tabelas operacionais: leitura para qualquer usuário ativo;
-- escrita para admin, gestor e atendente; exclusão definitiva só para admin
do $$
declare t text;
begin
  foreach t in array array['pessoas','eventos','solicitacoes','solicitacao_participantes','solicitacao_historico',
                           'cancelamentos','cancelamento_participantes','atendimentos','agenda_itens','anexos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.papel_atual() is not null)', t || '_sel', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (public.papel_atual() in (''admin'',''gestor'',''atendente''))', t || '_ins', t);
    execute format('create policy %I on public.%I for update to authenticated using (public.papel_atual() in (''admin'',''gestor'',''atendente'')) with check (public.papel_atual() in (''admin'',''gestor'',''atendente''))', t || '_upd', t);
    execute format('create policy %I on public.%I for delete to authenticated using (public.papel_atual() = ''admin'')', t || '_del', t);
  end loop;
end $$;

-- Catálogos e configurações: leitura geral; escrita só admin e gestor
do $$
declare t text;
begin
  foreach t in array array['motivos_cancelamento','configuracoes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using (public.papel_atual() is not null)', t || '_sel', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.papel_atual() in (''admin'',''gestor'')) with check (public.papel_atual() in (''admin'',''gestor''))', t || '_adm', t);
  end loop;
end $$;

-- Perfis: cada um vê o próprio; admin vê e altera todos
alter table public.profiles enable row level security;
create policy profiles_sel on public.profiles for select to authenticated
  using (id = auth.uid() or public.papel_atual() = 'admin');
create policy profiles_adm on public.profiles for all to authenticated
  using (public.papel_atual() = 'admin') with check (public.papel_atual() = 'admin');

-- Auditoria: só admin lê; ninguém escreve direto (apenas triggers security definer)
alter table public.audit_log enable row level security;
create policy audit_sel on public.audit_log for select to authenticated
  using (public.papel_atual() = 'admin');

-- Motivos de cancelamento iniciais (a planilha não registra motivo; lista editável na interface)
insert into public.motivos_cancelamento (nome) values
  ('Evento cancelado ou adiado'),
  ('Desistência do participante'),
  ('Indisponibilidade de agenda'),
  ('Alteração de data ou de local'),
  ('Falta de disponibilidade orçamentária'),
  ('Duplicidade de solicitação'),
  ('Outro');
```

**Complementos obrigatórios**

- **Storage:** crie o bucket privado `anexos` (limite de 10 MB por arquivo; PDF, imagens, DOCX e XLSX). Políticas: ler para qualquer usuário ativo; enviar para admin, gestor e atendente; apagar só admin. Caminho: `{entidade}/{entidade_id}/{uuid}-{nome}`. Gere URLs assinadas de curta duração para download.
- **Configurações iniciais** (tabela `configuracoes`): `orgao_nome`, `exercicio_atual` (2026), `dias_alerta_pendencia` (padrão 5), `semana_comeca_em` (`domingo`).
- **Realtime:** habilite para `solicitacoes`, `cancelamentos`, `atendimentos`, `eventos` e `agenda_itens`.
- **Seed de desenvolvimento** (`supabase/seed.sql`): só com dados fictícios, nomes claramente falsos e SEI começando em 99.
- **Feriados:** carregue os feriados nacionais e do Tocantins do ano corrente em `agenda_itens` (`tipo = feriado`) por um script de seed separado, com fonte oficial citada em `docs/DECISOES.md`.

## 5. Layout, sidebar e módulos

O layout autenticado tem três áreas: **sidebar** fixa à esquerda (264 px, recolhível para 72 px só com ícones e tooltips; no celular vira gaveta), **topbar** e área de conteúdo. Cada página tem título, breadcrumb e as ações principais à direita.

**Itens da sidebar (nesta ordem)**

| Grupo | Item e rota | O que entrega |
| --- | --- | --- |
| Visão geral | Painel `/painel` | Indicadores do mês e do ano, gráficos, próximos eventos, pendências mais antigas |
| Visão geral | Calendário `/calendario` | Eventos, prazos, cancelamentos e agenda (seção 6) |
| Registros | Solicitações `/solicitacoes` | Informação Acadêmica: listagem, formulário, modo grade, lançamento em lote (seção 7.1) |
| Registros | Registros acadêmicos `/registros` | Abas Registro de Documentação, Registro de Atividade Educacional e Análise de Documentação |
| Registros | Cancelamentos `/cancelamentos` | Registro e histórico de cancelamentos, com desfazer (seção 7.2) |
| Registros | Atendimentos `/atendimentos` | Quantitativo diário de pessoas atendidas, interno e externo (seção 7.3) |
| Consultas | Quantitativo de pessoas `/quantitativo` | Análise de pessoas por evento, por mês, por tipo e por público (seção 7.3) |
| Consultas | Processos SEI `/processos` | Busca por número de SEI com linha do tempo: solicitações, cancelamentos, anexos e histórico |
| Consultas | Consolidação `/consolidacao` | Matriz anual idêntica à aba Consolidação, com detalhamento ao clicar na célula |
| Consultas | Relatórios `/relatorios` | Relatórios filtráveis com exportação XLSX, CSV e PDF |
| Cadastros | Eventos `/eventos` | Catálogo de eventos com participantes e datas |
| Cadastros | Pessoas `/pessoas` | Cadastro de solicitantes e instrutores, com histórico de participações e fusão de duplicados |
| Administração (só admin) | Importar planilha `/admin/importacao` | Importação assistida da planilha DIACA (seção 9.2) |
| Administração (só admin) | Usuários e perfis `/admin/usuarios` | Convidar, ativar, desativar e definir papel |
| Administração (só admin) | Auditoria `/admin/auditoria` | Quem fez o quê e quando, com comparação antes e depois |
| Administração (admin e gestor) | Configurações `/admin/configuracoes` | Motivos de cancelamento, nome do órgão, exercício, prazos de alerta, feriados |
| Rodapé | Ajuda e atalhos, Perfil, Sair | Lista de atalhos de teclado e troca de tema |

**Comportamento da sidebar e da topbar**

- Grupos recolhíveis, item ativo destacado, estado (aberto ou recolhido) lembrado entre sessões com tratamento de erro se o armazenamento do navegador falhar.
- Selos de contagem: Solicitações mostra as pendentes; Cancelamentos, os do mês; Atendimentos, os de hoje. Atualizam por Realtime.
- Menu **+ Novo** na topbar: Nova solicitação, Novo registro acadêmico, Novo cancelamento, Novo atendimento, Novo evento, Novo item de agenda.
- Busca global (Ctrl+K) por número de SEI, pessoa e evento, com resultados agrupados.
- Sino de alertas: solicitações pendentes há mais de `dias_alerta_pendencia`; eventos nos próximos 7 dias com solicitação pendente; SEI duplicado; conflito de agenda de uma pessoa.
- Seletor de **exercício** (ano) na topbar, que filtra todas as telas.
- Atalhos: `g p` Painel, `g c` Calendário, `g s` Solicitações, `n` novo registro da tela atual, `/` busca.
- Itens e botões de escrita ficam ocultos para o papel `leitor`; o grupo Administração só aparece para quem tem permissão.

**Painel (`/painel`)**

- Cartões do mês selecionado e do acumulado do ano: Informação Acadêmica (pessoas), Cancelamentos, Subtotal Secretaria, Atendimentos externo e interno, Registros de Documentação, de Atividade Educacional e Análises, Solicitações pendentes.
- Gráfico de barras mês a mês de Informação Acadêmica e Cancelamento; gráfico de barras empilhadas de Atendimento externo e interno.
- Listas: próximos eventos em 30 dias (com nº de pessoas), dez pendências mais antigas, eventos com mais participantes e últimas atividades.

**Consolidação (`/consolidacao`)**

- Linhas: Informação Acadêmica, Cancelamento, **SECRETARIA ACADÊMICA** (subtotal), Registro de Documentação, Registro de Atividade Educacional, Análise de Documentação, Atendimento Externo, Atendimento Interno e **ATENDIMENTO** (subtotal). Colunas JAN a DEZ e SUBTT, lidas de `vw_consolidacao_mensal`.
- Clicar numa célula abre a lista de registros que compõem o número. Botão **Exportar no formato da planilha original** gera o XLSX com o mesmo layout da aba Consolidação.

**Relatórios (`/relatorios`):** mensal (reproduz a aba do mês), por evento (participantes e SEI), por pessoa (histórico), cancelamentos por motivo e por mês, pendentes e atendimentos por período. Todos com filtros, exportação XLSX e CSV, e versão de impressão em A4 (CSS `@media print`).

## 6. Calendário (`/calendario`)

Construa um calendário próprio com `date-fns` (sem biblioteca pesada de agenda), alimentado pela view `vw_calendario` e atualizado por Realtime. Ele mostra os eventos externos e atividades educacionais com o número de pessoas inscritas, os prazos, os cancelamentos e a agenda interna.

**Visualizações e navegação**

- Visualizações **Mês** (padrão), **Semana**, **Dia** e **Agenda** (lista cronológica). Botões Hoje, anterior e próximo, seletor de mês e ano, e atalhos `m`, `s`, `d`, `a`, `t` e setas.
- A semana começa no domingo (valor de `semana_comeca_em` nas configurações).
- No celular, a visualização padrão é Agenda; a visão Mensal mostra pontos coloridos por dia e abre a lista do dia ao tocar.

**O que aparece e como se filtra**

- Camadas ativáveis por chips com contador: Eventos externos, Atividades educacionais, Prazos, Cancelamentos, Reuniões e lembretes, Feriados.
- Filtros adicionais: pessoa, evento, nº do SEI, cidade/UF, tipo de evento e status.
- Eventos de vários dias aparecem como barras contínuas atravessando as semanas, com selo "12 pessoas" (participantes ativos). Evento cancelado aparece riscado e tracejado. O excedente do dia vira "+N mais", que abre uma lista.
- Cada camada tem cor e ícone próprios, definidos como tokens de tema com contraste AA nos modos claro e escuro. A informação nunca depende só da cor.
- Eventos com `data_inicio` nula ficam numa faixa "Sem data definida" acima da grade, com atalho para completar.

**Interações**

- Clicar num dia abre um painel lateral com os itens do dia e o botão **Novo**: Evento, Prazo, Reunião, Lembrete ou Registrar solicitação (data pré-preenchida). Arrastar sobre vários dias cria um item de múltiplos dias.
- Clicar num item abre um detalhe com nome, tipo, datas, cidade/UF, modalidade, link, **lista de participantes (nome, SEI e situação)** e anexos. Ações: Editar, Ver solicitações do evento, Registrar solicitação, Registrar cancelamento.
- Arrastar e soltar para mover itens da agenda e eventos, com confirmação e registro na auditoria. Cancelamentos não são arrastáveis.
- Exportar o período filtrado em `.ics` e imprimir em A4 paisagem.

**Conflitos e prazos**

- Ao criar ou editar uma solicitação ou um evento, procure outro evento da mesma pessoa com intervalo de datas sobreposto. Mostre um aviso que não bloqueia, marque o item com ⚠ no calendário e inclua o caso no sino de alertas.
- Opcional, ligado nas configurações: gerar automaticamente um item de agenda `prazo` ao registrar uma solicitação pendente, X dias antes do início do evento (`dias_antecedencia_prazo`, padrão 10).

**Implementação**

- Consulte apenas o intervalo visível (início e fim da grade) com TanStack Query; invalide o cache nos eventos Realtime.
- Trate datas como `date` sem fuso para não deslocar um dia.
- Grade com `role="grid"`, navegação por setas, foco visível e rótulos acessíveis em cada item.
- Verificação após a importação: o IV Congresso Nacional de Comunicação dos Tribunais de Contas deve aparecer em 3 e 4/08/2026 (Ouro Preto/MG) e a XXXIV Semana Contábil e Fiscal (SECOFEM) em 24 a 28/08/2026 (Blumenau/SC), cada um com o número correto de participantes.

## 7. Registros operacionais

Os três registros pedidos — solicitações, cancelamentos e quantitativo de pessoas — são o coração do sistema. Todos seguem as regras de contagem da seção 3 e gravam auditoria.

### 7.1 Solicitações e registros acadêmicos (`/solicitacoes` e `/registros`)

**Listagem**

- Tabela com N°, data, SEI, solicitante(s) como chips ("+2" quando houver mais), evento e descrição, nº de pessoas, tipo, status (badge), responsável e ações.
- Cartões clicáveis no topo (Pendentes, Em andamento, Entregues, Canceladas) que funcionam como filtro.
- Filtros: período, mês e ano, tipo, status, evento, pessoa, SEI, responsável e texto livre. Ordenação, colunas visíveis, filtros salvos e paginação no servidor.
- Rodapé reativo aos filtros: "N solicitações · X pessoas". Seleção em massa para mudar status, atribuir responsável e exportar XLSX ou CSV.
- `/registros` usa a mesma tela com abas por tipo: Registro de Documentação, Registro de Atividade Educacional e Análise de Documentação.

**Formulário** (drawer lateral, react-hook-form e zod)

- **Data de registro** (padrão hoje) e **Tipo** (padrão Informação Acadêmica).
- **Processo SEI**, obrigatório, com máscara `00.000000-0` e validação. Se o número já existir, mostre um aviso com link ("Já registrado: N° 12 de mar/2026") sem bloquear, pois um SEI pode ter mais de um registro.
- **Evento**: combobox com busca e criação inline. Ao escolher, preenche a descrição.
- **Participantes**: seleção múltipla de pessoas, com busca sem acento e criação inline (nome e tipo). Mostra o contador "3 pessoas". Obrigatório para Informação Acadêmica.
- **Descrição**: gerada no padrão da planilha — "{nome do evento}, a se realizar nos dias {datas}, na cidade de {cidade}/{UF}." — e editável, com botão Regerar.
- **Status**, **Data de entrega** (aparece quando entregue; padrão hoje), **Responsável** (padrão o usuário logado), **Observações** e **Anexos** (arrastar e soltar).
- Para Registro de Documentação, Registro de Atividade Educacional e Análise de Documentação, evento e participantes são opcionais e a descrição é livre (ex.: "Registro do certificado do curso ...", "Verificação de situação acadêmica"). Cada registro conta 1.
- Atalhos: `Ctrl+Enter` salva; "Salvar e criar outro" mantém data e evento.
- Regras: data de entrega não pode ser anterior à de registro; exclusão é lógica, exige motivo e só vale para gestor e admin.

**Lançar vários de uma vez** (para eventos como o ENTC, com dezenas de SEI diferentes): escolha o evento uma vez e preencha ou cole do Excel uma tabela de duas colunas (SEI, pessoa). O sistema valida linha a linha, mostra uma prévia e cria uma solicitação por linha.

**Modo grade** (para quem está acostumado com planilha): botão na listagem que torna as células editáveis (SEI, pessoas, status, observações). Tab, Enter e setas navegam; `Ctrl+V` cola várias linhas; cada linha salva sozinha com retorno visual, linhas inválidas ficam destacadas e `Ctrl+Z` desfaz a última edição.

**Status e histórico**

- Fluxo: pendente → em andamento → entregue. `cancelada` e `parcialmente_cancelada` são definidos só pelos cancelamentos (seção 7.2).
- Pendente há mais de `dias_alerta_pendencia` dias recebe o selo âmbar "Atrasada" e entra no sino de alertas.
- O detalhe da solicitação (drawer) tem abas Resumo, Participantes (situação por pessoa), Cancelamentos, Anexos e Histórico (mudanças de status e auditoria).

### 7.2 Cancelamentos (`/cancelamentos`)

**Listagem**

- Colunas: data, SEI, evento, pessoas canceladas (número e nomes), motivo, solicitado por, registrado por e situação (Ativo ou Desfeito).
- Filtros: período, motivo, pessoa, SEI e evento. Rodapé reativo: "N cancelamentos · X pessoas", que deve bater com a coluna L da planilha.
- Cartões: cancelamentos do mês, pessoas canceladas, motivo mais frequente e **taxa de cancelamento** (pessoas canceladas ÷ pessoas em Informação Acadêmica no período).

**Registrar cancelamento** (modal em etapas)

1. Localizar a solicitação por SEI, pessoa ou evento; o resultado mostra evento, datas e participantes.
2. Marcar quais participantes são cancelados (uma caixa por pessoa e "Selecionar todos").
3. Informar a data do cancelamento (padrão hoje; não pode ser anterior à data de registro da solicitação).
4. Escolher o motivo no catálogo (obrigatório); o detalhe em texto livre é obrigatório quando o motivo for "Outro".
5. Preencher "Solicitado por", observações e, se houver, anexar o ofício ou e-mail.
6. Confirmar no resumo ("Cancelar 2 de 3 participantes da solicitação SEI ..."). O sistema chama a RPC `registrar_cancelamento`, o status é recalculado e aparece um aviso com **Desfazer** por 10 segundos.

**Regras e atalhos**

- O botão Cancelar existe em cada linha de Solicitações, no detalhe da solicitação e no detalhe do evento no calendário, e abre o formulário já preenchido.
- **Cancelar evento inteiro** (em Eventos): marca `eventos.cancelado = true` e abre um fluxo em lote que cancela todas as solicitações ativas do evento, com o mesmo motivo, gerando um cancelamento por solicitação.
- **Desfazer cancelamento** (RPC `desfazer_cancelamento`) só para gestor e admin, com confirmação. Reativa os participantes, devolve a solicitação ao status anterior e grava auditoria.
- **Anti-duplicidade:** se o SEI ou o participante já tiver cancelamento ativo, avise e exija confirmação. Isso evita a contagem dupla vista na planilha (SEI 26.005126-8 em SET e OUT).
- O cancelamento conta no mês da sua data, aparece no calendário e na Consolidação, e a solicitação original continua contada no mês em que foi registrada.

### 7.3 Atendimentos e quantitativo de pessoas (`/atendimentos` e `/quantitativo`)

`/atendimentos` é onde se lança o quantitativo; `/quantitativo` é onde se analisa. Substitui as colunas A, B e C e todos os totais digitados.

**Lançamento em `/atendimentos`**

- **Contador rápido do dia** no topo: dois blocos, Interno e Externo, cada um com botões − e +, e campo para digitar o número. Cada alteração ajusta o lançamento agregado do dia (canal presencial, sem assunto; ao chegar a 0 ele é excluído logicamente), de modo que a equipe registre sem parar de atender.
- **Lançamento detalhado:** data, público, quantidade (mínimo 1), canal (presencial, telefone, e-mail, SEI, WhatsApp, outro), assunto, pessoa (opcional) e solicitação vinculada (opcional).
- Tabela por dia com filtros (período, público, canal), subtotais diários, semanais e mensais, edição em linha e exclusão lógica.
- Datas retroativas são permitidas; datas futuras, não.
- Meses antigos importados sem detalhe diário ficam como `consolidado = true`, com selo "Total mensal importado", e não se misturam aos lançamentos diários do mesmo mês sem confirmação.

**Análise em `/quantitativo`** (abas, todas com filtro de período e exportação)

- **Por mês:** Informação Acadêmica, Cancelamento, Atendimento interno e externo e os três registros, em gráfico e tabela.
- **Por evento:** ranking com evento, datas, cidade/UF, pessoas solicitadas, ativas e canceladas e nº de SEI. Ao clicar, lista os participantes (nome, SEI, situação), com exportação para lista de presença.
- **Por pessoa:** participações no ano e histórico.
- **Por público:** interno e externo por dia, semana e mês, com média diária e dia de pico.
- **Por tipo de pessoa:** conselheiros, procuradores de contas, servidores, estagiários e externos.
- Métricas padrão: pessoas solicitadas, pessoas ativas, pessoas canceladas, taxa de cancelamento, total de atendimentos, média diária e comparação com o mês anterior (diferença e %).
- **Nenhum total é editável.** Todo número vem de lançamentos e pode ser detalhado ao clicar.

## 8. Acesso, segurança e auditoria

**Autenticação**

- Supabase Auth com e-mail e senha (mínimo de 10 caracteres) e recuperação de senha por e-mail. **Sem cadastro público:** desative novos cadastros no projeto; o admin convida usuários por uma Server Action que usa a service role.
- O primeiro usuário criado (manualmente no painel do Supabase) vira `admin` pelo trigger; os convidados entram como `leitor` até o admin definir o papel.
- Sessão por cookies com `@supabase/ssr`. O middleware (`proxy.ts` no Next 16) renova a sessão e redireciona quem não está autenticado para `/login`. Usuário com `ativo = false` é deslogado.
- Opcional: MFA por TOTP para administradores.

**Papéis**

| Papel | Pode | Não pode |
| --- | --- | --- |
| `admin` | Tudo, incluindo usuários, auditoria, importação e exclusão definitiva | — |
| `gestor` (secretário acadêmico) | Criar, editar e excluir logicamente registros; desfazer cancelamentos; configurações e catálogos; relatórios | Gerenciar usuários, ver auditoria, importar planilha |
| `atendente` | Criar e editar solicitações, registros, cancelamentos, atendimentos, eventos, pessoas e agenda | Excluir ou restaurar solicitações e cancelamentos, desfazer cancelamento, administração |
| `leitor` | Ver tudo e exportar | Qualquer escrita |

**Defesa em camadas.** A RLS (seção 4.3) é a barreira real; a interface apenas esconde o que não se pode fazer. Como a exclusão lógica é um UPDATE, aplique também esta migration, que impede o `atendente` de excluir ou restaurar solicitações e cancelamentos e de desfazer cancelamentos. Repita a checagem de papel em toda Server Action.

```sql
-- 0004_restricoes.sql
-- Atendente não exclui nem restaura solicitações e cancelamentos (exclusão lógica = preencher deleted_at)
create or replace function public.tg_restringe_exclusao() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) ->> 'deleted_at') is distinct from (to_jsonb(old) ->> 'deleted_at')
     and coalesce(public.papel_atual()::text, '') not in ('admin', 'gestor') then
    raise exception 'Somente gestor ou administrador pode excluir ou restaurar registros';
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['solicitacoes','cancelamentos'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.tg_restringe_exclusao()', 'restringe_exclusao_' || t, t);
  end loop;
end $$;

-- Desfazer cancelamento: somente gestor ou administrador
create or replace function public.desfazer_cancelamento(p_id uuid) returns void
language plpgsql set search_path = '' as $$
declare v_sol uuid;
begin
  if coalesce(public.papel_atual()::text, '') not in ('admin', 'gestor') then
    raise exception 'Somente gestor ou administrador pode desfazer um cancelamento';
  end if;

  update public.cancelamentos set desfeito_em = now()
   where id = p_id and desfeito_em is null
  returning solicitacao_id into v_sol;
  if v_sol is null then raise exception 'Cancelamento inexistente ou já desfeito'; end if;

  update public.solicitacao_participantes sp
     set situacao = 'ativo', cancelado_em = null
    from public.cancelamento_participantes cp
   where cp.cancelamento_id = p_id and cp.participante_id = sp.id;

  perform public.recalcular_status_solicitacao(v_sol);
end $$;
```

**Auditoria (`/admin/auditoria`)**

- Lista paginada de `audit_log` com filtros por tabela, ação, usuário, período e registro. Cada linha abre uma comparação campo a campo (antes e depois) com os campos alterados em destaque.
- O detalhe de cada solicitação, evento e pessoa tem uma aba Histórico alimentada por esta tabela.

**Proteção de dados (LGPD) e boas práticas**

- Guarde apenas nome, tipo, cargo, lotação e contato. Não colete CPF, endereço nem dados sensíveis.
- A service role fica só em Server Actions e scripts; nunca no navegador nem em variáveis `NEXT_PUBLIC_*`.
- Valide toda entrada com zod no servidor, mesmo que o cliente já valide. Use consultas parametrizadas (nunca concatene SQL).
- Cabeçalhos de segurança no `next.config` (CSP, `X-Frame-Options`, `Referrer-Policy`) e limite de tamanho e tipo nos uploads.
- Mensagens de erro em português, sem expor detalhes internos. Registre erros inesperados no servidor.

## 9. Interface e importação dos dados

### 9.1 UX/UI

- **Direção visual:** institucional, sóbria e confortável para uso diário, com modos claro e escuro. Primária em azul-marinho (ex.: `#1F3A5F`), acento verde-azulado (ex.: `#0F766E`), neutros em tons de ardósia. Status: pendente âmbar, em andamento azul, entregue verde, cancelada vermelho. Sempre ícone mais texto, nunca só cor. Sem gradientes decorativos.
- **Tipografia:** Inter ou Public Sans por `next/font`; números tabulares (`tabular-nums`) em totais e tabelas; raio de 8 px e sombras leves.
- **Padrões:** skeletons de carregamento, estados vazios com ação ("Nenhuma solicitação neste mês. Registrar a primeira"), toasts com Desfazer, confirmação em ações destrutivas, validação inline em português, formulários em drawer, tabelas com cabeçalho fixo e densidade confortável ou compacta.
- **Formatos:** datas dd/MM/aaaa, números no padrão pt-BR, datas relativas ("há 3 dias") com `date-fns/locale/pt-BR`.
- **Responsivo:** em telas pequenas a sidebar vira gaveta e as tabelas viram cartões ou rolam na horizontal.
- **Desempenho:** Server Components, paginação e índices; evite consultas N+1; carregue gráficos sob demanda.

### 9.2 Importação da planilha (`/admin/importacao`, só admin)

Implemente o analisador em `src/features/importacao/parser.ts`, puro e testado com Vitest, e use-o tanto na tela quanto no script `scripts/importar-planilha.ts`. A tela tem quatro passos:

1. **Envio:** o admin envia o `.xlsx` e informa o ano (2026). A leitura é feita no servidor com a biblioteca `xlsx`.
2. **Pré-análise:** resumo por aba com linhas lidas, registros únicos, cancelamentos, pessoas novas, eventos novos e alertas. Nada é gravado ainda (simulação é o padrão).
3. **Revisão:** fila de pendências com ação em cada item: fundir pessoas ou eventos parecidos, corrigir SEI inválido, resolver divergência entre nº de nomes e coluna J, e ligar cancelamentos à solicitação de origem.
4. **Confirmação:** grava tudo em uma transação, gera relatório e compara com os números de referência da seção 3, mês a mês. Qualquer diferença exige justificativa por escrito, gravada na auditoria.

**Regras de leitura (abas JAN a DEZ; a aba Consolidação serve só para conferir)**

1. Leia as linhas 8 a 250 de cada aba e ignore as que só têm o N°. Em MAR, a partir da linha 161, trate o bloco como registros G e H com `F` = data do registro e `M` = período do evento, e **deduplique por SEI + data + tipo** (78 linhas viram 7).
2. **Tipo da linha:** `J > 0` → `informacao_academica`; `G` → `registro_documentacao`; `H` → `registro_atividade_educacional`; `I` → `analise_documentacao`; `L > 0` sem J, G, H ou I → cancelamento. Linha com `J` e `L` juntos (SET, linha 21) gera a solicitação e o cancelamento.
3. **SEI:** remova espaços e quebras de linha; aceite 9 dígitos sem pontuação (`26003952-7`) e aplique a máscara `AA.NNNNNN-D`. Se continuar inválido, vá para a fila de revisão.
4. **Solicitantes (coluna F):** troque `\xa0` por espaço, apare e separe por quebra de linha, vírgula, ponto e vírgula, dois ou mais espaços e " e ". **Cuidado:** " e " pode fazer parte do sobrenome ("Flávio Brito Teixeira e Silva", "Thiago Dias de Araújo e Silva"). Use a coluna J como árbitro: se a divisão gerar mais nomes que J, junte os fragmentos e marque para revisão. Com um divisor simples, 10 de 212 linhas divergiram de J.
5. **Divergência:** se o nº de nomes continuar diferente de J, importe os nomes encontrados, **regrave `quantidade_pessoas` com o valor de J depois de inserir os participantes** (o trigger sobrescreve) e deixe a linha na fila de revisão até ser resolvida.
6. **Pessoas:** extraia prefixos Conselheiro(a), Procurador(a) de Contas e títulos para o campo `tipo`; compare com o cadastro por nome sem acento e sugira fusão quando a similaridade passar de 0,8.
7. **Evento (coluna K):** extraia nome, datas e cidade/UF; se o ano faltar, use o da aba; sem data reconhecível, deixe `data_inicio` nula e vá para a revisão. Agrupe linhas do mesmo evento por similaridade (por exemplo, as duas grafias do ENTC) com confirmação. Guarde o texto original da coluna K em `solicitacoes.descricao`. Exemplos para os testes:

| Texto original | Resultado esperado |
| --- | --- |
| "...Rede Integrar, no período de 02 a 06 de fevereiro de 2026, na cidade de Belo Horizonte/MG." | 2026-02-02 a 2026-02-06; Belo Horizonte, MG |
| "...Edição 2026, a se realizar nos dias 29, 30 e 31 de julho, na cidade de João Pessoa" | 2026-07-29 a 2026-07-31 (ano da aba); João Pessoa, UF vazia |
| "Seminário Internacional Edgar Morin ..., 01 a 05 de maio de 2026 - Palmas/TO - Sem custo" | 2026-05-01 a 2026-05-05; Palmas, TO; `sem_custo = true` |
| "Encontro Nacional do SEI 2026. 12, 13 e 14 de agosto. Brasilia/DF." | 2026-08-12 a 2026-08-14; Brasília, DF |
| "Ambra Conference 2026, no período de 07 a 09 de abril de 2026, na cidade de Orlando/Flórida/USA." | 2026-04-07 a 2026-04-09; Orlando; país EUA |

8. **Cancelamentos:** ligue ao registro de origem pelo SEI (qualquer tipo, inclusive atividade educacional) e, quando houver, pela pessoa. A planilha não guarda a data exata: use o dia 1º do mês da aba e escreva em observações "data exata não registrada na planilha". Das 24 linhas de cancelamento, cerca de 10 não têm solicitação de Informação Acadêmica com o mesmo SEI. Para essas, crie uma solicitação-âncora com `quantidade_pessoas = 0`, status `cancelada` e observação "origem não localizada na planilha", para não alterar a contagem de Informação Acadêmica. `quantidade_pessoas` do cancelamento recebe o valor de L.
9. **Status:** use a coluna M quando existir (ENTREGUE → `entregue`, CANCELADO → `cancelada`, PENDENTE → `pendente`). Nas demais, siga a escolha do admin no passo 3: `entregue` para meses anteriores ao atual e `pendente` para o mês atual, com a observação "status inferido na importação".
10. **Atendimentos:** se a coluna A tiver o formato `dd/mm` (NOV e DEZ), crie um lançamento diário por público com essa data e o valor de B ou C. Caso contrário, o valor digitado na primeira linha do mês vira um lançamento `consolidado = true` no dia 1º, um por público com quantidade maior que zero. O texto "01" na coluna A de OUT é o N°, não uma data.
11. **Idempotência:** grave em `origem_importacao` a origem de cada registro (ex.: `DIACA2026:MAR:L12`) e recuse reimportar a mesma origem.

## 10. Fases de entrega e critérios de aceite

Execute as fases na ordem. Ao fim de cada uma, rode `tsc --noEmit`, lint, testes e build, e escreva três linhas: o que foi feito, o que foi testado e o que falta. **Comece agora pela fase 0.**

| Fase | Entrega | Pronta quando |
| --- | --- | --- |
| 0. Fundação | Projeto Next com Turbopack, Tailwind v4, shadcn/ui, clientes Supabase, migrations 0001 a 0004, tipos gerados, `.env.example`, scripts `lint`, `typecheck`, `test`, `build` | As migrations aplicam do zero e `build` passa |
| 1. Acesso e layout | Login, middleware, layout com sidebar e topbar, papéis, tema, busca Ctrl+K, páginas vazias em todas as rotas | Cada papel vê só o que pode |
| 2. Cadastros | Pessoas e Eventos: CRUD, busca sem acento, fusão de duplicados, anexos | Fundir duas pessoas preserva as participações |
| 3. Solicitações e registros | Listagem, filtros, formulário, lançamento em lote, modo grade, status e histórico, anexos | Seção 7.1 inteira funcionando |
| 4. Cancelamentos | Formulário, RPC, desfazer, cancelar evento inteiro, anti-duplicidade | Seção 7.2 inteira funcionando |
| 5. Atendimentos e quantitativo | Contador rápido, lançamento detalhado, abas de análise | Seção 7.3 inteira funcionando |
| 6. Calendário | Quatro visualizações, camadas, filtros, conflitos, `.ics` | Seção 6 inteira funcionando |
| 7. Painel, Consolidação e Relatórios | Indicadores, gráficos, matriz anual, exportações XLSX, CSV e PDF | Consolidação igual à view |
| 8. Administração | Usuários, auditoria, configurações, importação com testes do analisador | Importação reproduz os números da seção 3 |
| 9. Acabamento | Acessibilidade, responsivo, desempenho, testes E2E, README e `docs/DECISOES.md` | Critérios de aceite abaixo cumpridos |

**Critérios de aceite**

1. As migrations aplicam do zero e `supabase gen types typescript` gera os tipos sem erro.
2. Após importar a planilha, a Consolidação 2026 bate com a tabela de referência da seção 3: totais 265, 25, 290, 253 e 115, e todos os meses. Qualquer diferença tem justificativa gravada.
3. MAR mostra Informação Acadêmica 19, Registro de Documentação 4 e Registro de Atividade Educacional 3 (e não 50 e 28).
4. Registrar uma solicitação com 3 pessoas gera o N° automático, soma 3 na Consolidação do mês e mostra o evento com "3 pessoas" no calendário.
5. Cancelar 1 das 3 pessoas deixa a solicitação `parcialmente_cancelada`, soma 1 em Cancelamento no mês da data do cancelamento e não altera Informação Acadêmica. Desfazer devolve o status anterior.
6. Somar +1 no contador externo atualiza Painel e Consolidação sem recarregar a página.
7. O `leitor` não vê botões de escrita e leva erro de RLS se tentar gravar direto. O `atendente` não exclui nem restaura solicitações e cancelamentos e não desfaz cancelamento.
8. A auditoria registra criação, edição, exclusão e cancelamento, com usuário e comparação antes e depois.
9. No modo grade, colar 10 linhas do Excel cria 10 registros válidos e destaca as inválidas.
10. Acessibilidade acima de 95 no Lighthouse e navegação por teclado completa nos formulários e no calendário.
11. `tsc --noEmit`, lint, testes e `next build --turbopack` passam sem erros ou avisos relevantes.

**Entrega final do agente:** README com o passo a passo (criar o projeto Supabase, preencher as variáveis, aplicar as migrations, criar o primeiro usuário, importar a planilha), `docs/DECISOES.md` com as decisões tomadas e o que ficou fora, e um resumo dos testes executados.
