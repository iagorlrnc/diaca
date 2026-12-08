-- 0005_complementos.sql — Complementos obrigatórios (seção 4, "Complementos") e funções de apoio
-- Decisões registradas em docs/DECISOES.md (D-05 a D-12).

-- =====================================================================
-- Configurações iniciais
-- =====================================================================
insert into public.configuracoes (chave, valor) values
  ('orgao_nome', '"Tribunal de Contas"'::jsonb),
  ('exercicio_atual', '2026'::jsonb),
  ('dias_alerta_pendencia', '5'::jsonb),
  ('semana_comeca_em', '"domingo"'::jsonb),
  ('gerar_prazo_automatico', 'false'::jsonb),
  ('dias_antecedencia_prazo', '10'::jsonb)
on conflict (chave) do nothing;

-- =====================================================================
-- Storage: bucket privado "anexos" (10 MB; PDF, imagens, DOCX e XLSX)
-- Caminho: {entidade}/{entidade_id}/{uuid}-{nome}
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('anexos', 'anexos', false, 10485760, array[
  'application/pdf',
  'image/png', 'image/jpeg', 'image/webp', 'image/gif',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
])
on conflict (id) do nothing;

create policy anexos_storage_sel on storage.objects for select to authenticated
  using (bucket_id = 'anexos' and public.papel_atual() is not null);
create policy anexos_storage_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'anexos' and public.papel_atual() in ('admin', 'gestor', 'atendente'));
create policy anexos_storage_del on storage.objects for delete to authenticated
  using (bucket_id = 'anexos' and public.papel_atual() = 'admin');

-- =====================================================================
-- Realtime
-- =====================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.solicitacoes, public.cancelamentos, public.atendimentos, public.eventos, public.agenda_itens;
  end if;
end $$;

