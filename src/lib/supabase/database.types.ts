// Tipos do banco no formato de `supabase gen types typescript`.
// Escritos a partir das migrations (D-03 em docs/DECISOES.md). Para regenerar com o projeto real:
//   npx supabase gen types typescript --project-id <id> --schema public > src/lib/supabase/database.types.ts
// (os helpers no fim do arquivo continuam válidos com o arquivo gerado).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Tabela<Row, Obrigatorios extends keyof Row> = {
  Row: Row;
  Insert: Partial<Row> & Pick<Row, Obrigatorios>;
  Update: Partial<Row>;
  Relationships: [];
};
type Visao<Row> = { Row: Row; Relationships: [] };

export type AppRole = "admin" | "gestor" | "atendente" | "leitor";
export type TipoPessoa = "conselheiro" | "procurador_contas" | "servidor" | "estagiario" | "externo" | "outro";
export type TipoRegistro =
  | "informacao_academica"
  | "registro_documentacao"
  | "registro_atividade_educacional"
  | "analise_documentacao";
export type StatusSolicitacao = "pendente" | "em_andamento" | "entregue" | "parcialmente_cancelada" | "cancelada";
export type TipoEvento = "congresso" | "seminario" | "curso" | "capacitacao" | "encontro" | "oficina" | "forum" | "outro";
export type ModalidadeEvento = "presencial" | "online" | "hibrido";
export type PublicoAtendimento = "interno" | "externo";
export type CanalAtendimento = "presencial" | "telefone" | "email" | "sei" | "whatsapp" | "outro";
export type TipoAgenda = "prazo" | "reuniao" | "lembrete" | "feriado" | "atividade_educacional" | "outro";

export type Profile = {
  id: string;
  nome: string;
  email: string;
  papel: AppRole;
  ativo: boolean;
  created_at: string;
};

