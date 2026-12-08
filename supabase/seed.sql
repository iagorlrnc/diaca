-- supabase/seed.sql — Dados EXCLUSIVAMENTE FICTÍCIOS para desenvolvimento local.
-- Todos os nomes trazem o prefixo [DEV] e todos os números SEI começam em 99.
-- NUNCA execute em produção.

do $$
declare
  p1 uuid; p2 uuid; p3 uuid; p4 uuid;
  e1 uuid; e2 uuid; e3 uuid;
  s1 uuid; s2 uuid; s3 uuid;
  sp1 uuid;
begin
  -- Evita duplicar caso o seed seja executado mais de uma vez
  if exists (select 1 from public.solicitacoes where processo_sei = '99.000001-0') then
    return;
  end if;

  insert into public.pessoas (nome, tipo, cargo, lotacao, email) values
    ('[DEV] Ana Fictícia Nogueira', 'conselheiro', 'Conselheira (Exemplo)', 'Gabinete Exemplo 1', 'ana.dev@exemplo.invalid') returning id into p1;
  insert into public.pessoas (nome, tipo, cargo, lotacao, email) values
    ('[DEV] Bruno Fictício Campos', 'procurador_contas', 'Procurador de Contas (Exemplo)', 'MPC Exemplo', 'bruno.dev@exemplo.invalid') returning id into p2;
  insert into public.pessoas (nome, tipo, cargo, lotacao, email) values
    ('[DEV] Carla Fictícia Rezende', 'servidor', 'Auditora (Exemplo)', 'DIACA Exemplo', 'carla.dev@exemplo.invalid') returning id into p3;
  insert into public.pessoas (nome, tipo, cargo, lotacao, email) values
    ('[DEV] Diego Fictício Moura', 'estagiario', 'Estagiário (Exemplo)', 'Secretaria Exemplo', 'diego.dev@exemplo.invalid') returning id into p4;

  insert into public.eventos (nome, tipo, modalidade, organizador, cidade, uf, data_inicio, data_fim, sem_custo, descricao) values
    ('[DEV] Congresso Fictício de Controle Externo', 'congresso', 'presencial', 'Instituto Exemplo', 'Palmas', 'TO', '2026-08-10', '2026-08-12', false, 'Evento de exemplo para desenvolvimento.') returning id into e1;
  insert into public.eventos (nome, tipo, modalidade, organizador, cidade, uf, data_inicio, data_fim, sem_custo, descricao) values
    ('[DEV] Oficina Fictícia de Auditoria Digital', 'oficina', 'online', 'Escola Exemplo', 'Brasília', 'DF', '2026-08-11', '2026-08-13', true, 'Usado para testar aviso de conflito de agenda.') returning id into e2;
  insert into public.eventos (nome, tipo, modalidade, organizador, cidade, uf, data_inicio, data_fim, sem_custo, descricao) values
    ('[DEV] Seminário Fictício sem Data Definida', 'seminario', 'hibrido', 'Instituto Exemplo', 'Belo Horizonte', 'MG', null, null, false, 'Aparece na faixa Sem data definida do calendário.') returning id into e3;

  insert into public.solicitacoes (data_registro, tipo, processo_sei, evento_id, descricao, quantidade_pessoas, status, observacoes) values
    ('2026-07-15', 'informacao_academica', '99.000001-0', e1, '[DEV] Congresso Fictício de Controle Externo, a se realizar nos dias 10 a 12 de agosto de 2026, na cidade de Palmas/TO.', 3, 'entregue', 'Registro fictício de desenvolvimento.') returning id into s1;
  insert into public.solicitacao_participantes (solicitacao_id, pessoa_id) values (s1, p1) returning id into sp1;
  insert into public.solicitacao_participantes (solicitacao_id, pessoa_id) values (s1, p2), (s1, p3);

  insert into public.solicitacoes (data_registro, tipo, processo_sei, evento_id, descricao, quantidade_pessoas, status, observacoes) values
    ('2026-07-20', 'informacao_academica', '99.000002-8', e2, '[DEV] Oficina Fictícia de Auditoria Digital, a se realizar nos dias 11 a 13 de agosto de 2026.', 1, 'pendente', 'Gera conflito de agenda com o evento e1 para Carla.') returning id into s2;
  insert into public.solicitacao_participantes (solicitacao_id, pessoa_id) values (s2, p3);

  insert into public.solicitacoes (data_registro, tipo, processo_sei, evento_id, descricao, quantidade_pessoas, status, observacoes) values
    ('2026-07-22', 'registro_documentacao', '99.000003-6', null, '[DEV] Registro de certificado fictício de capacitação.', 1, 'entregue', 'Registro acadêmico de exemplo.') returning id into s3;
  insert into public.solicitacao_participantes (solicitacao_id, pessoa_id) values (s3, p4);

  -- Cancelamento parcial de 1 das 3 pessoas da solicitação s1
  perform public.registrar_cancelamento(
    s1, '2026-07-28', array[sp1],
    (select id from public.motivos_cancelamento where nome = 'Indisponibilidade de agenda' limit 1),
    null, '[DEV] Gabinete Exemplo 1', 'Cancelamento fictício de exemplo.'
  );

  -- Atendimentos fictícios
  insert into public.atendimentos (data, publico, quantidade, canal, assunto, observacoes) values
    ('2026-07-15', 'externo', 5, 'presencial', '[DEV] Orientação de inscrição', 'Seed DEV'),
    ('2026-07-15', 'interno', 3, 'telefone', '[DEV] Dúvida sobre certificado', 'Seed DEV'),
    ('2026-07-20', 'externo', 4, 'email', '[DEV] Consulta de evento', 'Seed DEV');

  -- Itens de agenda fictícios
  insert into public.agenda_itens (titulo, tipo, data_inicio, data_fim, dia_inteiro, local, descricao) values
    ('[DEV] Reunião mensal da Secretaria', 'reuniao', '2026-08-05', '2026-08-05', true, 'Sala 201', 'Item fictício de agenda.'),
    ('[DEV] Prazo de fechamento mensal', 'prazo', '2026-08-31', '2026-08-31', true, null, 'Lembrete fictício.');
end $$;