-- =====================================================================
-- Usuários ativos (id e nome) para listas de responsável e "registrado por".
-- A RLS de profiles continua igual: esta função expõe apenas id e nome.
-- =====================================================================
create or replace function public.listar_usuarios()
returns table (id uuid, nome text, papel public.app_role, ativo boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nome, p.papel, p.ativo
    from public.profiles p
   where public.papel_atual() is not null
   order by p.nome
$$;

-- =====================================================================
-- Views de apoio (security_invoker: a RLS do usuário continua valendo)
-- =====================================================================
create or replace view public.vw_eventos_resumo with (security_invoker = true) as
select e.*,
       coalesce(x.solicitacoes, 0) as qtd_solicitacoes,
       coalesce(x.seis, 0) as qtd_sei,
       coalesce(x.pessoas_total, 0) as pessoas_total,
       coalesce(x.pessoas_ativas, 0) as pessoas_ativas,
       coalesce(x.pessoas_canceladas, 0) as pessoas_canceladas,
       coalesce(x.pendentes, 0) as qtd_pendentes
  from public.eventos e
  left join lateral (
    select count(distinct s.id)::int as solicitacoes,
           count(distinct s.processo_sei)::int as seis,
           count(sp.id)::int as pessoas_total,
           (count(sp.id) filter (where sp.situacao = 'ativo'))::int as pessoas_ativas,
           (count(sp.id) filter (where sp.situacao = 'cancelado'))::int as pessoas_canceladas,
           (count(distinct s.id) filter (where s.status = 'pendente'))::int as pendentes
      from public.solicitacoes s
      left join public.solicitacao_participantes sp on sp.solicitacao_id = s.id
     where s.evento_id = e.id and s.deleted_at is null
  ) x on true;

create or replace view public.vw_pessoas_resumo with (security_invoker = true) as
select p.*,
       coalesce(x.participacoes, 0) as qtd_participacoes,
       coalesce(x.ativas, 0) as qtd_ativas,
       coalesce(x.canceladas, 0) as qtd_canceladas,
       x.ultima_participacao
  from public.pessoas p
  left join lateral (
    select count(*)::int as participacoes,
           (count(*) filter (where sp.situacao = 'ativo'))::int as ativas,
           (count(*) filter (where sp.situacao = 'cancelado'))::int as canceladas,
           max(s.data_registro) as ultima_participacao
      from public.solicitacao_participantes sp
      join public.solicitacoes s on s.id = sp.solicitacao_id and s.deleted_at is null
     where sp.pessoa_id = p.id
  ) x on true;

create or replace view public.vw_cancelamentos_resumo with (security_invoker = true) as
select c.*,
       s.numero as solicitacao_numero, s.data_registro as solicitacao_data, s.tipo as solicitacao_tipo,
       s.evento_id, e.nome as evento_nome,
       m.nome as motivo_nome,
       n.nomes as nomes_cancelados
  from public.cancelamentos c
  join public.solicitacoes s on s.id = c.solicitacao_id
  left join public.eventos e on e.id = s.evento_id
  left join public.motivos_cancelamento m on m.id = c.motivo_id
  left join lateral (
    select string_agg(pe.nome, ', ' order by pe.nome) as nomes
      from public.cancelamento_participantes cp
      join public.solicitacao_participantes sp on sp.id = cp.participante_id
      join public.pessoas pe on pe.id = sp.pessoa_id
     where cp.cancelamento_id = c.id
  ) n on true
 where c.deleted_at is null;

-- Participações de cada pessoa com datas do evento (base de conflitos e relatórios por pessoa)
create or replace view public.vw_participacoes with (security_invoker = true) as
select sp.id as participante_id, sp.solicitacao_id, sp.pessoa_id, sp.situacao, sp.cancelado_em,
       pe.nome as pessoa_nome, pe.tipo as pessoa_tipo,
       s.numero, s.data_registro, s.ano, s.mes, s.tipo, s.processo_sei, s.status, s.evento_id,
       e.nome as evento_nome, e.data_inicio as evento_inicio, coalesce(e.data_fim, e.data_inicio) as evento_fim,
       e.cidade as evento_cidade, e.uf as evento_uf, e.cancelado as evento_cancelado
  from public.solicitacao_participantes sp
  join public.pessoas pe on pe.id = sp.pessoa_id
  join public.solicitacoes s on s.id = sp.solicitacao_id and s.deleted_at is null
  left join public.eventos e on e.id = s.evento_id;

-- Conflitos de agenda: mesma pessoa, participação ativa em eventos distintos com datas sobrepostas
create or replace view public.vw_conflitos_agenda with (security_invoker = true) as
select distinct
       a.pessoa_id, a.pessoa_nome,
       a.evento_id as evento_a_id, a.evento_nome as evento_a_nome, a.evento_inicio as a_inicio, a.evento_fim as a_fim,
       b.evento_id as evento_b_id, b.evento_nome as evento_b_nome, b.evento_inicio as b_inicio, b.evento_fim as b_fim
  from public.vw_participacoes a
  join public.vw_participacoes b
    on b.pessoa_id = a.pessoa_id
   and b.evento_id is not null and a.evento_id is not null
   and b.evento_id > a.evento_id
 where a.situacao = 'ativo' and b.situacao = 'ativo'
   and not coalesce(a.evento_cancelado, false) and not coalesce(b.evento_cancelado, false)
   and a.evento_inicio is not null and b.evento_inicio is not null
   and a.evento_inicio <= b.evento_fim and b.evento_inicio <= a.evento_fim;

-- =====================================================================
-- Conflitos para um conjunto de pessoas num intervalo (aviso no formulário)
-- =====================================================================
create or replace function public.conflitos_pessoas(
  p_pessoas uuid[], p_inicio date, p_fim date,
  p_ignorar_evento uuid default null, p_ignorar_solicitacao uuid default null
) returns table (pessoa_id uuid, pessoa_nome text, evento_id uuid, evento_nome text,
                 evento_inicio date, evento_fim date, processo_sei text)
language sql stable set search_path = '' as $$
  select v.pessoa_id, v.pessoa_nome, v.evento_id, v.evento_nome, v.evento_inicio, v.evento_fim, v.processo_sei
    from public.vw_participacoes v
   where v.pessoa_id = any (p_pessoas)
     and v.situacao = 'ativo'
     and v.evento_inicio is not null
     and not coalesce(v.evento_cancelado, false)
     and v.evento_inicio <= coalesce(p_fim, p_inicio)
     and p_inicio <= v.evento_fim
     and (p_ignorar_evento is null or v.evento_id <> p_ignorar_evento)
     and (p_ignorar_solicitacao is null or v.solicitacao_id <> p_ignorar_solicitacao)
$$;

-- =====================================================================
-- Similaridade (sugestão de fusão de pessoas e eventos)
-- =====================================================================
create or replace function public.pessoas_similares(p_limite real default 0.8)
returns table (pessoa_a uuid, nome_a text, pessoa_b uuid, nome_b text, similaridade real)
language sql stable set search_path = '' as $$
  select a.id, a.nome, b.id, b.nome, extensions.similarity(a.nome_busca, b.nome_busca)
    from public.pessoas a
    join public.pessoas b on b.id > a.id
   where extensions.similarity(a.nome_busca, b.nome_busca) >= p_limite
   order by 5 desc
$$;

create or replace function public.eventos_similares(p_limite real default 0.6)
returns table (evento_a uuid, nome_a text, evento_b uuid, nome_b text, similaridade real)
language sql stable set search_path = '' as $$
  select a.id, a.nome, b.id, b.nome, extensions.similarity(a.nome_busca, b.nome_busca)
    from public.eventos a
    join public.eventos b on b.id > a.id
   where extensions.similarity(a.nome_busca, b.nome_busca) >= p_limite
   order by 5 desc
$$;

-- =====================================================================
-- Fusão de pessoas: preserva participações, cancelamentos e atendimentos
-- =====================================================================
create or replace function public.fundir_pessoas(p_manter uuid, p_remover uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r record; v_destino uuid;
begin
  if coalesce(public.papel_atual()::text, '') not in ('admin', 'gestor') then
    raise exception 'Somente gestor ou administrador pode fundir cadastros';
  end if;
  if p_manter = p_remover then raise exception 'Escolha duas pessoas diferentes'; end if;
  if not exists (select 1 from public.pessoas where id = p_manter)
     or not exists (select 1 from public.pessoas where id = p_remover) then
    raise exception 'Pessoa não encontrada';
  end if;

  for r in select * from public.solicitacao_participantes where pessoa_id = p_remover loop
    select id into v_destino from public.solicitacao_participantes
     where solicitacao_id = r.solicitacao_id and pessoa_id = p_manter;
    if v_destino is null then
      update public.solicitacao_participantes set pessoa_id = p_manter where id = r.id;
    else
      -- a pessoa mantida já está na mesma solicitação: transfere os vínculos de cancelamento
      insert into public.cancelamento_participantes (cancelamento_id, participante_id)
        select cp.cancelamento_id, v_destino from public.cancelamento_participantes cp
         where cp.participante_id = r.id
        on conflict do nothing;
      if r.situacao = 'cancelado' then
        update public.solicitacao_participantes
           set situacao = 'cancelado', cancelado_em = coalesce(cancelado_em, r.cancelado_em)
         where id = v_destino;
      end if;
      delete from public.solicitacao_participantes where id = r.id;
    end if;
  end loop;

  update public.atendimentos set pessoa_id = p_manter where pessoa_id = p_remover;
  update public.anexos set entidade_id = p_manter where entidade = 'pessoa' and entidade_id = p_remover;
  update public.pessoas p
     set observacoes = concat_ws(E'\n', p.observacoes, 'Cadastro fundido com "' || r2.nome || '".'),
         tipo = case when p.tipo = 'servidor' and r2.tipo <> 'servidor' then r2.tipo else p.tipo end
    from public.pessoas r2
   where p.id = p_manter and r2.id = p_remover;
  delete from public.pessoas where id = p_remover;
end $$;

-- Fusão de eventos: move as solicitações e a agenda para o evento mantido
create or replace function public.fundir_eventos(p_manter uuid, p_remover uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(public.papel_atual()::text, '') not in ('admin', 'gestor') then
    raise exception 'Somente gestor ou administrador pode fundir cadastros';
  end if;
  if p_manter = p_remover then raise exception 'Escolha dois eventos diferentes'; end if;
  update public.solicitacoes set evento_id = p_manter where evento_id = p_remover;
  update public.agenda_itens set evento_id = p_manter where evento_id = p_remover;
  update public.anexos set entidade_id = p_manter where entidade = 'evento' and entidade_id = p_remover;
  delete from public.eventos where id = p_remover;
end $$;

-- =====================================================================
-- Cancelar evento inteiro: marca o evento e cancela cada solicitação ativa
-- =====================================================================
create or replace function public.cancelar_evento(
  p_evento_id uuid, p_data date, p_motivo_id smallint,
  p_detalhe text default null, p_solicitado_por text default null, p_observacoes text default null
) returns integer
language plpgsql set search_path = '' as $$
declare r record; v_part uuid[]; v_n int := 0;
begin
  update public.eventos set cancelado = true where id = p_evento_id;
  if not found then raise exception 'Evento não encontrado'; end if;

  for r in select s.id, s.quantidade_pessoas from public.solicitacoes s
            where s.evento_id = p_evento_id and s.deleted_at is null
              and s.status not in ('cancelada') loop
    select array_agg(sp.id) into v_part from public.solicitacao_participantes sp
     where sp.solicitacao_id = r.id and sp.situacao = 'ativo';
    if v_part is null and exists (select 1 from public.solicitacao_participantes where solicitacao_id = r.id) then
      continue; -- todos os participantes já estavam cancelados
    end if;
    perform public.registrar_cancelamento(r.id, p_data, v_part, p_motivo_id, p_detalhe, p_solicitado_por,
                                          p_observacoes, greatest(r.quantidade_pessoas, 1));
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- =====================================================================
-- Contador rápido de atendimentos do dia (lançamento agregado)
-- =====================================================================
create or replace function public.ajustar_contador_atendimento(
  p_data date, p_publico public.publico_atendimento, p_delta integer default null, p_valor integer default null
) returns integer
language plpgsql set search_path = '' as $$
declare v_id uuid; v_atual int; v_novo int;
begin
  if p_data > (now() at time zone 'America/Sao_Paulo')::date then
    raise exception 'Não é permitido lançar atendimentos em datas futuras';
  end if;
  select id, quantidade into v_id, v_atual from public.atendimentos
   where data = p_data and publico = p_publico and canal = 'presencial' and assunto is null
     and pessoa_id is null and solicitacao_id is null and not consolidado and deleted_at is null
   order by created_at limit 1
   for update;
  v_atual := coalesce(v_atual, 0);
  v_novo := greatest(coalesce(p_valor, v_atual + coalesce(p_delta, 0)), 0);

  if v_id is null then
    if v_novo > 0 then
      insert into public.atendimentos (data, publico, quantidade, canal, created_by)
      values (p_data, p_publico, v_novo, 'presencial', auth.uid());
    end if;
  elsif v_novo = 0 then
    update public.atendimentos set deleted_at = now() where id = v_id;
  else
    update public.atendimentos set quantidade = v_novo where id = v_id;
  end if;
  return v_novo;
end $$;

-- =====================================================================
-- Prazo automático (opcional, configuração gerar_prazo_automatico)
-- =====================================================================
create or replace function public.tg_prazo_automatico() returns trigger
language plpgsql set search_path = '' as $$
declare v_ativo boolean; v_dias int; v_inicio date; v_nome text;
begin
  select (valor)::text::boolean into v_ativo from public.configuracoes where chave = 'gerar_prazo_automatico';
  if not coalesce(v_ativo, false) or new.status <> 'pendente' or new.evento_id is null
     or new.origem_importacao is not null then
    return null;
  end if;
  select coalesce((valor)::text::int, 10) into v_dias from public.configuracoes where chave = 'dias_antecedencia_prazo';
  select data_inicio, nome into v_inicio, v_nome from public.eventos where id = new.evento_id;
  if v_inicio is null then return null; end if;
  insert into public.agenda_itens (titulo, tipo, data_inicio, evento_id, solicitacao_id, descricao, created_by)
  values ('Prazo — SEI ' || new.processo_sei, 'prazo', v_inicio - coalesce(v_dias, 10), new.evento_id, new.id,
          'Prazo gerado automaticamente para a solicitação do evento ' || v_nome || '.', auth.uid());
  return null;
end $$;

create trigger prazo_automatico after insert on public.solicitacoes
for each row execute function public.tg_prazo_automatico();

-- =====================================================================
-- Importação da planilha em uma única transação (seção 9.2)
-- O plano é montado pelo analisador (src/features/importacao/parser.ts).
-- =====================================================================
create or replace function public.importar_planilha(p_plano jsonb, p_justificativa text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_pessoas jsonb := '{}'::jsonb;
  v_eventos jsonb := '{}'::jsonb;
  v_sols jsonb := '{}'::jsonb;
  r jsonb; k jsonb; v_id uuid; v_sol uuid; v_part uuid; v_canc uuid;
  v_origens text[];
  v_dup text;
  n_pes int := 0; n_eve int := 0; n_sol int := 0; n_can int := 0; n_ate int := 0;
  v_uid uuid := auth.uid();
begin
  if coalesce(public.papel_atual()::text, '') <> 'admin' and coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Somente o administrador pode importar a planilha';
  end if;

  -- Idempotência: recusa origens já importadas
  select array_agg(x) into v_origens from (
    select jsonb_array_elements(p_plano -> 'solicitacoes') ->> 'origem' as x
    union all select jsonb_array_elements(p_plano -> 'cancelamentos') ->> 'origem'
    union all select jsonb_array_elements(p_plano -> 'atendimentos') ->> 'origem'
  ) o;
  select origem_importacao into v_dup from (
    select origem_importacao from public.solicitacoes where origem_importacao = any (v_origens)
    union all select origem_importacao from public.cancelamentos where origem_importacao = any (v_origens)
    union all select origem_importacao from public.atendimentos where origem_importacao = any (v_origens)
  ) d limit 1;
  if v_dup is not null then
    raise exception 'A origem % já foi importada. Reimportação recusada.', v_dup;
  end if;

  -- Pessoas (reaproveita cadastro com o mesmo nome sem acento)
  for r in select * from jsonb_array_elements(coalesce(p_plano -> 'pessoas', '[]'::jsonb)) loop
    v_id := nullif(r ->> 'id', '')::uuid;
    if v_id is null then
      select id into v_id from public.pessoas where nome_busca = lower(public.f_unaccent(r ->> 'nome')) limit 1;
    end if;
    if v_id is null then
      insert into public.pessoas (nome, tipo, observacoes, created_by)
      values (r ->> 'nome', coalesce(r ->> 'tipo', 'servidor')::public.tipo_pessoa, r ->> 'observacoes', v_uid)
      returning id into v_id;
      n_pes := n_pes + 1;
    end if;
    v_pessoas := v_pessoas || jsonb_build_object(r ->> 'chave', v_id);
  end loop;

  -- Eventos (reaproveita evento com o mesmo nome e a mesma data de início)
  for r in select * from jsonb_array_elements(coalesce(p_plano -> 'eventos', '[]'::jsonb)) loop
    v_id := nullif(r ->> 'id', '')::uuid;
    if v_id is null then
      select id into v_id from public.eventos
       where nome_busca = lower(public.f_unaccent(r ->> 'nome'))
         and data_inicio is not distinct from nullif(r ->> 'data_inicio', '')::date
       limit 1;
    end if;
    if v_id is null then
      insert into public.eventos (nome, tipo, modalidade, cidade, uf, pais, data_inicio, data_fim, sem_custo, created_by)
      values (r ->> 'nome',
              coalesce(r ->> 'tipo', 'outro')::public.tipo_evento,
              coalesce(r ->> 'modalidade', 'presencial')::public.modalidade_evento,
              nullif(r ->> 'cidade', ''), nullif(r ->> 'uf', ''), coalesce(nullif(r ->> 'pais', ''), 'Brasil'),
              nullif(r ->> 'data_inicio', '')::date, nullif(r ->> 'data_fim', '')::date,
              coalesce((r ->> 'sem_custo')::boolean, false), v_uid)
      returning id into v_id;
      n_eve := n_eve + 1;
    end if;
    v_eventos := v_eventos || jsonb_build_object(r ->> 'chave', v_id);
  end loop;

  -- Solicitações e registros acadêmicos (o N° vem do trigger, na ordem do plano)
  for r in select * from jsonb_array_elements(coalesce(p_plano -> 'solicitacoes', '[]'::jsonb)) loop
    insert into public.solicitacoes (data_registro, tipo, processo_sei, evento_id, descricao, quantidade_pessoas,
                                     status, data_entrega, observacoes, origem_importacao, created_by, responsavel_id)
    values ((r ->> 'data_registro')::date,
            (r ->> 'tipo')::public.tipo_registro,
            r ->> 'processo_sei',
            case when r ? 'evento' and r ->> 'evento' is not null then (v_eventos ->> (r ->> 'evento'))::uuid end,
            coalesce(nullif(r ->> 'descricao', ''), '(sem descrição na planilha)'),
            coalesce((r ->> 'quantidade_pessoas')::int, 0),
            coalesce(r ->> 'status', 'pendente')::public.status_solicitacao,
            nullif(r ->> 'data_entrega', '')::date,
            nullif(r ->> 'observacoes', ''),
            r ->> 'origem', v_uid, v_uid)
    returning id into v_sol;

    for k in select * from jsonb_array_elements(coalesce(r -> 'participantes', '[]'::jsonb)) loop
      insert into public.solicitacao_participantes (solicitacao_id, pessoa_id)
      values (v_sol, (v_pessoas ->> (k #>> '{}'))::uuid)
      on conflict (solicitacao_id, pessoa_id) do nothing;
    end loop;
    -- O trigger sincroniza a quantidade com os participantes; a planilha (coluna J) é a referência.
    update public.solicitacoes set quantidade_pessoas = coalesce((r ->> 'quantidade_pessoas')::int, 0)
     where id = v_sol;
    v_sols := v_sols || jsonb_build_object(r ->> 'chave', v_sol);
    n_sol := n_sol + 1;
  end loop;

  -- Cancelamentos
  for r in select * from jsonb_array_elements(coalesce(p_plano -> 'cancelamentos', '[]'::jsonb)) loop
    v_sol := (v_sols ->> (r ->> 'solicitacao'))::uuid;
    if v_sol is null then
      raise exception 'Cancelamento % sem solicitação de origem no plano', r ->> 'origem';
    end if;
    insert into public.cancelamentos (solicitacao_id, processo_sei, data_cancelamento, motivo_id, quantidade_pessoas,
                                      observacoes, solicitado_por, origem_importacao, created_by)
    values (v_sol, r ->> 'processo_sei', (r ->> 'data')::date,
            (select id from public.motivos_cancelamento where nome = coalesce(r ->> 'motivo', 'Outro') limit 1),
            greatest(coalesce((r ->> 'quantidade')::int, 1), 1),
            nullif(r ->> 'observacoes', ''), nullif(r ->> 'solicitado_por', ''), r ->> 'origem', v_uid)
    returning id into v_canc;

    for k in select * from jsonb_array_elements(coalesce(r -> 'participantes', '[]'::jsonb)) loop
      select id into v_part from public.solicitacao_participantes
       where solicitacao_id = v_sol and pessoa_id = (v_pessoas ->> (k #>> '{}'))::uuid;
      if v_part is not null then
        insert into public.cancelamento_participantes (cancelamento_id, participante_id)
        values (v_canc, v_part) on conflict do nothing;
        update public.solicitacao_participantes
           set situacao = 'cancelado', cancelado_em = (r ->> 'data')::date
         where id = v_part;
      end if;
    end loop;
    n_can := n_can + 1;
  end loop;

  -- Status final definido pelo analisador (coluna M ou inferido; cancelamentos recalculados)
  for r in select * from jsonb_array_elements(coalesce(p_plano -> 'solicitacoes', '[]'::jsonb)) loop
    if r ? 'status_final' then
      update public.solicitacoes
         set status = (r ->> 'status_final')::public.status_solicitacao
       where id = (v_sols ->> (r ->> 'chave'))::uuid
         and status is distinct from (r ->> 'status_final')::public.status_solicitacao;
    end if;
  end loop;

  -- Atendimentos
  for r in select * from jsonb_array_elements(coalesce(p_plano -> 'atendimentos', '[]'::jsonb)) loop
    insert into public.atendimentos (data, publico, quantidade, canal, consolidado, observacoes, origem_importacao, created_by)
    values ((r ->> 'data')::date, (r ->> 'publico')::public.publico_atendimento, (r ->> 'quantidade')::int,
            'presencial', coalesce((r ->> 'consolidado')::boolean, false), nullif(r ->> 'observacoes', ''),
            r ->> 'origem', v_uid);
    n_ate := n_ate + 1;
  end loop;

  -- Registro da importação na auditoria (inclui a justificativa de diferenças, se houver)
  insert into public.audit_log (tabela, registro_id, acao, dados_antes, dados_depois, usuario_id)
  values ('importacao', null, 'INSERT', null,
          jsonb_build_object('origem', p_plano -> 'origem', 'justificativa', p_justificativa,
                             'pessoas', n_pes, 'eventos', n_eve, 'solicitacoes', n_sol,
                             'cancelamentos', n_can, 'atendimentos', n_ate,
                             'comparacao', p_plano -> 'comparacao'),
          v_uid);

  return jsonb_build_object('pessoas', n_pes, 'eventos', n_eve, 'solicitacoes', n_sol,
                            'cancelamentos', n_can, 'atendimentos', n_ate);
end $$;

revoke execute on function public.importar_planilha(jsonb, text) from public, anon;
revoke execute on function public.fundir_pessoas(uuid, uuid) from public, anon;
revoke execute on function public.fundir_eventos(uuid, uuid) from public, anon;
grant execute on function public.importar_planilha(jsonb, text) to authenticated, service_role;
grant execute on function public.fundir_pessoas(uuid, uuid) to authenticated, service_role;
grant execute on function public.fundir_eventos(uuid, uuid) to authenticated, service_role;
