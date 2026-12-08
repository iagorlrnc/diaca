"use client";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  Activity,
  Ban,
  CalendarClock,
  ClipboardList,
  Clock,
  FileText,
  HandHelping,
  Ticket,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { Indicador } from "@/components/comum/indicador";
import { SeloAtrasada } from "@/components/comum/status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AtualizarAoMudar } from "@/hooks/use-realtime";
import { useParametrosUrl } from "@/hooks/use-url";
import { diasEntre, formatarData, formatarPeriodo, formatarRelativo, hojeISO, MESES_CURTOS } from "@/lib/datas";
import { formatarNumero } from "@/lib/rotulos";
import type { ConsolidacaoMensal } from "@/lib/supabase/database.types";

type Pendencia = {
  id: string;
  numero: number | null;
  processo_sei: string;
  data_registro: string;
  descricao: string;
  evento_nome: string | null;
  quantidade_pessoas: number;
  nomes: string | null;
};

type EventoCurto = {
  id: string;
  nome: string;
  data_inicio: string | null;
  data_fim: string | null;
  cidade: string | null;
  uf: string | null;
  pessoas_ativas: number;
  pessoas_total?: number;
};

type Atividade = {
  id: string;
  tipo: "solicitacao" | "cancelamento";
  titulo: string;
  detalhe: string;
  quando: string;
  href: string;
};

