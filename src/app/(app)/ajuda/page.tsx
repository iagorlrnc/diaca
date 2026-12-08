"use client";
import { Keyboard, Moon, Sun, Monitor } from "lucide-react";
import { useTheme } from "next-themes";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const ATALHOS_GLOBAIS = [
  { teclas: "Ctrl + K", acao: "Abrir busca global (SEI, pessoa ou evento)" },
  { teclas: "/", acao: "Abrir busca global" },
  { teclas: "g depois p", acao: "Ir para o Painel" },
  { teclas: "g depois c", acao: "Ir para o Calendário" },
  { teclas: "g depois s", acao: "Ir para Solicitações" },
  { teclas: "n", acao: "Novo registro na tela atual" },
  { teclas: "Ctrl + Enter", acao: "Salvar o formulário aberto" },
];

const ATALHOS_CALENDARIO = [
  { teclas: "m", acao: "Visualização Mensal" },
  { teclas: "s", acao: "Visualização Semanal" },
  { teclas: "d", acao: "Visualização Diária" },
  { teclas: "a", acao: "Visualização Agenda" },
  { teclas: "t", acao: "Ir para Hoje" },
  { teclas: "← / →", acao: "Período anterior / próximo" },
];

const ATALHOS_GRADE = [
  { teclas: "Tab / Shift + Tab", acao: "Avançar ou voltar entre células" },
  { teclas: "Enter", acao: "Confirmar edição e descer" },
  { teclas: "Ctrl + V", acao: "Colar várias linhas do Excel" },
  { teclas: "Ctrl + Z", acao: "Desfazer a última edição na grade" },
];

export default function PaginaAjuda() {
  const { theme, setTheme } = useTheme();
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Ajuda e atalhos"
        descricao="Atalhos de teclado, aparência e orientações rápidas de uso da plataforma DIACA."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Keyboard className="size-4" aria-hidden /> Atalhos globais
            </CardTitle>
            <CardDescription>Disponíveis em qualquer página quando nenhum campo de texto está focado.</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="divide-y text-sm">
              {ATALHOS_GLOBAIS.map((item) => (
                <div key={item.teclas} className="flex items-center justify-between gap-4 py-2">
                  <dt>{item.acao}</dt>
                  <dd>
                    <kbd className="rounded border bg-muted px-2 py-0.5 font-mono text-xs">{item.teclas}</kbd>
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Atalhos do Calendário</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y text-sm">
                {ATALHOS_CALENDARIO.map((item) => (
                  <div key={item.teclas} className="flex items-center justify-between gap-4 py-1.5">
                    <dt>{item.acao}</dt>
                    <dd>
                      <kbd className="rounded border bg-muted px-2 py-0.5 font-mono text-xs">{item.teclas}</kbd>
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Atalhos do Modo Grade</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="divide-y text-sm">
                {ATALHOS_GRADE.map((item) => (
                  <div key={item.teclas} className="flex items-center justify-between gap-4 py-1.5">
                    <dt>{item.acao}</dt>
                    <dd>
                      <kbd className="rounded border bg-muted px-2 py-0.5 font-mono text-xs">{item.teclas}</kbd>
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Aparência</CardTitle>
          <CardDescription>Escolha o tema visual da plataforma.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button variant={theme === "light" ? "default" : "outline"} onClick={() => setTheme("light")}>
            <Sun aria-hidden /> Claro
          </Button>
          <Button variant={theme === "dark" ? "default" : "outline"} onClick={() => setTheme("dark")}>
            <Moon aria-hidden /> Escuro
          </Button>
          <Button variant={theme === "system" ? "default" : "outline"} onClick={() => setTheme("system")}>
            <Monitor aria-hidden /> Igual ao sistema
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
