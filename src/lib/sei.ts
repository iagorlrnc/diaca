// Número de processo SEI no formato AA.NNNNNN-D (ex.: 26.000107-4).

export const REGEX_SEI = /^\d{2}\.\d{6}-\d$/;

export function seiValido(valor: string): boolean {
  return REGEX_SEI.test(valor);
}

/**
 * Normaliza o número digitado ou importado: remove espaços e quebras de linha e aplica a máscara
 * quando houver exatamente 9 dígitos (ex.: "26003952-7" → "26.003952-7").
 * Retorna null quando não for possível obter um SEI válido.
 */
export function normalizarSei(bruto: string | number | null | undefined): string | null {
  if (bruto === null || bruto === undefined) return null;
  const texto = String(bruto).replace(/\s+/g, "");
  if (REGEX_SEI.test(texto)) return texto;
  const digitos = texto.replace(/\D/g, "");
  if (digitos.length === 9) {
    return `${digitos.slice(0, 2)}.${digitos.slice(2, 8)}-${digitos.slice(8)}`;
  }
  return null;
}

/** Aplica a máscara 00.000000-0 progressivamente enquanto o usuário digita. */
export function mascararSei(entrada: string): string {
  const d = entrada.replace(/\D/g, "").slice(0, 9);
  if (d.length <= 2) return d;
  if (d.length <= 8) return `${d.slice(0, 2)}.${d.slice(2)}`;
  return `${d.slice(0, 2)}.${d.slice(2, 8)}-${d.slice(8)}`;
}
