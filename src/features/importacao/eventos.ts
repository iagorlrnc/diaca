// Extrai nome, período, cidade/UF e país do texto livre da coluna K (DESCRIÇÃO) da planilha.
import { isoValido } from "@/lib/datas";
import { chaveComparacao, normalizarEspacos, semAcento } from "@/lib/texto";

export type TipoEvento = "congresso" | "seminario" | "curso" | "capacitacao" | "encontro" | "oficina" | "forum" | "outro";
export type Modalidade = "presencial" | "online" | "hibrido";

export type EventoExtraido = {
  nome: string;
  chave: string;
  data_inicio: string | null;
  data_fim: string | null;
  cidade: string | null;
  uf: string | null;
  pais: string;
  sem_custo: boolean;
  tipo: TipoEvento;
  modalidade: Modalidade;
};

const MESES: Record<string, number> = {
  janeiro: 1,
  fevereiro: 2,
  marco: 3,
  abril: 4,
  maio: 5,
  junho: 6,
  julho: 7,
  agosto: 8,
  setembro: 9,
  outubro: 10,
  novembro: 11,
  dezembro: 12,
};
const MES_RE = Object.keys(MESES).join("|");

export const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

const ESTADOS: Record<string, string> = {
  acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE", "distrito federal": "DF",
  "espirito santo": "ES", goias: "GO", maranhao: "MA", "mato grosso": "MT", "mato grosso do sul": "MS",
  "minas gerais": "MG", para: "PA", paraiba: "PB", parana: "PR", pernambuco: "PE", piaui: "PI",
  "rio de janeiro": "RJ", "rio grande do norte": "RN", "rio grande do sul": "RS", rondonia: "RO", roraima: "RR",
  "santa catarina": "SC", "sao paulo": "SP", sergipe: "SE", tocantins: "TO",
};

const PAISES: Record<string, string> = {
  usa: "EUA", eua: "EUA", "estados unidos": "EUA", italia: "Itália", portugal: "Portugal", guatemala: "Guatemala",
  argentina: "Argentina", japao: "Japão", espanha: "Espanha", franca: "França", chile: "Chile", mexico: "México",
  uruguai: "Uruguai", paraguai: "Paraguai", colombia: "Colômbia", peru: "Peru", alemanha: "Alemanha",
  inglaterra: "Inglaterra", "reino unido": "Reino Unido", canada: "Canadá", china: "China", belgica: "Bélgica",
};

/** Correções de grafia de cidades frequentes na planilha. */
const CIDADES: Record<string, string> = {
  brasilia: "Brasília",
  goiania: "Goiânia",
  "sao luis": "São Luís",
  "sao paulo": "São Paulo",
  "joao pessoa": "João Pessoa",
  florianopolis: "Florianópolis",
  belem: "Belém",
  maceio: "Maceió",
};

function corrigirCidade(cidade: string): string {
  const limpa = normalizarEspacos(cidade).replace(/^(?:na cidade (?:de|do|da)|em|cidade de)\s+/i, "");
  return CIDADES[semAcento(limpa).toLowerCase()] ?? limpa;
}

type Periodo = { inicio: string; fim: string; indice: number };

function intervalo(dias: number[], mes: number, ano: number, indice: number): Periodo | null {
  const validos = dias.filter((d) => d >= 1 && d <= 31);
  if (validos.length === 0) return null;
  const inicio = isoValido(ano, mes, Math.min(...validos));
  const fim = isoValido(ano, mes, Math.max(...validos));
  if (!inicio || !fim) return null;
  return { inicio, fim, indice };
}

