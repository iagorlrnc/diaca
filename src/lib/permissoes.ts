// Matriz de permissões por papel (seção 8). A interface usa para esconder ações;
// as Server Actions repetem a checagem e a RLS é a barreira real.
import type { AppRole } from "@/lib/supabase/database.types";

export type Acao =
  | "escrever" // criar e editar solicitações, registros, cancelamentos, atendimentos, eventos, pessoas e agenda
  | "excluir_logico" // excluir ou restaurar solicitações e cancelamentos
  | "desfazer_cancelamento"
  | "fundir_cadastros"
  | "configuracoes"
  | "usuarios"
  | "auditoria"
  | "importacao"
  | "exclusao_definitiva"
  | "exportar";

const MATRIZ: Record<AppRole, Acao[]> = {
  admin: [
    "escrever",
    "excluir_logico",
    "desfazer_cancelamento",
    "fundir_cadastros",
    "configuracoes",
    "usuarios",
    "auditoria",
    "importacao",
    "exclusao_definitiva",
    "exportar",
  ],
  gestor: ["escrever", "excluir_logico", "desfazer_cancelamento", "fundir_cadastros", "configuracoes", "exportar"],
  atendente: ["escrever", "exportar"],
  leitor: ["exportar"],
};

export function pode(papel: AppRole | null | undefined, acao: Acao): boolean {
  if (!papel) return false;
  return MATRIZ[papel].includes(acao);
}

export const ROTULO_PAPEL: Record<AppRole, string> = {
  admin: "Administrador",
  gestor: "Gestor (secretário acadêmico)",
  atendente: "Atendente",
  leitor: "Leitor",
};
