"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { entrar, redefinirSenha, solicitarRecuperacao, type EstadoForm } from "./actions";

function Aviso({ estado }: { estado: EstadoForm }) {
  if (!estado.erro && !estado.mensagem) return null;
  return (
    <p role="alert" aria-live="polite" className={estado.erro ? "text-sm text-destructive" : "text-sm text-status-entregue"}>
      {estado.erro ?? estado.mensagem}
    </p>
  );
}

const MENSAGENS: Record<string, string> = {
  inativo: "Seu acesso está desativado. Procure o administrador.",
  link: "O link é inválido ou expirou. Solicite um novo.",
  config: "O sistema ainda não foi configurado (variáveis do Supabase ausentes).",
};

export function FormLogin({ voltar, erro }: { voltar?: string; erro?: string }) {
  const [estado, acao, pendente] = useActionState(entrar, { erro: erro ? MENSAGENS[erro] : undefined });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Entrar</CardTitle>
        <CardDescription>Use o e-mail e a senha cadastrados pelo administrador.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={acao} className="space-y-4">
          <input type="hidden" name="voltar" value={voltar ?? ""} />
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" name="email" type="email" autoComplete="username" required autoFocus />
          </div>
          <div className="space-y-2">
            <Label htmlFor="senha">Senha</Label>
            <Input id="senha" name="senha" type="password" autoComplete="current-password" required />
          </div>
          <Aviso estado={estado} />
          <Button type="submit" className="w-full" disabled={pendente}>
            {pendente ? "Entrando…" : "Entrar"}
          </Button>
          <p className="text-center text-sm">
            <Link href="/recuperar-senha" className="text-primary underline-offset-4 hover:underline">
              Esqueci minha senha
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

export function FormRecuperar() {
  const [estado, acao, pendente] = useActionState(solicitarRecuperacao, {});
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recuperar senha</CardTitle>
        <CardDescription>Enviaremos um link para criar uma nova senha.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={acao} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">E-mail</Label>
            <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
          </div>
          <Aviso estado={estado} />
          <Button type="submit" className="w-full" disabled={pendente}>
            Enviar link
          </Button>
          <p className="text-center text-sm">
            <Link href="/login" className="text-primary underline-offset-4 hover:underline">
              Voltar ao login
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}

export function FormRedefinir() {
  const [estado, acao, pendente] = useActionState(redefinirSenha, {});
  return (
    <Card>
      <CardHeader>
        <CardTitle>Nova senha</CardTitle>
        <CardDescription>Mínimo de 10 caracteres.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={acao} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="senha">Nova senha</Label>
            <Input id="senha" name="senha" type="password" minLength={10} autoComplete="new-password" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirmacao">Confirme a senha</Label>
            <Input id="confirmacao" name="confirmacao" type="password" minLength={10} autoComplete="new-password" required />
          </div>
          <Aviso estado={estado} />
          <Button type="submit" className="w-full" disabled={pendente}>
            Salvar senha
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
