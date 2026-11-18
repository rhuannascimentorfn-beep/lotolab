/**
 * Fotos das telas do LotoLab num Chrome sem janela:  node testes/telas.mjs
 *
 * Abre o app (app/src/main/assets/www/index.html) como celular e como
 * computador, nos temas claro e escuro. Anda pelo início e pelas cinco telas
 * tocando nos cartões e no "voltar", troca de loteria pelo cabeçalho e pela
 * folha da barra de título, gera, confere e salva apostas, e guarda as fotos em
 * testes/fotos/. No fim lista qualquer erro de JavaScript que a página tenha dado.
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
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
/* na foto da página inteira a barra de baixo (grudada na tela) ficaria no meio: solta só durante a foto */
const foto = async (nome, inteira = true) => {
  if (inteira) await c.js('window.scrollTo(0, 0)');
  if (inteira) await c.js("(function(){var s=document.createElement('style');s.id='semBarra';s.textContent='.bar{position:static!important}';document.head.appendChild(s);return 1})()");
  await c.foto(join(FOTOS, nome + '.png'), inteira);
  if (inteira) await c.js("(function(){var s=document.getElementById('semBarra');if(s)s.remove();return 1})()");
};
const clicar = (sel) => c.js(`(function(){var e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('não achei ${sel.replace(/'/g, '')}');
  if (typeof e.click === 'function') e.click(); else e.dispatchEvent(new MouseEvent('click', { bubbles: true }));return true})()`);
const telaAtual = () => c.js("LL.app.estado.tela");
/* anda como a pessoa: volta ao início pela seta e toca no cartão */
const tela = async (t) => {
  if (await telaAtual() !== 'inicio') { await clicar('.tela:not([hidden]) .appbar .back'); await espera(350); }
  if (t !== 'inicio') { await clicar(`.menu-btn[data-tela="${t}"]`); await espera(400); }
};
/* no início troca pelo cabeçalho; nas telas, pela folha da barra de título */
const loteria = async (id) => {
  if (await telaAtual() === 'inicio') await clicar(`#loterias [data-id="${id}"]`);
  else { await clicar('.tela:not([hidden]) .lot-chip'); await espera(200); await clicar(`#folhaCorpo .opt[data-id="${id}"]`); }
  await espera(450);
};
async function esperarSinc() {
  for (let i = 0; i < 80; i++) {
    const t = await c.js("(document.querySelector('.tela:not([hidden]) .conexao')||document.querySelector('.conexao')).className");
    if (!/rodando/.test(t)) return await c.js("document.querySelector('.conexao .tx').textContent");
    await espera(250);
  }
  return 'demorou';
}
const corDestaque = () => c.js("getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()");

let falhas = 0;
function confere(cond, msg) { if (!cond) { falhas++; console.log('  FALHOU: ' + msg); } }

