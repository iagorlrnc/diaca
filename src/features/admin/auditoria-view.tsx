"use client";
import { Eye } from "lucide-react";
import { useState } from "react";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { BotaoExportar } from "@/components/comum/exportar";
import { DiffAuditoria } from "@/components/comum/historico";
import { Paginacao } from "@/components/comum/paginacao";
import { EstadoVazio } from "@/components/comum/vazio";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useParametrosUrl } from "@/hooks/use-url";
import { formatarDataHora } from "@/lib/datas";
import type { ColunaExport } from "@/lib/exportar";
import type { AuditoriaLinha } from "@/lib/supabase/database.types";
import { pluralizar } from "@/lib/texto";

const TABELAS = [
  "solicitacoes",
  "cancelamentos",
  "atendimentos",
  "eventos",
  "pessoas",
  "agenda_itens",
  "profiles",
  "importacao",
];

const ROTULO_ACAO: Record<string, string> = { INSERT: "Criação", UPDATE: "Alteração", DELETE: "Exclusão" };

const COLUNAS_EXPORT: ColunaExport<AuditoriaLinha>[] = [
  { titulo: "Data/Hora", valor: (a) => formatarDataHora(a.created_at) },
  { titulo: "Tabela", valor: (a) => a.tabela },
  { titulo: "Ação", valor: (a) => ROTULO_ACAO[a.acao] ?? a.acao },
  { titulo: "Usuário", valor: (a) => a.usuario_nome ?? "Sistema" },
  { titulo: "Registro ID", valor: (a) => a.registro_id ?? "" },
];

export function AuditoriaView({
  itens,
  total,
  pagina,
  porPagina,
  usuarios,
  filtros,
}: {
  itens: AuditoriaLinha[];
  total: number;
  pagina: number;
  porPagina: number;
  usuarios: { id: string; nome: string }[];
  filtros: { tabela: string; acao: string; usuario: string; registro: string; de: string; ate: string };
}) {
  const { definir } = useParametrosUrl();
  const [registroInput, setRegistroInput] = useState(filtros.registro);
  const [detalhe, setDetalhe] = useState<AuditoriaLinha | null>(null);

  return (
    <div className="space-y-4">
      <CabecalhoPagina
        titulo="Auditoria"
        descricao="Registro imutável de quem criou, alterou ou excluiu cada dado, com comparação antes e depois."
        acoes={<BotaoExportar nome="auditoria-diaca" colunas={COLUNAS_EXPORT} obterLinhas={() => itens} />}
      />

      <div className="nao-imprimir flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3">
        <Select value={filtros.tabela || "todos"} onValueChange={(v) => definir({ tabela: v })}>
          <SelectTrigger size="sm" className="w-40" aria-label="Tabela">
            <SelectValue placeholder="Tabela" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todas as tabelas</SelectItem>
            {TABELAS.map((t) => (
              <SelectItem key={t} value={t}>
                {t}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filtros.acao || "todos"} onValueChange={(v) => definir({ acao: v })}>
          <SelectTrigger size="sm" className="w-32" aria-label="Ação">
            <SelectValue placeholder="Ação" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todas ações</SelectItem>
            <SelectItem value="INSERT">Criação</SelectItem>
            <SelectItem value="UPDATE">Alteração</SelectItem>
            <SelectItem value="DELETE">Exclusão</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filtros.usuario || "todos"} onValueChange={(v) => definir({ usuario: v })}>
          <SelectTrigger size="sm" className="w-44" aria-label="Usuário">
            <SelectValue placeholder="Usuário" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todos">Todos usuários</SelectItem>
            {usuarios.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.nome}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <form
          className="flex items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            definir({ registro: registroInput.trim() || null });
          }}
        >
          <Input
            className="h-8 w-52 font-mono text-xs"
            placeholder="UUID do registro…"
            value={registroInput}
            onChange={(e) => setRegistroInput(e.target.value)}
            aria-label="Filtrar por UUID do registro"
          />
        </form>

        <div className="flex items-center gap-1.5 text-xs">
          <Input
            type="date"
            className="h-8 w-36"
            value={filtros.de}
            onChange={(e) => definir({ de: e.target.value })}
            aria-label="Data inicial"
          />
          <span className="text-muted-foreground">a</span>
          <Input
            type="date"
            className="h-8 w-36"
            value={filtros.ate}
            onChange={(e) => definir({ ate: e.target.value })}
            aria-label="Data final"
          />
        </div>

        {(filtros.tabela || filtros.acao || filtros.usuario || filtros.registro || filtros.de || filtros.ate) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setRegistroInput("");
              definir({ tabela: null, acao: null, usuario: null, registro: null, de: null, ate: null });
            }}
          >
            Limpar
          </Button>
        )}
      </div>

      {itens.length === 0 ? (
        <EstadoVazio titulo="Nenhum evento de auditoria encontrado" />
      ) : (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data / Hora</TableHead>
                <TableHead>Tabela</TableHead>
                <TableHead>Ação</TableHead>
                <TableHead>Usuário</TableHead>
                <TableHead>Registro</TableHead>
                <TableHead className="nao-imprimir w-16 text-right">Diff</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {itens.map((a) => (
                <TableRow key={a.id} className="cursor-pointer hover:bg-muted/40" onClick={() => setDetalhe(a)}>
                  <TableCell className="tabular whitespace-nowrap text-xs">{formatarDataHora(a.created_at)}</TableCell>
                  <TableCell className="font-mono text-xs font-medium">{a.tabela}</TableCell>
                  <TableCell>
                    <Badge variant={a.acao === "DELETE" ? "destructive" : a.acao === "INSERT" ? "default" : "secondary"}>
                      {ROTULO_ACAO[a.acao] ?? a.acao}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm">{a.usuario_nome ?? "Sistema / Serviço"}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {a.registro_id ? `${a.registro_id.slice(0, 8)}…` : "—"}
                  </TableCell>
                  <TableCell className="nao-imprimir text-right">
                    <Button size="icon-xs" variant="ghost" aria-label="Ver comparação">
                      <Eye />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Paginacao
        total={total}
        pagina={pagina}
        porPagina={porPagina}
        resumo={pluralizar(total, "registro de auditoria", "registros de auditoria")}
      />

      <Sheet open={Boolean(detalhe)} onOpenChange={(v) => !v && setDetalhe(null)}>
        <SheetContent className="w-full sm:max-w-2xl">
          {detalhe && (
            <>
              <SheetHeader>
                <SheetTitle>
                  {ROTULO_ACAO[detalhe.acao] ?? detalhe.acao} em <span className="font-mono">{detalhe.tabela}</span>
                </SheetTitle>
                <SheetDescription>
                  {formatarDataHora(detalhe.created_at)} · {detalhe.usuario_nome ?? "Sistema"}
                  {detalhe.registro_id ? ` · ID ${detalhe.registro_id}` : ""}
                </SheetDescription>
              </SheetHeader>
              <ScrollArea className="flex-1 px-4 pb-4">
                <DiffAuditoria antes={detalhe.dados_antes} depois={detalhe.dados_depois} />
              </ScrollArea>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
