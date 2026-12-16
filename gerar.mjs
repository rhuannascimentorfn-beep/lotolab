/**
 * Gera uma versão nova do LotoLab, do começo ao fim.
 *
 *     node gerar.mjs 4.1 "o que mudou nesta versão"
 *
 * Opções:  --sem-base  não consulta a CAIXA (usa o histórico que já está em ferramentas/base)
 *          --sem-apk   não compila o APK (só o LotoLab.html; o Gradle demora)
 *          --sem-git   não grava a versão no Git
 *          --sem-push  grava no Git mas não envia para o GitHub
 *
 * O que ele faz, em ordem (mesmo esquema do Duel Calc e do Remédio dos Cães):
 *   1. atualiza o histórico embutido com os concursos que saíram (ferramentas/atualizar-base.mjs);
 *   2. escreve a versão em js/versao.js (aparece em "Sobre") e no app/build.gradle;
 *   3. roda os testes do motor (testes/teste.mjs) — se algum falhar, para aqui;
 *   4. monta o LotoLab.html: o app inteiro num arquivo só, para abrir no computador;
 *   5. compila o APK;
 *   6. guarda tudo em versoes/ (LotoLab-vX.Y.apk e .html) e copia para a raiz;
 *   7. anota a linha no VERSOES.md;
 *   8. grava a versão no Git (commit + etiqueta vX.Y), para dar para voltar ao código de qualquer versão;
 *   9. envia para o GitHub: o robô republica o site e compila o APK em Releases (.github/workflows).
 *
 * Rodar de novo a mesma versão refaz tudo sem duplicar nada.
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, statSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = dirname(fileURLToPath(import.meta.url));
const WWW = join(RAIZ, 'app/src/main/assets/www');
const GRADLE = join(RAIZ, 'app/build.gradle');
const JAVA_HOME = process.env.JAVA_HOME || 'C:\\Program Files\\Android\\Android Studio1\\jbr';
const CABECALHO = '| Versão | Data | APK | O que mudou |\n|---|---|---|---|\n';

const args = process.argv.slice(2);
const versao = args[0];
const nota = args[1] && !args[1].startsWith('--') ? args[1] : '';
const semBase = args.includes('--sem-base');
const semApk = args.includes('--sem-apk');
const semGit = args.includes('--sem-git');
const semPush = args.includes('--sem-push');

if (!versao || !/^\d+\.\d+$/.test(versao)) {
  console.error('uso: node gerar.mjs <versao> "o que mudou" [--sem-base] [--sem-apk] [--sem-git] [--sem-push]\n' +
                'exemplo: node gerar.mjs 4.1 "filtro novo no gerador"');
  process.exit(1);
}
if (!nota) {
  console.error('escreva o que mudou, entre aspas: node gerar.mjs ' + versao + ' "o que mudou"');
  process.exit(1);
}
const [maior, menor] = versao.split('.').map(Number);
const kb = (f) => (statSync(f).size / 1024).toFixed(0) + ' KB';
const passo = (t) => console.log('\n== ' + t);

/* ---------- 1. histórico do dia ---------- */
passo('histórico');
const base = spawnSync(process.execPath, [join(RAIZ, 'ferramentas/atualizar-base.mjs'), ...(semBase ? ['--offline'] : [])],
  { cwd: RAIZ, stdio: 'inherit' });
if (base.status !== 0) {
  if (semBase) { console.error('não deu para montar o sementes.js'); process.exit(1); }
  console.log('(a CAIXA não respondeu: segue com o histórico que já está no projeto)');
  const off = spawnSync(process.execPath, [join(RAIZ, 'ferramentas/atualizar-base.mjs'), '--offline'], { cwd: RAIZ, stdio: 'inherit' });
  if (off.status !== 0) process.exit(1);
}

