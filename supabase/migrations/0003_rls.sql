-- 0003_rls.sql — RLS e catálogo inicial
-- Referência: seção 4.3 do prompt do projeto.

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
