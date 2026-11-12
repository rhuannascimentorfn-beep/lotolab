/*
 * LotoLab — regras de cada loteria.
 *
 * Preços, quantidade de dezenas e faixas de prêmio conferidos nas páginas
 * oficiais (loterias.caixa.gov.br) em 12/11/2026. Se a CAIXA reajustar, é só
 * trocar o "preco" aqui: todo o resto (custo de aposta múltipla, chances) é
 * calculado a partir destes números.
 *
 * O Super Sete saiu na v4.0: a API pública da CAIXA para ele responde erro
 * desde setembro de 2026, e o app ficaria mostrando dado velho.
 */
(function (LL) {
  'use strict';

  const PRIMOS = new Set([2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37, 41, 43, 47, 53, 59, 61, 67,
    71, 73, 79, 83, 89, 97]);

  const MESES = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho',
    'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

  /* cor: a da CAIXA para cada loteria (a Lotomania um pouco mais fechada que o
     #F78100 oficial, para o cabeçalho levar letra branca como as outras). O app
     tira dela a paleta inteira (js/cores.js).
     faixas: quantidade de acertos que paga, na ordem da CAIXA (faixa 1, 2, 3...).
     fixos: prêmios de valor fixo por faixa (os outros dependem da arrecadação). */
  const LOTERIAS = {
    lotofacil: {
      id: 'lotofacil', nome: 'Lotofácil', slug: 'lotofacil', cor: '#930089',
      min: 1, max: 25, sorteadas: 15, aposta: [15, 20], preco: 3.5,
      faixas: [15, 14, 13, 12, 11],
      fixos: { 11: 7, 12: 14, 13: 35 },
      colunasVolante: 5,
      /* borda do volante 5x5: as 16 dezenas fora do miolo 3x3 */
      moldura: [1, 2, 3, 4, 5, 6, 10, 11, 15, 16, 20, 21, 22, 23, 24, 25],
      metricas: ['pares', 'soma', 'repetidas', 'moldura', 'primos', 'sequencia'],
      descricao: 'Marque de 15 a 20 dezenas entre 25. Sorteio de 15 dezenas; prêmio a partir de 11 acertos.'
    },
    megasena: {
      id: 'megasena', nome: 'Mega-Sena', slug: 'megasena', cor: '#209869',
      min: 1, max: 60, sorteadas: 6, aposta: [6, 20], preco: 6,
      faixas: [6, 5, 4],
      nomesFaixa: { 6: 'Sena', 5: 'Quina', 4: 'Quadra' },
      fixos: {},
      colunasVolante: 10,
      metricas: ['pares', 'soma', 'repetidas', 'primos', 'sequencia'],
      descricao: 'Marque de 6 a 20 dezenas entre 60. Sorteio de 6 dezenas; prêmio a partir de 4 acertos.'
    },
    quina: {
      id: 'quina', nome: 'Quina', slug: 'quina', cor: '#260085',
      min: 1, max: 80, sorteadas: 5, aposta: [5, 15], preco: 3,
      faixas: [5, 4, 3, 2],
      nomesFaixa: { 5: 'Quina', 4: 'Quadra', 3: 'Terno', 2: 'Duque' },
      fixos: {},
      colunasVolante: 10,
      metricas: ['pares', 'soma', 'repetidas', 'primos', 'sequencia'],
      descricao: 'Marque de 5 a 15 dezenas entre 80. Sorteio de 5 dezenas; prêmio a partir de 2 acertos.'
    },
    lotomania: {
      id: 'lotomania', nome: 'Lotomania', slug: 'lotomania', cor: '#E46F00',
      min: 0, max: 99, sorteadas: 20, aposta: [50, 50], preco: 3,
      faixas: [20, 19, 18, 17, 16, 15, 0],
      fixos: {},
      colunasVolante: 10,
      /* volante oficial: 01 a 99 e o 00 por último */
      ordemVolante: Array.from({ length: 99 }, (_, i) => i + 1).concat([0]),
      metricas: ['pares', 'soma', 'repetidas', 'primos', 'sequencia'],
      descricao: 'Marque 50 dezenas entre 100 (00 a 99). Sorteio de 20 dezenas; prêmio com 15 a 20 acertos ou nenhum.'
    },
    diadesorte: {
      id: 'diadesorte', nome: 'Dia de Sorte', slug: 'diadesorte', cor: '#CB852B',
      min: 1, max: 31, sorteadas: 7, aposta: [7, 15], preco: 2.5,
      faixas: [7, 6, 5, 4],
      fixos: { 4: 5, 5: 25 },
      premioMes: 2.5,
      temMes: true,
      colunasVolante: 7,
      metricas: ['pares', 'soma', 'repetidas', 'primos', 'sequencia'],
      descricao: 'Marque de 7 a 15 dezenas entre 31 e um Mês de Sorte. Sorteio de 7 dezenas e 1 mês; prêmio a partir de 4 acertos.'
    }
  };

  const ORDEM = ['lotofacil', 'megasena', 'quina', 'lotomania', 'diadesorte'];

  for (const id of ORDEM) {
    const j = LOTERIAS[id];
    j.universo = [];
    for (let n = j.min; n <= j.max; n++) j.universo.push(n);
    j.total = j.universo.length;
    if (!j.ordemVolante) j.ordemVolante = j.universo.slice();
    j.pares = j.universo.filter((n) => n % 2 === 0);
    j.primos = j.universo.filter((n) => PRIMOS.has(n));
    j.molduraSet = j.moldura ? new Set(j.moldura) : null;
    j.primosSet = new Set(j.primos);
    j.digitos = j.max >= 10 ? 2 : 1;
  }

  function nomeFaixa(j, acertos) {
    if (j.nomesFaixa && j.nomesFaixa[acertos]) return j.nomesFaixa[acertos];
    return acertos + (acertos === 1 ? ' acerto' : ' acertos');
  }

  function fmtDezena(j, n) {
    return String(n).padStart(2, '0');
  }

  LL.LOTERIAS = LOTERIAS;
  LL.ORDEM = ORDEM;
  LL.MESES = MESES;
  LL.nomeFaixa = nomeFaixa;
  LL.fmtDezena = fmtDezena;
})(typeof window !== 'undefined' ? (window.LL = window.LL || {}) : (globalThis.LL = globalThis.LL || {}));
