// Separação de várias pessoas numa célula e extração de títulos (Conselheiro, Procurador de Contas).
import { capitalizarNome, chaveComparacao, normalizarEspacos } from "./texto";

export type TipoPessoa = "conselheiro" | "procurador_contas" | "servidor" | "estagiario" | "externo" | "outro";

const TITULOS: { regex: RegExp; tipo: TipoPessoa }[] = [
  { regex: /^procurador[a]?\s+(?:geral\s+)?de\s+contas\s+/i, tipo: "procurador_contas" },
  { regex: /^conselheir[oa]\s+(?:substitut[oa]\s+)?/i, tipo: "conselheiro" },
];

/** Separa o título do nome: "Conselheira Doris ..." → { nome: "Doris ...", tipo: "conselheiro" }. */
export function extrairTitulo(texto: string): { nome: string; tipo: TipoPessoa | null } {
  let nome = normalizarEspacos(texto);
  for (const { regex, tipo } of TITULOS) {
    if (regex.test(nome)) {
      nome = nome.replace(regex, "");
      return { nome: limparNome(nome), tipo };
    }
  }
  return { nome: limparNome(nome), tipo: null };
}

function limparNome(nome: string): string {
  return capitalizarNome(nome.replace(/^[\s,;.\-–]+|[\s,;.\-–]+$/g, ""));
}

const CONECTOR_FINAL = /\b(de|da|do|das|dos|e)$/i;

function palavras(texto: string): number {
  return texto.split(" ").filter(Boolean).length;
}

/** Tenta dividir uma parte em duas pessoas por " e " (ambos os lados com 2 ou mais palavras). */
function dividirPorE(parte: string): [string, string] | null {
  const re = /\s+e\s+/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(parte))) {
    const esquerda = parte.slice(0, m.index).trim();
    const direita = parte.slice(m.index + m[0].length).trim();
    if (palavras(esquerda) >= 2 && palavras(direita) >= 2 && /^[A-ZÀ-Ý]/.test(direita)) {
      return [esquerda, direita];
    }
  }
  return null;
}

export type ResultadoSeparacao = {
  nomes: { nome: string; tipo: TipoPessoa | null }[];
  /** true quando a quantidade de nomes difere da referência (coluna J). */
  divergente: boolean;
};

/**
 * Separa as pessoas de uma célula (coluna F). Divisores: quebra de linha, vírgula, ponto e vírgula,
 * dois ou mais espaços e " e ". O número esperado (coluna J) é o árbitro: " e " só divide quando
 * faltam nomes ("Flávio Brito Teixeira e Silva" continua inteiro) e fragmentos de uma palavra são
 * juntados quando sobram nomes.
 */
export function separarPessoas(celula: string | null | undefined, esperado?: number | null): ResultadoSeparacao {
  if (!celula) return { nomes: [], divergente: (esperado ?? 0) > 0 };
  const texto = String(celula)
    .normalize("NFC")
    .replace(/[   \t]/g, " ")
    .replace(/\r/g, "");

  let partes = texto
    .split(/\n|,|;| {2,}/)
    .map((p) =>
      p
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^[.\-–]+|[.\-–]+$/g, "")
        .replace(/^e\s+|\s+e$/i, "")
        .trim(),
    )
    .filter((p) => p.length > 0 && p.toLowerCase() !== "e");

  // Junta fragmentos (uma palavra só ou terminados em conector) quando sobram nomes
  const alvo = esperado && esperado > 0 ? esperado : null;
  const juntar = (i: number) => {
    const j = i === 0 || CONECTOR_FINAL.test(partes[i]) ? i + 1 : i - 1;
    if (j >= partes.length) return false;
    const [a, b] = i < j ? [i, j] : [j, i];
    partes = [...partes.slice(0, a), `${partes[a]} ${partes[b]}`, ...partes.slice(b + 1)];
    return true;
  };
  // Parte terminada em conector ("Roberta de") sempre pertence ao nome seguinte
  for (let i = partes.findIndex((p) => CONECTOR_FINAL.test(p)); i >= 0 && i < partes.length - 1; ) {
    juntar(i);
    i = partes.findIndex((p) => CONECTOR_FINAL.test(p));
    if (i === partes.length - 1) break;
  }
  while (alvo !== null && partes.length > alvo) {
    const i = partes.findIndex((p) => palavras(p) === 1);
    if (i < 0 || !juntar(i)) break;
  }

  // Divide por " e " quando faltam nomes (ou quando não há referência e a divisão é inequívoca)
  let mudou = true;
  while (mudou && (alvo === null || partes.length < alvo)) {
    mudou = false;
    for (let i = 0; i < partes.length; i++) {
      const div = dividirPorE(partes[i]);
      if (div && (alvo !== null || palavras(div[0]) >= 3)) {
        partes = [...partes.slice(0, i), div[0], div[1], ...partes.slice(i + 1)];
        mudou = true;
        break;
      }
    }
    if (alvo === null) break;
  }

  // Remove duplicados dentro da mesma célula
  const vistos = new Set<string>();
  const nomes = partes
    .map((p) => extrairTitulo(p))
    .filter((n) => n.nome.length >= 3)
    .filter((n) => {
      const k = chaveComparacao(n.nome);
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    });

  return { nomes, divergente: alvo !== null && nomes.length !== alvo };
}

export const ROTULO_TIPO_PESSOA: Record<TipoPessoa, string> = {
  conselheiro: "Conselheiro(a)",
  procurador_contas: "Procurador(a) de Contas",
  servidor: "Servidor(a)",
  estagiario: "Estagiário(a)",
  externo: "Externo",
  outro: "Outro",
};
