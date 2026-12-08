// Tipos do analisador da planilha DIACA e do plano de importação enviado à RPC importar_planilha.
import type { Modalidade, TipoEvento } from "./eventos";
import type { TipoPessoa } from "@/lib/nomes";

export type Celula = string | number | boolean | null;

/** Planilha "crua": linhas indexadas pelo número da linha do Excel (1 = primeira). */
export type PlanilhaBruta = {
  abas: { nome: string; linhas: Record<number, Record<string, Celula>> }[];
};

export type TipoRegistro =
  | "informacao_academica"
  | "registro_documentacao"
  | "registro_atividade_educacional"
  | "analise_documentacao";

export type StatusSolicitacao = "pendente" | "em_andamento" | "entregue" | "parcialmente_cancelada" | "cancelada";

export type PlanoPessoa = { chave: string; nome: string; tipo: TipoPessoa; id?: string };

export type PlanoEvento = {
  chave: string;
  nome: string;
  tipo: TipoEvento;
  modalidade: Modalidade;
  cidade: string | null;
  uf: string | null;
  pais: string;
  data_inicio: string | null;
  data_fim: string | null;
  sem_custo: boolean;
  id?: string;
};

export type PlanoSolicitacao = {
  chave: string;
  origem: string;
  aba: string;
  linha: number;
  data_registro: string;
  tipo: TipoRegistro;
  processo_sei: string;
  evento: string | null;
  descricao: string;
  quantidade_pessoas: number;
  status: StatusSolicitacao;
  status_final: StatusSolicitacao;
  observacoes: string | null;
  participantes: string[];
  ancora?: boolean;
};

export type PlanoCancelamento = {
  origem: string;
  aba: string;
  linha: number;
  solicitacao: string;
  processo_sei: string;
  data: string;
  quantidade: number;
  observacoes: string | null;
  participantes: string[];
  motivo: string;
};

export type PlanoAtendimento = {
  origem: string;
  data: string;
  publico: "interno" | "externo";
  quantidade: number;
  consolidado: boolean;
  observacoes: string | null;
};

export type ComparacaoMes = {
  mes: number;
  rotulo: string;
  esperado: LinhaConsolidacao;
  calculado: LinhaConsolidacao;
  ok: boolean;
};

export type LinhaConsolidacao = {
  informacao_academica: number;
  cancelamento: number;
  atendimento_externo: number;
  atendimento_interno: number;
  registro_documentacao: number;
  registro_atividade_educacional: number;
  analise_documentacao: number;
};

export type PlanoImportacao = {
  origem: string;
  ano: number;
  pessoas: PlanoPessoa[];
  eventos: PlanoEvento[];
  solicitacoes: PlanoSolicitacao[];
  cancelamentos: PlanoCancelamento[];
  atendimentos: PlanoAtendimento[];
  comparacao?: ComparacaoMes[];
};

export type TipoPendencia =
  | "sei_invalido"
  | "sei_duplicado"
  | "divergencia_nomes"
  | "pessoa_similar"
  | "evento_similar"
  | "evento_sem_data"
  | "cancelamento_sem_origem"
  | "cancelamento_sem_participante"
  | "cancelamento_duplicado"
  | "linha_sem_tipo"
  | "bloco_duplicado";

export type Pendencia = {
  id: string;
  tipo: TipoPendencia;
  aba?: string;
  linha?: number;
  mensagem: string;
  /** Pendências informativas não exigem ação; as demais aparecem na fila de revisão. */
  gravidade: "info" | "revisar";
  dados?: Record<string, unknown>;
};

export type ResumoAba = {
  aba: string;
  mes: number;
  linhasLidas: number;
  registrosUnicos: number;
  solicitacoes: number;
  registros: number;
  cancelamentos: number;
  atendimentos: number;
  pessoasNovas: number;
  eventosNovos: number;
  alertas: number;
};

/** Decisões tomadas pelo administrador na etapa de revisão. */
export type DecisoesRevisao = {
  /** origem (ex.: DIACA2026:AGO:L18) → SEI corrigido */
  seiCorrigido?: Record<string, string>;
  /** chave da pessoa a remover → chave da pessoa mantida */
  fundirPessoas?: Record<string, string>;
  /** chave do evento a remover → chave do evento mantido */
  fundirEventos?: Record<string, string>;
  /** Status das abas sem coluna M: "inferir" (padrão), "entregue" ou "pendente" */
  statusSemColunaM?: "inferir" | "entregue" | "pendente";
};

export type AnaliseImportacao = {
  ano: number;
  abas: ResumoAba[];
  plano: PlanoImportacao;
  pendencias: Pendencia[];
  comparacao: ComparacaoMes[];
  totais: { esperado: LinhaConsolidacao; calculado: LinhaConsolidacao };
};
