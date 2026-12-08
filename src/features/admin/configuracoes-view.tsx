"use client";
import { CalendarPlus, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { CabecalhoPagina } from "@/components/comum/cabecalho";
import { Confirmar } from "@/components/comum/confirmar";
import { useSessao } from "@/components/layout/sessao-context";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatarData } from "@/lib/datas";
import type { MotivoCancelamento } from "@/lib/supabase/database.types";
import {
  adicionarFeriadoManual,
  adicionarMotivoCancelamento,
  alternarMotivoCancelamento,
  carregarFeriadosAno,
  excluirFeriado,
  salvarConfiguracoesGerais,
} from "./config-actions";

export function ConfiguracoesView({
  exercicio,
  gerais,
  motivos,
  feriados,
}: {
  exercicio: number;
  gerais: {
    orgao_nome: string;
    exercicio_atual: number;
    dias_alerta_pendencia: number;
    semana_comeca_em: "domingo" | "segunda";
    gerar_prazo_automatico: boolean;
    dias_antecedencia_prazo: number;
  };
  motivos: MotivoCancelamento[];
  feriados: { id: string; data_inicio: string; titulo: string; local: string | null }[];
}) {
  const router = useRouter();
  const { pode } = useSessao();

  // Gerais
  const [orgaoNome, setOrgaoNome] = useState(gerais.orgao_nome);
  const [exercicioAtual, setExercicioAtual] = useState(gerais.exercicio_atual);
  const [diasAlerta, setDiasAlerta] = useState(gerais.dias_alerta_pendencia);
  const [semanaComeca, setSemanaComeca] = useState<"domingo" | "segunda">(gerais.semana_comeca_em);
  const [gerarPrazo, setGerarPrazo] = useState(gerais.gerar_prazo_automatico);
  const [diasPrazo, setDiasPrazo] = useState(gerais.dias_antecedencia_prazo);
  const [salvandoGerais, setSalvandoGerais] = useState(false);

  // Motivo novo
  const [novoMotivo, setNovoMotivo] = useState("");
  const [salvandoMotivo, setSalvandoMotivo] = useState(false);

  // Feriados
  const [carregandoFeriados, setCarregandoFeriados] = useState(false);
  const [ferData, setFerData] = useState(`${exercicio}-01-01`);
  const [ferTitulo, setFerTitulo] = useState("");
  const [ferLocal, setFerLocal] = useState("Local");

  const salvarGerais = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvandoGerais(true);
    const r = await salvarConfiguracoesGerais({
      orgao_nome: orgaoNome,
      exercicio_atual: Number(exercicioAtual),
      dias_alerta_pendencia: Number(diasAlerta),
      semana_comeca_em: semanaComeca,
      gerar_prazo_automatico: gerarPrazo,
      dias_antecedencia_prazo: Number(diasPrazo),
    });
    setSalvandoGerais(false);
    if (!r.ok) toast.error(r.erro);
    else {
      toast.success("Configurações salvas.");
      router.refresh();
    }
  };

  const criarMotivo = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvandoMotivo(true);
    const r = await adicionarMotivoCancelamento(novoMotivo);
    setSalvandoMotivo(false);
    if (!r.ok) toast.error(r.erro);
    else {
      toast.success("Motivo adicionado.");
      setNovoMotivo("");
      router.refresh();
    }
  };

  const importarFeriados = async () => {
    setCarregandoFeriados(true);
    const r = await carregarFeriadosAno(exercicio);
    setCarregandoFeriados(false);
    if (!r.ok) toast.error(r.erro);
    else {
      toast.success(`${r.dados.inseridos} feriado(s) carregado(s) (${r.dados.ignorados} já existentes).`);
      router.refresh();
    }
  };

  const criarFeriado = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await adicionarFeriadoManual({ data: ferData, titulo: ferTitulo, local: ferLocal });
    if (!r.ok) toast.error(r.erro);
    else {
      toast.success("Feriado adicionado.");
      setFerTitulo("");
      router.refresh();
    }
  };

  return (
    <div className="space-y-5">
      <CabecalhoPagina
        titulo="Configurações"
        descricao="Parâmetros gerais da Secretaria Acadêmica, catálogo de motivos de cancelamento e feriados."
      />

      <Tabs defaultValue="geral">
        <TabsList>
          <TabsTrigger value="geral">Geral e prazos</TabsTrigger>
          <TabsTrigger value="motivos">Motivos de cancelamento ({motivos.length})</TabsTrigger>
          <TabsTrigger value="feriados">Feriados {exercicio} ({feriados.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="geral" className="mt-4">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-base">Parâmetros institucionais</CardTitle>
              <CardDescription>Aplicados nos relatórios, alertas e calendário.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={salvarGerais} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="cfg-orgao">Nome do órgão</Label>
                  <Input id="cfg-orgao" value={orgaoNome} onChange={(e) => setOrgaoNome(e.target.value)} required />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="cfg-ex">Exercício padrão</Label>
                    <Input
                      id="cfg-ex"
                      type="number"
                      min={2020}
                      max={2100}
                      value={exercicioAtual}
                      onChange={(e) => setExercicioAtual(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cfg-dias">Alerta de pendência (dias)</Label>
                    <Input
                      id="cfg-dias"
                      type="number"
                      min={1}
                      max={180}
                      value={diasAlerta}
                      onChange={(e) => setDiasAlerta(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="cfg-sem">Semana do calendário começa em</Label>
                  <Select value={semanaComeca} onValueChange={(v) => setSemanaComeca(v as "domingo" | "segunda")}>
                    <SelectTrigger id="cfg-sem" className="w-48">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="domingo">Domingo</SelectItem>
                      <SelectItem value="segunda">Segunda-feira</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-3 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <Label htmlFor="cfg-prazo">Gerar prazo automático no calendário</Label>
                      <p className="text-xs text-muted-foreground">
                        Ao cadastrar uma solicitação pendente vinculada a um evento, cria um item de prazo automaticamente.
                      </p>
                    </div>
                    <Switch id="cfg-prazo" checked={gerarPrazo} onCheckedChange={setGerarPrazo} />
                  </div>
                  {gerarPrazo && (
                    <div className="space-y-1.5">
                      <Label htmlFor="cfg-ant">Antecedência do prazo (dias antes do evento)</Label>
                      <Input
                        id="cfg-ant"
                        type="number"
                        min={1}
                        max={90}
                        className="w-32"
                        value={diasPrazo}
                        onChange={(e) => setDiasPrazo(Number(e.target.value))}
                      />
                    </div>
                  )}
                </div>

                <Button type="submit" disabled={salvandoGerais}>
                  <Save aria-hidden /> {salvandoGerais ? "Salvando…" : "Salvar configurações"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="motivos" className="mt-4">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-base">Motivos de cancelamento</CardTitle>
              <CardDescription>Lista exibida ao registrar um cancelamento ou cancelar um evento inteiro.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={criarMotivo} className="flex gap-2">
                <Input
                  placeholder="Novo motivo de cancelamento…"
                  value={novoMotivo}
                  onChange={(e) => setNovoMotivo(e.target.value)}
                  required
                />
                <Button type="submit" size="sm" disabled={salvandoMotivo}>
                  <Plus aria-hidden /> Adicionar
                </Button>
              </form>

              <ul className="divide-y rounded-lg border">
                {motivos.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span className={m.ativo ? "" : "text-muted-foreground line-through"}>{m.nome}</span>
                    <div className="flex items-center gap-2">
                      <Badge variant={m.ativo ? "outline" : "secondary"}>{m.ativo ? "Ativo" : "Inativo"}</Badge>
                      <Switch
                        checked={m.ativo}
                        aria-label={`Ativar ou desativar motivo ${m.nome}`}
                        onCheckedChange={async (v) => {
                          const r = await alternarMotivoCancelamento(m.id, v);
                          if (!r.ok) toast.error(r.erro);
                          else router.refresh();
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="feriados" className="mt-4">
          <Card className="max-w-3xl">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Feriados de {exercicio}</CardTitle>
                <CardDescription>Feriados nacionais e estaduais do Tocantins exibidos no calendário.</CardDescription>
              </div>
              <Button size="sm" variant="outline" disabled={carregandoFeriados} onClick={importarFeriados}>
                <CalendarPlus aria-hidden />
                {carregandoFeriados ? "Carregando…" : `Carregar feriados nacionais e TO (${exercicio})`}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={criarFeriado} className="grid gap-2 sm:grid-cols-4">
                <Input type="date" value={ferData} onChange={(e) => setFerData(e.target.value)} required aria-label="Data do feriado" />
                <Input
                  className="sm:col-span-2"
                  placeholder="Nome do feriado ou ponto facultativo…"
                  value={ferTitulo}
                  onChange={(e) => setFerTitulo(e.target.value)}
                  required
                />
                <div className="flex gap-1.5">
                  <Input placeholder="Âmbito" value={ferLocal} onChange={(e) => setFerLocal(e.target.value)} />
                  <Button type="submit" size="sm">
                    <Plus aria-hidden />
                  </Button>
                </div>
              </form>

              {feriados.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhum feriado carregado para {exercicio}. Clique no botão acima para carregar automaticamente.
                </p>
              ) : (
                <ul className="divide-y rounded-lg border text-sm">
                  {feriados.map((f) => (
                    <li key={f.id} className="flex items-center justify-between gap-2 px-3 py-2">
                      <div className="flex items-center gap-3">
                        <span className="tabular font-mono text-xs text-muted-foreground">{formatarData(f.data_inicio)}</span>
                        <span className="font-medium">{f.titulo}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {f.local && <Badge variant="secondary">{f.local}</Badge>}
                        {pode("exclusao_definitiva") && (
                          <Confirmar
                            titulo="Excluir feriado"
                            descricao={`Remover "${f.titulo}" (${formatarData(f.data_inicio)})?`}
                            textoConfirmar="Excluir"
                            aoConfirmar={async () => {
                              const r = await excluirFeriado(f.id);
                              if (!r.ok) toast.error(r.erro);
                              else {
                                toast.success("Feriado removido.");
                                router.refresh();
                              }
                            }}
                            gatilho={
                              <Button size="icon-xs" variant="ghost" className="text-destructive" aria-label={`Excluir ${f.titulo}`}>
                                <Trash2 />
                              </Button>
                            }
                          />
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
