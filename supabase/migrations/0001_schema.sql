-- 0001_schema.sql — Tipos e tabelas da plataforma DIACA — Secretaria Acadêmica
-- Referência: seção 4.1 do prompt do projeto.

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
