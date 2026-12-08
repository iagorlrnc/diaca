import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { obterSessao } from "@/features/sessao/sessao";
import { ROTULO_PAPEL } from "@/lib/permissoes";
import { FormAlterarSenha } from "@/features/auth/form-alterar-senha";

export default async function PaginaPerfil() {
  const sessao = await obterSessao();
  return (
    <div className="max-w-2xl space-y-6">
      <CabecalhoPagina titulo="Perfil" descricao="Informações da sua conta e alteração de senha." />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Dados da conta</CardTitle>
          <CardDescription>Para alterar seu nome ou perfil de acesso, procure o administrador.</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Nome</dt>
              <dd className="font-medium">{sessao.nome}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">E-mail</dt>
              <dd className="font-medium">{sessao.email}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Papel</dt>
              <dd className="font-medium">{ROTULO_PAPEL[sessao.papel]}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Exercício selecionado</dt>
              <dd className="tabular font-medium">{sessao.exercicio}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <FormAlterarSenha />
    </div>
  );
}
