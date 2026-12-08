// Datas de negócio: tipo `date` sem fuso no banco ("2026-03-12"), exibidas como dd/MM/aaaa.
// "Hoje" é sempre calculado em America/Sao_Paulo.
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

export const FUSO = "America/Sao_Paulo";

export const MESES_CURTOS = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"] as const;
export const MESES_LONGOS = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
] as const;

/** Data ISO (aaaa-mm-dd) de hoje no fuso de São Paulo. */
export function hojeISO(agora: Date = new Date()): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSO,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(agora);
  return partes; // en-CA já formata como aaaa-mm-dd
}

/** Converte "2026-03-12" em Date local ao meio-dia (evita deslocar um dia por fuso). */
export function dataLocal(iso: string): Date {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(a, m - 1, d, 12, 0, 0);
}

/** Converte Date (local) em "aaaa-mm-dd". */
export function paraISO(data: Date): string {
  const a = data.getFullYear();
  const m = String(data.getMonth() + 1).padStart(2, "0");
  const d = String(data.getDate()).padStart(2, "0");
  return `${a}-${m}-${d}`;
}

export function isoValido(a: number, m: number, d: number): string | null {
  if (!a || !m || !d || m < 1 || m > 12 || d < 1) return null;
  const ultimo = new Date(a, m, 0).getDate();
  if (d > ultimo) return null;
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function formatarData(iso: string | null | undefined): string {
  if (!iso) return "—";
  return format(dataLocal(iso), "dd/MM/yyyy");
}

export function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  return format(parseISO(iso), "dd/MM/yyyy HH:mm", { locale: ptBR });
}

export function formatarRelativo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = iso.length <= 10 ? dataLocal(iso) : parseISO(iso);
  return formatDistanceToNow(d, { addSuffix: true, locale: ptBR });
}

/** "24 a 28/08/2026", "03/08/2026" ou "a definir". */
export function formatarPeriodo(inicio: string | null | undefined, fim?: string | null): string {
  if (!inicio) return "Data a definir";
  if (!fim || fim === inicio) return formatarData(inicio);
  const i = dataLocal(inicio);
  const f = dataLocal(fim);
  if (i.getFullYear() === f.getFullYear() && i.getMonth() === f.getMonth()) {
    return `${format(i, "dd")} a ${format(f, "dd/MM/yyyy")}`;
  }
  return `${format(i, "dd/MM")} a ${format(f, "dd/MM/yyyy")}`;
}

/** Texto do padrão da planilha: "dias 18 a 22 de maio de 2026" / "dia 3 de agosto de 2026". */
export function periodoPorExtenso(inicio: string | null | undefined, fim?: string | null): string | null {
  if (!inicio) return null;
  const i = dataLocal(inicio);
  const f = fim ? dataLocal(fim) : i;
  const dd = (d: Date) => String(d.getDate()).padStart(2, "0");
  const mes = (d: Date) => MESES_LONGOS[d.getMonth()];
  if (paraISO(i) === paraISO(f)) return `dia ${dd(i)} de ${mes(i)} de ${i.getFullYear()}`;
  if (i.getMonth() === f.getMonth() && i.getFullYear() === f.getFullYear()) {
    return `dias ${dd(i)} a ${dd(f)} de ${mes(f)} de ${f.getFullYear()}`;
  }
  return `dias ${dd(i)} de ${mes(i)} a ${dd(f)} de ${mes(f)} de ${f.getFullYear()}`;
}

export function nomeMes(mes: number, curto = false): string {
  return curto ? MESES_CURTOS[mes - 1] : MESES_LONGOS[mes - 1];
}

/** Primeiro e último dia de um mês ("aaaa-mm-dd"). */
export function limitesMes(ano: number, mes: number): { inicio: string; fim: string } {
  const ultimo = new Date(ano, mes, 0).getDate();
  const m = String(mes).padStart(2, "0");
  return { inicio: `${ano}-${m}-01`, fim: `${ano}-${m}-${String(ultimo).padStart(2, "0")}` };
}

/** Diferença em dias entre duas datas ISO (b - a). */
export function diasEntre(a: string, b: string): number {
  return Math.round((dataLocal(b).getTime() - dataLocal(a).getTime()) / 86_400_000);
}
