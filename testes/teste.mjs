/**
 * Testes do motor do LotoLab, sem navegador:  node testes/teste.mjs
 *
 * Carrega os mesmos arquivos js/ do app num contexto do Node (com um
 * localStorage falso) e confere contra números oficiais da CAIXA: preço de
 * cada aposta múltipla, chance de cada faixa, conferência de prêmio, além do
 * gerador, da sincronização (com uma CAIXA falsa) e da migração do app antigo.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const WWW = join(RAIZ, 'app/src/main/assets/www');

/* ---------- ambiente falso ---------- */
const memoria = new Map();
globalThis.localStorage = {
  getItem: (k) => (memoria.has(k) ? memoria.get(k) : null),
  setItem: (k, v) => memoria.set(k, String(v)),
  removeItem: (k) => memoria.delete(k)
};
let caixaFalsa = null;           // (url) => objeto da API, ou lança erro
globalThis.fetch = async (url) => {
  if (!caixaFalsa) throw new Error('sem rede no teste');
  const corpo = caixaFalsa(String(url));
  return { ok: true, status: 200, json: async () => corpo };
};

for (const f of ['dados/sementes.js', 'js/loterias.js', 'js/matematica.js', 'js/formato.js', 'js/dados.js', 'js/analise.js',
  'js/conferencia.js', 'js/gerador.js', 'js/avaliacao.js', 'js/jogos.js', 'js/sugestao.js', 'js/cores.js']) {
  vm.runInThisContext(readFileSync(join(WWW, f), 'utf8').replace(/^window\./m, 'globalThis.'), { filename: f });
}
const LL = globalThis.LL;
const { mat, conferencia: C, analise: A, gerador: G, dados: D, jogos: J } = LL;

let falhas = 0, ok = 0;
function confere(cond, msg) {
  if (cond) ok++; else { falhas++; console.log('  FALHOU: ' + msg); }
}
function perto(a, b, tol, msg) { confere(Math.abs(a - b) <= tol, `${msg} (deu ${a}, esperado ${b})`); }
function secao(t) { console.log('\n# ' + t); }

/* ---------- 1. preços oficiais (loterias.caixa.gov.br, 12/11/2026) ---------- */
secao('preços de aposta múltipla');
const PRECOS = {
  lotofacil: { 15: 3.5, 16: 56, 17: 476, 18: 2856, 19: 13566, 20: 54264 },
  megasena: { 6: 6, 7: 42, 8: 168, 9: 504, 10: 1260, 11: 2772, 12: 5544, 13: 10296, 14: 18018, 15: 30030,
    16: 48048, 17: 74256, 18: 111384, 19: 162792, 20: 232560 },
  quina: { 5: 3, 6: 18, 7: 63, 8: 168, 9: 378, 10: 756, 11: 1386, 12: 2376, 13: 3861, 14: 6006, 15: 9009 },
  lotomania: { 50: 3 },
  diadesorte: { 7: 2.5, 8: 20, 9: 90, 10: 300, 11: 825, 12: 1980, 13: 4290, 14: 8580, 15: 16087.5 }
};
for (const [id, tabela] of Object.entries(PRECOS)) {
  for (const [n, preco] of Object.entries(tabela)) perto(C.custo(LL.LOTERIAS[id], Number(n)), preco, 1e-6, `${id} ${n} dezenas`);
}

/* ---------- 2. chances oficiais ("1 em ...") ---------- */
secao('chances por faixa');
const umEm = (p) => Math.round(1 / p);
const lf = LL.LOTERIAS.lotofacil, ms = LL.LOTERIAS.megasena, qn = LL.LOTERIAS.quina,
  lm = LL.LOTERIAS.lotomania, ds = LL.LOTERIAS.diadesorte;
