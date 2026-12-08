// Feriados nacionais (Lei 662/1949, 6.802/1980, 10.607/2002, 14.759/2023)
// e estaduais do Tocantins (Constituição Estadual e Leis Estaduais 98/1989, 627/1993, 960/1998).
import { addDays } from "date-fns";
import { paraISO } from "./datas";

export type FeriadoDefinicao = {
  data: string; // aaaa-mm-dd
  titulo: string;
  ambito: "Nacional" | "Tocantins";
  descricao: string;
};

/** Calcula o domingo de Páscoa (algoritmo gregoriano de Meeus/Jones/Butcher). */
export function domingoPascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia, 12, 0, 0);
}

/** Lista completa de feriados nacionais e estaduais do Tocantins para um ano. */
export function feriadosNacionaisETocantins(ano: number): FeriadoDefinicao[] {
  const pascoa = domingoPascoa(ano);
  const sextaSanta = paraISO(addDays(pascoa, -2));
  const corpusChristi = paraISO(addDays(pascoa, 60));
  const tercaCarnaval = paraISO(addDays(pascoa, -47));
  const segundaCarnaval = paraISO(addDays(pascoa, -48));

  const fixo = (mmdd: string) => `${ano}-${mmdd}`;
  const lista: FeriadoDefinicao[] = [
    { data: fixo("01-01"), titulo: "Confraternização Universal", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 662/1949)." },
    { data: segundaCarnaval, titulo: "Carnaval (ponto facultativo)", ambito: "Nacional", descricao: "Ponto facultativo nacional." },
    { data: tercaCarnaval, titulo: "Carnaval (ponto facultativo)", ambito: "Nacional", descricao: "Ponto facultativo nacional." },
    { data: fixo("03-18"), titulo: "Autonomia do Estado do Tocantins", ambito: "Tocantins", descricao: "Feriado estadual do Tocantins (Lei Estadual nº 960/1998)." },
    { data: sextaSanta, titulo: "Paixão de Cristo", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 9.093/1995)." },
    { data: fixo("04-21"), titulo: "Tiradentes", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 662/1949)." },
    { data: fixo("05-01"), titulo: "Dia Mundial do Trabalho", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 662/1949)." },
    { data: corpusChristi, titulo: "Corpus Christi (ponto facultativo)", ambito: "Nacional", descricao: "Ponto facultativo nacional." },
    { data: fixo("09-07"), titulo: "Independência do Brasil", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 662/1949)." },
    { data: fixo("09-08"), titulo: "Nossa Senhora da Natividade (Padroeira do Tocantins)", ambito: "Tocantins", descricao: "Feriado estadual do Tocantins (Lei Estadual nº 627/1993)." },
    { data: fixo("10-05"), titulo: "Criação do Estado do Tocantins", ambito: "Tocantins", descricao: "Feriado estadual do Tocantins (Lei Estadual nº 98/1989)." },
    { data: fixo("10-12"), titulo: "Nossa Senhora Aparecida", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 6.802/1980)." },
    { data: fixo("11-02"), titulo: "Finados", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 10.607/2002)." },
    { data: fixo("11-15"), titulo: "Proclamação da República", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 662/1949)." },
    { data: fixo("11-20"), titulo: "Dia Nacional de Zumbi e da Consciência Negra", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 14.759/2023)." },
    { data: fixo("12-25"), titulo: "Natal", ambito: "Nacional", descricao: "Feriado nacional (Lei nº 662/1949)." },
  ];
  return lista.sort((a, b) => a.data.localeCompare(b.data));
}