/** Encontra o período do evento num texto (já sem acento e em minúsculas). */
export function extrairPeriodo(textoOriginal: string, anoPadrao: number): Periodo | null {
  const t = semAcento(normalizarEspacos(textoOriginal)).toLowerCase().replace(/[“”"]/g, " ");

  // 1) "30 de julho a 02 de agosto de 2026"
  const cruzado = new RegExp(
    `(\\d{1,2})[ºo°]?\\s+de\\s+(${MES_RE})(?:\\s+de\\s+(\\d{4}))?\\s+(?:a|ate|à)\\s+(\\d{1,2})[ºo°]?\\s+de\\s+(${MES_RE})(?:\\s+de\\s+(\\d{4}))?`,
  ).exec(t);
  if (cruzado) {
    const anoFim = Number(cruzado[6] ?? cruzado[3] ?? anoPadrao);
    const anoIni = Number(cruzado[3] ?? anoFim);
    const inicio = isoValido(anoIni, MESES[cruzado[2]], Number(cruzado[1]));
    const fim = isoValido(anoFim, MESES[cruzado[5]], Number(cruzado[4]));
    if (inicio && fim) return { inicio, fim, indice: cruzado.index };
  }

  // 2) Datas numéricas: "24 a 27/08/2026", "30/03/2026 e 31/03/2026", "10/04/2026 até 30/06/2026", "16/03/2026"
  const numDupla = /(\d{1,2})\/(\d{1,2})\/(\d{4})\s*(?:a|e|ate|até|-)\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (numDupla) {
    const inicio = isoValido(Number(numDupla[3]), Number(numDupla[2]), Number(numDupla[1]));
    const fim = isoValido(Number(numDupla[6]), Number(numDupla[5]), Number(numDupla[4]));
    if (inicio && fim) return { inicio: inicio <= fim ? inicio : fim, fim: inicio <= fim ? fim : inicio, indice: numDupla.index };
  }
  const numLista = /((?:\d{1,2}\s*(?:,|e|a|ate)\s*)+)(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (numLista) {
    const dias = [...numLista[1].matchAll(/\d{1,2}/g)].map((m) => Number(m[0])).concat(Number(numLista[2]));
    const p = intervalo(dias, Number(numLista[3]), Number(numLista[4]), numLista.index);
    if (p) return p;
  }
  const numUnica = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(t);
  if (numUnica) {
    const d = isoValido(Number(numUnica[3]), Number(numUnica[2]), Number(numUnica[1]));
    if (d) return { inicio: d, fim: d, indice: numUnica.index };
  }

  // 3) Por extenso: "02 a 06 de fevereiro de 2026", "29, 30 e 31 de julho", "1º a 4 de setembro", "18 a 22 maio de 2026"
  const extenso = new RegExp(
    `(\\d{1,2})[ºo°]?((?:\\s*(?:,|e|a|ate|à)\\s*\\d{1,2}[ºo°]?)*)\\s*(?:de\\s+)?(${MES_RE})\\b(?:\\s*(?:de\\s+)?(\\d{4}))?`,
  ).exec(t);
  if (extenso) {
    const dias = [Number(extenso[1]), ...[...(extenso[2] ?? "").matchAll(/\d{1,2}/g)].map((m) => Number(m[0]))];
    return intervalo(dias, MESES[extenso[3]], Number(extenso[4] ?? anoPadrao), extenso.index);
  }
  return null;
}

const SEP = String.raw`\s*(?:\/|\s-\s|-|–)\s*`;
const PALAVRA_CIDADE = String.raw`[A-ZÀ-Ý][A-Za-zÀ-ÿ'.]+`;
const CIDADE = String.raw`${PALAVRA_CIDADE}(?:\s+(?:de|do|da|dos|das|${PALAVRA_CIDADE}))*`;

/** Extrai cidade, UF e país ("Belo Horizonte/MG", "Orlando/Flórida/USA", "Roma/Itália", "Florianópolis SC"). */
export function extrairLocal(textoOriginal: string): { cidade: string | null; uf: string | null; pais: string } {
  const t = normalizarEspacos(textoOriginal.replace(/\n/g, " ")).replace(/[“”"]/g, "");
  const candidatos: { cidade: string; uf: string | null; pais: string; indice: number; preferido: boolean }[] = [];

  const re = new RegExp(`(${CIDADE})${SEP}([A-Za-zÀ-ÿ]+(?:\\s+[A-Za-zÀ-ÿ]+){0,3}?)(?:${SEP}([A-Za-zÀ-ÿ]+))?(?=$|[\\s.,;)])`, "g");
  for (const m of t.matchAll(re)) {
    let cidade = m[1].trim();
    if (/^[A-Z]{2,}$/.test(cidade)) continue; // sigla ("MPC/BA"), não é cidade
    const seg2 = m[2].trim();
    const seg3 = m[3]?.trim();
    const k2 = semAcento(seg2).toLowerCase();
    const k3 = seg3 ? semAcento(seg3).toLowerCase() : null;
    const antes = semAcento(t.slice(Math.max(0, (m.index ?? 0) - 15), m.index)).toLowerCase();
    const preferido = /cidade (de|do|da)\s*$|\bem\s*$/.test(antes);
    cidade = cidade.replace(/^(?:Na cidade (?:de|do|da)|Em)\s+/, "");

    if (k3 && PAISES[k3]) {
      candidatos.push({ cidade, uf: null, pais: PAISES[k3], indice: m.index ?? 0, preferido });
    } else if (/^[A-Z]{2}$/.test(seg2) && (UFS as readonly string[]).includes(seg2)) {
      candidatos.push({ cidade, uf: seg2, pais: "Brasil", indice: m.index ?? 0, preferido });
    } else if (ESTADOS[k2]) {
      candidatos.push({ cidade, uf: ESTADOS[k2], pais: "Brasil", indice: m.index ?? 0, preferido });
    } else if (PAISES[k2]) {
      candidatos.push({ cidade, uf: null, pais: PAISES[k2], indice: m.index ?? 0, preferido });
    }
  }
  // "Florianópolis SC" (UF separada só por espaço, no fim de uma frase)
  const reEspaco = new RegExp(`(${CIDADE})\\s+([A-Z]{2})(?=\\s*$|\\s*[.,;])`, "g");
  for (const m of t.matchAll(reEspaco)) {
    if ((UFS as readonly string[]).includes(m[2]) && !/^[A-Z]{2,}$/.test(m[1])) {
      candidatos.push({ cidade: m[1], uf: m[2], pais: "Brasil", indice: m.index ?? 0, preferido: false });
    }
  }
  // "na cidade de João Pessoa" (sem UF)
  const semUf = /na cidade (?:de|do|da)\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ' ]+?)(?=\s*$|\s*[.,;])/.exec(t);

  if (candidatos.length > 0) {
    const escolhido =
      candidatos.filter((c) => c.preferido).sort((a, b) => b.indice - a.indice)[0] ??
      candidatos.sort((a, b) => b.indice - a.indice)[0];
    // Remove fragmentos de nome que antecedem a cidade ("Encontro ... - Palmas" → "Palmas")
    const cidade = corrigirCidade(escolhido.cidade.split(/\s+(?:em|na cidade de)\s+/i).pop() ?? escolhido.cidade);
    return { cidade, uf: escolhido.uf, pais: escolhido.pais };
  }
  if (semUf) return { cidade: corrigirCidade(semUf[1]), uf: null, pais: "Brasil" };
  return { cidade: null, uf: null, pais: "Brasil" };
}

const MARCADORES = new RegExp(
  [
    String.raw`,?\s*a\s+se\s+realizar`,
    String.raw`,?\s*a\s+ser\s+realizad[oa]`,
    String.raw`,?\s*a\s+realizar-se`,
    String.raw`,?\s*no\s+periodo`,
    String.raw`,?\s*nos?\s+dias?\b`,
    String.raw`,?\s*entre\s+os\s+dias`,
    String.raw`,?\s*dias\s+\d`,
    String.raw`,?\s*na\s+modalidade`,
    String.raw`,?\s*em\s+formato`,
    String.raw`,\s*\d{1,2}[ºo°]?\s*(?:,|e|a|de)\s`,
    String.raw`,\s*\d{1,2}\s+(?:de\s+)?(?:${MES_RE})`,
    String.raw`\.\s*\d{1,2}[ºo°]?\s*(?:,|e|a|de)\s`,
    String.raw`\s[-–]\s*\d{1,2}[ºo°]?\s*(?:,|e|a|de)\s`,
    String.raw`\s*\n\s*\d{1,2}\s`,
  ].join("|"),
);

/** Nome do evento: o texto antes do período ou da cidade, sem aspas, prefixo "Evento" e siglas finais repetidas. */
export function extrairNomeEvento(textoOriginal: string): string {
  const original = textoOriginal.normalize("NFC").replace(/[   \t]/g, " ");
  const t = semAcento(original).toLowerCase();
  const m = MARCADORES.exec(t);
  let nome = m && m.index > 3 ? original.slice(0, m.index) : original;
  nome = normalizarEspacos(nome.replace(/\n/g, " "))
    .replace(/[“”"]/g, "")
    .replace(/^evento\s+/i, "")
    .replace(/^curso\s+de\s+/i, "Curso de ");
  const limparFim = (s: string) => s.replace(/[\s,.;:\-–]+$/g, "").trim();
  nome = limparFim(nome);
  // Siglas no fim: " – X ENTC", "- CNCTC", "(ENCCO 2026)", " SECOFEM"
  for (let i = 0; i < 3; i++) {
    const antes = nome;
    nome = limparFim(nome.replace(/\s*[-–]\s*(?:[IVXLC]+\s+)?[A-Z][A-Z0-9]{1,}(?:\s+\d{4})?$/, ""));
    nome = limparFim(nome.replace(/\s*\((?:[IVXLC]+\s+)?[A-Z][A-Za-z0-9 \-]*\)$/, ""));
    if (nome.split(" ").length > 3) nome = limparFim(nome.replace(/\s+[A-Z]{3,}$/, ""));
    if (nome === antes) break;
  }
  return nome || normalizarEspacos(original).slice(0, 120);
}

export function chaveEvento(nome: string): string {
  return chaveComparacao(nome).replace(/^evento /, "");
}

export function inferirTipoEvento(nome: string): TipoEvento {
  const k = chaveComparacao(nome);
  if (/\bcongress|\bcongreso|\bconference\b|\bconferencia\b|\bexpojud\b/.test(k)) return "congresso";
  if (/\bseminario|\bsimposio|\bcoloquio|\bcolloquio/.test(k)) return "seminario";
  if (/\bforum\b/.test(k)) return "forum";
  if (/\boficina\b|\bworkshop\b/.test(k)) return "oficina";
  if (/\bencontro\b|\breuniao\b|\bmissao\b|\bsemana\b|\bimersao\b/.test(k)) return "encontro";
  if (/\bcapacitacao\b|\btreinamento\b|\bformacao\b/.test(k)) return "capacitacao";
  if (/\bcurso\b|\bmestrado\b|\bpos graduacao\b|\bmba\b/.test(k)) return "curso";
  return "outro";
}

export function inferirModalidade(texto: string): Modalidade {
  const k = chaveComparacao(texto);
  if (/\bhibrid/.test(k)) return "hibrido";
  if (/\bonline\b|\bon line\b|\boline\b|\bead\b|\bremot/.test(k)) return "online";
  return "presencial";
}

/** Extrai todos os dados de evento de uma descrição livre. */
export function extrairEvento(descricao: string, anoPadrao: number, periodoTexto?: string | null): EventoExtraido {
  const nome = extrairNomeEvento(descricao);
  const periodo = extrairPeriodo(periodoTexto ?? descricao, anoPadrao) ?? (periodoTexto ? extrairPeriodo(descricao, anoPadrao) : null);
  const local = extrairLocal(descricao);
  return {
    nome,
    chave: chaveEvento(nome),
    data_inicio: periodo?.inicio ?? null,
    data_fim: periodo?.fim ?? null,
    cidade: local.cidade,
    uf: local.uf,
    pais: local.pais,
    sem_custo: /sem\s+custo/i.test(semAcento(descricao)),
    tipo: inferirTipoEvento(nome),
    modalidade: inferirModalidade(descricao),
  };
}

/** Texto da descrição no padrão da planilha. */
export function gerarDescricaoPadrao(evento: {
  nome: string;
  data_inicio: string | null;
  data_fim: string | null;
  cidade: string | null;
  uf: string | null;
  pais?: string | null;
  periodoExtenso: string | null;
}): string {
  const partes = [evento.nome];
  if (evento.periodoExtenso) {
    partes.push(`a se realizar ${evento.periodoExtenso.startsWith("dia ") ? "no" : "nos"} ${evento.periodoExtenso}`);
  }
  if (evento.cidade) {
    const local = evento.uf ? `${evento.cidade}/${evento.uf}` : evento.pais && evento.pais !== "Brasil" ? `${evento.cidade}/${evento.pais}` : evento.cidade;
    partes.push(`na cidade de ${local}`);
  }
  return `${partes.join(", ")}.`;
}
