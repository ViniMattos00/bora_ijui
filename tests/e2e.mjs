// Cenários de ponta a ponta: abre o app num navegador de verdade (Edge ou Chrome, sem janela),
// no tamanho de um celular, e percorre as histórias de usuário de docs/casos-de-uso.md.
// Rodar: npm run test:e2e   (opcional: BROWSER=/caminho/do/chrome)
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyDb, PEOPLE, dayFromNow } from './helpers.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PORT = 5199;
const BASE = `http://localhost:${PORT}/`;
const SHOTS = process.env.SHOTS; // pasta opcional para salvar prints de cada cenário
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const BROWSERS = [
  process.env.BROWSER,
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge',
].filter(Boolean);
const browserPath = BROWSERS.find((p) => existsSync(p));
if (!browserPath) { console.error('Nenhum Chrome/Edge encontrado. Defina BROWSER=/caminho/do/navegador'); process.exit(1); }

/* ---------- servidor e navegador ---------- */
const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DEMO: '1' }, stdio: 'ignore' });
const profileDir = mkdtempSync(join(tmpdir(), 'bora-e2e-'));
const browser = spawn(browserPath, [
  '--headless=new', '--remote-debugging-port=9339', `--user-data-dir=${profileDir}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank',
], { stdio: 'ignore' });

let targets;
for (let i = 0; i < 60 && !targets?.length; i++) {
  try { targets = (await (await fetch('http://127.0.0.1:9339/json/list')).json()).filter((t) => t.type === 'page'); } catch {}
  if (!targets?.length) await sleep(250);
}
for (let i = 0; i < 40; i++) { try { await fetch(BASE); break; } catch { await sleep(150); } }

const ws = new WebSocket(targets[0].webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener('open', r));
let seq = 0;
const waiting = new Map();
const consoleErrors = [];
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  if (m.method === 'Runtime.exceptionThrown') consoleErrors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  if (m.method === 'Fetch.requestPaused') servePaused(m.params);
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') consoleErrors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const cdp = (method, params = {}) => new Promise((r) => { const id = ++seq; waiting.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
await cdp('Page.enable');
await cdp('Runtime.enable');
await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 760, deviceScaleFactor: 2, mobile: true });
await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
// Sem janela, o navegador não dispara eventos de foco; isto liga o foco como num celular de verdade.
await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });

// Modo real (login com senha) sem internet: troca o supabase-js do esm.sh por tests/fake-supabase.js
// e o config.js por um com Supabase "configurado". Ligado só nos cenários de login (realMode()).
const FAKE_SB = readFileSync(join(ROOT, 'tests', 'fake-supabase.js'), 'utf8');
const REAL_CONFIG = `export const CONFIG = { APP_NAME: 'Bora', SUPABASE_URL: 'https://teste.supabase.co', SUPABASE_ANON_KEY: 'chave-de-teste', GOOGLE_LOGIN: false };`;
function servePaused({ requestId, request }) {
  const body = /esm\.sh\//.test(request.url) ? FAKE_SB : /\/js\/config\.js/.test(request.url) ? REAL_CONFIG : null;
  if (body == null) return cdp('Fetch.continueRequest', { requestId });
  return cdp('Fetch.fulfillRequest', {
    requestId, responseCode: 200, body: Buffer.from(body).toString('base64'),
    responseHeaders: [{ name: 'content-type', value: 'text/javascript; charset=utf-8' }, { name: 'access-control-allow-origin', value: '*' }],
  });
}
async function realMode() {
  await cdp('Network.enable');
  await cdp('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp('Network.setBypassServiceWorker', { bypass: true });
  await cdp('Fetch.enable', { patterns: [{ urlPattern: '*esm.sh/*' }, { urlPattern: '*/js/config.js*' }] });
}

/* ---------- ajudantes de interação ---------- */
async function js(expr) {
  const r = await cdp('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error('Erro no navegador: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
  return r.result?.result?.value;
}
const q = (s) => JSON.stringify(s);
async function waitFor(expr, what, timeout = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if (await js(expr)) return; await sleep(80); }
  throw new Error(`Esperava: ${what}`);
}
const exists = (sel) => js(`!!document.querySelector(${q(sel)})`);
const waitSel = (sel, what = sel) => waitFor(`!!document.querySelector(${q(sel)})`, what);
// innerText respeita text-transform (títulos em maiúsculas), então compara sem diferenciar maiúsculas.
const hasText = (text) => `document.body.innerText.toLowerCase().includes(${q(text.toLowerCase())})`;
const waitText = (text, what = `texto "${text}"`) => waitFor(hasText(text), what);
const noText = async (text) => { if (await js(hasText(text))) throw new Error(`Não devia aparecer: "${text}"`); };
async function click(sel, what = sel) {
  await waitSel(sel, what);
  await js(`document.querySelector(${q(sel)}).click()`);
  await sleep(150);
}
async function clickText(sel, text) {
  const expr = `[...document.querySelectorAll(${q(sel)})].find(e => e.innerText.includes(${q(text)}))`;
  await waitFor(`!!(${expr})`, `${sel} com "${text}"`);
  await js(`(${expr}).click()`);
  await sleep(150);
}
async function type(sel, value) {
  await waitSel(sel);
  await js(`(() => { const el = document.querySelector(${q(sel)}); el.focus(); el.value = ${q(value)};
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
}
const lastToast = () => js(`document.querySelector('#toast')?.textContent || ''`);
async function expectToast(re) {
  await waitFor(`(document.querySelector('#toast.show')?.textContent || '').match(${re})`, `aviso ${re}`);
}
async function go(hash, wait = 400) {
  await cdp('Page.navigate', { url: BASE + '?t=' + Date.now() + hash });
  await sleep(wait);
  await waitFor(`!!document.querySelector('main.view')`, 'app carregado');
}
// Começa o cenário com um banco conhecido e logado como `person` (ou deslogado).
async function fresh(db, person) {
  await cdp('Page.navigate', { url: BASE + 'manifest.webmanifest' });
  await sleep(150);
  await js(`localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('bora_db_v1', ${q(JSON.stringify(db))});
    ${person ? `localStorage.setItem('bora_me', ${q(person.id)}); sessionStorage.setItem('bora_me', ${q(person.id)});` : ''}`);
}
async function loginAs(person, hash = '#/') {
  await js(`localStorage.setItem('bora_me', ${q(person.id)}); sessionStorage.setItem('bora_me', ${q(person.id)});`);
  await go(hash);
}
async function shot(name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const r = await cdp('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(SHOTS, name + '.png'), Buffer.from(r.result.data, 'base64'));
}
async function noHorizontalScroll(where) {
  const over = await js('document.documentElement.scrollWidth - window.innerWidth');
  if (over > 1) throw new Error(`${where}: a página rola para o lado (${over}px a mais)`);
}

/* ---------- dados ---------- */
const D2 = dayFromNow(2);
function dbWithRide({ seats = 3, bookings = [], time = '18:00', direction = 'PI', date = D2 } = {}) {
  const db = emptyDb();
  db.rides.push({
    id: 'r1', driver_id: PEOPLE.mot.id, direction, date, time, meeting_point: 'Praça central', dropoff: 'UNIJUÍ',
    seats, price: 10, notes: 'Saio pontualmente', group_id: null, status: 'active', created_at: new Date().toISOString(),
  });
  bookings.forEach(([who, status], i) => db.bookings.push({
    id: 'b' + i, ride_id: 'r1', passenger_id: who.id, status, message: null, created_at: new Date().toISOString(),
  }));
  return db;
}

/* ---------- cenários ---------- */
const results = [];
async function scenario(name, fn) {
  const before = consoleErrors.length;
  try {
    await fn();
    if (consoleErrors.length > before) throw new Error('Erro no console: ' + consoleErrors.slice(before).join(' | '));
    results.push({ name, ok: true });
    console.log(`  ✔ ${name}`);
  } catch (e) {
    results.push({ name, ok: false, err: e.message });
    console.log(`  ✖ ${name}\n      ${e.message}`);
    await shot('FALHA-' + name.slice(0, 40).replace(/[^\w-]+/g, '_'));
  }
}

console.log(`\nNavegador: ${browserPath}\n`);

await scenario('E01 Primeiro acesso: cria perfil com validação do WhatsApp', async () => {
  await fresh(emptyDb(), null);
  await go('#/');
  await waitText('Entrar com Google');
  await shot('e01-login');
  await click('[data-action="local-start"]');
  await waitText('Crie seu perfil');
  await type('input[name=name]', 'Teste Silva');
  await js(`document.querySelector('input[name=terms]').checked = true`);
  await js(`document.querySelector('#profileForm').requestSubmit()`);
  await sleep(200);
  await waitText('Crie seu perfil', 'continua no cadastro sem WhatsApp');
  await type('input[name=phone]', '+55 55 99876-5432');
  const shown = await js(`document.querySelector('input[name=phone]').value`);
  if (shown !== '(55) 99876-5432') throw new Error(`máscara do telefone: "${shown}"`);
  await js(`document.querySelector('#profileForm').requestSubmit()`);
  await waitText('Oi, Teste');
  await noHorizontalScroll('Início');
});

await scenario('E02 Passageiro encontra a carona pelo link do grupo e pede lugar', async () => {
  await fresh(dbWithRide(), PEOPLE.ana);
  await go('#/carona/r1', 700);
  await waitText('Pedir lugar');
  await waitText('Praça central');
  await shot('e02-detalhe');
  await click('[data-action="book"]');
  await waitText('Pedido enviado');
  const wa = await js(`[...document.querySelectorAll('.sheet a.btn.wa')].map(a => a.href)[0] || ''`);
  if (!wa.startsWith('https://wa.me/5555999990001?text=')) throw new Error('botão do WhatsApp do motorista: ' + wa);
  await go('#/viagens');
  await waitText('Aguardando');
});

await scenario('E03 Motorista vê o aviso, aceita, e o passageiro recebe a novidade', async () => {
  await fresh(dbWithRide({ bookings: [[PEOPLE.ana, 'pending']] }), PEOPLE.mot);
  await go('#/');
  await waitFor(`document.querySelector('.tabbar .badge')?.textContent === '1'`, 'número 1 na aba Viagens');
  await go('#/viagens');
  await waitText('Pedindo lugar na sua carona');
  await shot('e03-motorista');
  await click('.pend [data-status="accepted"]');
  await expectToast(/Lugar confirmado/);
  await loginAs(PEOPLE.ana, '#/');
  await waitFor(`document.querySelector('.tabbar .badge')?.textContent === '1'`, 'novidade para a passageira');
  await go('#/viagens');
  await waitText('Confirmado');
  await waitSel('.card.trip.new', 'viagem destacada como novidade');
  await go('#/');
  await waitFor(`!document.querySelector('.tabbar .badge')`, 'novidade marcada como vista');
});

await scenario('E04 Carona lotada: não dá para aceitar além dos lugares', async () => {
  await fresh(dbWithRide({ seats: 1, bookings: [[PEOPLE.ana, 'pending'], [PEOPLE.beto, 'pending']] }), PEOPLE.mot);
  await go('#/viagens');
  await click('.pend [data-status="accepted"]');
  await expectToast(/Lugar confirmado/);
  await waitFor(`document.querySelectorAll('.pend').length === 1 && document.querySelector('.pend [data-status="accepted"]').disabled`,
    'botão de aceitar desativado quando lota');
  await loginAs(PEOPLE.caio, '#/carona/r1');
  await waitText('Carona lotada');
});

await scenario('E05 Oferecer carona: valida e publica, com mensagem pronta para o grupo', async () => {
  await fresh(emptyDb(), PEOPLE.mot);
  await go('#/oferecer');
  await waitText('Oferecer carona');
  await noHorizontalScroll('Oferecer');
  await click('[data-action="publish-ride"]');
  await expectToast(/horário/);
  await click('[data-action="draft-set"][data-k="dir"][data-v="PI"]');
  await click(`[data-action="draft-set"][data-k="date"][data-v="${D2}"]`);
  await click('[data-action="draft-set"][data-k="time"][data-v="07:00"]');
  await click('[data-action="publish-ride"]');
  await expectToast(/ponto de saída/);
  await type('[data-field=meeting]', 'Rodoviária');
  await click('[data-action="draft-toggle"][data-k="repeat"]');
  await waitText('Vai criar 4 caronas');
  await click('[data-action="publish-ride"]');
  await waitText('4 caronas publicadas!');
  const text = await js(`document.querySelector('.bubble').innerText`);
  if (!/Carona Panambi → Ijuí/.test(text) || !/Rodoviária/.test(text) || !/#\/carona\//.test(text)) throw new Error('mensagem do grupo: ' + text);
  await shot('e05-publicada');
});

await scenario('E06 Motorista não consegue publicar duas caronas no mesmo horário', async () => {
  await fresh(dbWithRide({ time: '18:00' }), PEOPLE.mot);
  await go('#/oferecer');
  await click(`[data-action="draft-set"][data-k="date"][data-v="${D2}"]`);
  await type('[data-field=time]', '18:20');
  await type('[data-field=meeting]', 'Centro');
  await click('[data-action="publish-ride"]');
  await expectToast(/Você já tem uma carona às 18:00/);
});

await scenario('E07 Motorista cancela; passageira confirmada fica sabendo', async () => {
  await fresh(dbWithRide({ bookings: [[PEOPLE.ana, 'accepted']] }), PEOPLE.mot);
  await go('#/carona/r1', 700);
  await click('[data-action="cancel-ride"]');
  await waitText('1 pessoa confirmada');
  await clickText('[data-choice]', 'Sim, cancelar');
  await expectToast(/Carona cancelada/);
  await loginAs(PEOPLE.ana, '#/viagens');
  await waitText('Cancelada');
  await click('.card.trip');
  await waitText('cancelou esta carona');
  await noText('Pedir lugar');
});

await scenario('E08 Pedido de carona aparece para quem tem lugar; sem carona no dia, oferecer lugar abre o formulário e gera o convite', async () => {
  await fresh(emptyDb(), PEOPLE.ana);
  await go('#/pedir');
  await click(`[data-action="draft-set"][data-k="date"][data-v="${D2}"]`);
  await click('[data-action="draft-set"][data-k="dir"][data-v="IP"]');
  await type('[data-field=from]', '21:00');
  await type('[data-field=to]', '20:00');
  await click('[data-action="publish-request"]');
  await expectToast(/antes do inicial/);
  await type('[data-field=to]', '22:30');
  await click('[data-action="publish-request"]');
  await waitText('Pedido publicado!');
  await loginAs(PEOPLE.mot, `#/pedidos/IP/${D2}`);
  await waitText('entre 21:00 e 22:30');
  await shot('e08-pedidos');
  await click('.req [data-action="offer-seat"]');
  await waitText('manda o convite pra Ana', 'formulário avisa do convite');
  const pre = await js(`({ time: document.querySelector('[data-field=time]').value,
    dirOn: !!document.querySelector('[data-action="draft-set"][data-k="dir"][data-v="IP"].on') })`);
  if (pre.time !== '21:00' || !pre.dirOn) throw new Error('formulário preenchido com o pedido: ' + JSON.stringify(pre));
  await type('[data-field=meeting]', 'UNIJUÍ');
  await click('[data-action="publish-ride"]');
  await waitText('Convite pronto!');
  const href = await js(`document.querySelector('.share a.btn.wa')?.href || ''`);
  if (!href.startsWith('https://wa.me/5555999990003?text=')) throw new Error('WhatsApp de quem pediu: ' + href);
  if (!/#\/carona\/[\w-]+/.test(decodeURIComponent(href))) throw new Error('mensagem sem o link da carona: ' + decodeURIComponent(href));
  await shot('e08-convite');
  await js(`document.querySelector('.sheet-backdrop').click()`);
  await waitText('Convite enviado', 'pedido marcado como convidado');
});

await scenario('E09 Segurança: nome com código malicioso é mostrado como texto', async () => {
  const db = dbWithRide();
  db.profiles.find((p) => p.id === PEOPLE.mot.id).name = '<img src=x onerror="window.__xss=1">Marta';
  await fresh(db, PEOPLE.ana);
  await go('#/carona/r1', 700);
  await waitText('<img src=x');
  if (await js('window.__xss === 1')) throw new Error('script injetado executou');
});

await scenario('E10 Link de carona que não existe mostra aviso amigável', async () => {
  await fresh(emptyDb(), PEOPLE.ana);
  await go('#/carona/nao-existe', 700);
  await waitText('Carona não encontrada');
});

await scenario('E11 Telas principais cabem em celular pequeno (360px) sem rolar para o lado', async () => {
  await fresh(dbWithRide({ bookings: [[PEOPLE.ana, 'pending']] }), PEOPLE.mot);
  for (const [hash, name] of [['#/', 'Caronas'], ['#/pedidos', 'Pedidos'], ['#/viagens', 'Viagens'], ['#/perfil', 'Perfil'], ['#/pedir', 'Pedir']]) {
    await go(hash);
    await sleep(200);
    await noHorizontalScroll(name);
  }
});

await scenario('E12 Passageira com lugar confirmado não pede lugar em outra carona no mesmo horário', async () => {
  const db = dbWithRide({ bookings: [[PEOPLE.ana, 'accepted']] });
  db.rides.push({ ...db.rides[0], id: 'r2', driver_id: PEOPLE.mot2.id, time: '18:30' });
  await fresh(db, PEOPLE.ana);
  await go('#/carona/r2', 700);
  await click('[data-action="book"]');
  await expectToast(/já tem lugar confirmado/);
});

await scenario('E13 "Como funciona" e "Instalar no celular" mostram o texto corrido, sem quebrar palavra por palavra', async () => {
  await fresh(emptyDb(), PEOPLE.ana);
  for (const action of ['how', 'install']) {
    await go('#/perfil');
    await click(`[data-action="${action}"]`);
    await waitSel('.sheet .steps li');
    // Com o defeito antigo, cada palavra virava uma linha e o primeiro passo passava de 300px de altura.
    const tallest = await js(`Math.max(...[...document.querySelectorAll('.sheet .steps li')].map(li => li.getBoundingClientRect().height))`);
    if (tallest > 110) throw new Error(`${action}: passo com ${Math.round(tallest)}px de altura (texto quebrado)`);
  }
  await shot('e13-como-funciona');
});

await scenario('E14 "Pedir carona" e "Oferecer carona" ficam à vista nas abas Caronas e Pedidos, com ou sem caronas', async () => {
  await fresh(dbWithRide(), PEOPLE.ana);
  for (const hash of ['#/carona/r1', '#/pedidos']) {
    for (const [action, title] of [['go-request', 'Pedir carona'], ['go-offer', 'Oferecer carona']]) {
      await go(hash, 700);
      await js(`document.querySelector('.sheet-wrap') && document.querySelector('[data-dismiss]').click()`);
      await sleep(350);
      const visible = await js(`(() => { const b = document.querySelector('.quick [data-action="${action}"]');
        if (!b) return false; const r = b.getBoundingClientRect(); return r.width > 100 && r.bottom <= innerHeight; })()`);
      if (!visible) throw new Error(`${hash}: botão "${title}" não está visível sem rolar`);
      await click(`.quick [data-action="${action}"]`);
      await waitFor(`document.querySelector('.topbar h1')?.textContent === ${q(title)}`, `abrir "${title}"`);
    }
  }
  await go('#/');
  await shot('e14-inicio');
});

await scenario('E15 Pedir carona: as sugestões de horário preenchem o campo ativo ("A partir de" ou "Até")', async () => {
  await fresh(emptyDb(), PEOPLE.ana);
  await go('#/pedir');
  await click(`[data-action="draft-set"][data-k="date"][data-v="${D2}"]`);
  await click('[data-action="draft-set"][data-k="dir"][data-v="PI"]');
  const val = (f) => js(`document.querySelector('[data-field=${f}]').value`);
  // 1) Primeira sugestão vai para "A partir de" e o foco passa para "Até".
  await click('#timeChips [data-v="06:40"]');
  if (await val('from') !== '06:40') throw new Error('"A partir de" não recebeu 06:40');
  await waitFor(`document.querySelector('#chipsFor b')?.textContent === 'Até'`, 'sugestões para "Até"');
  if (!(await js(`document.querySelector('#timeChips [data-v="06:40"]').disabled`))) throw new Error('horário antes do início devia ficar desativado no "Até"');
  // 2) Segunda sugestão vai para "Até".
  await click('#timeChips [data-v="07:00"]');
  if (await val('to') !== '07:00' || await val('from') !== '06:40') throw new Error('"Até" não recebeu 07:00');
  // 3) Tocando em "A partir de", as sugestões voltam a preencher ele, sem mexer no "Até".
  await js(`document.querySelector('[data-field=from]').focus()`);
  await waitFor(`document.querySelector('#chipsFor b')?.textContent === 'A partir de'`, 'sugestões para "A partir de"');
  await click('#timeChips [data-v="06:40"]');
  if (await val('from') !== '06:40' || await val('to') !== '07:00') throw new Error('trocou o campo errado');
  // 4) Tocando em "Até" (com o foco nele), a sugestão vai para o "Até".
  await js(`document.querySelector('[data-field=to]').focus()`);
  await waitFor(`document.querySelector('#chipsFor b')?.textContent === 'Até'`, 'sugestões para "Até"');
  await click('#timeChips [data-v="12:30"]');
  if (await val('to') !== '12:30' || await val('from') !== '06:40') throw new Error('sugestão com foco no "Até" foi para o lugar errado');
  await shot('e15-horarios');
});

const askRide = (db, who, over = {}) => db.requests.push({
  id: 'q-' + who.id, user_id: who.id, direction: 'PI', date: D2, time_from: '17:30', time_to: '18:30', notes: null,
  created_at: new Date().toISOString(), ...over,
});

await scenario('E20 Convite: quem pediu carona vê o convite, abre o link, aceita e fica confirmado', async () => {
  const db = dbWithRide({ bookings: [[PEOPLE.ana, 'offered']] });
  askRide(db, PEOPLE.ana);
  await fresh(db, PEOPLE.ana);
  await go('#/');
  await waitFor(`document.querySelector('.tabbar .badge')?.textContent === '1'`, 'convite conta na aba Viagens');
  await go('#/viagens');
  await waitText('Te ofereceram lugar');
  await go('#/carona/r1', 700);
  await waitText('te ofereceu um lugar');
  await shot('e20-convite');
  await click('[data-action="answer-offer"][data-v="yes"]');
  await expectToast(/Lugar confirmado/);
  await waitText('Lugar confirmado!');
  await go('#/viagens');
  await waitText('Confirmado');
  await noText('Te ofereceram lugar');
  await noText('Seus pedidos de carona');
  await waitFor(`!document.querySelector('.tabbar .badge')`, 'sem número na aba depois de aceitar');
});

await scenario('E21 Motorista com carona no dia escolhe a carona; quem já tinha pedido lugar é confirmado; convite pode ser retirado', async () => {
  const db = dbWithRide({ bookings: [[PEOPLE.caio, 'pending']] });
  askRide(db, PEOPLE.beto);
  askRide(db, PEOPLE.caio, { time_from: '18:00', time_to: null });
  await fresh(db, PEOPLE.mot);
  await go(`#/pedidos/PI/${D2}`);
  await waitText('Beto Passageiro');
  await js(`[...document.querySelectorAll('.req')].find(e => e.innerText.includes('Beto')).querySelector('[data-action="offer-seat"]').click()`);
  await waitText('Em qual carona sua?');
  await clickText('[data-choice]', '18:00');
  await waitText('Convite pronto!');
  await js(`document.querySelector('.sheet-backdrop').click()`);
  await sleep(350);
  // Caio já tinha pedido lugar nessa carona: oferecer confirma direto.
  await js(`[...document.querySelectorAll('.req')].find(e => e.innerText.includes('Caio')).querySelector('[data-action="offer-seat"]').click()`);
  await clickText('[data-choice]', '18:00');
  await waitText('já tinha pedido lugar: confirmado');
  await js(`document.querySelector('.sheet-backdrop').click()`);
  await sleep(350);
  await go('#/carona/r1', 700);
  await waitText('Convidados');
  await waitText('Confirmados (1/3)');
  await click('[data-action="withdraw-offer"]');
  await clickText('[data-choice]', 'Retirar convite');
  await expectToast(/Convite retirado/);
  await waitFor(`!${hasText('Convidados')}`, 'convite some da carona');
});

await scenario('E22 Convite aberto por quem ainda não entrou: depois do cadastro, abre a carona do link', async () => {
  await fresh(dbWithRide(), null);
  await go('#/carona/r1');
  await waitText('Entrar com Google');
  await click('[data-action="local-start"]');
  await waitText('Crie seu perfil');
  await type('input[name=name]', 'Nova Pessoa');
  await type('input[name=phone]', '(55) 99876-5432');
  await js(`document.querySelector('input[name=terms]').checked = true`);
  await js(`document.querySelector('#profileForm').requestSubmit()`);
  await waitText('Pedir lugar', 'abriu a carona do link');
  await waitText('Praça central');
});

/* ---------- login com e-mail e senha (modo real, Supabase simulado) ---------- */
await realMode();
const EMAIL = 'ana@teste.com';
// Começa deslogado. `withAccount`: Ana já tem conta (senha "segredo1") e perfil.
async function freshReal({ withAccount = false, confirm = false } = {}) {
  await cdp('Page.navigate', { url: BASE + 'manifest.webmanifest' });
  await sleep(150);
  const st = { users: {}, profiles: {}, session: null, resets: [] };
  if (withAccount) {
    st.users[EMAIL] = { id: PEOPLE.ana.id, password: 'segredo1', confirmed: true };
    st.profiles[PEOPLE.ana.id] = { id: PEOPLE.ana.id, name: 'Ana Paula', phone: '(55) 99999-0001' };
  }
  await js(`localStorage.clear(); sessionStorage.clear(); localStorage.setItem('fake_sb', ${q(JSON.stringify(st))});
    ${confirm ? "localStorage.setItem('fake_sb_confirm', '1');" : ''}`);
}
const fakeState = () => js(`JSON.parse(localStorage.getItem('fake_sb'))`);
async function submitLogin(email, password) {
  await type('#passForm input[name=email]', email);
  await type('#passForm input[name=password]', password);
  await js(`document.querySelector('#passForm').requestSubmit()`);
}
const HOME = 'Encontre uma carona';

await scenario('E16 Criar conta com e-mail e senha: senha curta avisa; depois cria o perfil e chega no início', async () => {
  await freshReal();
  await go('#/');
  await waitSel('#passForm', 'formulário de e-mail e senha');
  await noText('Entrar com Google');
  await shot('e16-login');
  await click('[data-action="login-tab"][data-tab="signup"]');
  await waitFor(`document.querySelector('#passForm').dataset.tab === 'signup'`, 'aba Criar conta');
  await submitLogin('nova@teste.com', '123');
  await expectToast('/pelo menos 6/');
  await type('#passForm input[name=password]', 'minhasenha');
  // O olho mostra a senha digitada.
  await click('[data-action="toggle-pass"]');
  if (await js(`document.querySelector('#passForm input[name=password]').type`) !== 'text') throw new Error('o olho não mostrou a senha');
  await js(`document.querySelector('#passForm').requestSubmit()`);
  await waitText('Crie seu perfil');
  await type('input[name=name]', 'Nova Pessoa');
  await type('input[name=phone]', '55 99876-5432');
  await js(`document.querySelector('input[name=terms]').checked = true`);
  await js(`document.querySelector('#profileForm').requestSubmit()`);
  await waitText(HOME);
});

await scenario('E17 Entrar: senha errada avisa sem sair da tela; com a senha certa vai direto ao início; sair volta ao login', async () => {
  await freshReal({ withAccount: true });
  await go('#/');
  await submitLogin(EMAIL, 'errada');
  await expectToast('/E-mail ou senha incorretos/');
  if (await js(`document.querySelector('#passForm input[name=email]').value`) !== EMAIL) throw new Error('perdeu o e-mail digitado');
  await submitLogin('  ANA@teste.com ', 'segredo1');
  await waitText(HOME);
  await go('#/perfil');
  await click('[data-action="logout"]');
  await clickText('.sheet button', 'Sair');
  await waitSel('#passForm', 'tela de login depois de sair');
});

await scenario('E18 Esqueci minha senha: envia o link, o link abre "Crie uma senha nova" e a senha nova passa a valer', async () => {
  await freshReal({ withAccount: true });
  await go('#/');
  await type('#passForm input[name=email]', EMAIL);
  await click('[data-action="login-forgot"]');
  await waitSel('#forgotForm');
  if (await js(`document.querySelector('#forgotForm input[name=email]').value`) !== EMAIL) throw new Error('não aproveitou o e-mail digitado');
  await js(`document.querySelector('#forgotForm').requestSubmit()`);
  await waitText('Enviamos um link');
  if (!(await fakeState()).resets.includes(EMAIL)) throw new Error('não pediu o e-mail de recuperação');
  // Abre o link do e-mail.
  await go(`#access_token=${encodeURIComponent(EMAIL)}&type=recovery`);
  await waitText('Crie uma senha nova');
  if (/access_token/.test(await js('location.href'))) throw new Error('o token ficou no endereço');
  await shot('e18-senha-nova');
  await type('#newPassForm input[name=password]', 'abc');
  await js(`document.querySelector('#newPassForm').requestSubmit()`);
  await expectToast('/pelo menos 6/');
  await type('#newPassForm input[name=password]', 'novaSenha1');
  await js(`document.querySelector('#newPassForm').requestSubmit()`);
  await expectToast('/Senha nova salva/');
  await waitText(HOME);
  if ((await fakeState()).users[EMAIL].password !== 'novaSenha1') throw new Error('a senha não foi trocada');
});

await scenario('E19 Conta com confirmação de e-mail: avisa para abrir o link; antes disso não entra; e-mail repetido avisa', async () => {
  await freshReal({ confirm: true });
  await go('#/');
  await click('[data-action="login-tab"][data-tab="signup"]');
  await submitLogin(EMAIL, 'segredo1');
  await waitText('link de confirmação');
  await click('[data-action="login-tab"][data-tab="signin"]');
  await submitLogin(EMAIL, 'segredo1');
  await expectToast('/confirmar o e-mail/');
  await click('[data-action="login-tab"][data-tab="signup"]');
  await submitLogin(EMAIL, 'outrasenha');
  await expectToast('/já tem conta/');
});

/* ---------- resultado ---------- */
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} de ${results.length} cenários passaram.`);
ws.close();
browser.kill();
server.kill();
await sleep(300);
try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
process.exit(failed.length ? 1 : 0);