export type Pessoa = {
  id: string;
  nome: string;
  nome_busca: string;
  tipo: TipoPessoa;
  cargo: string | null;
  lotacao: string | null;
  email: string | null;
  telefone: string | null;
  ativo: boolean;
  observacoes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Evento = {
  id: string;
  nome: string;
  nome_busca: string;
  tipo: TipoEvento;
  modalidade: ModalidadeEvento;
  organizador: string | null;
  cidade: string | null;
  uf: string | null;
  pais: string;
  data_inicio: string | null;
  data_fim: string | null;
  sem_custo: boolean;
  vagas: number | null;
  link: string | null;
  descricao: string | null;
  cancelado: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Solicitacao = {
  id: string;
  data_registro: string;
  ano: number;
  mes: number;
  numero: number | null;
  tipo: TipoRegistro;
  processo_sei: string;
  evento_id: string | null;
  descricao: string;
  quantidade_pessoas: number;
  status: StatusSolicitacao;
  data_entrega: string | null;
  responsavel_id: string | null;
  observacoes: string | null;
  origem_importacao: string | null;
  deleted_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type SolicitacaoParticipante = {
  id: string;
  solicitacao_id: string;
  pessoa_id: string;
  situacao: "ativo" | "cancelado";
  cancelado_em: string | null;
};

export type SolicitacaoHistorico = {
  id: number;
  solicitacao_id: string;
  status_anterior: StatusSolicitacao | null;
  status_novo: StatusSolicitacao;
  comentario: string | null;
  usuario_id: string | null;
  created_at: string;
};

export type MotivoCancelamento = { id: number; nome: string; ativo: boolean };

export type Cancelamento = {
  id: string;
  solicitacao_id: string;
  processo_sei: string;
  data_cancelamento: string;
  motivo_id: number | null;
  motivo_detalhe: string | null;
  solicitado_por: string | null;
  quantidade_pessoas: number;
  observacoes: string | null;
  desfeito_em: string | null;
  origem_importacao: string | null;
  deleted_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type CancelamentoParticipante = { cancelamento_id: string; participante_id: string };

export type Atendimento = {
  id: string;
  data: string;
  publico: PublicoAtendimento;
  quantidade: number;
  canal: CanalAtendimento;
  assunto: string | null;
  pessoa_id: string | null;
  solicitacao_id: string | null;
  consolidado: boolean;
  observacoes: string | null;
  origem_importacao: string | null;
  deleted_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type AgendaItem = {
  id: string;
  titulo: string;
  tipo: TipoAgenda;
  data_inicio: string;
  data_fim: string | null;
  dia_inteiro: boolean;
  hora_inicio: string | null;
  hora_fim: string | null;
  local: string | null;
  descricao: string | null;
  evento_id: string | null;
  solicitacao_id: string | null;
  cor: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type Anexo = {
  id: string;
  entidade: "solicitacao" | "cancelamento" | "evento" | "pessoa";
  entidade_id: string;
  storage_path: string;
  nome_arquivo: string;
  mime: string | null;
  tamanho_bytes: number | null;
  enviado_por: string | null;
  created_at: string;
};

export type AuditLog = {
  id: number;
  tabela: string;
  registro_id: string | null;
  acao: "INSERT" | "UPDATE" | "DELETE";
  dados_antes: Json | null;
  dados_depois: Json | null;
  usuario_id: string | null;
  created_at: string;
};

export type Configuracao = { chave: string; valor: Json; updated_at: string };

export type SolicitacaoResumo = Solicitacao & {
  evento_nome: string | null;
  evento_inicio: string | null;
  evento_fim: string | null;
  evento_cidade: string | null;
  evento_uf: string | null;
  pessoas_total: number;
  pessoas_ativas: number;
  pessoas_canceladas: number;
  nomes: string | null;
  pessoa_ids: string[];
  busca: string;
};

export type ConsolidacaoMensal = {
  ano: number;
  mes: number;
  informacao_academica: number;
  cancelamento: number;
  subtotal_secretaria: number;
  registro_documentacao: number;
  registro_atividade_educacional: number;
  analise_documentacao: number;
  atendimento_externo: number;
  atendimento_interno: number;
  atendimento_total: number;
};

export type ItemCalendario = {
  origem: "evento" | "agenda" | "cancelamento";
  origem_id: string;
  titulo: string;
  categoria: string;
  data_inicio: string;
  data_fim: string;
  dia_inteiro: boolean;
  hora_inicio: string | null;
  hora_fim: string | null;
  situacao: "ativo" | "cancelado";
  qtd_pessoas: number | null;
  local: string | null;
};

export type EventoResumo = Evento & {
  qtd_solicitacoes: number;
  qtd_sei: number;
  pessoas_total: number;
  pessoas_ativas: number;
  pessoas_canceladas: number;
  qtd_pendentes: number;
};

export type PessoaResumo = Pessoa & {
  qtd_participacoes: number;
  qtd_ativas: number;
  qtd_canceladas: number;
  ultima_participacao: string | null;
};

export type CancelamentoResumo = Cancelamento & {
  solicitacao_numero: number | null;
  solicitacao_data: string;
  solicitacao_tipo: TipoRegistro;
  evento_id: string | null;
  evento_nome: string | null;
  motivo_nome: string | null;
  nomes_cancelados: string | null;
  pessoa_ids: string[];
  busca: string;
};

export type AuditoriaLinha = AuditLog & { usuario_nome: string | null; usuario_email: string | null };

export type HistoricoRegistro = {
  id: number;
  acao: "INSERT" | "UPDATE" | "DELETE";
  dados_antes: Json | null;
  dados_depois: Json | null;
  usuario_id: string | null;
  usuario_nome: string | null;
  created_at: string;
};

export type Participacao = {
  participante_id: string;
  solicitacao_id: string;
  pessoa_id: string;
  situacao: "ativo" | "cancelado";
  cancelado_em: string | null;
  pessoa_nome: string;
  pessoa_tipo: TipoPessoa;
  numero: number | null;
  data_registro: string;
  ano: number;
  mes: number;
  tipo: TipoRegistro;
  processo_sei: string;
  status: StatusSolicitacao;
  evento_id: string | null;
  evento_nome: string | null;
  evento_inicio: string | null;
  evento_fim: string | null;
  evento_cidade: string | null;
  evento_uf: string | null;
  evento_cancelado: boolean | null;
};

export type ConflitoAgenda = {
  pessoa_id: string;
  pessoa_nome: string;
  evento_a_id: string;
  evento_a_nome: string;
  a_inicio: string;
  a_fim: string;
  evento_b_id: string;
  evento_b_nome: string;
  b_inicio: string;
  b_fim: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Tabela<Profile, "id" | "nome" | "email">;
      pessoas: Tabela<Pessoa, "nome">;
      eventos: Tabela<Evento, "nome">;
      solicitacoes: Tabela<Solicitacao, "processo_sei" | "descricao">;
      solicitacao_participantes: Tabela<SolicitacaoParticipante, "solicitacao_id" | "pessoa_id">;
      solicitacao_historico: Tabela<SolicitacaoHistorico, "solicitacao_id" | "status_novo">;
      motivos_cancelamento: Tabela<MotivoCancelamento, "nome">;
      cancelamentos: Tabela<Cancelamento, "solicitacao_id" | "processo_sei">;
      cancelamento_participantes: Tabela<CancelamentoParticipante, "cancelamento_id" | "participante_id">;
      atendimentos: Tabela<Atendimento, "publico">;
      agenda_itens: Tabela<AgendaItem, "titulo" | "data_inicio">;
      anexos: Tabela<Anexo, "entidade" | "entidade_id" | "storage_path" | "nome_arquivo">;
      audit_log: Tabela<AuditLog, "tabela" | "acao">;
      configuracoes: Tabela<Configuracao, "chave" | "valor">;
    };
    Views: {
      vw_solicitacoes_resumo: Visao<SolicitacaoResumo>;
      vw_consolidacao_mensal: Visao<ConsolidacaoMensal>;
      vw_calendario: Visao<ItemCalendario>;
      vw_eventos_resumo: Visao<EventoResumo>;
      vw_pessoas_resumo: Visao<PessoaResumo>;
      vw_cancelamentos_resumo: Visao<CancelamentoResumo>;
      vw_participacoes: Visao<Participacao>;
      vw_conflitos_agenda: Visao<ConflitoAgenda>;
      vw_sei_duplicados: Visao<{ processo_sei: string; quantidade: number; solicitacoes: string[]; primeira_data: string; ultima_data: string }>;
      vw_cancelamentos_repetidos: Visao<{ processo_sei: string; quantidade: number; pessoas: number }>;
      vw_auditoria: Visao<AuditoriaLinha>;
    };
    Functions: {
      papel_atual: { Args: Record<string, never>; Returns: AppRole | null };
      listar_usuarios: {
        Args: Record<string, never>;
        Returns: { id: string; nome: string; papel: AppRole; ativo: boolean }[];
      };
      registrar_cancelamento: {
        Args: {
          p_solicitacao_id: string;
          p_data: string;
          p_participantes?: string[] | null;
          p_motivo_id?: number | null;
          p_detalhe?: string | null;
          p_solicitado_por?: string | null;
          p_observacoes?: string | null;
          p_quantidade?: number | null;
        };
        Returns: string;
      };
      desfazer_cancelamento: { Args: { p_id: string }; Returns: undefined };
      cancelar_evento: {
        Args: {
          p_evento_id: string;
          p_data: string;
          p_motivo_id: number;
          p_detalhe?: string | null;
          p_solicitado_por?: string | null;
          p_observacoes?: string | null;
        };
        Returns: number;
      };
      ajustar_contador_atendimento: {
        Args: { p_data: string; p_publico: PublicoAtendimento; p_delta?: number | null; p_valor?: number | null };
        Returns: number;
      };
      conflitos_pessoas: {
        Args: {
          p_pessoas: string[];
          p_inicio: string;
          p_fim: string | null;
          p_ignorar_evento?: string | null;
          p_ignorar_solicitacao?: string | null;
        };
        Returns: {
          pessoa_id: string;
          pessoa_nome: string;
          evento_id: string;
          evento_nome: string;
          evento_inicio: string;
          evento_fim: string;
          processo_sei: string;
        }[];
      };
      pessoas_similares: {
        Args: { p_limite?: number };
        Returns: { pessoa_a: string; nome_a: string; pessoa_b: string; nome_b: string; similaridade: number }[];
      };
      eventos_similares: {
        Args: { p_limite?: number };
        Returns: { evento_a: string; nome_a: string; evento_b: string; nome_b: string; similaridade: number }[];
      };
      fundir_pessoas: { Args: { p_manter: string; p_remover: string }; Returns: undefined };
      fundir_eventos: { Args: { p_manter: string; p_remover: string }; Returns: undefined };
      importar_planilha: { Args: { p_plano: Json; p_justificativa?: string | null }; Returns: Json };
      historico_registro: { Args: { p_tabela: string; p_id: string }; Returns: HistoricoRegistro[] };
      excluir_logico: {
        Args: { p_tabela: "solicitacoes" | "cancelamentos" | "atendimentos"; p_id: string; p_motivo: string };
        Returns: undefined;
      };
      restaurar_logico: { Args: { p_tabela: "solicitacoes" | "cancelamentos" | "atendimentos"; p_id: string }; Returns: undefined };
      excluir_cadastro: { Args: { p_tabela: "pessoas" | "eventos"; p_id: string }; Returns: undefined };
    };
    Enums: {
      app_role: AppRole;
      tipo_pessoa: TipoPessoa;
      tipo_registro: TipoRegistro;
      status_solicitacao: StatusSolicitacao;
      tipo_evento: TipoEvento;
      modalidade_evento: ModalidadeEvento;
      publico_atendimento: PublicoAtendimento;
      canal_atendimento: CanalAtendimento;
      tipo_agenda: TipoAgenda;
    };
    CompositeTypes: Record<string, never>;
  };
};
