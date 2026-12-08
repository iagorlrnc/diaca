-- 0006_alertas.sql — Apoio ao sino de alertas e à busca global

-- SEI com mais de uma solicitação de Informação Acadêmica (duplicidade a revisar)
create or replace view public.vw_sei_duplicados with (security_invoker = true) as
select s.processo_sei,
       count(*)::int as quantidade,
       array_agg(s.id order by s.data_registro) as solicitacoes,
       min(s.data_registro) as primeira_data,
       max(s.data_registro) as ultima_data
  from public.solicitacoes s
 where s.deleted_at is null and s.tipo = 'informacao_academica' and s.quantidade_pessoas > 0
 group by s.processo_sei
having count(*) > 1;

-- Cancelamentos ativos repetidos para o mesmo SEI (anti-duplicidade, seção 7.2)
create or replace view public.vw_cancelamentos_repetidos with (security_invoker = true) as
select c.processo_sei, count(*)::int as quantidade, sum(c.quantidade_pessoas)::int as pessoas
  from public.cancelamentos c
 where c.deleted_at is null and c.desfeito_em is null
 group by c.processo_sei
having count(*) > 1;