export function PainelView({
  exercicio,
  mesSelecionado,
  consolidacao,
  totalPendentes,
  pendenciasAntigas,
  proximosEventos,
  eventosMaisParticipantes,
  ultimasAtividades,
  diasAlerta,
  erroPermissao,
}: {
  exercicio: number;
  mesSelecionado: number;
  consolidacao: ConsolidacaoMensal[];
  totalPendentes: number;
  pendenciasAntigas: Pendencia[];
  proximosEventos: EventoCurto[];
  eventosMaisParticipantes: EventoCurto[];
  ultimasAtividades: Atividade[];
  diasAlerta: number;
  erroPermissao: boolean;
}) {
  const { definir } = useParametrosUrl();
  const hoje = hojeISO();

  const serieMensal = useMemo(() => {
    const mapa = new Map(consolidacao.map((c) => [c.mes, c]));
    return MESES_CURTOS.map((rotulo, i) => {
      const m = i + 1;
      const r = mapa.get(m);
      return {
        mes: m,
        rotulo,
        informacao_academica: r?.informacao_academica ?? 0,
        cancelamento: r?.cancelamento ?? 0,
        subtotal_secretaria: r?.subtotal_secretaria ?? 0,
        registro_documentacao: r?.registro_documentacao ?? 0,
        registro_atividade_educacional: r?.registro_atividade_educacional ?? 0,
        analise_documentacao: r?.analise_documentacao ?? 0,
        atendimento_externo: r?.atendimento_externo ?? 0,
        atendimento_interno: r?.atendimento_interno ?? 0,
        atendimento_total: r?.atendimento_total ?? 0,
      };
    });
  }, [consolidacao]);

  const mesDados = serieMensal[mesSelecionado - 1];
  const anoDados = useMemo(
    () =>
      serieMensal.reduce(
        (a, m) => ({
          informacao_academica: a.informacao_academica + m.informacao_academica,
          cancelamento: a.cancelamento + m.cancelamento,
          subtotal_secretaria: a.subtotal_secretaria + m.subtotal_secretaria,
          registro_documentacao: a.registro_documentacao + m.registro_documentacao,
          registro_atividade_educacional: a.registro_atividade_educacional + m.registro_atividade_educacional,
          analise_documentacao: a.analise_documentacao + m.analise_documentacao,
          atendimento_externo: a.atendimento_externo + m.atendimento_externo,
          atendimento_interno: a.atendimento_interno + m.atendimento_interno,
          atendimento_total: a.atendimento_total + m.atendimento_total,
        }),
        {
          informacao_academica: 0,
          cancelamento: 0,
          subtotal_secretaria: 0,
          registro_documentacao: 0,
          registro_atividade_educacional: 0,
          analise_documentacao: 0,
          atendimento_externo: 0,
          atendimento_interno: 0,
          atendimento_total: 0,
        },
      ),
    [serieMensal],
  );

  const rotuloMes = MESES_CURTOS[mesSelecionado - 1];

  return (
    <div className="space-y-6">
      <AtualizarAoMudar tabelas={["solicitacoes", "cancelamentos", "atendimentos", "eventos", "agenda_itens"]} />

      {erroPermissao && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">
          Você não tem permissão para acessar aquela área administrativa.
        </div>
      )}

      <CabecalhoPagina
        titulo="Painel"
        descricao={`Resumo gerencial da Secretaria Acadêmica · ${rotuloMes}/${exercicio} e acumulado anual`}
        acoes={
          <div className="flex items-center gap-2">
            <Select value={String(mesSelecionado)} onValueChange={(v) => definir({ mes: v })}>
              <SelectTrigger size="sm" className="w-32" aria-label="Mês de referência">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MESES_CURTOS.map((m, i) => (
                  <SelectItem key={m} value={String(i + 1)}>
                    {m}/{exercicio}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" asChild>
              <Link href="/consolidacao">Ver Consolidação</Link>
            </Button>
          </div>
        }
      />

      {/* Cartões principais (mês selecionado + acumulado do ano) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Indicador
          titulo={`Informação Acadêmica (${rotuloMes})`}
          valor={formatarNumero(mesDados.informacao_academica)}
          detalhe={`Acumulado ${exercicio}: ${formatarNumero(anoDados.informacao_academica)} pessoas`}
          icone={ClipboardList}
          href={`/solicitacoes?mes=${mesSelecionado}`}
        />
        <Indicador
          titulo={`Cancelamentos (${rotuloMes})`}
          valor={formatarNumero(mesDados.cancelamento)}
          detalhe={`Acumulado ${exercicio}: ${formatarNumero(anoDados.cancelamento)} pessoas`}
          icone={Ban}
          href={`/cancelamentos?mes=${mesSelecionado}`}
        />
        <Indicador
          titulo={`Subtotal Secretaria (${rotuloMes})`}
          valor={formatarNumero(mesDados.subtotal_secretaria)}
          detalhe={`Acumulado ${exercicio}: ${formatarNumero(anoDados.subtotal_secretaria)} (IA + Canc.)`}
          icone={Users}
          href="/consolidacao"
        />
        <Indicador
          titulo="Solicitações pendentes"
          valor={formatarNumero(totalPendentes)}
          detalhe={`No exercício ${exercicio}`}
          icone={Clock}
          href="/solicitacoes?status=pendente"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Indicador
          titulo={`Atend. Externo (${rotuloMes})`}
          valor={formatarNumero(mesDados.atendimento_externo)}
          detalhe={`Ano: ${formatarNumero(anoDados.atendimento_externo)}`}
          icone={HandHelping}
          href={`/atendimentos?mes=${mesSelecionado}&publico=externo`}
        />
        <Indicador
          titulo={`Atend. Interno (${rotuloMes})`}
          valor={formatarNumero(mesDados.atendimento_interno)}
          detalhe={`Ano: ${formatarNumero(anoDados.atendimento_interno)}`}
          icone={HandHelping}
          href={`/atendimentos?mes=${mesSelecionado}&publico=interno`}
        />
        <Indicador
          titulo={`Reg. Documentação (${rotuloMes})`}
          valor={formatarNumero(mesDados.registro_documentacao)}
          detalhe={`Ano: ${formatarNumero(anoDados.registro_documentacao)}`}
          icone={FileText}
          href={`/registros?tipo=registro_documentacao&mes=${mesSelecionado}`}
        />
        <Indicador
          titulo={`Ativ. Educacional (${rotuloMes})`}
          valor={formatarNumero(mesDados.registro_atividade_educacional)}
          detalhe={`Ano: ${formatarNumero(anoDados.registro_atividade_educacional)}`}
          icone={FileText}
          href={`/registros?tipo=registro_atividade_educacional&mes=${mesSelecionado}`}
        />
        <Indicador
          titulo={`Análises Doc. (${rotuloMes})`}
          valor={formatarNumero(mesDados.analise_documentacao)}
          detalhe={`Ano: ${formatarNumero(anoDados.analise_documentacao)}`}
          icone={FileText}
          href={`/registros?tipo=analise_documentacao&mes=${mesSelecionado}`}
        />
      </div>

      {/* Gráficos */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Informação Acadêmica e Cancelamentos ({exercicio})</CardTitle>
            <CardDescription>Pessoas registradas e canceladas mês a mês</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serieMensal}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="rotulo" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="informacao_academica" name="Informação Acadêmica" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="cancelamento" name="Cancelamento" fill="var(--chart-5)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Atendimentos Externo e Interno ({exercicio})</CardTitle>
            <CardDescription>Total anual: {formatarNumero(anoDados.atendimento_total)} pessoas atendidas</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serieMensal}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="rotulo" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar dataKey="atendimento_externo" stackId="at" name="Externo" fill="var(--chart-1)" />
                <Bar dataKey="atendimento_interno" stackId="at" name="Interno" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Listas operacionais */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarClock className="size-4" aria-hidden /> Próximos eventos (30 dias)
              </CardTitle>
              <CardDescription>Eventos externos agendados a partir de hoje</CardDescription>
            </div>
            <Button variant="ghost" size="xs" asChild>
              <Link href="/calendario">Ver calendário</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {proximosEventos.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum evento agendado nos próximos 30 dias.</p>
            ) : (
              <ul className="divide-y text-sm">
                {proximosEventos.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <Link href={`/eventos?ver=${e.id}`} className="block truncate font-medium hover:underline">
                        {e.nome}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {formatarPeriodo(e.data_inicio, e.data_fim)}
                        {e.cidade ? ` · ${e.cidade}${e.uf ? `/${e.uf}` : ""}` : ""}
                      </p>
                    </div>
                    <Badge variant="secondary" className="tabular shrink-0">
                      {e.pessoas_ativas} {e.pessoas_ativas === 1 ? "pessoa" : "pessoas"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Clock className="size-4" aria-hidden /> Pendências mais antigas
              </CardTitle>
              <CardDescription>Até 10 solicitações pendentes aguardando conclusão</CardDescription>
            </div>
            <Button variant="ghost" size="xs" asChild>
              <Link href="/solicitacoes?status=pendente">Ver todas</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {pendenciasAntigas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma solicitação pendente neste exercício.</p>
            ) : (
              <ul className="divide-y text-sm">
                {pendenciasAntigas.map((p) => {
                  const dias = diasEntre(p.data_registro, hoje);
                  return (
                    <li key={p.id} className="flex items-start justify-between gap-2 py-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link href={`/solicitacoes?ver=${p.id}`} className="tabular font-mono text-xs font-semibold text-primary hover:underline">
                            {p.processo_sei}
                          </Link>
                          <span className="tabular text-xs text-muted-foreground">{formatarData(p.data_registro)}</span>
                          {dias > diasAlerta && <SeloAtrasada dias={dias} />}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">{p.evento_nome ?? p.descricao}</p>
                      </div>
                      <Badge variant="outline" className="tabular shrink-0">
                        {p.quantidade_pessoas}p
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Ticket className="size-4" aria-hidden /> Eventos com mais participantes ({exercicio})
              </CardTitle>
            </div>
            <Button variant="ghost" size="xs" asChild>
              <Link href="/quantitativo?aba=evento">Ver ranking</Link>
            </Button>
          </CardHeader>
          <CardContent>
            {eventosMaisParticipantes.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem eventos com participantes neste exercício.</p>
            ) : (
              <ul className="divide-y text-sm">
                {eventosMaisParticipantes.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <Link href={`/eventos?ver=${e.id}`} className="block truncate font-medium hover:underline">
                        {e.nome}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {formatarPeriodo(e.data_inicio, e.data_fim)}
                        {e.cidade ? ` · ${e.cidade}${e.uf ? `/${e.uf}` : ""}` : ""}
                      </p>
                    </div>
                    <Badge variant="secondary" className="tabular shrink-0">
                      {formatarNumero(e.pessoas_ativas)} ativas
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="size-4" aria-hidden /> Últimas atividades
            </CardTitle>
          </CardHeader>
          <CardContent>
            {ultimasAtividades.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma atividade registrada ainda.</p>
            ) : (
              <ul className="divide-y text-sm">
                {ultimasAtividades.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <Link href={a.href} className="block truncate font-medium hover:underline">
                        {a.titulo}
                      </Link>
                      <p className="truncate text-xs text-muted-foreground">{a.detalhe}</p>
                    </div>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatarRelativo(a.quando)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
