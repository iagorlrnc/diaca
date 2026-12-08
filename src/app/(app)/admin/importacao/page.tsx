import { exigirPagina } from "@/features/sessao/sessao";
import { ImportacaoView } from "@/features/admin/importacao-view";

export default async function PaginaAdminImportacao() {
  const sessao = await exigirPagina("importacao");
  return <ImportacaoView anoPadrao={sessao.exercicio} />;
}
