/**
 * Fotos das telas do LotoLab num Chrome sem janela:  node testes/telas.mjs
 *
 * Abre o app (app/src/main/assets/www/index.html) como celular e como
 * computador, nos temas claro e escuro, passa pelas cinco abas e pelas cinco
 * loterias, gera, confere e salva apostas, e guarda as fotos em testes/fotos/.
 * No fim lista qualquer erro de JavaScript que a página tenha dado.
 * Usa a internet de verdade: o app consulta a CAIXA como faria no celular.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { abrir } = require('./cdp.js');
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const URL = pathToFileURL(join(RAIZ, 'app/src/main/assets/www/index.html')).href;
const FOTOS = join(RAIZ, 'testes/fotos');
mkdirSync(FOTOS, { recursive: true });
for (const f of readdirSync(FOTOS)) if (f.endsWith('.png')) rmSync(join(FOTOS, f));

const c = await abrir();
/* na foto da página inteira a barra de abas (fixa) ficaria no meio: some só durante a foto */
const foto = async (nome, inteira = true) => {
  if (inteira) await c.js("(function(){var s=document.createElement('style');s.id='semAbas';s.textContent='@media (max-width:899px){.abas{display:none!important}}';document.head.appendChild(s);return 1})()");
  await c.foto(join(FOTOS, nome + '.png'), inteira);
  if (inteira) await c.js("(function(){var s=document.getElementById('semAbas');if(s)s.remove();return 1})()");
};
const clicar = (sel) => c.js(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('não achei ${sel.replace(/'/g, '')}');
  if (typeof e.click === 'function') e.click(); else e.dispatchEvent(new MouseEvent('click', { bubbles: true }));return true})()`);
const aba = async (a) => { await clicar(`.aba[data-aba="${a}"]`); await new Promise((r) => setTimeout(r, 350)); };
const loteria = async (id) => { await clicar(`.chip-loteria[data-id="${id}"]`); await new Promise((r) => setTimeout(r, 450)); };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function esperarSinc() {
  for (let i = 0; i < 80; i++) {
    const t = await c.js("document.getElementById('statusTopo').textContent");
    if (!/Consultando|Baixando/.test(t)) return t;
    await espera(250);
  }
  return 'demorou';
}

let falhas = 0;
function confere(cond, msg) { if (!cond) { falhas++; console.log('  FALHOU: ' + msg); } }

try {
  /* ---------- celular, tema claro ---------- */
  await c.tela(412, 915, true);
  await c.tema(false);
  await c.ir(URL);
  console.log('status:', await esperarSinc());
  await espera(800);
  await foto('01-celular-resultado-lotofacil');
  confere(await c.js("document.querySelectorAll('#s-resultado .bolas.g .bola').length") === 15, '15 bolas no último resultado');

  await aba('estatisticas');
  await foto('02-celular-estatisticas-lotofacil');
  await clicar('.calor button[data-n="20"]');
  await clicar('#graficoEstrutura .alvo[data-indice="5"]');
  await foto('03-celular-estatisticas-selecao', false);
  confere(/Dezena 20/.test(await c.js("document.querySelector('.info-sel').textContent")), 'tocar dezena mostra os números');

  await aba('gerador');
  await foto('04-celular-gerador');
  await clicar('[data-acao="gerar"]');
  await espera(300);
  await foto('05-celular-gerador-resultado');
  confere(await c.js("document.querySelectorAll('#apostasGeradas .aposta').length") === 5, 'gerou 5 apostas');
  await clicar('[data-acao="ger-salvar"][data-i="0"]');
  await clicar('[data-acao="ger-conferir"][data-i="1"]');
  await espera(300);
  await foto('06-celular-conferir-aposta-gerada');
  confere(/Retrospecto/.test(await c.js("document.getElementById('s-conferir').textContent")), 'conferir mostra retrospecto');
  await clicar('[data-acao="conf-salvar"]');

  await aba('jogos');
  await foto('07-celular-meus-jogos');
  confere(await c.js("document.querySelectorAll('.jogo-salvo').length") === 2, '2 apostas em Meus jogos');

  await aba('resultado');
  await c.js('LL.app.abrirConcurso(3800)');
  await espera(2500);
  await foto('08-celular-detalhe-concurso', false);
  await clicar('[data-acao="fechar-folha"]');
  await clicar('#btnSobre');
  await espera(300);
  await foto('09-celular-sobre', false);
  await clicar('[data-acao="fechar-folha"]');

  for (const [i, id] of ['megasena', 'quina', 'lotomania', 'diadesorte'].entries()) {
    await loteria(id);
    await esperarSinc();
    await aba('resultado');
    await foto(`1${i}-celular-resultado-${id}`);
    await aba('estatisticas');
    await foto(`1${i}-celular-estatisticas-${id}`);
  }
  await aba('conferir');
  await clicar('[data-acao="conf-completar"]');
  await espera(200);
  await foto('15-celular-conferir-diadesorte');
  await loteria('lotomania');
  await aba('gerador');
  await clicar('[data-acao="gerar"]');
  await espera(400);
  await foto('16-celular-gerador-lotomania');

  /* ---------- app antigo: jogos salvos migram ---------- */
  await c.js(`localStorage.setItem('lotolab:file:data/saved-games.json', JSON.stringify([
    {modalidade:'lotofacil',dezenas:'2-5-6-7-8-9-12-15-18-19-20-21-22-24-25',mes:null,concurso_base:3689,criado_em:'2026-06-26T19:42:08.104Z'},
    {modalidade:'quina',dezenas:'26-37-38-39-68',mes:null,concurso_base:7050,criado_em:'2026-06-27T20:47:50.248Z'},
    {modalidade:'supersete',dezenas:'1-2-3-4-5-6-7',concurso_base:800}])); localStorage.removeItem('lotolab.v4.migrado'); true`);
  await c.ir(URL);
  await espera(700);
  await aba('jogos');
  await foto('17-celular-jogos-migrados');
  confere(await c.js("document.querySelectorAll('.jogo-salvo').length") === 4, 'migrou 2 jogos do app antigo (total 4)');

  /* ---------- celular, tema escuro ---------- */
  await c.tema(true);
  await loteria('lotofacil');
  await aba('resultado');
  await foto('20-escuro-resultado');
  await aba('estatisticas');
  await foto('21-escuro-estatisticas');
  await aba('gerador');
  await foto('22-escuro-gerador');
  await aba('jogos');
  await foto('23-escuro-jogos');

  /* ---------- computador ---------- */
  await c.tema(false);
  await c.tela(1366, 900, false);
  await c.ir(URL);
  await espera(600);
  await aba('resultado');
  await foto('30-pc-resultado');
  await aba('estatisticas');
  await foto('31-pc-estatisticas');
  await aba('gerador');
  await clicar('[data-acao="gerar"]');
  await espera(300);
  await foto('32-pc-gerador');
  await aba('conferir');
  await foto('33-pc-conferir');
  await aba('jogos');
  await foto('34-pc-jogos');
  await c.tema(true);
  await loteria('megasena');
  await aba('estatisticas');
  await foto('35-pc-escuro-estatisticas-mega');
} finally {
  const erros = c.erros.filter((e) => !/favicon/.test(e));
  await c.fechar();
  console.log(erros.length ? 'ERROS NA PÁGINA:\n' + erros.join('\n') : 'nenhum erro de JavaScript');
  console.log(falhas ? `${falhas} conferências falharam` : 'conferências das telas: ok');
  console.log('fotos em testes/fotos/');
}
