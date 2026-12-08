// Utilitários de texto puros (sem dependências), usados no cliente, no servidor e na importação.

/** Troca espaços especiais (\xa0, tabs) por espaço comum, junta espaços repetidos e apara. */
export function normalizarEspacos(texto: string): string {
  return texto
    .normalize("NFC")
    .replace(/[   \t]/g, " ")
    .replace(/[ ]{2,}/g, " ")
    .trim();
}

/** Remove acentos preservando o comprimento de textos já em NFC (letras latinas). */
export function semAcento(texto: string): string {
  return texto.normalize("NFC").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Chave de busca: minúsculas, sem acento e com espaços normalizados (equivale a nome_busca no banco). */
export function chaveBusca(texto: string): string {
  return semAcento(normalizarEspacos(texto)).toLowerCase();
}

/** Chave para comparar nomes e títulos: só letras e números, sem acento. */
export function chaveComparacao(texto: string): string {
  return chaveBusca(texto)
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CONECTIVOS = new Set(["de", "da", "do", "das", "dos", "e", "d'", "di", "du", "del", "van", "von"]);

/** Ajusta capitalização de nomes próprios ("severiano josé" → "Severiano José"), mantendo siglas. */
export function capitalizarNome(nome: string): string {
  return normalizarEspacos(nome)
    .split(" ")
    .map((palavra, i) => {
      const lower = palavra.toLocaleLowerCase("pt-BR");
      if (i > 0 && CONECTIVOS.has(lower)) return lower;
      if (palavra.length <= 5 && palavra === palavra.toLocaleUpperCase("pt-BR") && /[A-Z]/.test(semAcento(palavra))) {
        return palavra; // sigla (ENAP, TCE)
      }
      return lower.charAt(0).toLocaleUpperCase("pt-BR") + lower.slice(1);
    })
    .join(" ");
}

function trigramas(texto: string): Set<string> {
  const set = new Set<string>();
  for (const palavra of chaveComparacao(texto).split(" ")) {
    if (!palavra) continue;
    const p = `  ${palavra} `;
    for (let i = 0; i < p.length - 2; i++) set.add(p.slice(i, i + 3));
  }
  return set;
}

/** Similaridade por trigramas, no mesmo espírito da função similarity() do pg_trgm (0 a 1). */
export function similaridade(a: string, b: string): number {
  const ta = trigramas(a);
  const tb = trigramas(b);
  if (ta.size === 0 && tb.size === 0) return 1;
  let comum = 0;
  for (const t of ta) if (tb.has(t)) comum++;
  return comum / (ta.size + tb.size - comum);
}

/** Termo de busca para ILIKE sem acento: escapa curingas e remove acentos. */
export function termoBusca(texto: string): string {
  return chaveBusca(texto).replace(/[%_\\]/g, (m) => `\\${m}`);
}

export function pluralizar(n: number, singular: string, plural: string): string {
  return `${n.toLocaleString("pt-BR")} ${n === 1 ? singular : plural}`;
}
