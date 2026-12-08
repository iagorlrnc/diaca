import { describe, expect, it } from "vitest";
import { formatarData, formatarPeriodo, hojeISO, periodoPorExtenso } from "./datas";
import { extrairTitulo, separarPessoas } from "./nomes";
import { mascararSei, normalizarSei, seiValido } from "./sei";
import { capitalizarNome, chaveBusca, similaridade } from "./texto";

describe("SEI", () => {
  it("aceita o formato AA.NNNNNN-D", () => {
    expect(seiValido("26.000107-4")).toBe(true);
    expect(seiValido("26000107-4")).toBe(false);
  });
  it("normaliza espaços, quebras de linha e 9 dígitos sem máscara", () => {
    expect(normalizarSei("26.000107-4 \n")).toBe("26.000107-4");
    expect(normalizarSei("\n26.000757-9")).toBe("26.000757-9");
    expect(normalizarSei("26003952-7")).toBe("26.003952-7");
    expect(normalizarSei("abc")).toBeNull();
  });
  it("aplica a máscara durante a digitação", () => {
    expect(mascararSei("26")).toBe("26");
    expect(mascararSei("260001")).toBe("26.0001");
    expect(mascararSei("260001074")).toBe("26.000107-4");
  });
});

describe("Nomes", () => {
  it("separa título do nome", () => {
    expect(extrairTitulo("Conselheiro Severiano josé Costandrade de Aguiar")).toEqual({
      nome: "Severiano José Costandrade de Aguiar",
      tipo: "conselheiro",
    });
    expect(extrairTitulo("Procurador de Contas José Roberto Torres Gomes").tipo).toBe("procurador_contas");
  });
  it("não divide sobrenomes com ' e ' quando J indica uma pessoa", () => {
    expect(separarPessoas(" Flávio Brito Teixeira e Silva", 1).nomes.map((n) => n.nome)).toEqual([
      "Flávio Brito Teixeira e Silva",
    ]);
  });
  it("usa a coluna J como árbitro para ' e '", () => {
    const r = separarPessoas(" Leonidio Rodrigo Fernandes Custodio e Thiago Dias de Araújo e Silva", 2);
    expect(r.nomes.map((n) => n.nome)).toEqual(["Leonidio Rodrigo Fernandes Custodio", "Thiago Dias de Araújo e Silva"]);
    expect(r.divergente).toBe(false);
  });
  it("separa por quebra de linha, vírgula e espaços repetidos", () => {
    expect(separarPessoas("Fabio Braga Mota                   \nKhenia Alves Brito", 2).nomes).toHaveLength(2);
    expect(
      separarPessoas("Conselheiro Severiano José Costandrade de Aguiar, Dagmar Albertina Gemelli e Adriano Barbosa de Oliveira", 3)
        .nomes.length,
    ).toBe(3);
    expect(separarPessoas("Ângela Maria Dias da Luz e  Wolner Camargo Macedo", 2).nomes.map((n) => n.nome)).toEqual([
      "Ângela Maria Dias da Luz",
      "Wolner Camargo Macedo",
    ]);
  });
  it("junta fragmentos quando sobram nomes", () => {
    expect(separarPessoas("Rosanna  Medeiros Ferreira Alburquerque", 1).nomes.map((n) => n.nome)).toEqual([
      "Rosanna Medeiros Ferreira Alburquerque",
    ]);
    expect(separarPessoas("Roberta de  Oliveira Martins Dias Miranda", 1).nomes[0].nome).toBe(
      "Roberta de Oliveira Martins Dias Miranda",
    );
    expect(
      separarPessoas("Ferndando Ferreira  Passos           Edivan Oliveira Cavalcanti", 2).nomes.map((n) => n.nome),
    ).toEqual(["Ferndando Ferreira Passos", "Edivan Oliveira Cavalcanti"]);
  });
  it("marca divergência quando o número de nomes difere de J", () => {
    const r = separarPessoas(
      "Antonia Pricylla Lima Matos          Joyce Maria B. Araujo                       Claudia Alcantara Prego de Araujo    Gleicy Oliveira de Aquino",
      3,
    );
    expect(r.nomes).toHaveLength(4);
    expect(r.divergente).toBe(true);
  });
});

describe("Texto", () => {
  it("chave de busca sem acento e sem diferenciar maiúsculas", () => {
    expect(chaveBusca("  Dênia  Maria ")).toBe("denia maria");
  });
  it("capitaliza nomes mantendo conectivos e siglas", () => {
    expect(capitalizarNome("jose leonardo sales")).toBe("Jose Leonardo Sales");
    expect(capitalizarNome("ENAP")).toBe("ENAP");
    expect(capitalizarNome("Thiago Dias de Araújo e Silva")).toBe("Thiago Dias de Araújo e Silva");
  });
  it("similaridade alta para grafias parecidas", () => {
    expect(similaridade("Rogério Liria Bertini", "Rogerio Liria Bertin")).toBeGreaterThan(0.7);
    expect(similaridade("Alberto Sevilha", "Dênia Maria")).toBeLessThan(0.2);
  });
});

describe("Datas", () => {
  it("formata datas sem deslocar o dia", () => {
    expect(formatarData("2026-03-01")).toBe("01/03/2026");
    expect(formatarPeriodo("2026-08-24", "2026-08-28")).toBe("24 a 28/08/2026");
    expect(periodoPorExtenso("2026-05-18", "2026-05-22")).toBe("dias 18 a 22 de maio de 2026");
  });
  it("calcula hoje em America/Sao_Paulo", () => {
    // 02h UTC de 1º/jan ainda é 31/dez em São Paulo
    expect(hojeISO(new Date("2027-01-01T02:00:00Z"))).toBe("2026-12-31");
  });
});
