// Tabela de progressão do Cultivo (usada pelo módulo em jogo e pelo construir.mjs).
/** Fundamentos automáticos por nível de Cultivo e escolhas eletivas recebidas em cada nível. */
export const NIVEIS = [
  { n: 1, reino: 1, nome: "Despertar do Corpo", ki: 3, auto: [1, 5, 8], escolhas: 3 },
  { n: 2, reino: 1, nome: "Fortalecimento dos Músculos", ki: 5, auto: [11, 17], escolhas: 2 },
  { n: 3, reino: 1, nome: "Refinamento dos Ossos", ki: 7, auto: [21, 25], escolhas: 2 },
  { n: 4, reino: 1, nome: "Perfeição Corporal", ki: 10, auto: [31, 40], escolhas: 2 },
  { n: 5, reino: 2, nome: "Abertura dos Meridianos", ki: 14, auto: [41, 42], escolhas: 3 },
  { n: 6, reino: 2, nome: "Expansão da Consciência", ki: 18, auto: [43, 52], escolhas: 2 },
  { n: 7, reino: 2, nome: "Fundação Perfeita", ki: 22, auto: [61, 70], escolhas: 2 },
  { n: 8, reino: 3, nome: "Condensação do Núcleo", ki: 28, auto: [71, 77], escolhas: 3 },
  { n: 9, reino: 3, nome: "Refinamento do Núcleo", ki: 34, auto: [89], escolhas: 2 },
  { n: 10, reino: 3, nome: "Perfeição do Núcleo Dourado", ki: 40, auto: [94, 100], escolhas: 2 }
];

export const REINOS = { 1: "Refinamento Corporal", 2: "Fundação Espiritual", 3: "Núcleo Dourado" };