confere(umEm(C.chanceAcertos(lf, 15, 15)) === 3268760, 'Lotofácil 15 acertos = 1 em 3.268.760');
confere(umEm(C.chanceAcertos(lf, 15, 11)) === 11, 'Lotofácil 11 acertos ~ 1 em 11');
confere(umEm(C.chanceAcertos(lf, 16, 15)) === 204298, 'Lotofácil 16 dezenas, 15 acertos ~ 1 em 204.298');
confere(umEm(C.chanceAcertos(ms, 6, 6)) === 50063860, 'Mega 6 acertos = 1 em 50.063.860');
confere(umEm(C.chanceAcertos(ms, 6, 4)) === 2332, 'Mega quadra ~ 1 em 2.332');
confere(umEm(C.chanceAcertos(ms, 20, 6)) === 1292, 'Mega 20 dezenas ~ 1 em 1.292');
confere(umEm(C.chanceAcertos(ms, 15, 6)) === 10003, 'Mega 15 dezenas ~ 1 em 10.003');
confere(umEm(C.chanceAcertos(qn, 5, 5)) === 24040016, 'Quina 5 acertos = 1 em 24.040.016');
// a CAIXA trunca este (11.372.635,9) e arredonda o da Lotofácil 16 (204.297,5): aceitamos ±1
confere(Math.abs(umEm(C.chanceAcertos(lm, 50, 20)) - 11372635) <= 1, 'Lotomania 20 acertos = 1 em 11.372.635');
confere(Math.abs(umEm(C.chanceAcertos(lm, 50, 0)) - 11372635) <= 1, 'Lotomania 0 acertos = 1 em 11.372.635');
confere(umEm(C.chanceAcertos(ds, 7, 7)) === 2629575, 'Dia de Sorte 7 acertos = 1 em 2.629.575');
for (const id of LL.ORDEM) {
  const j = LL.LOTERIAS[id];
  let s = 0;
  for (let h = 0; h <= j.sorteadas; h++) s += C.chanceAcertos(j, j.aposta[0], h);
  perto(s, 1, 1e-9, `${id}: chances somam 1`);
}

/* ---------- 3. prêmios de aposta múltipla ---------- */
secao('prêmios de aposta múltipla');
const p16 = C.premiosPorAcertos(lf, 16, 15);
confere(p16.length === 2 && p16[0].k === 15 && p16[0].qtd === 1 && p16[1].k === 14 && p16[1].qtd === 15,
  'Lotofácil 16 dezenas com 15 acertos = 1 prêmio de 15 + 15 de 14');
const p7m = C.premiosPorAcertos(ms, 7, 6);
confere(p7m.find((p) => p.k === 6).qtd === 1 && p7m.find((p) => p.k === 5).qtd === 6, 'Mega 7 dezenas com sena = 1 sena + 6 quinas');
confere(C.premiosPorAcertos(lm, 50, 0)[0].k === 0, 'Lotomania 0 acertos paga');
confere(C.premiosPorAcertos(lm, 50, 14).length === 0, 'Lotomania 14 acertos não paga');

/* ---------- 4. histórico embutido ---------- */
secao('histórico embutido');
for (const id of LL.ORDEM) {
  const h = D.historico(id);
  const j = LL.LOTERIAS[id];
  confere(h.length > 1000 && h[0].n === 1, `${id}: começa no 1 e tem ${h.length} concursos`);
  confere(h.every((c, i) => c.n === i + 1), `${id}: sem buraco`);
  confere(h.every((c) => c.d.length === j.sorteadas && /^\d{4}-\d{2}-\d{2}$/.test(c.data)), `${id}: dezenas e datas válidas`);
  const det = D.ultimoDetalhe(id);
  confere(det && det.n === h[h.length - 1].n && det.rateio.length === j.faixas.length + (j.temMes ? 1 : 0),
    `${id}: detalhe do último concurso com rateio`);
}
const lf3827 = D.historico('lotofacil').find((c) => c.n === 3827);
confere(lf3827 && lf3827.d.join(',') === '1,2,4,5,6,10,11,13,15,16,18,20,21,22,23' && lf3827.data === '2026-11-11',
  'Lotofácil 3827 confere com a CAIXA');
confere(D.historico('diadesorte').find((c) => c.n === 1345).mes === 1, 'Dia de Sorte 1345: mês Janeiro');

