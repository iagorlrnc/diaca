"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { InputSei } from "@/components/comum/input-sei";
import { SeletorEvento, type EventoOpcao } from "@/components/comum/seletor-evento";
import { SeletorPessoas, type PessoaOpcao } from "@/components/comum/seletor-pessoa";
import { useSessao } from "@/components/layout/sessao-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { PainelAnexos } from "@/features/anexos/painel-anexos";
import { gerarDescricaoPadrao } from "@/features/importacao/eventos";
import { formatarPeriodo, hojeISO, nomeMes, periodoPorExtenso } from "@/lib/datas";
import { opcoes, ROTULO_STATUS, ROTULO_TIPO_REGISTRO } from "@/lib/rotulos";
import { seiValido } from "@/lib/sei";
import { createClient } from "@/lib/supabase/client";
import type { SolicitacaoResumo, StatusSolicitacao, TipoRegistro } from "@/lib/supabase/database.types";
import { pluralizar } from "@/lib/texto";
import { salvarSolicitacao } from "./actions";
import { solicitacaoSchema } from "./schemas";

type Usuario = { id: string; nome: string; ativo: boolean };

type FormValores = {
  id?: string;
  data_registro: string;
  tipo: TipoRegistro;
  processo_sei: string;
  evento_id: string | null;
  descricao: string;
  participante_ids: string[];
  status: StatusSolicitacao;
  data_entrega: string;
  responsavel_id: string | null;
  observacoes: string;
};

const STATUS_EDITAVEIS: { valor: "pendente" | "em_andamento" | "entregue"; rotulo: string }[] = [
  { valor: "pendente", rotulo: ROTULO_STATUS.pendente },
  { valor: "em_andamento", rotulo: ROTULO_STATUS.em_andamento },
  { valor: "entregue", rotulo: ROTULO_STATUS.entregue },
];

function montarDescricao(ev: EventoOpcao): string {
  return gerarDescricaoPadrao({
    nome: ev.nome,
    data_inicio: ev.data_inicio,
    data_fim: ev.data_fim,
    cidade: ev.cidade,
    uf: ev.uf,
    pais: ev.pais,
    periodoExtenso: periodoPorExtenso(ev.data_inicio, ev.data_fim),
  });
}

