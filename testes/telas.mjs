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
  for (let i = 0; i < 3 && await telaAtual() !== 'inicio'; i++) { await clicar('.tela:not([hidden]) .appbar .back'); await espera(350); }
  if (t !== 'inicio') { await clicar(`.menu-btn[data-tela="${t}"]`); await espera(400); }
};
/* no início troca pelo cabeçalho; nas telas, pela folha da barra de título */
const loteria = async (id) => {
  if (await telaAtual() === 'inicio') await clicar(`#loterias [data-id="${id}"]`);
  else if (await c.js("!!document.querySelector('.tela:not([hidden]) .seg-lot')")) await clicar(`.tela:not([hidden]) .seg-lot [data-id="${id}"]`);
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
  confere(await c.js("document.querySelectorAll('#menu .menu-btn').length") === 5, '5 cartões no início (sem Conferir aposta)');
  confere(!(await c.js("!!document.querySelector('#menu [data-tela=\"conferir\"]')")), 'Conferir aposta saiu do início');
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
  confere(await c.js("document.querySelectorAll('#s-sugestao .seg-lot button').length") === 5, 'sugestão tem os botões das 5 loterias');
  await loteria('quina');
  confere(await c.js("LL.app.estado.loteria") === 'quina' && await c.js("document.querySelectorAll('#s-sugestao .ficha-top .bola').length") === 5, 'troca de loteria dentro da sugestão');
  await foto('02c-celular-sugestao-quina', false);
  await loteria('lotofacil');

  await tela('estatisticas');
  await foto('03-celular-estatisticas-lotofacil');
  await clicar('.calor button[data-n="20"]');
  confere(/Dezena 20/.test(await c.js("document.querySelector('.calor').parentNode.querySelector('.info-sel').textContent")), 'tocar dezena mostra os números');

  /* nota da aposta: marca 01 a 15 e depois digita uma aposta comum */
  for (let d = 1; d <= 15; d++) await c.js(`document.querySelector('#blocoAvaliar [data-n="${d}"]').click(); true`);
  await espera(300);
  confere(await c.js("!!document.querySelector('#blocoAvaliar .nota-fraca')"), '01 a 15 tira nota fraca');
  await c.js("document.getElementById('blocoAvaliar').scrollIntoView(); window.scrollBy(0, -100); true");
  await foto('03b-celular-nota-fraca', false);
  await clicar('#blocoAvaliar [data-acao="av-limpar"]');
  await clicar('#blocoAvaliar [data-acao="av-digitar"]');
  await c.js(`(function(){var f=document.querySelector('[data-form="av-digitar"]');f.querySelector('input').value='02 03 05 06 09 10 11 13 14 16 18 20 21 23 24';
    f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));return true})()`);
  await espera(400);
  confere(await c.js("document.querySelectorAll('#blocoAvaliar .cel.marcada').length") === 15 && await c.js("!!document.querySelector('#blocoAvaliar .nota-card')"), 'digitar a aposta mostra a nota');
  await c.js("document.querySelector('#blocoAvaliar .nota-card').scrollIntoView(); window.scrollBy(0, -110); true");
  await foto('03c-celular-nota-digitada', false);

  /* formato: desenho de cada medida, escolha pela barra e jogo gerado com as escolhas */
  await c.js("LL.dados.guarda.gravar('escolhas', {}); true");
  for (const m of ['repetidas', 'moldura', 'primos']) {
    await clicar(`#blocoFormato [data-acao="metrica"][data-valor="${m}"]`);
    await espera(250);
    await c.js("document.getElementById('blocoFormato').scrollIntoView(); window.scrollBy(0, -100); true");
    await foto(`04-celular-formato-${m}`, false);
  }
  confere(await c.js("document.querySelectorAll('#blocoFormato .mv span.ouro').length") === 9, 'primos em ouro no volante (9 entre 1 e 25)');
  await clicar('#blocoFormato [data-acao="metrica"][data-valor="moldura"]');
  confere(await c.js("document.querySelectorAll('#blocoFormato .mv span.ouro').length") === 16, 'moldura em ouro no volante (16 dezenas)');
  await clicar('#blocoFormato [data-acao="metrica"][data-valor="repetidas"]');
  confere(await c.js("document.querySelectorAll('#blocoFormato .cmp-linha').length") === 2, 'repetidas mostram os dois concursos lado a lado');
  confere(await c.js("!!document.querySelector('#graficoEstrutura .marca-ult')"), 'gráfico marca o último concurso');
  await clicar('#graficoEstrutura .alvo[data-indice="4"]');
  await clicar('#blocoFormato [data-acao="metrica"][data-valor="pares"]');
  await clicar('#graficoEstrutura .alvo[data-indice="3"]');
  const esc = await c.js("JSON.stringify(LL.dados.guarda.ler('escolhas',{}).lotofacil)");
  confere(/repetidas/.test(esc) && /pares/.test(esc), 'tocar na barra escolhe a faixa (' + esc + ')');
  confere(await c.js("!!document.querySelector('#s-estatisticas .bar [data-acao=\"formato-gerar\"]')"), 'estatísticas têm o botão Gerar jogo');
  await clicar('#s-estatisticas [data-acao="formato-gerar"]');
  await espera(400);
  await foto('04b-celular-formato-jogo', false);
  confere(await c.js("document.querySelectorAll('#folhaCorpo .bola').length") === 15, 'jogo pelo formato com 15 dezenas');
  confere(await c.js(`(function(){var j=LL.LOTERIAS.lotofacil,h=LL.dados.historico('lotofacil'),u=h[h.length-1],x=LL.app.estado.formatoJogo,
    e=LL.dados.guarda.ler('escolhas',{}).lotofacil;return Object.keys(e).every(function(m){var v=LL.analise.metrica(j,m,x.dezenas,u.d);return v>=e[m].min&&v<=e[m].max})})()`), 'jogo gerado tem o formato escolhido');
  await clicar('#folhaCorpo [data-acao="formato-salvar"]');
  await clicar('[data-acao="fechar-folha"]');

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
  confere(!(await c.js("!!document.querySelector('[data-acao=\"ger-conferir\"]')")), 'gerador sem botão de conferir');
  await clicar('[data-acao="ger-salvar"][data-i="0"]');
  await clicar('[data-acao="ger-salvar"][data-i="1"]');

  await tela('jogos');
  await foto('08-celular-meus-jogos');
  confere(await c.js("document.querySelectorAll('#s-jogos .jogo').length") === 4, '4 apostas em Meus jogos (sugestão, formato e 2 do gerador)');
  await clicar('#s-jogos [data-acao="ordenar-jogos"]');
  await espera(250);
  await foto('08b-celular-ordenar', false);
  await clicar('#folhaCorpo [data-valor="antigas"]');
  await espera(250);
  confere(/sugest/.test(await c.js("document.querySelector('#s-jogos .jogo .quando').textContent")), 'ordenar pelas mais antigas põe a sugestão primeiro');
  await clicar('#s-jogos [data-acao="ordenar-jogos"]');
  await clicar('#folhaCorpo [data-valor="recentes"]');
  await clicar('#s-jogos [data-acao="jogo-conferir"]');
  await espera(400);
  await foto('07-celular-detalhes-aposta');
  confere(/Retrospecto/i.test(await c.js("document.getElementById('s-conferir').textContent")), 'detalhes da aposta mostram o retrospecto');
  await clicar('#s-conferir .appbar .back');
  await espera(400);
  confere(await telaAtual() === 'jogos', 'voltar dos detalhes leva a Meus jogos');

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
  await tela('gerador');
  await loteria('lotomania');          // pela folha da barra de título
  confere(await c.js("LL.app.estado.loteria") === 'lotomania', 'troca pela barra de título');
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
  confere(await c.js("document.querySelectorAll('#s-jogos .jogo').length") === 6, 'migrou 2 jogos do app antigo (total 6)');

  /* ---------- prêmio: "Parabéns, você ganhou!" ---------- */
  await c.js(`(function(){var D=LL.dados,h=D.historico('lotofacil'),u=h[h.length-1],p=h[h.length-2];
    var fora=[];for(var x=1;x<=25&&fora.length<4;x++)if(u.d.indexOf(x)<0)fora.push(x);
    var d=u.d.slice(0,11).concat(fora).sort(function(a,b){return a-b});
    var l=D.guarda.ler('jogos',[]);l.push({id:'teste-premio',jogo:'lotofacil',dezenas:d,mes:0,desde:u.n,criadoEm:p.data+'T12:00:00Z',origem:'teste'});
    D.guarda.gravar('jogos',l);D.guarda.gravar('comemorados',[]);return true})()`);
  await c.ir(URL);
  for (let i = 0; i < 40 && !(await c.js("!!document.querySelector('.festa')")); i++) await espera(250);
  await espera(1900);
  await foto('19-celular-parabens', false);
  confere(await c.js("!!document.querySelector('.festa')"), 'aposta premiada abre o Parabéns ao abrir o app');
  confere(/11 acertos/.test(await c.js("(document.querySelector('.festa')||{}).textContent||''")), 'Parabéns mostra os 11 acertos');
  confere(await c.js('window.voltar()') === true && !(await c.js("!!document.querySelector('.festa')")), 'voltar do Android fecha o Parabéns');
  await c.ir(URL);
  await espera(2500);
  confere(!(await c.js("!!document.querySelector('.festa')")), 'o mesmo prêmio não comemora duas vezes');
  await c.js(`(function(){var D=LL.dados;D.guarda.gravar('jogos',D.guarda.ler('jogos',[]).filter(function(g){return g.id!=='teste-premio'}));return true})()`);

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
