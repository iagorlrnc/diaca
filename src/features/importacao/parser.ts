// Analisador puro da planilha "DIACA 2026 — Secretaria Acadêmica" (seção 9.2 do prompt).
// Não acessa banco nem arquivos: recebe a planilha já lida (PlanilhaBruta) e devolve
// o resumo por aba, a fila de pendências, a comparação com a Consolidação e o plano de importação.
import { MESES_CURTOS, isoValido } from "@/lib/datas";
import { separarPessoas, type TipoPessoa } from "@/lib/nomes";
import { normalizarSei } from "@/lib/sei";
import { chaveComparacao, normalizarEspacos, similaridade } from "@/lib/texto";
import { extrairEvento, type EventoExtraido } from "./eventos";
import type {
  AnaliseImportacao,
  Celula,
  ComparacaoMes,
  DecisoesRevisao,
  LinhaConsolidacao,
  Pendencia,
  PlanilhaBruta,
  PlanoAtendimento,
  PlanoCancelamento,
  PlanoEvento,
  PlanoPessoa,
  PlanoSolicitacao,
  ResumoAba,
  StatusSolicitacao,
  TipoRegistro,
} from "./tipos";

export const PRIMEIRA_LINHA = 8;
export const ULTIMA_LINHA = 250;

const ABAS_MENSAIS = MESES_CURTOS as readonly string[];

const linhaZerada = (): LinhaConsolidacao => ({
  informacao_academica: 0,
  cancelamento: 0,
  atendimento_externo: 0,
  atendimento_interno: 0,
  registro_documentacao: 0,
  registro_atividade_educacional: 0,
  analise_documentacao: 0,
});

function texto(c: Celula | undefined): string {
  if (c === null || c === undefined) return "";
  return String(c);
}

function numero(c: Celula | undefined): number {
  if (c === null || c === undefined || c === "") return 0;
  if (typeof c === "number") return c;
  const n = Number(String(c).replace(",", ".").trim());
  return Number.isFinite(n) ? n : 0;
}

/** "03/11" → "2026-11-03" (coluna A em NOV e DEZ). "01" sozinho é o N°, não uma data. */
function dataColunaA(valor: Celula | undefined, ano: number): string | null {
  const t = texto(valor).trim();
  const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(t);
  if (!m) return null;
  const a = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : ano;
  return isoValido(a, Number(m[2]), Number(m[1]));
}

/** "12/03/2026" → ISO (coluna F do bloco inferior de MAR). */
function dataCompleta(valor: Celula | undefined): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto(valor).trim());
  return m ? isoValido(Number(m[3]), Number(m[2]), Number(m[1])) : null;
}

function statusColunaM(valor: Celula | undefined): StatusSolicitacao | null {
  const k = chaveComparacao(texto(valor));
  if (k.startsWith("entregue")) return "entregue";
  if (k.startsWith("cancelad")) return "cancelada";
  if (k.startsWith("pendente")) return "pendente";
  if (k.startsWith("em andamento")) return "em_andamento";
  return null;
}

type LinhaLida = {
  aba: string;
  mes: number;
  linha: number;
  origem: string;
  data: string;
  dataExata: boolean;
  seiBruto: string;
  sei: string | null;
  solicitante: string;
  g: number;
  h: number;
  i: number;
  j: number;
  l: number;
  descricao: string;
  status: StatusSolicitacao | null;
  blocoRegistro: boolean; // formato do bloco inferior de MAR (F = data, M = período)
  periodoTexto: string | null;
};

export type OpcoesAnalise = {
  ano: number;
  /** Data de referência para inferir status (padrão: hoje). Formato aaaa-mm-dd. */
  hoje?: string;
  decisoes?: DecisoesRevisao;
  /** Prefixo das origens (padrão DIACA{ano}). */
  prefixo?: string;
};