function ConteudoFormSolicitacao({
  solicitacao,
  tipoPadrao,
  eventoInicial,
  dataInicial,
  usuarios,
  aoFechar,
  aoSalvar,
}: {
  solicitacao: SolicitacaoResumo | null;
  tipoPadrao: TipoRegistro;
  eventoInicial: EventoOpcao | null;
  dataInicial: string;
  usuarios: Usuario[];
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  const sessao = useSessao();
  const [eventoSel, setEventoSel] = useState<EventoOpcao | null>(() => {
    if (solicitacao?.evento_id && solicitacao.evento_nome) {
      return {
        id: solicitacao.evento_id,
        nome: solicitacao.evento_nome,
        data_inicio: solicitacao.evento_inicio,
        data_fim: solicitacao.evento_fim,
        cidade: solicitacao.evento_cidade,
        uf: solicitacao.evento_uf,
        pais: "Brasil",
        modalidade: "presencial",
        sem_custo: false,
      };
    }
    return eventoInicial;
  });

  const [pessoasSel, setPessoasSel] = useState<PessoaOpcao[] | null>(null);
  const [criarOutro, setCriarOutro] = useState(false);

  // Carrega participantes quando estiver editando uma solicitação existente
  const { data: participantesCarregados } = useQuery({
    queryKey: ["solicitacao-part-edit", solicitacao?.id],
    enabled: Boolean(solicitacao?.id),
    queryFn: async (): Promise<PessoaOpcao[]> => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("vw_participacoes")
        .select("pessoa_id, pessoa_nome, pessoa_tipo")
        .eq("solicitacao_id", solicitacao!.id);
      if (error) throw error;
      return (data ?? []).map((p) => ({ id: p.pessoa_id, nome: p.pessoa_nome, tipo: p.pessoa_tipo }));
    },
  });

  const participantes = pessoasSel ?? participantesCarregados ?? [];

  const form = useForm<FormValores>({
    resolver: zodResolver(solicitacaoSchema) as never,
    defaultValues: solicitacao
      ? {
          id: solicitacao.id,
          data_registro: solicitacao.data_registro,
          tipo: solicitacao.tipo,
          processo_sei: solicitacao.processo_sei,
          evento_id: solicitacao.evento_id,
          descricao: solicitacao.descricao,
          participante_ids: solicitacao.pessoa_ids ?? [],
          status: solicitacao.status,
          data_entrega: solicitacao.data_entrega ?? "",
          responsavel_id: solicitacao.responsavel_id ?? sessao.id,
          observacoes: solicitacao.observacoes ?? "",
        }
      : {
          data_registro: dataInicial || hojeISO(),
          tipo: tipoPadrao,
          processo_sei: "",
          evento_id: eventoInicial?.id ?? null,
          descricao: eventoInicial ? montarDescricao(eventoInicial) : "",
          participante_ids: [],
          status: "pendente",
          data_entrega: "",
          responsavel_id: sessao.id,
          observacoes: "",
        },
  });

  const seiAtual = useWatch({ control: form.control, name: "processo_sei" });
  const tipoAtual = useWatch({ control: form.control, name: "tipo" });
  const statusAtual = useWatch({ control: form.control, name: "status" });

  // Aviso não bloqueante se o SEI já existir no banco
  const { data: seiExistente } = useQuery({
    queryKey: ["sei-duplicado-aviso", seiAtual, solicitacao?.id],
    enabled: seiValido(seiAtual ?? ""),
    queryFn: async () => {
      const supabase = createClient();
      let q = supabase
        .from("solicitacoes")
        .select("id, numero, mes, ano")
        .is("deleted_at", null)
        .eq("processo_sei", seiAtual)
        .order("data_registro", { ascending: false })
        .limit(3);
      if (solicitacao?.id) q = q.neq("id", solicitacao.id);
      const { data } = await q;
      return data ?? [];
    },
  });

  // Aviso não bloqueante de conflito de agenda
  const pessoaIdsAtuais = participantes.map((p) => p.id);
  const { data: conflitosPreview = [] } = useQuery({
    queryKey: ["conflitos-preview", eventoSel?.id, eventoSel?.data_inicio, pessoaIdsAtuais.join(",")],
    enabled: Boolean(eventoSel?.data_inicio && pessoaIdsAtuais.length > 0),
    queryFn: async () => {
      const supabase = createClient();
      const { data } = await supabase.rpc("conflitos_pessoas", {
        p_pessoas: pessoaIdsAtuais,
        p_inicio: eventoSel!.data_inicio!,
        p_fim: eventoSel!.data_fim ?? eventoSel!.data_inicio!,
        p_ignorar_evento: eventoSel!.id,
        p_ignorar_solicitacao: solicitacao?.id ?? null,
      });
      return data ?? [];
    },
  });

  const submeter = async (valores: FormValores, manterEContinuar: boolean) => {
    const r = await salvarSolicitacao({
      ...valores,
      participante_ids: participantes.map((p) => p.id),
      evento_id: eventoSel?.id ?? null,
    });
    if (!r.ok) {
      toast.error(r.erro);
      return;
    }
    const msgNumero = r.dados.numero ? ` (N° ${String(r.dados.numero).padStart(2, "0")})` : "";
    toast.success(solicitacao ? `Registro atualizado${msgNumero}.` : `Registro salvo${msgNumero}.`);
    if (r.dados.conflitos.length > 0) {
      toast.warning(
        `Atenção: ${pluralizar(r.dados.conflitos.length, "conflito de agenda", "conflitos de agenda")} detectado(s).`,
        { duration: 7000 },
      );
    }
    aoSalvar();
    if (manterEContinuar && !solicitacao) {
      form.setValue("processo_sei", "");
      form.setValue("observacoes", "");
      form.setValue("participante_ids", []);
      setPessoasSel([]);
      setCriarOutro(false);
    } else {
      aoFechar();
    }
  };

  const enviar = form.handleSubmit((v) => submeter(v, criarOutro));
  const bloqueiaStatus = solicitacao?.status === "cancelada" || solicitacao?.status === "parcialmente_cancelada";

  return (
    <form
      onSubmit={enviar}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
          e.preventDefault();
          setCriarOutro(false);
          void enviar();
        }
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <ScrollArea className="flex-1 px-4">
        <div className="space-y-4 pb-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="s-data">Data de registro *</Label>
              <Input id="s-data" type="date" {...form.register("data_registro")} />
              {form.formState.errors.data_registro && (
                <p className="text-xs text-destructive">{form.formState.errors.data_registro.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-tipo">Tipo *</Label>
              <Controller
                control={form.control}
                name="tipo"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="s-tipo">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {opcoes(ROTULO_TIPO_REGISTRO).map((o) => (
                        <SelectItem key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="s-sei">Processo SEI *</Label>
            <Controller
              control={form.control}
              name="processo_sei"
              render={({ field }) => <InputSei id="s-sei" value={field.value} onChange={field.onChange} autoFocus={!solicitacao} />}
            />
            {form.formState.errors.processo_sei && (
              <p className="text-xs text-destructive">{form.formState.errors.processo_sei.message}</p>
            )}
            {seiExistente && seiExistente.length > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-status-pendente/40 bg-status-pendente-bg/40 p-2 text-xs text-status-pendente">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <div>
                  Já registrado:{" "}
                  {seiExistente.map((x, idx) => (
                    <span key={x.id}>
                      {idx > 0 ? ", " : ""}
                      <Link href={`/processos?sei=${seiAtual}`} className="font-medium underline" target="_blank">
                        N° {String(x.numero ?? 0).padStart(2, "0")} de {nomeMes(x.mes, true).toLowerCase()}/{x.ano}
                      </Link>
                    </span>
                  ))}
                  . Você pode prosseguir se for um novo registro do mesmo processo.
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label>Evento {tipoAtual === "informacao_academica" ? "(recomendado)" : "(opcional)"}</Label>
            <SeletorEvento
              valor={eventoSel}
              aoMudar={(ev) => {
                setEventoSel(ev);
                form.setValue("evento_id", ev?.id ?? null);
                if (ev && (!form.getValues("descricao") || tipoAtual === "informacao_academica")) {
                  form.setValue("descricao", montarDescricao(ev), { shouldValidate: true });
                }
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label>
              Participantes / Solicitantes {tipoAtual === "informacao_academica" ? "*" : "(opcional)"}
            </Label>
            <SeletorPessoas
              valor={participantes}
              aoMudar={(lista) => {
                setPessoasSel(lista);
                form.setValue(
                  "participante_ids",
                  lista.map((p) => p.id),
                  { shouldValidate: true },
                );
              }}
            />
            {form.formState.errors.participante_ids && (
              <p className="text-xs text-destructive">{form.formState.errors.participante_ids.message}</p>
            )}
            {conflitosPreview.length > 0 && (
              <div className="flex items-start gap-2 rounded-md border border-status-pendente/40 bg-status-pendente-bg/40 p-2 text-xs text-status-pendente">
                <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <div className="space-y-0.5">
                  <p className="font-medium">Conflito de agenda detectado (aviso não bloqueante):</p>
                  {conflitosPreview.slice(0, 3).map((c) => (
                    <p key={`${c.pessoa_id}-${c.evento_id}`}>
                      {c.pessoa_nome} já participa de &ldquo;{c.evento_nome}&rdquo; ({formatarPeriodo(c.evento_inicio, c.evento_fim)}).
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="s-desc">Descrição *</Label>
              {eventoSel && (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => form.setValue("descricao", montarDescricao(eventoSel), { shouldValidate: true })}
                >
                  <RefreshCw aria-hidden /> Regerar a partir do evento
                </Button>
              )}
            </div>
            <Textarea
              id="s-desc"
              rows={3}
              placeholder={
                tipoAtual === "informacao_academica"
                  ? "Nome do evento, a se realizar nos dias …, na cidade de …"
                  : "Ex.: Registro do certificado do curso … / Verificação de situação acadêmica"
              }
              {...form.register("descricao")}
            />
            {form.formState.errors.descricao && (
              <p className="text-xs text-destructive">{form.formState.errors.descricao.message}</p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="s-status">Status</Label>
              {bloqueiaStatus ? (
                <Input id="s-status" value={ROTULO_STATUS[solicitacao.status]} disabled />
              ) : (
                <Controller
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(v) => {
                        field.onChange(v);
                        if (v === "entregue" && !form.getValues("data_entrega")) {
                          form.setValue("data_entrega", hojeISO());
                        }
                      }}
                    >
                      <SelectTrigger id="s-status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {STATUS_EDITAVEIS.map((o) => (
                          <SelectItem key={o.valor} value={o.valor}>
                            {o.rotulo}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              )}
            </div>

            {statusAtual === "entregue" && (
              <div className="space-y-1.5">
                <Label htmlFor="s-entrega">Data de entrega</Label>
                <Input id="s-entrega" type="date" {...form.register("data_entrega")} />
                {form.formState.errors.data_entrega && (
                  <p className="text-xs text-destructive">{form.formState.errors.data_entrega.message}</p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="s-resp">Responsável</Label>
              <Controller
                control={form.control}
                name="responsavel_id"
                render={({ field }) => (
                  <Select value={field.value || "_"} onValueChange={(v) => field.onChange(v === "_" ? null : v)}>
                    <SelectTrigger id="s-resp">
                      <SelectValue placeholder="Sem responsável" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="_">Sem responsável</SelectItem>
                      {usuarios
                        .filter((u) => u.ativo)
                        .map((u) => (
                          <SelectItem key={u.id} value={u.id}>
                            {u.nome}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="s-obs">Observações</Label>
            <Textarea id="s-obs" rows={2} {...form.register("observacoes")} />
          </div>

          {solicitacao && (
            <div className="space-y-1.5 pt-2">
              <Label>Anexos</Label>
              <PainelAnexos entidade="solicitacao" entidadeId={solicitacao.id} />
            </div>
          )}
        </div>
      </ScrollArea>

      <SheetFooter className="border-t sm:flex-row sm:justify-between">
        <Button type="button" variant="outline" onClick={aoFechar}>
          Cancelar
        </Button>
        <div className="flex flex-wrap gap-2">
          {!solicitacao && (
            <Button
              type="submit"
              variant="secondary"
              disabled={form.formState.isSubmitting}
              onClick={() => setCriarOutro(true)}
            >
              Salvar e criar outro
            </Button>
          )}
          <Button type="submit" disabled={form.formState.isSubmitting} onClick={() => setCriarOutro(false)}>
            {form.formState.isSubmitting ? "Salvando…" : "Salvar (Ctrl+Enter)"}
          </Button>
        </div>
      </SheetFooter>
    </form>
  );
}

export function DrawerFormSolicitacao({
  aberto,
  solicitacao,
  tipoPadrao,
  eventoInicial,
  dataInicial,
  usuarios,
  aoFechar,
  aoSalvar,
}: {
  aberto: boolean;
  solicitacao: SolicitacaoResumo | null;
  tipoPadrao: TipoRegistro;
  eventoInicial: EventoOpcao | null;
  dataInicial: string;
  usuarios: Usuario[];
  aoFechar: () => void;
  aoSalvar: () => void;
}) {
  return (
    <Sheet open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <SheetContent className="w-full sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>
            {solicitacao
              ? `Editar registro N° ${String(solicitacao.numero ?? 0).padStart(2, "0")}`
              : tipoPadrao === "informacao_academica"
                ? "Nova solicitação"
                : "Novo registro acadêmico"}
          </SheetTitle>
          <SheetDescription>O número sequencial do mês é gerado automaticamente ao salvar.</SheetDescription>
        </SheetHeader>
        {aberto && (
          <ConteudoFormSolicitacao
            key={solicitacao?.id ?? `novo-${tipoPadrao}-${eventoInicial?.id ?? ""}-${dataInicial}`}
            solicitacao={solicitacao}
            tipoPadrao={tipoPadrao}
            eventoInicial={eventoInicial}
            dataInicial={dataInicial}
            usuarios={usuarios}
            aoFechar={aoFechar}
            aoSalvar={aoSalvar}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
