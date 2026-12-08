import { carregarSolicitacoes, type SP } from "@/features/solicitacoes/carregar";
import { SolicitacoesView } from "@/features/solicitacoes/solicitacoes-view";

export default async function PaginaRegistros({ searchParams }: { searchParams: Promise<SP> }) {
  const dados = await carregarSolicitacoes(await searchParams, "registros");
  return <SolicitacoesView dados={dados} />;
}