/* ---------- 5. estatística ---------- */
secao('estatística');
const hlf = D.historico('lotofacil');
const fr = A.frequencias(lf, hlf, 0);
confere(fr.linhas.reduce((s, l) => s + l.vezes, 0) === hlf.length * 15, 'frequências somam T x 15');
confere(fr.teste.gl === 24 && fr.teste.p > 0 && fr.teste.p <= 1, `teste de uniformidade (p = ${fr.teste.p.toFixed(3)})`);
perto(mat.quiQuadradoP(36.415, 24), 0.05, 0.002, 'qui-quadrado 36,415 com 24 g.l. = 0,05');
perto(mat.quiQuadradoP(3.841, 1), 0.05, 0.001, 'qui-quadrado 3,841 com 1 g.l. = 0,05');
// simulação: sorteio uniforme deve dar p ~ uniforme; rejeição a 5% perto de 5%
{
  const rnd = mat.semente(7);
  let rejeita = 0;
  for (let s = 0; s < 400; s++) {
    const cont = new Array(25).fill(0);
    for (let t = 0; t < 500; t++) for (const x of mat.amostra(lf.universo, 15, rnd)) cont[x - 1]++;
    if (mat.testeUniformidade(cont, 500, 15).p < 0.05) rejeita++;
  }
  confere(rejeita >= 6 && rejeita <= 36, `teste calibrado: ${rejeita}/400 rejeições a 5% (esperado ~20)`);
}
const at = A.atrasos(lf, hlf);
confere(at.linhas.filter((l) => l.atual === 0).length === 15, 'Lotofácil: 15 dezenas com atraso 0');
confere(at.linhas.every((l) => l.maior >= l.atual), 'maior atraso >= atual');
const somaTeo = A.teorica(lf, 'soma', 15);
perto(somaTeo.media, 195, 1e-6, 'soma média teórica da Lotofácil = 195');
perto(somaTeo.p.reduce((s, v) => s + v, 0), 1, 1e-9, 'distribuição da soma soma 1');
perto(A.teorica(lf, 'repetidas', 15).media, 9, 1e-9, 'repetidas: média teórica 9');
const seq = A.teorica(lf, 'sequencia', 15);
perto(seq.p.reduce((s, v) => s + v, 0), 1, 1e-9, 'maior sequência: distribuição soma 1');
{
  // maior sequência por simulação x conta exata
  const rnd = mat.semente(3);
  const cont = new Array(16).fill(0);
  for (let i = 0; i < 40000; i++) cont[A.metrica(lf, 'sequencia', mat.amostra(lf.universo, 15, rnd))]++;
  perto(cont[4] / 40000, seq.p[4], 0.01, 'maior sequência = 4: simulação bate com a conta');
}
const lmSoma = A.teorica(lm, 'soma', 50);
perto(lmSoma.media, 2475, 0.5, 'Lotomania 50 dezenas: soma média 2475');
for (const id of LL.ORDEM) {
  const j = LL.LOTERIAS[id];
  for (const m of j.metricas) {
    const e = A.estrutura(j, D.historico(id), 0, m);
    perto(e.classes.lista.reduce((s, c) => s + c.esperado, 0), 1, 1e-6, `${id}/${m}: classes cobrem 100% do teórico`);
    confere(e.classes.lista.reduce((s, c) => s + c.vezes, 0) === e.n, `${id}/${m}: classes cobrem todos os sorteios`);
  }
}
const mesesDS = A.meses(D.historico('diadesorte'), 0);
confere(mesesDS.T > 1300 && mesesDS.linhas.length === 12, 'Dia de Sorte: meses contados');

/* ---------- 6. conferência ---------- */
secao('conferência');
// rateio oficial do concurso 3827 (fixo: o "último" muda a cada concurso novo da base)
const det = { n: 3827, rateio: [{ faixa: 1, ganhadores: 0, premio: 0 }, { faixa: 2, ganhadores: 375, premio: 1159.99 },
  { faixa: 3, ganhadores: 11279, premio: 35 }, { faixa: 4, ganhadores: 117995, premio: 14 }, { faixa: 5, ganhadores: 497734, premio: 7 }] };
