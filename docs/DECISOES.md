# Decisões Técnicas e de Projeto — DIACA

Registro das decisões adotadas durante a construção da plataforma **DIACA — Secretaria Acadêmica**, conforme orientado na seção 1 do prompt.

## Decisões de arquitetura e stack

- **D-01 — Next.js 16 com `proxy.ts` e Turbopack:** o Next.js 16 substituiu a convenção `middleware.ts` por `src/proxy.ts` e usa Turbopack como bundler padrão (`next dev --turbopack` e `next build --turbopack`). O `proxy.ts` renova a sessão `@supabase/ssr` por cookies e redireciona acessos anônimos para `/login`.
- **D-02 — Validação de banco em PGlite (`supabase/tests/`):** como o ambiente de desenvolvimento não dispõe de Docker nem da Supabase CLI local, foi montado um harness com `@electric-sql/pglite` + extensões `unaccent` e `pg_trgm` + `stub-supabase.sql` (simulando `auth.users`, `auth.uid()`, `auth.role()` e `storage.buckets/objects`). Todas as migrations `0001` a `0007`, triggers, views, RLS e a importação completa da planilha real são testadas contra um Postgres real embutido.
- **D-03 — Tipos do banco (`src/lib/supabase/database.types.ts`):** escritos no formato exato de `supabase gen types typescript` a partir das migrations `0001` a `0007`. Quando vinculado a um projeto Supabase real, o comando `npm run db:tipos` regenera o arquivo mantendo compatibilidade.
- **D-04 — Validação dupla e proteção por camadas:** todas as Server Actions validam entrada com `zod` e checam o papel via `exigirPermissao` (`src/features/comum/servidor.ts`), repetindo a proteção real garantida pela RLS e pelos triggers do Postgres.

## Decisões de modelagem e migrations complementares (`0005` a `0007`)

As migrations `0001_schema.sql` a `0004_restricoes.sql` seguem fielmente a especificação da seção 4 e 8. Os complementos obrigatórios e funções de apoio foram isolados em migrations adicionais para manter o histórico limpo:

- **D-05 — Configurações iniciais (`0005_complementos.sql`):** inseridas `orgao_nome`, `exercicio_atual` (`2026`), `dias_alerta_pendencia` (`5`), `semana_comeca_em` (`domingo`), `gerar_prazo_automatico` (`false`) e `dias_antecedencia_prazo` (`10`).
- **D-06 — Storage privado `anexos` (`0005`):** bucket privado com limite de 10 MB e MIME types restritos a PDF, imagens (PNG, JPEG, WebP, GIF), DOCX e XLSX. Políticas de leitura para ativos, escrita para `admin`/`gestor`/`atendente` e exclusão apenas para `admin`. Downloads usam URLs assinadas de curta duração (120 s).
- **D-07 — Realtime (`0005`):** adicionado condicional à publicação `supabase_realtime` (quando existente no projeto Supabase) para `solicitacoes`, `cancelamentos`, `atendimentos`, `eventos` e `agenda_itens`.
- **D-08 — `listar_usuarios()` (`0005`):** a tabela `profiles` continua restrita por RLS (cada usuário lê o próprio perfil; apenas `admin` lê todos). A função `security definer` expõe somente `id`, `nome`, `papel` e `ativo` para popular seletores de responsável e "registrado por".
- **D-09 — Views de apoio (`0005` e `0006`):** `vw_eventos_resumo`, `vw_pessoas_resumo`, `vw_cancelamentos_resumo`, `vw_participacoes`, `vw_conflitos_agenda`, `vw_sei_duplicados` e `vw_cancelamentos_repetidos`, todas com `security_invoker = true` para preservar a RLS.
- **D-10 — Funções de fusão, conflitos e cancelamento em lote (`0005`):** `fundir_pessoas`, `fundir_eventos` (restritas a `admin` e `gestor`), `conflitos_pessoas`, `pessoas_similares`, `eventos_similares`, `cancelar_evento` e `ajustar_contador_atendimento`.
- **D-11 — Prazo automático opcional (`0005`):** trigger `tg_prazo_automatico` cria um item de agenda do tipo `prazo` `dias_antecedencia_prazo` dias antes do início do evento quando `gerar_prazo_automatico = true` e a solicitação é criada como `pendente` (ignora registros importados).
- **D-12 — Importação transacional única (`0005`):** a RPC `importar_planilha(p_plano jsonb, p_justificativa text)` grava pessoas, eventos, solicitações, participantes, cancelamentos e atendimentos em transação única, valida idempotência por `origem_importacao`, preserva `quantidade_pessoas = coluna J` após inserir participantes e registra o resumo + justificativa no `audit_log`.
- **D-13 — Busca sem acento e filtro por pessoa nas views (`0007_interface.sql`):** adicionadas colunas `pessoa_ids` e `busca` (normalizada com `lower(f_unaccent(...))`) ao final de `vw_solicitacoes_resumo` e `vw_cancelamentos_resumo` para suportar busca sem acento e paginação no servidor sem consultas N+1.
- **D-14 — Histórico por registro (`0007`):** `audit_log` permanece acessível integralmente apenas para `admin` (tela `/admin/auditoria` via `vw_auditoria`). Para a aba *Histórico* nos detalhes de Solicitações, Eventos e Pessoas, `historico_registro(p_tabela, p_id)` devolve apenas os eventos daquele registro operacional com o nome do autor.
- **D-15 — Exclusão lógica com motivo (`0007`):** `excluir_logico` e `restaurar_logico` gravam o motivo nas observações e acionam os triggers de auditoria e a restrição de papel da `0004` (`solicitacoes` e `cancelamentos` exigem `gestor` ou `admin`; `atendimentos` permite também `atendente`, coerente com o contador rápido).
- **D-16 — Exclusão definitiva controlada (`0007`):** `excluir_cadastro` (exclusiva de `admin`) impede apagar pessoas com participações/atendimentos ou eventos com solicitações vinculadas, orientando a desativação ou fusão.

