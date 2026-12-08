-- 0002_logica.sql — Triggers, funções e views
-- Referência: seção 4.2 do prompt do projeto. As views usam security_invoker = true.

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