const cf = C.conferirConcurso(lf, [1, 2, 4, 5, 6, 10, 11, 13, 15, 16, 3, 7, 8, 9, 12].sort((a, b) => a - b), 0, lf3827, det);
confere(cf.h === 10 && !cf.premiado, '10 acertos não premia');
const cf11 = C.conferirConcurso(lf, [1, 2, 4, 5, 6, 10, 11, 13, 15, 16, 18, 3, 7, 8, 9].sort((a, b) => a - b), 0, lf3827, det);
confere(cf11.h === 11 && cf11.premiado && cf11.total === 7, `11 acertos = R$ 7,00 (deu ${cf11.total})`);
const cf14 = C.conferirConcurso(lf, [1, 2, 4, 5, 6, 10, 11, 13, 15, 16, 18, 20, 21, 22, 3].sort((a, b) => a - b), 0, lf3827, det);
perto(cf14.total, 1159.99, 1e-6, '14 acertos = rateio do concurso 3827');
const ret = C.retrospecto(lf, lf3827.d, 0, hlf);
confere(ret.melhor === 15 && ret.T === hlf.length, 'retrospecto: o próprio resultado tem 15 acertos');
const dsUlt = D.historico('diadesorte').find((c) => c.n === 1345);
const cfMes = C.conferirConcurso(ds, [1, 2, 3, 4, 5, 7, 8], 1, dsUlt, D.ultimoDetalhe('diadesorte'));
confere(cfMes.mesAcertou && cfMes.premioMes.total === 2.5, 'Dia de Sorte: mês certo paga R$ 2,50');
const est = C.estrutura(lf, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], lf3827);
confere(est.find((e) => e.nome === 'soma').tipico === false, 'soma 120 está fora do típico');

/* ---------- 7. gerador ---------- */
secao('gerador');
for (const id of LL.ORDEM) {
  const j = LL.LOTERIAS[id];
  const h = D.historico(id);
  for (const n of [j.aposta[0], j.aposta[1]]) {
    const filtros = G.filtrosPadrao(j, n);
    const r = G.gerar(j, { n, quantidade: 5, fixas: [], excluidas: [], filtros, ultimo: h[h.length - 1] }, mat.semente(n));
    confere(r.jogos.length === 5, `${id} ${n} dezenas: 5 apostas (${r.aviso || 'ok'})`);
    confere(r.jogos.every((g) => g.dezenas.length === n && new Set(g.dezenas).size === n), `${id} ${n}: tamanho certo`);
    confere(r.jogos.every((g) => G.passa(j, filtros, g.dezenas, new Set(h[h.length - 1].d))), `${id} ${n}: respeita filtros`);
    confere(!j.temMes || r.jogos.every((g) => g.mes >= 1 && g.mes <= 12), `${id} ${n}: mês preenchido`);
  }
  const filtros = G.filtrosPadrao(j, j.sorteadas === j.aposta[0] ? j.aposta[0] : j.aposta[0]);
  const cob = G.cobertura(j, j.aposta[0], filtros, h[h.length - 1], 6000);
  confere(cob > 0.3 && cob < 0.95, `${id}: filtros padrão mantêm ${(cob * 100).toFixed(0)}% das combinações`);
}
{
  const filtros = G.filtrosPadrao(lf, 15);
  const r = G.gerar(lf, { n: 15, quantidade: 3, fixas: [1, 2, 3], excluidas: [25, 24], filtros, ultimo: lf3827 }, mat.semente(9));
  confere(r.jogos.every((g) => [1, 2, 3].every((x) => g.dezenas.includes(x)) && !g.dezenas.includes(25) && !g.dezenas.includes(24)),
    'fixas entram e excluídas ficam de fora');
  const cobH = G.coberturaHistorica(lf, filtros, hlf, 0);
  const cobT = G.cobertura(lf, 15, filtros, lf3827, 20000);
  confere(Math.abs(cobH - cobT) < 0.08, `filtros: ${(cobH * 100).toFixed(1)}% dos sorteios x ${(cobT * 100).toFixed(1)}% das combinações`);
  const impossivel = G.gerar(lf, { n: 15, quantidade: 2, fixas: [], excluidas: [], filtros: { soma: { ativo: true, min: 10, max: 20 } }, ultimo: lf3827 }, mat.semente(1));
  confere(impossivel.jogos.length === 0 && impossivel.aviso, 'filtro impossível avisa em vez de travar');
}

