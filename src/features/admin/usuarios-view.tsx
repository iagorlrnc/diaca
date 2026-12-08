"use client";
import { Pencil, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { EstadoVazio } from "@/components/comum/vazio";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatarDataHora } from "@/lib/datas";
import { ROTULO_PAPEL } from "@/lib/permissoes";
import type { AppRole, Profile } from "@/lib/supabase/database.types";
import { atualizarUsuario, convidarUsuario } from "./usuarios-actions";

const PAPEIS: AppRole[] = ["admin", "gestor", "atendente", "leitor"];

export function UsuariosView({ usuarios, usuarioAtualId }: { usuarios: Profile[]; usuarioAtualId: string }) {
  const router = useRouter();
  const [conviteAberto, setConviteAberto] = useState(false);
  const [nomeConvite, setNomeConvite] = useState("");
  const [emailConvite, setEmailConvite] = useState("");
  const [papelConvite, setPapelConvite] = useState<AppRole>("atendente");
  const [enviandoConvite, setEnviandoConvite] = useState(false);

  const [editando, setEditando] = useState<Profile | null>(null);
  const [editNome, setEditNome] = useState("");
  const [editPapel, setEditPapel] = useState<AppRole>("leitor");
  const [editAtivo, setEditAtivo] = useState(true);
  const [salvandoEdit, setSalvandoEdit] = useState(false);

  const enviarConvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnviandoConvite(true);
    const r = await convidarUsuario({ nome: nomeConvite, email: emailConvite, papel: papelConvite });
    setEnviandoConvite(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success(`Convite enviado para ${emailConvite}.`);
    setConviteAberto(false);
    setNomeConvite("");
    setEmailConvite("");
    router.refresh();
  };

  const abrirEdicao = (u: Profile) => {
    setEditando(u);
    setEditNome(u.nome);
    setEditPapel(u.papel);
    setEditAtivo(u.ativo);
  };

  const salvarEdicao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editando) return;
    setSalvandoEdit(true);
    const r = await atualizarUsuario({ id: editando.id, nome: editNome, papel: editPapel, ativo: editAtivo });
    setSalvandoEdit(false);
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    toast.success("Usuário atualizado.");
    setEditando(null);
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <CabecalhoPagina
        titulo="Usuários e perfis"
        descricao="Convide novos membros, defina papéis de acesso e ative ou desative contas."
        acoes={
          <Button size="sm" onClick={() => setConviteAberto(true)}>
            <UserPlus aria-hidden /> Convidar usuário
          </Button>
        }
      />

      {usuarios.length === 0 ? (
        <EstadoVazio titulo="Nenhum usuário cadastrado" />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>E-mail</TableHead>
                <TableHead>Papel</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Cadastro</TableHead>
                <TableHead className="w-20 text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {usuarios.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">
                    {u.nome}
                    {u.id === usuarioAtualId && (
                      <Badge variant="outline" className="ml-2">
                        Você
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{u.email}</TableCell>
                  <TableCell>
                    <Badge variant={u.papel === "admin" ? "default" : "secondary"}>{ROTULO_PAPEL[u.papel]}</Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={u.ativo ? "outline" : "destructive"}>{u.ativo ? "Ativo" : "Desativado"}</Badge>
                  </TableCell>
                  <TableCell className="tabular text-xs text-muted-foreground">{formatarDataHora(u.created_at)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="icon-sm" variant="ghost" onClick={() => abrirEdicao(u)} aria-label={`Editar ${u.nome}`}>
                      <Pencil />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Modal convite */}
      <Dialog open={conviteAberto} onOpenChange={setConviteAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Convidar usuário</DialogTitle>
            <DialogDescription>
              Um e-mail com link para definição de senha será enviado pelo Supabase Auth (não há cadastro público).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={enviarConvite} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="cv-nome">Nome *</Label>
              <Input id="cv-nome" required value={nomeConvite} onChange={(e) => setNomeConvite(e.target.value)} autoFocus />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cv-email">E-mail institucional *</Label>
              <Input
                id="cv-email"
                type="email"
                required
                value={emailConvite}
                onChange={(e) => setEmailConvite(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cv-papel">Papel</Label>
              <Select value={papelConvite} onValueChange={(v) => setPapelConvite(v as AppRole)}>
                <SelectTrigger id="cv-papel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAPEIS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {ROTULO_PAPEL[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setConviteAberto(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={enviandoConvite}>
                {enviandoConvite ? "Enviando…" : "Enviar convite"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal edição */}
      <Dialog open={Boolean(editando)} onOpenChange={(v) => !v && setEditando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar usuário</DialogTitle>
            <DialogDescription>{editando?.email}</DialogDescription>
          </DialogHeader>
          <form onSubmit={salvarEdicao} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="eu-nome">Nome *</Label>
              <Input id="eu-nome" required value={editNome} onChange={(e) => setEditNome(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="eu-papel">Papel</Label>
              <Select value={editPapel} onValueChange={(v) => setEditPapel(v as AppRole)}>
                <SelectTrigger id="eu-papel">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAPEIS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {ROTULO_PAPEL[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <Label htmlFor="eu-ativo">Acesso ativo</Label>
                <p className="text-xs text-muted-foreground">Usuários desativados são deslogados automaticamente.</p>
              </div>
              <Switch id="eu-ativo" checked={editAtivo} onCheckedChange={setEditAtivo} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditando(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvandoEdit}>
                {salvandoEdit ? "Salvando…" : "Salvar"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
