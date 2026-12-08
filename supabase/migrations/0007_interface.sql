-- 0007_interface.sql — Apoio às telas (fases 2 a 8). Decisões D-13 a D-16 em docs/DECISOES.md.

-- =====================================================================
-- Busca sem acento e filtro por pessoa nas listagens (D-13)
-- Colunas novas entram no fim das views (create or replace view só permite acrescentar).
-- =====================================================================
create or replace view public.vw_solicitacoes_resumo with (security_invoker = true) as
select s.*,
       e.nome as evento_nome, e.data_inicio as evento_inicio, e.data_fim as evento_fim,
       e.cidade as evento_cidade, e.uf as evento_uf,
       coalesce(p.total, 0) as pessoas_total,
       coalesce(p.ativas, 0) as pessoas_ativas,
       coalesce(p.canceladas, 0) as pessoas_canceladas,
       p.nomes,
       coalesce(p.pessoa_ids, '{}'::uuid[]) as pessoa_ids,
       lower(public.f_unaccent(concat_ws(' ', s.processo_sei, s.descricao, e.nome, p.nomes, s.observacoes))) as busca
from public.solicitacoes s
left join public.eventos e on e.id = s.evento_id
left join lateral (
  select count(*)::int as total,
         (count(*) filter (where sp.situacao = 'ativo'))::int as ativas,
         (count(*) filter (where sp.situacao = 'cancelado'))::int as canceladas,
         string_agg(pe.nome, ', ' order by pe.nome) as nomes,
         array_agg(pe.id) as pessoa_ids
    from public.solicitacao_participantes sp
    join public.pessoas pe on pe.id = sp.pessoa_id
   where sp.solicitacao_id = s.id
) p on true
where s.deleted_at is null;

create or replace view public.vw_cancelamentos_resumo with (security_invoker = true) as
select c.*,
       s.numero as solicitacao_numero, s.data_registro as solicitacao_data, s.tipo as solicitacao_tipo,
       s.evento_id, e.nome as evento_nome,
       m.nome as motivo_nome,
       n.nomes as nomes_cancelados,
       coalesce(n.pessoa_ids, '{}'::uuid[]) as pessoa_ids,
       lower(public.f_unaccent(concat_ws(' ', c.processo_sei, e.nome, n.nomes, c.solicitado_por, c.motivo_detalhe))) as busca
  from public.cancelamentos c
  join public.solicitacoes s on s.id = c.solicitacao_id
  left join public.eventos e on e.id = s.evento_id
  left join public.motivos_cancelamento m on m.id = c.motivo_id
  left join lateral (
    select string_agg(pe.nome, ', ' order by pe.nome) as nomes,
           array_agg(pe.id) as pessoa_ids
      from public.cancelamento_participantes cp
      join public.solicitacao_participantes sp on sp.id = cp.participante_id
      join public.pessoas pe on pe.id = sp.pessoa_id
     where cp.cancelamento_id = c.id
  ) n on true
 where c.deleted_at is null;