/* ---------- 8. meus jogos e migração do app antigo ---------- */
secao('meus jogos');
memoria.set('lotolab:file:data/saved-games.json', JSON.stringify([
  { modalidade: 'lotofacil', dezenas: '2-5-6-7-8-9-12-15-18-19-20-21-22-24-25', mes: null, concurso_base: 3689, criado_em: '2026-06-26T19:42:08.104Z' },
  { modalidade: 'supersete', dezenas: '1-2-3-4-5-6-7', concurso_base: 800 },
  { modalidade: 'diadesorte', dezenas: '1-6-7-8-9-10-20-24-27-31', mes: 1, concurso_base: 1269 }
]));
confere(J.migrarAntigos() === 2, 'migra 2 jogos do app antigo (Super Sete fica de fora)');
confere(J.migrarAntigos() === 0, 'migração roda uma vez só');
confere(J.listar().find((g) => g.jogo === 'lotofacil').desde === 3690, 'jogo migrado guarda o concurso base + 1');
{
  // o app antigo gravou base 3689 com o servidor parado; o jogo (= resultado do 3690) foi salvo em 26/06
  const migrado = J.listar().find((g) => g.jogo === 'lotofacil');
  const primeiroDepois = D.historico('lotofacil').find((c) => c.data >= '2026-06-26').n;
  confere(J.inicio(migrado) === primeiroDepois, `aposta salva em 26/06 vale a partir do 1º sorteio depois (${J.inicio(migrado)}), não do 3690`);
  const ret = C.retrospecto(lf, migrado.dezenas, 0, D.historico('lotofacil').slice(J.inicio(migrado) - 1));
  confere(ret.melhor < 15, `sem o falso prêmio de 15 acertos (melhor: ${ret.melhor})`);
  const dia = lf3827.data;
  confere(J.inicio({ jogo: 'lotofacil', desde: 1, criadoEm: dia + 'T22:00:00Z' }) === 3827, 'salva às 19h do dia do sorteio: vale para o sorteio das 20h');
  confere(J.inicio({ jogo: 'lotofacil', desde: 1, criadoEm: dia + 'T23:30:00Z' }) === 3828, 'salva depois do sorteio: vale só para o próximo');
}
const s1 = J.salvar('megasena', [5, 10, 14, 18, 24, 39], 0, 'teste');
confere(s1.ok && s1.jogo.desde === D.ultimoNumero('megasena') + 1, 'salva aposta da Mega');
confere(!J.salvar('megasena', [39, 24, 18, 14, 10, 5], 0).ok, 'não salva a mesma aposta duas vezes');
confere(!J.salvar('diadesorte', [1, 2, 3, 4, 5, 6, 7], 0).ok, 'Dia de Sorte sem mês é recusado');
const backup = J.exportar();
const tirado = J.remover(s1.jogo.id);
confere(tirado && !J.listar().some((g) => g.id === s1.jogo.id), 'remove');
J.restaurar(tirado);
confere(J.listar().some((g) => g.id === s1.jogo.id), 'desfaz a remoção');
memoria.delete('lotolab.v4.jogos');
const imp = J.importar(backup);
confere(imp.importados === 3 && J.listar().length === 3, 'importa o backup');
confere(J.importar('lixo').erro, 'texto inválido no importar avisa');