export function analisarPlanilha(planilha: PlanilhaBruta, opcoes: OpcoesAnalise): AnaliseImportacao {
  const { ano } = opcoes;
  const prefixo = opcoes.prefixo ?? `DIACA${ano}`;
  const decisoes = opcoes.decisoes ?? {};
  const hoje = opcoes.hoje ?? new Date().toISOString().slice(0, 10);
  const [anoHoje, mesHoje] = hoje.split("-").map(Number);

  const pendencias: Pendencia[] = [];
  let seqPend = 0;
  const pend = (p: Omit<Pendencia, "id">) => pendencias.push({ ...p, id: `P${++seqPend}` });

  const esperadoPorMes = new Map<number, LinhaConsolidacao>();
  const resumos = new Map<number, ResumoAba>();
  const lidas: LinhaLida[] = [];
  const atendimentos: PlanoAtendimento[] = [];

  // ---------------------------------------------------------------- leitura das abas mensais
  for (const aba of planilha.abas) {
    const nomeAba = normalizarEspacos(aba.nome).toUpperCase();
    const mes = ABAS_MENSAIS.indexOf(nomeAba) + 1;
    if (mes === 0) continue; // Consolidação e outras abas servem só para conferência

    const esperado = linhaZerada();
    const resumo: ResumoAba = {
      aba: nomeAba,
      mes,
      linhasLidas: 0,
      registrosUnicos: 0,
      solicitacoes: 0,
      registros: 0,
      cancelamentos: 0,
      atendimentos: 0,
      pessoasNovas: 0,
      eventosNovos: 0,
      alertas: 0,
    };
    const diario = Object.entries(aba.linhas).some(
      ([n, l]) => Number(n) >= PRIMEIRA_LINHA && dataColunaA(l.A, ano) !== null,
    );
    let somaInterno = 0;
    let somaExterno = 0;

    for (let n = PRIMEIRA_LINHA; n <= ULTIMA_LINHA; n++) {
      const l = aba.linhas[n];
      if (!l) continue;
      const b = numero(l.B);
      const c = numero(l.C);
      esperado.atendimento_interno += b;
      esperado.atendimento_externo += c;
      esperado.registro_documentacao += numero(l.G);
      esperado.registro_atividade_educacional += numero(l.H);
      esperado.analise_documentacao += numero(l.I);
      esperado.informacao_academica += numero(l.J);
      esperado.cancelamento += numero(l.L);

      const dataA = dataColunaA(l.A, ano);
      if (diario) {
        if (dataA && b > 0) {
          atendimentos.push({ origem: `${prefixo}:${nomeAba}:L${n}:INT`, data: dataA, publico: "interno", quantidade: b, consolidado: false, observacoes: null });
        }
        if (dataA && c > 0) {
          atendimentos.push({ origem: `${prefixo}:${nomeAba}:L${n}:EXT`, data: dataA, publico: "externo", quantidade: c, consolidado: false, observacoes: null });
        }
        if (!dataA && (b > 0 || c > 0)) {
          somaInterno += b;
          somaExterno += c;
        }
      } else {
        somaInterno += b;
        somaExterno += c;
      }

      const temConteudo = [l.E, l.F, l.G, l.H, l.I, l.J, l.K, l.L].some((v) => texto(v).trim() !== "");
      if (!temConteudo) continue; // linha só com o N°
      resumo.linhasLidas++;

      const dataF = dataCompleta(l.F);
      const blocoRegistro = dataF !== null && (numero(l.G) > 0 || numero(l.H) > 0 || numero(l.I) > 0);
      const seiBruto = texto(l.E);
      lidas.push({
        aba: nomeAba,
        mes,
        linha: n,
        origem: `${prefixo}:${nomeAba}:L${n}`,
        data: blocoRegistro ? dataF! : (dataA ?? isoValido(ano, mes, 1)!),
        dataExata: blocoRegistro || dataA !== null,
        seiBruto,
        sei: decisoes.seiCorrigido?.[`${prefixo}:${nomeAba}:L${n}`] ?? normalizarSei(seiBruto),
        solicitante: blocoRegistro ? "" : texto(l.F),
        g: numero(l.G),
        h: numero(l.H),
        i: numero(l.I),
        j: numero(l.J),
        l: numero(l.L),
        descricao: normalizarEspacos(texto(l.K).replace(/\n/g, " ")),
        status: blocoRegistro ? null : statusColunaM(l.M),
        blocoRegistro,
        periodoTexto: blocoRegistro ? texto(l.M) : null,
      });
    }

    // Meses sem detalhe diário: um lançamento consolidado no dia 1º por público
    const dia1 = isoValido(ano, mes, 1)!;
    const obsConsolidado = diario
      ? "Valores sem data na coluna A, lançados no dia 1º do mês"
      : "Total mensal importado da planilha (sem detalhe diário)";
    if (somaInterno > 0) {
      atendimentos.push({ origem: `${prefixo}:${nomeAba}:ATEND:INT`, data: dia1, publico: "interno", quantidade: somaInterno, consolidado: true, observacoes: obsConsolidado });
    }
    if (somaExterno > 0) {
      atendimentos.push({ origem: `${prefixo}:${nomeAba}:ATEND:EXT`, data: dia1, publico: "externo", quantidade: somaExterno, consolidado: true, observacoes: obsConsolidado });
    }
    esperadoPorMes.set(mes, esperado);
    resumos.set(mes, resumo);
  }

  // ---------------------------------------------------------------- pessoas
  const pessoas = new Map<string, PlanoPessoa>();
  const fundirPessoa = (chave: string) => {
    let k = chave;
    for (let i = 0; i < 10 && decisoes.fundirPessoas?.[k]; i++) k = decisoes.fundirPessoas[k];
    return k;
  };
  const pessoaPrimeiraAba = new Map<string, number>();
  function registrarPessoas(celula: string, esperado: number | null, mes: number): { chaves: string[]; divergente: boolean; nomes: string[] } {
    const r = separarPessoas(celula, esperado);
    const chaves: string[] = [];
    for (const n of r.nomes) {
      const chave = fundirPessoa(`P:${chaveComparacao(n.nome)}`);
      const existente = pessoas.get(chave);
      const tipo: TipoPessoa = n.tipo ?? "servidor";
      if (!existente) {
        pessoas.set(chave, { chave, nome: n.nome, tipo });
        pessoaPrimeiraAba.set(chave, mes);
      } else if (existente.tipo === "servidor" && tipo !== "servidor") {
        existente.tipo = tipo;
      }
      if (!chaves.includes(chave)) chaves.push(chave);
    }
    return { chaves, divergente: r.divergente, nomes: r.nomes.map((n) => n.nome) };
  }

  // ---------------------------------------------------------------- eventos
  type GrupoEvento = { chave: string; extraidos: EventoExtraido[]; primeiraAba: number };
  const grupos = new Map<string, GrupoEvento>();
  const fundirEvento = (chave: string) => {
    let k = chave;
    for (let i = 0; i < 10 && decisoes.fundirEventos?.[k]; i++) k = decisoes.fundirEventos[k];
    return k;
  };
  function registrarEvento(descricao: string, mes: number, periodoTexto: string | null, exigeData: boolean): string | null {
    if (!descricao) return null;
    const ext = extrairEvento(descricao, ano, periodoTexto);
    if (!exigeData || ext.data_inicio) {
      const chave = fundirEvento(`E:${ext.chave}`);
      const g = grupos.get(chave) ?? { chave, extraidos: [], primeiraAba: mes };
      g.extraidos.push(ext);
      grupos.set(chave, g);
      return chave;
    }
    return null;
  }

  // ---------------------------------------------------------------- solicitações e registros
  const solicitacoes: PlanoSolicitacao[] = [];
  const cancelamentosBrutos: LinhaLida[] = [];
  const vistosBloco = new Map<string, LinhaLida>();
  const repeticoesBloco = new Map<string, number>();

  const statusBase = (l: LinhaLida): { status: StatusSolicitacao; obs: string | null } => {
    if (l.status) return { status: l.status, obs: null };
    const modo = decisoes.statusSemColunaM ?? "inferir";
    if (modo === "entregue") return { status: "entregue", obs: "status definido na importação" };
    if (modo === "pendente") return { status: "pendente", obs: "status definido na importação" };
    const anterior = ano < anoHoje || (ano === anoHoje && l.mes < mesHoje);
    return { status: anterior ? "entregue" : "pendente", obs: "status inferido na importação" };
  };

  for (const l of lidas) {
    const tipos: TipoRegistro[] = [];
    if (l.j > 0) tipos.push("informacao_academica");
    if (l.g > 0) tipos.push("registro_documentacao");
    if (l.h > 0) tipos.push("registro_atividade_educacional");
    if (l.i > 0) tipos.push("analise_documentacao");

    if (tipos.length === 0 && l.l <= 0) {
      pend({ tipo: "linha_sem_tipo", aba: l.aba, linha: l.linha, gravidade: "revisar", mensagem: `Linha ${l.linha} de ${l.aba} sem marcação em G, H, I, J ou L; não será importada.` });
      continue;
    }
    if (l.l > 0) cancelamentosBrutos.push(l);
    if (tipos.length === 0) continue;

    if (!l.sei) {
      pend({
        tipo: "sei_invalido",
        aba: l.aba,
        linha: l.linha,
        gravidade: "revisar",
        mensagem: `SEI inválido "${l.seiBruto.trim()}" em ${l.aba}, linha ${l.linha}. Corrija para importar a linha.`,
        dados: { origem: l.origem, valor: l.seiBruto },
      });
      continue;
    }

    // Bloco inferior de MAR: deduplica por SEI + data + tipo
    if (l.blocoRegistro) {
      const k = `${l.sei}|${l.data}|${tipos.join(",")}`;
      if (vistosBloco.has(k)) {
        repeticoesBloco.set(k, (repeticoesBloco.get(k) ?? 1) + 1);
        continue;
      }
      vistosBloco.set(k, l);
      repeticoesBloco.set(k, 1);
    }

    const resumo = resumos.get(l.mes)!;
    resumo.registrosUnicos++;
    tipos.forEach((tipo, idx) => {
      const ehIA = tipo === "informacao_academica";
      const pessoasLinha = l.solicitante ? registrarPessoas(l.solicitante, ehIA ? l.j : null, l.mes) : { chaves: [], divergente: ehIA, nomes: [] };
      if (ehIA && pessoasLinha.divergente) {
        pend({
          tipo: "divergencia_nomes",
          aba: l.aba,
          linha: l.linha,
          gravidade: "revisar",
          mensagem: `${l.aba}, linha ${l.linha}: ${pessoasLinha.nomes.length} nome(s) encontrado(s) e coluna J = ${l.j}. A quantidade fica com o valor de J.`,
          dados: { nomes: pessoasLinha.nomes, j: l.j, celula: l.solicitante },
        });
      }
      const exigeData = tipo !== "informacao_academica";
      const evento = tipo === "analise_documentacao" ? null : registrarEvento(l.descricao, l.mes, l.periodoTexto, exigeData);
      const { status, obs } = statusBase(l);
      const obsLista = [obs];
      if (ehIA && pessoasLinha.divergente) obsLista.push(`nº de nomes difere da coluna J (${l.j})`);
      if (l.blocoRegistro && l.periodoTexto) obsLista.push(`período do evento na planilha: ${normalizarEspacos(l.periodoTexto)}`);
      solicitacoes.push({
        chave: `S:${l.origem}${idx > 0 ? `:${tipo}` : ""}`,
        origem: idx > 0 ? `${l.origem}:${tipo}` : l.origem,
        aba: l.aba,
        linha: l.linha,
        data_registro: l.data,
        tipo,
        processo_sei: l.sei!,
        evento,
        descricao: l.descricao,
        quantidade_pessoas: ehIA ? l.j : 1,
        status,
        status_final: status,
        observacoes: obsLista.filter(Boolean).join("; ") || null,
        participantes: pessoasLinha.chaves,
      });
      if (ehIA) resumo.solicitacoes++;
      else resumo.registros++;
    });
  }

  for (const [k, n] of repeticoesBloco) {
    if (n > 1) {
      const l = vistosBloco.get(k)!;
      pend({
        tipo: "bloco_duplicado",
        aba: l.aba,
        linha: l.linha,
        gravidade: "info",
        mensagem: `${l.aba}: registro SEI ${l.sei} de ${l.data.split("-").reverse().join("/")} aparece ${n} vezes no bloco inferior; importado uma vez.`,
      });
    }
  }

  // SEI repetido entre solicitações de Informação Acadêmica
  const porSei = new Map<string, PlanoSolicitacao[]>();
  for (const s of solicitacoes) {
    if (s.tipo !== "informacao_academica") continue;
    porSei.set(s.processo_sei, [...(porSei.get(s.processo_sei) ?? []), s]);
  }
  for (const [sei, lista] of porSei) {
    if (lista.length > 1) {
      pend({
        tipo: "sei_duplicado",
        aba: lista[0].aba,
        linha: lista[0].linha,
        gravidade: "revisar",
        mensagem: `SEI ${sei} aparece em ${lista.length} solicitações de Informação Acadêmica (${lista.map((s) => `${s.aba} L${s.linha}`).join(", ")}). Ambas são importadas e contadas, como na planilha.`,
        dados: { sei, origens: lista.map((s) => s.origem) },
      });
    }
  }

  // ---------------------------------------------------------------- cancelamentos
  const cancelamentos: PlanoCancelamento[] = [];
  const canceladosPorSolicitacao = new Map<string, { participantes: Set<string>; quantidade: number }>();
  const cancelamentosPorSei = new Map<string, PlanoCancelamento[]>();

  for (const l of cancelamentosBrutos) {
    const origemCanc = l.j > 0 || l.g > 0 || l.h > 0 || l.i > 0 ? `${l.origem}:C` : l.origem;
    if (!l.sei) {
      pend({
        tipo: "sei_invalido",
        aba: l.aba,
        linha: l.linha,
        gravidade: "revisar",
        mensagem: `Cancelamento com SEI inválido "${l.seiBruto.trim()}" em ${l.aba}, linha ${l.linha}. Corrija para importar.`,
        dados: { origem: l.origem, valor: l.seiBruto },
      });
      continue;
    }
    const pessoasCanc = l.solicitante ? registrarPessoas(l.solicitante, l.l, l.mes) : { chaves: [], divergente: false, nomes: [] };

    // Origem: mesmo SEI, de preferência Informação Acadêmica registrada antes (ou na mesma data) do cancelamento
    const candidatas = solicitacoes
      .filter((s) => s.processo_sei === l.sei && !s.ancora)
      .sort((a, b) => {
        const pa = a.tipo === "informacao_academica" ? 0 : 1;
        const pb = b.tipo === "informacao_academica" ? 0 : 1;
        if (pa !== pb) return pa - pb;
        const ca = pessoasCanc.chaves.some((p) => a.participantes.includes(p)) ? 0 : 1;
        const cb = pessoasCanc.chaves.some((p) => b.participantes.includes(p)) ? 0 : 1;
        if (ca !== cb) return ca - cb;
        const da = a.data_registro <= l.data ? 0 : 1;
        const db = b.data_registro <= l.data ? 0 : 1;
        if (da !== db) return da - db;
        return b.data_registro.localeCompare(a.data_registro);
      });
    let origem = candidatas[0];
    if (!origem) {
      // Solicitação-âncora: não altera a contagem de Informação Acadêmica
      const evento = l.descricao ? registrarEvento(l.descricao, l.mes, null, false) : null;
      origem = {
        chave: `S:${l.origem}:ANCORA`,
        origem: `${l.origem}:ANCORA`,
        aba: l.aba,
        linha: l.linha,
        data_registro: isoValido(ano, l.mes, 1)!,
        tipo: "informacao_academica",
        processo_sei: l.sei,
        evento,
        descricao: l.descricao || "(origem não localizada na planilha)",
        quantidade_pessoas: 0,
        status: "cancelada",
        status_final: "cancelada",
        observacoes: "origem não localizada na planilha",
        participantes: pessoasCanc.chaves,
        ancora: true,
      };
      solicitacoes.push(origem);
      pend({
        tipo: "cancelamento_sem_origem",
        aba: l.aba,
        linha: l.linha,
        gravidade: "info",
        mensagem: `Cancelamento do SEI ${l.sei} (${l.aba}, linha ${l.linha}) sem solicitação de origem na planilha: criada solicitação-âncora com 0 pessoas.`,
      });
    }

    const vinculados = pessoasCanc.chaves.filter((p) => origem.participantes.includes(p));
    if (!origem.ancora && pessoasCanc.chaves.length > 0 && vinculados.length === 0) {
      pend({
        tipo: "cancelamento_sem_participante",
        aba: l.aba,
        linha: l.linha,
        gravidade: "revisar",
        mensagem: `Cancelamento do SEI ${l.sei} (${l.aba}, linha ${l.linha}): ${pessoasCanc.nomes.join(", ")} não consta(m) na solicitação de origem (${origem.aba} L${origem.linha}).`,
      });
    }

    const plano: PlanoCancelamento = {
      origem: origemCanc,
      aba: l.aba,
      linha: l.linha,
      solicitacao: origem.chave,
      processo_sei: l.sei,
      data: l.data,
      quantidade: l.l,
      observacoes: [l.dataExata ? null : "data exata não registrada na planilha", origem.ancora ? "origem não localizada na planilha" : null]
        .filter(Boolean)
        .join("; ") || null,
      participantes: vinculados,
      motivo: "Outro",
    };
    cancelamentos.push(plano);
    resumos.get(l.mes)!.cancelamentos++;

    const anteriores = cancelamentosPorSei.get(l.sei) ?? [];
    if (anteriores.length > 0) {
      pend({
        tipo: "cancelamento_duplicado",
        aba: l.aba,
        linha: l.linha,
        gravidade: "revisar",
        mensagem: `SEI ${l.sei} cancelado mais de uma vez (${[...anteriores, plano].map((c) => `${c.aba} L${c.linha}`).join(", ")}). Confirme se não é contagem dupla.`,
      });
    }
    cancelamentosPorSei.set(l.sei, [...anteriores, plano]);

    const acc = canceladosPorSolicitacao.get(origem.chave) ?? { participantes: new Set<string>(), quantidade: 0 };
    vinculados.forEach((p) => acc.participantes.add(p));
    acc.quantidade += l.l;
    canceladosPorSolicitacao.set(origem.chave, acc);
  }

  // Status final após os cancelamentos
  for (const s of solicitacoes) {
    const c = canceladosPorSolicitacao.get(s.chave);
    if (!c || s.ancora) continue;
    if (s.participantes.length > 0 && c.participantes.size > 0) {
      s.status_final = c.participantes.size >= s.participantes.length ? "cancelada" : "parcialmente_cancelada";
    } else {
      s.status_final = c.quantidade >= Math.max(s.quantidade_pessoas, 1) ? "cancelada" : "parcialmente_cancelada";
    }
  }

  // ---------------------------------------------------------------- consolida eventos
  const eventos: PlanoEvento[] = [];
  const moda = <T,>(valores: T[]): T | null => {
    const cont = new Map<string, { v: T; n: number }>();
    for (const v of valores) {
      if (v === null || v === undefined || v === "") continue;
      const k = JSON.stringify(v);
      cont.set(k, { v, n: (cont.get(k)?.n ?? 0) + 1 });
    }
    let melhor: { v: T; n: number } | null = null;
    for (const x of cont.values()) if (!melhor || x.n > melhor.n) melhor = x;
    return melhor?.v ?? null;
  };
  for (const g of grupos.values()) {
    const periodo = moda(g.extraidos.filter((e) => e.data_inicio).map((e) => ({ i: e.data_inicio!, f: e.data_fim! })));
    const local = moda(g.extraidos.filter((e) => e.cidade).map((e) => ({ c: e.cidade!, u: e.uf, p: e.pais })));
    const nome = moda(g.extraidos.map((e) => e.nome)) ?? g.extraidos[0].nome;
    eventos.push({
      chave: g.chave,
      nome,
      tipo: g.extraidos[0].tipo,
      modalidade: moda(g.extraidos.map((e) => e.modalidade)) ?? "presencial",
      cidade: local?.c ?? null,
      uf: local?.u ?? null,
      pais: local?.p ?? "Brasil",
      data_inicio: periodo?.i ?? null,
      data_fim: periodo?.f ?? null,
      sem_custo: g.extraidos.some((e) => e.sem_custo),
    });
    resumos.get(g.primeiraAba)!.eventosNovos++;
    if (!periodo) {
      pend({
        tipo: "evento_sem_data",
        gravidade: "info",
        mensagem: `Evento "${nome}" sem data reconhecível; ficará em "Sem data definida" no calendário.`,
        dados: { chave: g.chave },
      });
    }
  }

  // Sugestões de fusão (similaridade, com confirmação humana)
  const listaEventos = [...eventos];
  for (let a = 0; a < listaEventos.length; a++) {
    for (let b = a + 1; b < listaEventos.length; b++) {
      const ea = listaEventos[a];
      const eb = listaEventos[b];
      const conflitoData = ea.data_inicio && eb.data_inicio && ea.data_inicio !== eb.data_inicio;
      if (conflitoData) continue;
      const sim = similaridade(ea.nome, eb.nome);
      if (sim >= 0.6) {
        pend({
          tipo: "evento_similar",
          gravidade: "revisar",
          mensagem: `Eventos parecidos (${Math.round(sim * 100)}%): "${ea.nome}" e "${eb.nome}".`,
          dados: { manter: ea.chave, remover: eb.chave, similaridade: sim },
        });
      }
    }
  }
  const listaPessoas = [...pessoas.values()];
  for (let a = 0; a < listaPessoas.length; a++) {
    for (let b = a + 1; b < listaPessoas.length; b++) {
      const sim = similaridade(listaPessoas[a].nome, listaPessoas[b].nome);
      if (sim > 0.8) {
        pend({
          tipo: "pessoa_similar",
          gravidade: "revisar",
          mensagem: `Pessoas parecidas (${Math.round(sim * 100)}%): "${listaPessoas[a].nome}" e "${listaPessoas[b].nome}".`,
          dados: { manter: listaPessoas[a].chave, remover: listaPessoas[b].chave, similaridade: sim },
        });
      }
    }
  }
  for (const [chave, mes] of pessoaPrimeiraAba) {
    if (pessoas.has(chave)) resumos.get(mes)!.pessoasNovas++;
  }

  // ---------------------------------------------------------------- comparação com a Consolidação
  const calculadoPorMes = new Map<number, LinhaConsolidacao>();
  const calc = (mes: number) => {
    const c = calculadoPorMes.get(mes) ?? linhaZerada();
    calculadoPorMes.set(mes, c);
    return c;
  };
  for (const s of solicitacoes) {
    const mes = Number(s.data_registro.slice(5, 7));
    if (Number(s.data_registro.slice(0, 4)) !== ano) continue;
    if (s.tipo === "informacao_academica") calc(mes).informacao_academica += s.quantidade_pessoas;
    else calc(mes)[s.tipo] += 1;
  }
  for (const c of cancelamentos) {
    if (Number(c.data.slice(0, 4)) === ano) calc(Number(c.data.slice(5, 7))).cancelamento += c.quantidade;
  }
  for (const a of atendimentos) {
    if (Number(a.data.slice(0, 4)) !== ano) continue;
    const mes = Number(a.data.slice(5, 7));
    if (a.publico === "interno") calc(mes).atendimento_interno += a.quantidade;
    else calc(mes).atendimento_externo += a.quantidade;
  }
  for (const a of atendimentos) {
    resumos.get(Number(a.data.slice(5, 7)))!.atendimentos++;
  }

  const comparacao: ComparacaoMes[] = [];
  const totalEsperado = linhaZerada();
  const totalCalculado = linhaZerada();
  for (let mes = 1; mes <= 12; mes++) {
    if (!esperadoPorMes.has(mes)) continue;
    const esperado = esperadoPorMes.get(mes)!;
    const calculado = calculadoPorMes.get(mes) ?? linhaZerada();
    for (const k of Object.keys(totalEsperado) as (keyof LinhaConsolidacao)[]) {
      totalEsperado[k] += esperado[k];
      totalCalculado[k] += calculado[k];
    }
    comparacao.push({
      mes,
      rotulo: MESES_CURTOS[mes - 1],
      esperado,
      calculado,
      ok:
        esperado.informacao_academica === calculado.informacao_academica &&
        esperado.cancelamento === calculado.cancelamento &&
        esperado.atendimento_externo === calculado.atendimento_externo &&
        esperado.atendimento_interno === calculado.atendimento_interno,
    });
  }

  for (const p of pendencias) {
    if (p.aba && p.gravidade === "revisar") {
      const r = [...resumos.values()].find((x) => x.aba === p.aba);
      if (r) r.alertas++;
    }
  }

  // Ordem estável: por mês e linha, para que o N° do trigger siga a ordem da planilha
  solicitacoes.sort((a, b) => a.data_registro.localeCompare(b.data_registro) || a.aba.localeCompare(b.aba) || a.linha - b.linha);

  return {
    ano,
    abas: [...resumos.values()].sort((a, b) => a.mes - b.mes),
    plano: {
      origem: prefixo,
      ano,
      pessoas: [...pessoas.values()],
      eventos,
      solicitacoes,
      cancelamentos,
      atendimentos,
      comparacao,
    },
    pendencias,
    comparacao,
    totais: { esperado: totalEsperado, calculado: totalCalculado },
  };
}