-- =====================================================================
-- Histórico de um registro (aba Histórico dos detalhes) — D-14
-- audit_log continua legível só pelo admin; esta função devolve apenas o histórico
-- de um registro operacional que o usuário já pode ler, com o nome de quem alterou.
-- =====================================================================
create or replace function public.historico_registro(p_tabela text, p_id uuid)
returns table (id bigint, acao text, dados_antes jsonb, dados_depois jsonb, usuario_id uuid, usuario_nome text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.acao, a.dados_antes, a.dados_depois, a.usuario_id, p.nome, a.created_at
    from public.audit_log a
    left join public.profiles p on p.id = a.usuario_id
   where public.papel_atual() is not null
     and p_tabela in ('pessoas', 'eventos', 'solicitacoes', 'cancelamentos', 'atendimentos', 'agenda_itens')
     and a.tabela = p_tabela
     and a.registro_id = p_id
   order by a.created_at desc, a.id desc
   limit 200
$$;

-- Auditoria com o nome do usuário (tela /admin/auditoria; a RLS de audit_log continua valendo)
create or replace view public.vw_auditoria with (security_invoker = true) as
select a.*, p.nome as usuario_nome, p.email as usuario_email
  from public.audit_log a
  left join public.profiles p on p.id = a.usuario_id;

-- =====================================================================
-- Exclusão lógica com motivo (D-15): grava o motivo nas observações e o
-- trigger de auditoria guarda o antes e depois. A restrição de papel é a do 0004.
-- =====================================================================
create or replace function public.excluir_logico(p_tabela text, p_id uuid, p_motivo text)
returns void
language plpgsql set search_path = '' as $$
begin
  -- Atendimentos podem ser excluídos pelo atendente (o contador rápido já faz isso); os demais, só gestor e admin
  if coalesce(public.papel_atual()::text, '') not in ('admin', 'gestor')
     and not (p_tabela = 'atendimentos' and public.papel_atual() = 'atendente') then
    raise exception 'Somente gestor ou administrador pode excluir registros';
  end if;
  if char_length(btrim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Informe o motivo da exclusão';
  end if;
  if p_tabela = 'solicitacoes' then
    update public.solicitacoes
       set deleted_at = now(),
           observacoes = concat_ws(E'\n', observacoes, 'Excluída em ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') || ': ' || p_motivo)
     where id = p_id and deleted_at is null;
  elsif p_tabela = 'cancelamentos' then
    update public.cancelamentos
       set deleted_at = now(),
           observacoes = concat_ws(E'\n', observacoes, 'Excluído em ' || to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY') || ': ' || p_motivo)
     where id = p_id and deleted_at is null;
  elsif p_tabela = 'atendimentos' then
    update public.atendimentos
       set deleted_at = now(),
           observacoes = concat_ws(E'\n', observacoes, 'Excluído: ' || p_motivo)
     where id = p_id and deleted_at is null;
  else
    raise exception 'Tabela não permitida';
  end if;
  if not found then raise exception 'Registro não encontrado ou já excluído'; end if;
end $$;

create or replace function public.restaurar_logico(p_tabela text, p_id uuid)
returns void
language plpgsql set search_path = '' as $$
begin
  if coalesce(public.papel_atual()::text, '') not in ('admin', 'gestor')
     and not (p_tabela = 'atendimentos' and public.papel_atual() = 'atendente') then
    raise exception 'Somente gestor ou administrador pode restaurar registros';
  end if;
  if p_tabela = 'solicitacoes' then
    update public.solicitacoes set deleted_at = null where id = p_id and deleted_at is not null;
  elsif p_tabela = 'cancelamentos' then
    update public.cancelamentos set deleted_at = null where id = p_id and deleted_at is not null;
  elsif p_tabela = 'atendimentos' then
    update public.atendimentos set deleted_at = null where id = p_id and deleted_at is not null;
  else
    raise exception 'Tabela não permitida';
  end if;
  if not found then raise exception 'Registro não encontrado'; end if;
end $$;

-- =====================================================================
-- Exclusão definitiva só de cadastros sem vínculo (admin) — D-16
-- =====================================================================
create or replace function public.excluir_cadastro(p_tabela text, p_id uuid)
returns void
language plpgsql set search_path = '' as $$
begin
  if coalesce(public.papel_atual()::text, '') <> 'admin' then
    raise exception 'Somente o administrador pode excluir cadastros definitivamente';
  end if;
  if p_tabela = 'pessoas' then
    if exists (select 1 from public.solicitacao_participantes where pessoa_id = p_id)
       or exists (select 1 from public.atendimentos where pessoa_id = p_id) then
      raise exception 'A pessoa tem participações ou atendimentos vinculados. Desative o cadastro ou funda com outro.';
    end if;
    delete from public.pessoas where id = p_id;
  elsif p_tabela = 'eventos' then
    if exists (select 1 from public.solicitacoes where evento_id = p_id) then
      raise exception 'O evento tem solicitações vinculadas. Funda com outro evento ou marque como cancelado.';
    end if;
    delete from public.eventos where id = p_id;
  else
    raise exception 'Tabela não permitida';
  end if;
  if not found then raise exception 'Cadastro não encontrado'; end if;
end $$;

grant execute on function public.historico_registro(text, uuid) to authenticated;
grant execute on function public.excluir_logico(text, uuid, text) to authenticated;
grant execute on function public.restaurar_logico(text, uuid) to authenticated;
grant execute on function public.excluir_cadastro(text, uuid) to authenticated;
revoke execute on function public.historico_registro(text, uuid) from anon;
revoke execute on function public.excluir_logico(text, uuid, text) from anon;
revoke execute on function public.restaurar_logico(text, uuid) from anon;
revoke execute on function public.excluir_cadastro(text, uuid) from anon;