try {
  /* ---------- celular, tema claro ---------- */
  await c.tela(412, 915, true);
  await c.tema(false);
  await c.ir(URL);
  console.log('status:', await esperarSinc());
  await espera(800);
  await foto('01-celular-inicio-lotofacil', false);
  confere(await c.js("document.querySelectorAll('#menu .menu-btn').length") === 6, '6 cartões no início');
  confere(/\d/.test(await c.js("document.querySelector('#strip b').textContent")), 'faixa do início mostra o último concurso');
  confere(await corDestaque() === '#930089', 'Lotofácil pinta o app de roxo');

  await tela('resultado');
  await foto('02-celular-resultado-lotofacil');
  confere(await c.js("document.querySelectorAll('#s-resultado .ficha-top .bola').length") === 15, '15 bolas no último resultado');
  const tratado = await c.js('window.voltar()');      // o que o MainActivity chama no "voltar"
  await espera(400);
  confere(tratado === true && await telaAtual() === 'inicio', 'voltar do Android leva ao início');
  confere(await c.js('window.voltar()') === false, 'no início o voltar do Android fecha o app');

  await tela('sugestao');
  await foto('02b-celular-sugestao-lotofacil');
  confere(await c.js("document.querySelectorAll('#s-sugestao .ficha-top .bola').length") === 15, 'sugestão do dia com 15 dezenas');
  confere(await c.js("document.querySelectorAll('#s-sugestao .linha').length") === 10, 'placar com os últimos 10 concursos');
  await clicar('[data-acao="sug-salvar"]');

  await tela('estatisticas');
  await foto('03-celular-estatisticas-lotofacil');
  await clicar('.calor button[data-n="20"]');
  await clicar('#graficoEstrutura .alvo[data-indice="5"]');
  await foto('04-celular-estatisticas-selecao', false);
  confere(/Dezena 20/.test(await c.js("document.querySelector('.info-sel').textContent")), 'tocar dezena mostra os números');

  await tela('gerador');
  await foto('05-celular-gerador');
  await clicar('[data-acao="gerar"]');
  await espera(700);
  await foto('06-celular-gerador-resultado', false);
  confere(await c.js("document.querySelectorAll('#apostasGeradas .aposta').length") === 5, 'gerou 5 apostas');
  await c.js('window.scrollTo(0, 1e6)');
  await espera(300);
  await foto('06b-celular-gerador-fim', false);
  confere(await c.js(`(function(){var b=document.querySelector('#s-gerador .bar').getBoundingClientRect();
    var n=document.querySelector('#apostasGeradas .nota').getBoundingClientRect();return n.bottom<=b.top+1})()`), 'barra de baixo não cobre o fim da tela');
  await clicar('[data-acao="ger-salvar"][data-i="0"]');
  await clicar('[data-acao="ger-conferir"][data-i="1"]');
  await espera(400);
  await foto('07-celular-conferir-aposta-gerada');
  confere(/Retrospecto/i.test(await c.js("document.getElementById('s-conferir').textContent")), 'conferir mostra retrospecto');
  await clicar('[data-acao="conf-salvar"]');

  await tela('jogos');
  await foto('08-celular-meus-jogos');
  confere(await c.js("document.querySelectorAll('#s-jogos .jogo').length") === 3, '3 apostas em Meus jogos (sugestão, gerador, conferir)');

  await tela('resultado');
  await c.js('LL.app.abrirConcurso(3800)');
  await espera(2500);
  await foto('09-celular-detalhe-concurso', false);
  await clicar('[data-acao="fechar-folha"]');
  await tela('inicio');
  await clicar('.engrenagem');
  await espera(250);
  await foto('10-celular-ajustes', false);
  await clicar('#folhaCorpo [data-acao="sobre"]');
  await espera(300);
  await foto('11-celular-sobre', false);
  await clicar('[data-acao="fechar-folha"]');

  for (const [i, id] of ['megasena', 'quina', 'lotomania', 'diadesorte'].entries()) {
    await tela('inicio');
    await loteria(id);
    await esperarSinc();
    await espera(300);
    await foto(`1${i + 2}-celular-inicio-${id}`, false);
    await tela('resultado');
    await foto(`1${i + 2}-celular-resultado-${id}`);
    await tela('estatisticas');
    await foto(`1${i + 2}-celular-estatisticas-${id}`);
    await tela('sugestao');
    await foto(`1${i + 2}-celular-sugestao-${id}`);
  }
  confere(await corDestaque() !== '#930089', 'trocar de loteria troca a cor');
  await tela('conferir');
  await clicar('[data-acao="conf-completar"]');
  await espera(250);
  await foto('16-celular-conferir-diadesorte');
  await loteria('lotomania');          // pela folha da barra de título
  confere(await c.js("LL.app.estado.loteria") === 'lotomania', 'troca pela barra de título');
  await tela('gerador');
  await clicar('[data-acao="gerar"]');
  await espera(700);
  await foto('17-celular-gerador-lotomania');

  /* ---------- app antigo: jogos salvos migram ---------- */
  await c.js(`localStorage.setItem('lotolab:file:data/saved-games.json', JSON.stringify([
    {modalidade:'lotofacil',dezenas:'2-5-6-7-8-9-12-15-18-19-20-21-22-24-25',mes:null,concurso_base:3689,criado_em:'2026-06-26T19:42:08.104Z'},
    {modalidade:'quina',dezenas:'26-37-38-39-68',mes:null,concurso_base:7050,criado_em:'2026-06-27T20:47:50.248Z'},
    {modalidade:'supersete',dezenas:'1-2-3-4-5-6-7',concurso_base:800}])); localStorage.removeItem('lotolab.v4.migrado'); true`);
  await c.ir(URL);
  await espera(700);
  await tela('jogos');
  await foto('18-celular-jogos-migrados');
  confere(await c.js("document.querySelectorAll('#s-jogos .jogo').length") === 5, 'migrou 2 jogos do app antigo (total 5)');

  /* ---------- celular, tema escuro ---------- */
  await c.tema(true);
  await tela('inicio');
  await loteria('lotofacil');
  await foto('20-escuro-inicio', false);
  await tela('resultado');
  await foto('21-escuro-resultado');
  await tela('estatisticas');
  await foto('22-escuro-estatisticas');
  await tela('gerador');
  await foto('23-escuro-gerador');
  await tela('jogos');
  await foto('24-escuro-jogos');

  /* ---------- computador ---------- */
  await c.tema(false);
  await c.tela(1366, 900, false);
  await c.ir(URL);
  await espera(600);
  await foto('30-pc-inicio', false);
  await tela('resultado');
  await foto('31-pc-resultado');
  await tela('estatisticas');
  await foto('32-pc-estatisticas');
  await tela('gerador');
  await clicar('[data-acao="gerar"]');
  await espera(500);
  await foto('33-pc-gerador');
  await tela('jogos');
  await foto('34-pc-jogos');
  await c.tema(true);
  await tela('inicio');
  await loteria('megasena');
  await tela('estatisticas');
  await foto('35-pc-escuro-estatisticas-mega');
  await tela('inicio');
  await loteria('lotofacil');
} finally {
  const erros = c.erros.filter((e) => !/favicon/.test(e));
  await c.fechar();
  console.log(erros.length ? 'ERROS NA PÁGINA:\n' + erros.join('\n') : 'nenhum erro de JavaScript');
  console.log(falhas ? `${falhas} conferências falharam` : 'conferências das telas: ok');
  console.log('fotos em testes/fotos/');
}
