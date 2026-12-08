// Números de referência da Consolidação 2026 (seção 3 do prompt). A importação só está correta
// se o sistema reproduzir esta tabela.
export const REFERENCIA_2026: Record<
  string,
  { informacao_academica: number; cancelamento: number; atendimento_externo: number; atendimento_interno: number }
> = {
  JAN: { informacao_academica: 3, cancelamento: 0, atendimento_externo: 17, atendimento_interno: 4 },
  FEV: { informacao_academica: 12, cancelamento: 0, atendimento_externo: 3, atendimento_interno: 2 },
  MAR: { informacao_academica: 19, cancelamento: 5, atendimento_externo: 4, atendimento_interno: 2 },
  ABR: { informacao_academica: 13, cancelamento: 3, atendimento_externo: 76, atendimento_interno: 11 },
  MAI: { informacao_academica: 24, cancelamento: 1, atendimento_externo: 11, atendimento_interno: 6 },
  JUN: { informacao_academica: 18, cancelamento: 1, atendimento_externo: 18, atendimento_interno: 9 },
  JUL: { informacao_academica: 43, cancelamento: 1, atendimento_externo: 6, atendimento_interno: 17 },
  AGO: { informacao_academica: 28, cancelamento: 0, atendimento_externo: 22, atendimento_interno: 27 },
  SET: { informacao_academica: 51, cancelamento: 2, atendimento_externo: 21, atendimento_interno: 23 },
  OUT: { informacao_academica: 43, cancelamento: 5, atendimento_externo: 19, atendimento_interno: 9 },
  NOV: { informacao_academica: 9, cancelamento: 5, atendimento_externo: 54, atendimento_interno: 5 },
  DEZ: { informacao_academica: 2, cancelamento: 2, atendimento_externo: 2, atendimento_interno: 0 },
};

export const TOTAIS_REFERENCIA_2026 = {
  informacao_academica: 265,
  cancelamento: 25,
  subtotal_secretaria: 290,
  atendimento_externo: 253,
  atendimento_interno: 115,
};