/* ---------- 2. versão ---------- */
passo('versão ' + versao);
const hoje = new Date().toISOString().slice(0, 10);
writeFileSync(join(WWW, 'js/versao.js'),
  '/* gerado por gerar.mjs — não edite à mão */\n' +
  `window.LOTOLAB_VERSAO = '${versao}';\nwindow.LOTOLAB_DATA = '${hoje}';\n`);
let gradle = readFileSync(GRADLE, 'utf8');
gradle = gradle
  .replace(/versionCode \d+/, `versionCode ${maior * 100 + menor}`)
  .replace(/versionName "[^"]+"/, `versionName "${versao}"`);
writeFileSync(GRADLE, gradle);
console.log(`versionName ${versao}, versionCode ${maior * 100 + menor}`);

/* ---------- 3. testes ---------- */
passo('testes do motor');
const teste = spawnSync(process.execPath, [join(RAIZ, 'testes/teste.mjs')], { cwd: RAIZ, encoding: 'utf8' });
const resumo = (teste.stdout || '').trim().split('\n').pop();
if (teste.status !== 0) {
  console.error((teste.stdout || '') + (teste.stderr || ''));
  console.error('os testes falharam: a versão não foi gerada');
  process.exit(1);
}
console.log(resumo);

/* ---------- 4. LotoLab.html (arquivo único) ---------- */
passo('LotoLab.html');
let html = readFileSync(join(WWW, 'index.html'), 'utf8');
// as fontes entram no próprio arquivo (base64), para a letra ser a mesma sem internet
const css = readFileSync(join(WWW, 'css/app.css'), 'utf8').replace(/url\(\.\.\/fontes\/([\w.-]+\.woff2)\)/g,
  (_, f) => `url(data:font/woff2;base64,${readFileSync(join(WWW, 'fontes', f)).toString('base64')})`);
if (/url\(\.\.\//.test(css)) { console.error('sobrou url(../) no CSS: o arquivo único ficaria sem ela'); process.exit(1); }
html = html.replace(/<link rel="stylesheet" href="css\/app\.css">/, () => '<style>\n' + css + '\n</style>');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, arq) => {
  const js = readFileSync(join(WWW, arq), 'utf8');
  if (js.includes('</script')) { console.error(`${arq} contém "</script": quebraria o arquivo único`); process.exit(1); }
  return '<script>\n' + js + '\n</script>';
});
if (/<script src=|<link rel="stylesheet"/.test(html)) { console.error('sobrou arquivo externo no LotoLab.html'); process.exit(1); }
mkdirSync(join(RAIZ, 'versoes'), { recursive: true });
const htmlVersao = join(RAIZ, 'versoes', `LotoLab-v${versao}.html`);
writeFileSync(htmlVersao, html);
copyFileSync(htmlVersao, join(RAIZ, 'LotoLab.html'));
console.log(`LotoLab.html ${kb(htmlVersao)} -> versoes/LotoLab-v${versao}.html (e LotoLab.html)`);

/* ---------- 5. APK ---------- */
let tamApk = '—';
if (!semApk) {
  passo('APK (a primeira compilação demora alguns minutos)');
  try {
    execFileSync('cmd.exe', ['/c', join(RAIZ, 'gradlew.bat'), 'assembleRelease', '--console=plain', '-q'], {
      cwd: RAIZ, env: { ...process.env, JAVA_HOME }, stdio: ['ignore', 'inherit', 'inherit']
    });
  } catch (e) { console.error('a compilação do APK falhou'); process.exit(1); }
  const gerado = join(RAIZ, 'app/build/outputs/apk/release/app-release.apk');
  if (!existsSync(gerado)) { console.error('a compilação não gerou o APK'); process.exit(1); }
  const apkVersao = join(RAIZ, 'versoes', `LotoLab-v${versao}.apk`);
  copyFileSync(gerado, apkVersao);
  try { copyFileSync(gerado, join(RAIZ, 'LotoLab.apk')); } catch (e) { console.log('(LotoLab.apk da raiz está em uso; a versão ficou em versoes/)'); }
  tamApk = kb(apkVersao);
  console.log(`APK ${tamApk} -> versoes/LotoLab-v${versao}.apk (e LotoLab.apk)`);
} else if (existsSync(join(RAIZ, 'versoes', `LotoLab-v${versao}.apk`))) {
  tamApk = kb(join(RAIZ, 'versoes', `LotoLab-v${versao}.apk`));
}

