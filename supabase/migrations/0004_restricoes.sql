-- 0004_restricoes.sql
-- Referência: seção 8 do prompt do projeto (defesa em camadas).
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