## Decisões de importação e domínio

- **D-17 — Regras do analisador (`src/features/importacao/parser.ts`):**
  - Bloco inferior de `MAR` (linhas 161 a 250) tratado com `F` = data e `M` = período, deduplicado por `SEI + data + tipo` (resultando em 4 Registros de Documentação e 3 de Atividade Educacional, eliminando a inflação 50/28 da planilha).
  - Cancelamentos sem solicitação de origem na planilha geram uma solicitação-âncora com `quantidade_pessoas = 0` e status `cancelada`, mantendo intacta a contagem de Informação Acadêmica (total 265) e registrando o cancelamento no mês da aba (total 25).
  - A linha com `J` e `L` simultâneos (`SET`, linha 21, SEI `26.005126-8`) gera a solicitação e o cancelamento correspondente; a repetição em `OUT` é sinalizada na fila de revisão como `cancelamento_duplicado`.
  - A importação completa da planilha `DIACA 2026_Secretaria Academica.xlsx` reproduz integralmente a tabela de referência da seção 3: **265 / 25 / 290 / 253 / 115**.
- **D-18 — Feriados nacionais e do Tocantins (`src/lib/feriados.ts` e `scripts/seed-feriados.ts`):**
  - **Fontes oficiais — Nacionais:** Lei Federal nº 662/1949 (alterada pela Lei nº 10.607/2002), Lei nº 6.802/1980 (Nossa Senhora Aparecida), Lei nº 9.093/1995 (Paixão de Cristo) e Lei nº 14.759/2023 (Dia Nacional de Zumbi e da Consciência Negra). Pontos facultativos móveis (Carnaval e Corpus Christi) calculados a partir do domingo de Páscoa pelo algoritmo gregoriano de Meeus/Jones/Butcher.
  - **Fontes oficiais — Estado do Tocantins:** Lei Estadual nº 98/1989 (05/10 — Criação do Estado do Tocantins), Lei Estadual nº 627/1993 (08/09 — Nossa Senhora da Natividade, Padroeira do Tocantins) e Lei Estadual nº 960/1998 (18/03 — Autonomia do Estado do Tocantins).

## Itens fora do escopo da v1 e limitações do ambiente local

- **Fora do escopo da v1 (conforme seção 1):** integração direta com API do SEI, emissão automática de documentos oficiais, envio de e-mails transacionais próprios (além dos fluxos nativos de convite e recuperação de senha do Supabase Auth) e MFA TOTP opcional.
- **Testes E2E (Playwright) e Lighthouse:** o pacote `@playwright/test` não foi instalado neste ambiente devido à política de bloqueio do antivírus sobre `npm.ps1` e à ausência de instância Supabase rodando com usuários de teste no ambiente local. Toda a cobertura crítica de regras de negócio, RLS por papel, parser, importação completa da planilha, feriados e `.ics` está automatizada em Vitest + PGlite.
- **Projeto Supabase real:** as migrations `0001` a `0007` foram verificadas do zero em Postgres real embutido (PGlite); ao implantar no projeto Supabase da instituição, siga o passo a passo do `README.md`.