/* ---------- 6. histórico de versões ---------- */
const lista = join(RAIZ, 'VERSOES.md');
if (!existsSync(lista)) {
  writeFileSync(lista, '# Versões do LotoLab\n\n' +
    'Cada ajuste vira uma versão, gerada por `node gerar.mjs <versao> "o que mudou"`.\n' +
    'Os arquivos ficam em `versoes/`; `LotoLab.apk` e `LotoLab.html` na raiz são sempre os mais novos.\n\n' + CABECALHO);
}
const texto = readFileSync(lista, 'utf8').split('\n').filter((l) => !l.startsWith(`| ${versao} |`)).join('\n');
const corte = texto.indexOf(CABECALHO) + CABECALHO.length;
writeFileSync(lista, texto.slice(0, corte) + `| ${versao} | ${hoje} | ${tamApk} | ${nota.replace(/\|/g, '/')} |\n` + texto.slice(corte));
console.log('VERSOES.md atualizado');

/* ---------- 7. Git ---------- */
if (!semGit) {
  passo('Git');
  const git = (...a) => spawnSync('git', a, { cwd: RAIZ, encoding: 'utf8' });
  if (git('--version').status !== 0 || !existsSync(join(RAIZ, '.git'))) {
    console.log('(sem Git neste projeto: pulei esta parte)');
  } else {
    git('add', '-A');
    const mudou = git('diff', '--cached', '--quiet').status !== 0;
    // refazendo a mesma versão: corrige o commit dela em vez de empilhar outro,
    // a não ser que ele já esteja no GitHub (a master de lá não aceita reescrever)
    const ultimo = git('log', '-1', '--format=%s').stdout.trim();
    const mesma = ultimo.startsWith(`v${versao} `);
    const temGithub = git('remote').stdout.split(/\s+/).includes('origin');
    const jaEnviado = temGithub && /origin\//.test(git('branch', '-r', '--contains', 'HEAD').stdout);
    const corrigir = mesma && !jaEnviado;
    if (mudou) {
      const c = corrigir ? git('commit', '-q', '--amend', '--no-edit') : git('commit', '-q', '-m', `v${versao} — ${nota}`);
      if (c.status !== 0) console.log(c.stdout + c.stderr);
    }
    git('tag', '-f', `v${versao}`);
    console.log(mudou ? `${corrigir ? 'commit da versão corrigido' : 'commit gravado'} e etiqueta v${versao} (git log --oneline mostra o histórico)`
      : `nada mudou no código; etiqueta v${versao} no último commit`);

    /* ---------- 9. GitHub: site + APK na nuvem ---------- */
    if (temGithub && !semPush) {
      passo('GitHub');
      const p1 = git('push', '-q', 'origin', 'HEAD');
      const p2 = p1.status === 0 ? git('push', '-q', '-f', 'origin', `refs/tags/v${versao}`) : p1;
      if (p2.status !== 0) {
        console.log('não consegui enviar para o GitHub (sem internet ou sem login?). A versão ficou só aqui.\n' +
          'Para enviar depois: git push origin HEAD && git push -f origin v' + versao + '\n' + (p2.stderr || ''));
      } else {
        console.log('enviado: o site se atualiza sozinho em ~2 min e o APK aparece em Releases em ~10 min\n' +
          '  https://rhuannascimentorfn-beep.github.io/lotolab/\n' +
          '  https://github.com/rhuannascimentorfn-beep/lotolab/releases');
      }
    }
  }
}
console.log(`\nLotoLab ${versao} pronto.`);