/* ---------- 9. sincronização com uma CAIXA falsa ---------- */
secao('sincronização');
{
  const ult = D.ultimoNumero('quina');
  const respostas = {};
  const fazer = (n, dias) => ({
    numero: n, dataApuracao: '1' + dias + '/12/2026', listaDezenas: ['03', '17', '29', '44', '80'],
    dezenasSorteadasOrdemSorteio: ['80', '03', '17', '29', '44'], acumulado: false,
    listaRateioPremio: [{ faixa: 1, descricaoFaixa: '5 acertos', numeroDeGanhadores: 1, valorPremio: 1e6 }],
    dataProximoConcurso: '20/12/2026', valorEstimadoProximoConcurso: 2e6, nomeTimeCoracaoMesSorte: '\u0000'
  });
  for (let i = 1; i <= 3; i++) respostas[ult + i] = fazer(ult + i, i);
  caixaFalsa = (url) => {
    const m = /quina(?:\/(\d+))?$/.exec(url);
    if (!m) throw new Error('url inesperada ' + url);
    return m[1] ? respostas[Number(m[1])] : respostas[ult + 3];
  };
  const r = await D.sincronizar('quina');
  confere(r.novos === 3 && D.ultimoNumero('quina') === ult + 3 && !r.erro, `baixa 3 concursos novos (${JSON.stringify(r)})`);
  confere(D.historico('quina').every((c, i) => c.n === i + 1), 'sem buraco depois de sincronizar');
  confere(D.ultimoDetalhe('quina').n === ult + 3, 'detalhe do novo último guardado');
  // concurso do meio falha: guarda só a parte contínua
  respostas[ult + 4] = fazer(ult + 4, 4); respostas[ult + 6] = fazer(ult + 6, 6);
  caixaFalsa = (url) => {
    const m = /quina(?:\/(\d+))?$/.exec(url);
    if (m[1] && Number(m[1]) === ult + 5) throw new Error('falha de rede');
    return m[1] ? respostas[Number(m[1])] : respostas[ult + 6];
  };
  const r2 = await D.sincronizar('quina');
  confere(D.ultimoNumero('quina') === ult + 4 && r2.erro, 'falha no meio: guarda só até antes do buraco e avisa');
  caixaFalsa = () => { throw new Error('sem internet'); };
  const r3 = await D.sincronizar('megasena');
  confere(r3.erro && r3.novos === 0, 'sem internet: não quebra, avisa');
  caixaFalsa = () => ({ numero: 5, listaDezenas: ['01'] });
  const r4 = await D.sincronizar('megasena');
  confere(r4.erro, 'resposta estranha da CAIXA é recusada');
}

