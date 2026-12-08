import { carregarSolicitacoes, type SP } from "@/features/solicitacoes/carregar";
import { SolicitacoesView } from "@/features/solicitacoes/solicitacoes-view";

export default async function PaginaSolicitacoes({ searchParams }: { searchParams: Promise<SP> }) {
  const dados = await carregarSolicitacoes(await searchParams, "solicitacoes");
  return <SolicitacoesView dados={dados} />;
}
