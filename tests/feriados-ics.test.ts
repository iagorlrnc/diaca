import { describe, expect, it } from "vitest";
import { gerarIcs } from "@/features/calendario/ics";
import { domingoPascoa, feriadosNacionaisETocantins } from "@/lib/feriados";
import { paraISO } from "@/lib/datas";

describe("Feriados nacionais e do Tocantins", () => {
  it("calcula corretamente a Páscoa e feriados móveis de 2026", () => {
    expect(paraISO(domingoPascoa(2026))).toBe("2026-04-05");
    const lista = feriadosNacionaisETocantins(2026);
    expect(lista.find((f) => f.titulo === "Paixão de Cristo")?.data).toBe("2026-04-03");
    expect(lista.find((f) => f.titulo.startsWith("Corpus Christi"))?.data).toBe("2026-06-04");
  });

  it("inclui os feriados estaduais do Tocantins e a Consciência Negra", () => {
    const lista = feriadosNacionaisETocantins(2026);
    const datas = lista.map((f) => f.data);
    expect(datas).toContain("2026-03-18"); // Autonomia do TO
    expect(datas).toContain("2026-09-08"); // Padroeira do TO
    expect(datas).toContain("2026-10-05"); // Criação do TO
    expect(datas).toContain("2026-11-20"); // Consciência Negra
  });
});

describe("Exportação iCalendar (.ics)", () => {
  it("gera VCALENDAR válido com DTEND exclusivo para eventos de vários dias", () => {
    const ics = gerarIcs([
      {
        origem: "evento",
        origem_id: "00000000-0000-0000-0000-000000000001",
        titulo: "XXXIV SECOFEM",
        categoria: "encontro",
        data_inicio: "2026-08-24",
        data_fim: "2026-08-28",
        dia_inteiro: true,
        hora_inicio: null,
        hora_fim: null,
        situacao: "ativo",
        qtd_pessoas: 6,
        local: "Blumenau/SC",
      },
    ]);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("DTSTART;VALUE=DATE:20260824");
    expect(ics).toContain("DTEND;VALUE=DATE:20260829");
    expect(ics).toContain("SUMMARY:XXXIV SECOFEM (6 pessoas)");
    expect(ics).toContain("LOCATION:Blumenau/SC");
    expect(ics).toContain("END:VCALENDAR");
  });
});
