"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { alterarPropriaSenha } from "./actions";

export function FormAlterarSenha() {
  const [senha, setSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [salvando, setSalvando] = useState(false);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    const fd = new FormData();
    fd.set("senha", senha);
    fd.set("confirmacao", confirmacao);
    const r = await alterarPropriaSenha(fd);
    setSalvando(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success("Senha atualizada.");
    setSenha("");
    setConfirmacao("");
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Alterar senha</CardTitle>
        <CardDescription>Use pelo menos 10 caracteres.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={enviar} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nova-senha">Nova senha</Label>
            <Input
              id="nova-senha"
              type="password"
              minLength={10}
              required
              autoComplete="new-password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="conf-senha">Confirmar nova senha</Label>
            <Input
              id="conf-senha"
              type="password"
              minLength={10}
              required
              autoComplete="new-password"
              value={confirmacao}
              onChange={(e) => setConfirmacao(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={salvando}>
            {salvando ? "Salvando…" : "Atualizar senha"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
