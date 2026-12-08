// Analisador aplicado à planilha real (DIACA 2026_Secretaria Academica.xlsx na raiz do projeto).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { lerPlanilha } from "@/features/importacao/ler-xlsx";
import { analisarPlanilha } from "@/features/importacao/parser";
import { REFERENCIA_2026, TOTAIS_REFERENCIA_2026 } from "@/features/importacao/referencia";
import type { AnaliseImportacao } from "@/features/importacao/tipos";

export const CAMINHO_PLANILHA = join(__dirname, "..", "DIACA 2026_Secretaria Academica.xlsx");
const temPlanilha = existsSync(CAMINHO_PLANILHA);

describe.skipIf(!temPlanilha)("Análise da planilha DIACA 2026", () => {
  let analise: AnaliseImportacao;

  beforeAll(() => {
    const bruta = lerPlanilha(readFileSync(CAMINHO_PLANILHA));
    analise = analisarPlanilha(bruta, { ano: 2026, hoje: "2026-12-08" });
  });

  it("os totais da planilha batem com a tabela de referência da seção 3", () => {
    for (const c of analise.comparacao) {
      expect(c.esperado.informacao_academica, `${c.rotulo} IA`).toBe(REFERENCIA_2026[c.rotulo].informacao_academica);
      expect(c.esperado.cancelamento, `${c.rotulo} canc`).toBe(REFERENCIA_2026[c.rotulo].cancelamento);
      expect(c.esperado.atendimento_externo, `${c.rotulo} ext`).toBe(REFERENCIA_2026[c.rotulo].atendimento_externo);
      expect(c.esperado.atendimento_interno, `${c.rotulo} int`).toBe(REFERENCIA_2026[c.rotulo].atendimento_interno);
    }
  });

  it("o plano reproduz a Consolidação mês a mês", () => {
    const divergentes = analise.comparacao.filter((c) => !c.ok);
    expect(divergentes.map((c) => ({ mes: c.rotulo, esperado: c.esperado, calculado: c.calculado }))).toEqual([]);
    expect(analise.totais.calculado.informacao_academica).toBe(TOTAIS_REFERENCIA_2026.informacao_academica);
    expect(analise.totais.calculado.cancelamento).toBe(TOTAIS_REFERENCIA_2026.cancelamento);
    expect(analise.totais.calculado.atendimento_externo).toBe(TOTAIS_REFERENCIA_2026.atendimento_externo);
    expect(analise.totais.calculado.atendimento_interno).toBe(TOTAIS_REFERENCIA_2026.atendimento_interno);
  });

  it("deduplica o bloco inferior de MAR (4 e 3, não 50 e 28)", () => {
    const mar = analise.comparacao.find((c) => c.rotulo === "MAR")!;
    expect(mar.esperado.registro_documentacao).toBe(50);
    expect(mar.esperado.registro_atividade_educacional).toBe(28);
    expect(mar.calculado.registro_documentacao).toBe(4);
    expect(mar.calculado.registro_atividade_educacional).toBe(3);
    expect(mar.calculado.informacao_academica).toBe(19);
  });

  it("NOV tem 3 Registros de Documentação, 6 de Atividade Educacional e 4 Análises", () => {
    const nov = analise.comparacao.find((c) => c.rotulo === "NOV")!;
    expect(nov.calculado.registro_documentacao).toBe(3);
    expect(nov.calculado.registro_atividade_educacional).toBe(6);
    expect(nov.calculado.analise_documentacao).toBe(4);
  });

  it("normaliza SEI sem máscara de AGO", () => {
    const s = analise.plano.solicitacoes.find((x) => x.origem === "DIACA2026:AGO:L18");
    expect(s?.processo_sei).toBe("26.003952-7");
    expect(analise.pendencias.filter((p) => p.tipo === "sei_invalido")).toEqual([]);
  });

  it("sinaliza SEI duplicado e cancelamento repetido", () => {
    const dup = analise.pendencias.filter((p) => p.tipo === "sei_duplicado").map((p) => p.dados?.sei);
    expect(dup).toContain("26.004285-4");
    expect(dup).toContain("26.004786-4");
    expect(analise.pendencias.some((p) => p.tipo === "cancelamento_duplicado" && p.mensagem.includes("26.005126-8"))).toBe(true);
  });

  it("linha com J e L juntos gera solicitação e cancelamento (SET, linha 21)", () => {
    expect(analise.plano.solicitacoes.some((s) => s.origem === "DIACA2026:SET:L21")).toBe(true);
    expect(analise.plano.cancelamentos.some((c) => c.origem === "DIACA2026:SET:L21:C")).toBe(true);
  });

  it("cria âncoras com 0 pessoas para cancelamentos sem origem", () => {
    const ancoras = analise.plano.solicitacoes.filter((s) => s.ancora);
    expect(ancoras.length).toBeGreaterThanOrEqual(5);
    expect(ancoras.every((a) => a.quantidade_pessoas === 0 && a.status_final === "cancelada")).toBe(true);
  });

  it("agrupa o IV CNCTC e a XXXIV SECOFEM em eventos únicos", () => {
    const cnctc = analise.plano.eventos.filter((e) => e.nome.startsWith("IV Congresso Nacional de Comunicação"));
    expect(cnctc).toHaveLength(1);
    expect(cnctc[0]).toMatchObject({ data_inicio: "2026-08-03", data_fim: "2026-08-04", cidade: "Ouro Preto", uf: "MG" });
    const secofem = analise.plano.eventos.filter((e) => /^XXXIV Semana Cont/.test(e.nome));
    expect(secofem).toHaveLength(1);
    expect(secofem[0]).toMatchObject({ data_inicio: "2026-08-24", data_fim: "2026-08-28", cidade: "Blumenau", uf: "SC" });
    const pessoasCnctc = analise.plano.solicitacoes
      .filter((s) => s.evento === cnctc[0].chave)
      .reduce((n, s) => n + s.quantidade_pessoas, 0);
    expect(pessoasCnctc).toBe(5);
    const pessoasSecofem = analise.plano.solicitacoes
      .filter((s) => s.evento === secofem[0].chave)
      .reduce((n, s) => n + s.quantidade_pessoas, 0);
    expect(pessoasSecofem).toBe(6);
  });

  it("agrupa as grafias do X ENTC", () => {
    const entc = analise.plano.eventos.filter((e) => /^X Encontro Nacional dos Tribunais de Contas$/.test(e.nome));
    expect(entc).toHaveLength(1);
    const linhas = analise.plano.solicitacoes.filter((s) => s.evento === entc[0].chave).length;
    expect(linhas).toBeGreaterThanOrEqual(35);
  });

  it("une cadastros com e sem título e acento", () => {
    const severiano = analise.plano.pessoas.filter((p) => p.nome.startsWith("Severiano José"));
    expect(severiano).toHaveLength(1);
    expect(severiano[0].tipo).toBe("conselheiro");
  });

  it("status: coluna M em MAR e inferido nas demais", () => {
    const mar = analise.plano.solicitacoes.find((s) => s.origem === "DIACA2026:MAR:L19")!;
    expect(mar.status).toBe("pendente");
    const jan = analise.plano.solicitacoes.find((s) => s.origem === "DIACA2026:JAN:L8")!;
    expect(jan.status).toBe("entregue");
    expect(jan.observacoes).toContain("status inferido");
    const dez = analise.plano.solicitacoes.find((s) => s.origem === "DIACA2026:DEZ:L11")!;
    expect(dez.status).toBe("pendente");
  });

  it("atendimentos diários em NOV e DEZ e consolidados nos demais meses", () => {
    const nov = analise.plano.atendimentos.filter((a) => a.data.startsWith("2026-11"));
    expect(nov.every((a) => !a.consolidado)).toBe(true);
    expect(nov.find((a) => a.origem === "DIACA2026:NOV:L8:EXT")?.data).toBe("2026-11-03");
    const out = analise.plano.atendimentos.filter((a) => a.data.startsWith("2026-10"));
    expect(out.map((a) => [a.publico, a.quantidade, a.consolidado])).toEqual([
      ["interno", 9, true],
      ["externo", 19, true],
    ]);
  });
});
