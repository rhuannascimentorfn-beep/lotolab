/**
 * Atualiza o histórico que viaja dentro do app.
 *
 *     node ferramentas/atualizar-base.mjs            (baixa da CAIXA o que falta e regrava)
 *     node ferramentas/atualizar-base.mjs --offline  (só regrava o sementes.js com o que já tem)
 *
 * Fonte da verdade: ferramentas/base/<loteria>.json, um concurso por linha.
 * Saída: app/src/main/assets/www/dados/sementes.js, compacto (datas em base 36,
 * dezenas em pares de dígitos), lido por js/dados.js.
 *
 * Usa o mesmo normalizar() do app (js/dados.js): a regra que valida um
 * concurso é uma só, aqui e no celular. O gerar.mjs chama este script antes de
 * cada versão, então todo APK novo sai com o histórico do dia.
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const WWW = join(RAIZ, 'app/src/main/assets/www');
const BASE = join(RAIZ, 'ferramentas/base');
const offline = process.argv.includes('--offline');

for (const f of ['js/loterias.js', 'js/dados.js']) {
  vm.runInThisContext(readFileSync(join(WWW, f), 'utf8'), { filename: f });
}
const LL = globalThis.LL;

async function buscar(url, tentativas = 4) {
  let erro;
  for (let t = 0; t < tentativas; t++) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) {
      erro = e;
      await new Promise((ok) => setTimeout(ok, 600 * (t + 1)));
    }
  }
  throw erro;
}

/* aceita o formato antigo (results com data dd/mm/aaaa) e o novo */
function lerBase(id) {
  const arq = join(BASE, id + '.json');
  if (!existsSync(arq)) return { jogo: id, detalhe: null, concursos: [] };
  const j = JSON.parse(readFileSync(arq, 'utf8'));
  if (j.concursos) return j;
  return {
    jogo: id,
    detalhe: null,
    concursos: j.results.map((r) => ({
      n: r.numero, data: LL.dados.isoDeBr(r.data), d: r.dezenas, ...(r.mes != null && LL.LOTERIAS[id].temMes ? { mes: r.mes } : {})
    }))
  };
}

function gravarBase(base) {
  const linhas = base.concursos.map((c) => JSON.stringify(c));
  const cab = { jogo: base.jogo, atualizadoEm: base.atualizadoEm, detalhe: base.detalhe };
  const texto = JSON.stringify(cab).slice(0, -1) + ',"concursos":[\n' + linhas.join(',\n') + '\n]}\n';
  writeFileSync(join(BASE, base.jogo + '.json'), texto);
}

function conferir(id, concursos) {
  const j = LL.LOTERIAS[id];
  concursos.forEach((c, i) => {
    if (c.n !== concursos[0].n + i) throw new Error(`${id}: buraco antes do concurso ${c.n}`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.data)) throw new Error(`${id} ${c.n}: data ruim`);
    if (c.d.length !== j.sorteadas || c.d.some((x, k) => x < j.min || x > j.max || (k && x <= c.d[k - 1]))) {
      throw new Error(`${id} ${c.n}: dezenas ruins`);
    }
  });
}

async function atualizar(id) {
  const j = LL.LOTERIAS[id];
  const base = lerBase(id);
  let ultimoLocal = base.concursos.length ? base.concursos[base.concursos.length - 1].n : 0;
  if (!offline) {
    const ultimo = LL.dados.normalizar(id, await buscar(LL.dados.API + j.slug));
    const novos = [];
    for (let n = ultimoLocal + 1; n < ultimo.n; n++) {
      const c = LL.dados.normalizar(id, await buscar(LL.dados.API + j.slug + '/' + n));
      novos.push(c);
      process.stdout.write(`\r  ${j.nome}: concurso ${n}   `);
    }
    if (ultimo.n > ultimoLocal) novos.push(ultimo);
    for (const c of novos) base.concursos.push({ n: c.n, data: c.data, d: c.d, ...(j.temMes ? { mes: c.mes } : {}) });
    // Dia de Sorte: o histórico antigo veio sem o mês dos concursos 1 a 207; completa
    if (j.temMes) {
      const semMes = base.concursos.filter((c) => !c.mes);
      for (const c of semMes) {
        const r = LL.dados.normalizar(id, await buscar(LL.dados.API + j.slug + '/' + c.n));
        if (r.d.join() !== c.d.join()) throw new Error(`${id} ${c.n}: dezenas diferentes da CAIXA`);
        c.mes = r.mes;
        process.stdout.write(`\r  ${j.nome}: mês do concurso ${c.n}   `);
      }
      if (semMes.length) process.stdout.write(`\r  ${j.nome}: ${semMes.length} meses completados          \n`);
    }
    base.detalhe = ultimo;
    base.atualizadoEm = new Date().toISOString();
    if (novos.length) process.stdout.write('\r');
    console.log(`${j.nome.padEnd(13)} ${ultimoLocal} -> ${ultimo.n}  (+${novos.length})`);
    ultimoLocal = ultimo.n;
  } else {
    console.log(`${j.nome.padEnd(13)} ${ultimoLocal} (offline)`);
  }
  conferir(id, base.concursos);
  gravarBase(base);
  return base;
}

const saida = { geradoEm: '', jogos: {} };
for (const id of LL.ORDEM) {
  const base = await atualizar(id);
  // "base de" = a última consulta de verdade à CAIXA (no --offline o arquivo sai idêntico)
  if (base.atualizadoEm && base.atualizadoEm > saida.geradoEm) saida.geradoEm = base.atualizadoEm;
  const j = LL.LOTERIAS[id];
  const cs = base.concursos;
  saida.jogos[id] = {
    primeiro: cs[0].n,
    ultimo: cs[cs.length - 1].n,
    datas: cs.map((c) => LL.dados.diaDeIso(c.data).toString(36).padStart(3, '0')).join(''),
    nums: cs.map((c) => c.d.map((x) => String(x).padStart(2, '0')).join('')).join(''),
    meses: j.temMes ? cs.map((c) => String.fromCharCode(65 + (c.mes || 0))).join('') : null,
    detalhe: base.detalhe
  };
}

if (!saida.geradoEm) saida.geradoEm = new Date().toISOString();
mkdirSync(join(WWW, 'dados'), { recursive: true });
const js = '/* gerado por ferramentas/atualizar-base.mjs em ' + saida.geradoEm + ' — não edite à mão */\n' +
  'window.LL_SEMENTES = ' + JSON.stringify(saida) + ';\n';
writeFileSync(join(WWW, 'dados/sementes.js'), js);
console.log(`dados/sementes.js: ${(Buffer.byteLength(js) / 1024).toFixed(0)} KB`);
