import type {
  CanalAtendimento,
  ModalidadeEvento,
  PublicoAtendimento,
  StatusSolicitacao,
  TipoAgenda,
  TipoEvento,
  TipoPessoa,
  TipoRegistro,
} from "@/lib/supabase/database.types";

export const ROTULO_STATUS: Record<StatusSolicitacao, string> = {
  pendente: "Pendente",
  em_andamento: "Em andamento",
  entregue: "Entregue",
  parcialmente_cancelada: "Parcialmente cancelada",
  cancelada: "Cancelada",
};

export const ROTULO_TIPO_REGISTRO: Record<TipoRegistro, string> = {
  informacao_academica: "Informação Acadêmica",
  registro_documentacao: "Registro de Documentação",
  registro_atividade_educacional: "Registro de Atividade Educacional",
  analise_documentacao: "Análise de Documentação",
};

export const ROTULO_TIPO_REGISTRO_CURTO: Record<TipoRegistro, string> = {
  informacao_academica: "Inf. Acadêmica",
  registro_documentacao: "Reg. Documentação",
  registro_atividade_educacional: "Reg. Ativ. Educacional",
  analise_documentacao: "Análise Doc.",
};

export const ROTULO_TIPO_EVENTO: Record<TipoEvento, string> = {
  congresso: "Congresso",
  seminario: "Seminário",
  curso: "Curso",
  capacitacao: "Capacitação",
  encontro: "Encontro",
  oficina: "Oficina",
  forum: "Fórum",
  outro: "Outro",
};

export const ROTULO_MODALIDADE: Record<ModalidadeEvento, string> = {
  presencial: "Presencial",
  online: "On-line",
  hibrido: "Híbrido",
};

export const ROTULO_PUBLICO: Record<PublicoAtendimento, string> = { interno: "Interno", externo: "Externo" };

export const ROTULO_CANAL: Record<CanalAtendimento, string> = {
  presencial: "Presencial",
  telefone: "Telefone",
  email: "E-mail",
  sei: "SEI",
  whatsapp: "WhatsApp",
  outro: "Outro",
};

export const ROTULO_TIPO_AGENDA: Record<TipoAgenda, string> = {
  prazo: "Prazo",
  reuniao: "Reunião",
  lembrete: "Lembrete",
  feriado: "Feriado",
  atividade_educacional: "Atividade educacional",
  outro: "Outro",
};

export const ROTULO_TIPO_PESSOA: Record<TipoPessoa, string> = {
  conselheiro: "Conselheiro(a)",
  procurador_contas: "Procurador(a) de Contas",
  servidor: "Servidor(a)",
  estagiario: "Estagiário(a)",
  externo: "Externo",
  outro: "Outro",
};

export function opcoes<T extends string>(rotulos: Record<T, string>): { valor: T; rotulo: string }[] {
  return (Object.keys(rotulos) as T[]).map((valor) => ({ valor, rotulo: rotulos[valor] }));
}

export const formatarNumero = (n: number | null | undefined) => (n ?? 0).toLocaleString("pt-BR");
