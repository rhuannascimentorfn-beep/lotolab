/* Chrome sem janela, controlado pelo protocolo de depuração (CDP). Sem
   dependência: o Node 25 já traz WebSocket e fetch. Perfil próprio dentro de
   testes/, para não mexer no Chrome de ninguém. Veio do Bonan (testes/telas). */
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PERFIL = path.join(__dirname, '.perfil-chrome');

async function abrir(porta) {
  porta = porta || 9344;
  try { fs.rmSync(PERFIL, { recursive: true, force: true }); } catch (e) { /* sobra de um teste anterior */ }
  const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + porta, '--user-data-dir=' + PERFIL, '--window-size=412,915',
    '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });
  let alvo = null;
  for (let i = 0; i < 80 && !alvo; i++) {
    await new Promise((r) => setTimeout(r, 250));
    try {
      const lista = await (await fetch('http://127.0.0.1:' + porta + '/json/list')).json();
      alvo = lista.find((x) => x.type === 'page');
    } catch (e) { /* subindo */ }
  }
  if (!alvo) throw new Error('chrome não subiu');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, erro) => { ws.onopen = ok; ws.onerror = erro; });
  let id = 0;
  const espera = new Map();
  const erros = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && espera.has(d.id)) { espera.get(d.id)(d); espera.delete(d.id); return; }
    if (d.method === 'Runtime.exceptionThrown') {
      const x = d.params.exceptionDetails;
      erros.push('EXCEÇÃO: ' + ((x.exception && x.exception.description) || x.text) + ' @' + x.lineNumber);
    }
    if (d.method === 'Runtime.consoleAPICalled' && (d.params.type === 'error' || d.params.type === 'warning')) {
      erros.push('CONSOLE ' + d.params.type + ': ' + d.params.args.map((a) => a.value || a.description).join(' '));
    }
    if (d.method === 'Log.entryAdded' && d.params.entry.level === 'error') {
      erros.push('LOG: ' + d.params.entry.text + ' ' + (d.params.entry.url || ''));
    }
  };
  const cmd = (method, params) => new Promise((ok) => {
    const n = ++id;
    espera.set(n, ok);
    ws.send(JSON.stringify({ id: n, method, params: params || {} }));
  });
  await cmd('Runtime.enable');
  await cmd('Log.enable');
  await cmd('Page.enable');

  const api = {
    erros,
    cmd,
    async tela(largura, altura, celular) {
      await cmd('Emulation.setDeviceMetricsOverride', { width: largura, height: altura, deviceScaleFactor: celular ? 2 : 1, mobile: !!celular });
      await cmd('Emulation.setTouchEmulationEnabled', { enabled: !!celular });
    },
    async tema(escuro) {
      await cmd('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: escuro ? 'dark' : 'light' }] });
    },
    async ir(url) {
      await cmd('Page.navigate', { url });
      await new Promise((r) => setTimeout(r, 400));
      for (let i = 0; i < 80; i++) {
        const r = await cmd('Runtime.evaluate', { returnByValue: true, expression:
          "document.readyState==='complete'&&!!(window.LL&&LL.app)&&document.querySelector('main section:not([hidden])').children.length>0" });
        if (r.result && r.result.result && r.result.result.value) break;
        await new Promise((ok) => setTimeout(ok, 250));
      }
      await new Promise((r) => setTimeout(r, 600));
    },
    async js(expr) {
      const r = await cmd('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
      if (r.result && r.result.exceptionDetails) {
        throw new Error('js: ' + (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description));
      }
      return r.result && r.result.result ? r.result.result.value : undefined;
    },
    /* foto da página inteira (rola junto) */
    async foto(arquivo, inteira) {
      await new Promise((r) => setTimeout(r, 300));
      let params = { format: 'png' };
      if (inteira) {
        const m = await cmd('Page.getLayoutMetrics');
        const c = m.result.cssContentSize || m.result.contentSize;
        const v = m.result.cssLayoutViewport || m.result.layoutViewport;
        params = { format: 'png', captureBeyondViewport: true,
          clip: { x: 0, y: 0, width: v.clientWidth, height: Math.min(c.height, 7000), scale: 1 } };
      }
      const r = await cmd('Page.captureScreenshot', params);
      fs.writeFileSync(arquivo, Buffer.from(r.result.data, 'base64'));
      return arquivo;
    },
    async fechar() {
      try { ws.close(); } catch (e) { /* já fechado */ }
      try { execFileSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore' }); }
      catch (e) { try { proc.kill(); } catch (x) { /* nada */ } }
      for (let i = 0; i < 10; i++) {
        await new Promise((r) => setTimeout(r, 300));
        try { fs.rmSync(PERFIL, { recursive: true, force: true }); return; } catch (e) { /* ainda preso */ }
      }
    }
  };
  return api;
}

module.exports = { abrir };