/* ---------- 9b. nota da aposta ---------- */
secao('nota da aposta');
{
  const AV = LL.avaliacao;
  const nota = (id, d) => { const h = D.historico(id); return AV.avaliar(LL.LOTERIAS[id], d, h[h.length - 1], h); };
  const r1 = nota('lotofacil', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  confere(r1.nota < 4 && r1.veredito === 'fraca' && r1.divisao.alertas.some((a) => a.tipo === 'linhas') && r1.divisao.alertas.some((a) => a.tipo === 'sequencia'),
    `01 a 15 na Lotofácil é fraca, com fileiras e sequência (nota ${r1.nota})`);
  const r2 = nota('megasena', [1, 2, 3, 4, 5, 6]);
  confere(r2.nota < 4 && r2.divisao.alertas.some((a) => a.tipo === 'datas'), `01-06 na Mega é fraca e avisa de datas (nota ${r2.nota})`);
  const r3 = nota('megasena', [5, 10, 15, 20, 25, 30]);
  confere(r3.veredito !== 'boa' && r3.divisao.alertas.some((a) => a.tipo === 'progressao'), `progressão de 5 em 5 é apontada (nota ${r3.nota})`);
  const r4 = nota('megasena', [1, 11, 21, 31, 41, 51]);
  confere(r4.divisao.alertas.some((a) => a.tipo === 'linhas'), 'coluna inteira do volante da Mega é apontada');
  confere(nota('megasena', [4, 17, 33, 41, 52, 58]).nota === 10, 'aposta sem padrão nenhum tira 10');
  const hl = D.historico('lotofacil');
  const r5 = nota('lotofacil', hl[hl.length - 5].d);
  confere(r5.divisao.alertas.some((a) => a.tipo === 'copia') && r5.copiado.includes(hl[hl.length - 5].n), 'resultado antigo copiado é apontado');
  for (const id of LL.ORDEM) {
    const j = LL.LOTERIAS[id], h = D.historico(id), rnd = mat.semente(77);
    let boas = 0;
    for (let i = 0; i < 100; i++) if (AV.avaliar(j, mat.amostra(j.universo, j.aposta[0], rnd), h[h.length - 1], null).nota >= 8) boas++;
    confere(boas >= 80, `${j.nome}: aposta ao acaso costuma tirar 8 ou mais (${boas}/100)`);
  }
  confere(AV.maiorProgressao([2, 4, 6, 8, 13]).tam === 4, 'acha a progressão 2-4-6-8');
}

/* ---------- 10. sugestão do dia ---------- */
secao('sugestão do dia');
{
  const S = LL.sugestao;
  for (const id of LL.ORDEM) {
    const j = LL.LOTERIAS[id];
    const n = S.proximo(id);
    const a = S.doConcurso(id, n);
    confere(a && !J.validar(j, a.dezenas, a.mes) && a.dezenas.length === j.aposta[0], `${j.nome}: sugestão é uma aposta válida de ${j.aposta[0]} dezenas`);
    // sem nada guardado, a mesma semente dá a mesma aposta (decidida antes do resultado)
    const h = D.historico(id);
    const b = S.calcular(j, n, h[h.length - 1]);
    confere(a && b && a.dezenas.join() === b.dezenas.join() && a.mes === b.mes, `${j.nome}: sugestão sai sempre a mesma para o concurso`);
    const outra = S.calcular(j, n + 1, h[h.length - 1]);
    confere(outra && outra.dezenas.join() !== a.dezenas.join(), `${j.nome}: concurso seguinte, sugestão nova`);
    const pl = S.placar(id, 10);
    confere(pl.linhas.length === 10, `${j.nome}: placar dos últimos 10 concursos`);
    confere(pl.linhas.every((x) => x.r.h === x.s.dezenas.filter((d) => x.c.d.includes(d)).length), `${j.nome}: acertos do placar conferem com o resultado`);
    perto(pl.esperadoAcertos, j.aposta[0] * j.sorteadas / j.total, 1e-9, `${j.nome}: acertos esperados pelo acaso`);
  }
  // a guardada não muda mesmo que a regra mude
  const n = S.proximo('lotofacil');
  const todas = D.guarda.ler('sugestoes', {});
  const fixa = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  todas.lotofacil[n] = { dezenas: fixa, mes: 0 };
  D.guarda.gravar('sugestoes', todas);
  confere(S.doConcurso('lotofacil', n).dezenas.join() === fixa.join(), 'sugestão já mostrada fica guardada como estava');
}

/* ---------- 10. cores e formatos da tela ---------- */
secao('cores e formatos');
{
  const { cores: K, fmt: F } = LL;
  const branco = [255, 255, 255], escuro = [0x17, 0x1A, 0x1D];
  for (const id of LL.ORDEM) {
    const j = LL.LOTERIAS[id];
    const p = K.paletaDe(j.cor);
    confere(!p.clara, `${j.nome}: cabeçalho de letra branca, como as outras loterias`);
    confere(K.contraste(K.rgb(p.L.accent), branco) >= 4.5, `${j.nome}: cor de destaque legível no tema claro`);
    confere(K.contraste(K.rgb(p.E.accent), escuro) >= 4.5, `${j.nome}: cor de destaque legível no tema escuro`);
    confere(K.contraste(K.rgb(p.L.topo), branco) >= 4.5, `${j.nome}: letra branca legível no cabeçalho (claro)`);
    confere(K.contraste(K.rgb(p.E.topo), branco) >= 4.5, `${j.nome}: letra branca legível no cabeçalho (escuro)`);
    confere(K.contraste(K.rgb(p.L.selInk), branco) >= 4.5, `${j.nome}: loteria escolhida legível na pílula branca`);
  }
  confere(F.moedaMini(5000000) === 'R$ 5 mi', 'faixa do início: R$ 5 mi');
  confere(F.moedaMini(5700000) === 'R$ 5,7 mi', 'faixa do início: R$ 5,7 mi');
  confere(F.moedaMini(20000000) === 'R$ 20 mi', 'faixa do início: R$ 20 mi');
  confere(F.moedaMini(300000) === 'R$ 300 mil', 'faixa do início: R$ 300 mil');
  confere(F.moedaMini(1600000000) === 'R$ 1,6 bi', 'faixa do início: R$ 1,6 bi');
  confere(F.diaCurto('2026-11-12') === 'qui 12/11', 'próximo sorteio: qui 12/11');
}

console.log(`\n${ok} conferências certas, ${falhas} falhas`);
process.exit(falhas ? 1 : 0);
