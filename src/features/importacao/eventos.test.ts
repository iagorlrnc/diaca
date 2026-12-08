import { describe, expect, it } from "vitest";
import { extrairEvento, extrairNomeEvento, extrairPeriodo } from "./eventos";

describe("Extração de evento da coluna K (exemplos da seção 9.2)", () => {
  it("período e cidade/UF completos", () => {
    const e = extrairEvento(
      "Capacitação no Tribunal de Contas do Estado de Minas Gerais em conexão com as atividades previstas da Ação 2 do Plano Anual de Trabalho (PAT) 2025 da Rede Integrar, no período de 02 a 06 de fevereiro de 2026, na cidade de Belo Horizonte/MG.",
      2026,
    );
    expect([e.data_inicio, e.data_fim, e.cidade, e.uf]).toEqual(["2026-02-02", "2026-02-06", "Belo Horizonte", "MG"]);
  });

  it("ano ausente usa o da aba; cidade sem UF", () => {
    const e = extrairEvento(
      "XX Congresso Brasileiro dos Assessores de Comunicação do Sistema de Justiça - Edição 2026, a se realizar nos dias 29, 30 e 31 de julho, na cidade de João Pessoa",
      2026,
    );
    expect([e.data_inicio, e.data_fim, e.cidade, e.uf]).toEqual(["2026-07-29", "2026-07-31", "João Pessoa", null]);
  });

  it("sem custo, separadores com hífen", () => {
    const e = extrairEvento(
      "Seminário Internacional Edgar Morin - Complexidade, Natureza e Futuro, 01 a 05 de maio de 2026 - Palmas/TO - Sem custo",
      2026,
    );
    expect([e.data_inicio, e.data_fim, e.cidade, e.uf, e.sem_custo]).toEqual(["2026-05-01", "2026-05-05", "Palmas", "TO", true]);
  });

  it("datas em lista e grafia sem acento", () => {
    const e = extrairEvento("Encontro Nacional do SEI 2026. 12, 13 e 14 de agosto. Brasilia/DF.", 2026);
    expect([e.data_inicio, e.data_fim, e.cidade, e.uf]).toEqual(["2026-08-12", "2026-08-14", "Brasília", "DF"]);
  });

  it("evento no exterior", () => {
    const e = extrairEvento("Ambra Conference 2026, no período de 07 a 09 de abril de 2026, na cidade de Orlando/Flórida/USA.", 2026);
    expect([e.data_inicio, e.data_fim, e.cidade, e.uf, e.pais]).toEqual(["2026-04-07", "2026-04-09", "Orlando", null, "EUA"]);
  });

  it("nome do evento sem siglas repetidas", () => {
    expect(
      extrairNomeEvento("IV Congresso Nacional de Comunicação dos Tribunais de Contas – CNCTC, no período de 3 a 4 de agosto de 2026, na cidade de Ouro Preto/MG."),
    ).toBe("IV Congresso Nacional de Comunicação dos Tribunais de Contas");
    expect(extrairNomeEvento("X Encontro Nacional dos Tribunais de Contas – X ENTC")).toBe(
      extrairNomeEvento("X Encontro Nacional dos Tribunais de Contas (ENTC)"),
    );
  });

  it("período numérico do bloco inferior de MAR", () => {
    expect(extrairPeriodo("24 a 27/08/2026", 2026)).toMatchObject({ inicio: "2026-08-24", fim: "2026-08-27" });
    expect(extrairPeriodo("30/03/2026 e 31/03/2026", 2026)).toMatchObject({ inicio: "2026-03-30", fim: "2026-03-31" });
    expect(extrairPeriodo("10/04/2026 até 30/06/2026\n", 2026)).toMatchObject({ inicio: "2026-04-10", fim: "2026-06-30" });
  });

  it("UF por nome do estado e separador com hífen", () => {
    expect(extrairEvento("evento, 17 a 20 de março de 2026, na cidade de João Pessoa/Paraíba.", 2026).uf).toBe("PB");
    expect(extrairEvento("evento, entre os dias 12 e 14 de agosto de 2026, na cidade de Camboriú- SC", 2026).uf).toBe("SC");
    expect(extrairEvento("Encontro, dias 23 e 25 de setembro de 2026, na cidade de Florianópolis SC ", 2026).uf).toBe("SC");
  });
});
