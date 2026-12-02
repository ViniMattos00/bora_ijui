import { api } from './store.js';
import { CONFIG } from './config.js';
import { departed, phoneDigits, LIST_GRACE_MIN } from './rules.js';

const APP = CONFIG.APP_NAME || 'Bora';

/* ============================== utilidades ============================== */

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const uuid = () => globalThis.crypto?.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => ymd(new Date());
const tomorrow = () => ymd(addDays(new Date(), 1));

const WD_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WD_LONG = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

function dayLabel(s, long = false) {
  const d = parseYmd(s);
  const rel = s === today() ? 'Hoje' : s === tomorrow() ? 'Amanhã' : '';
  if (!long) return rel || `${WD_SHORT[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  const full = `${WD_LONG[d.getDay()]}, ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
  return rel ? `${rel} · ${full.toLowerCase()}` : full;
}
const dateShort = (s) => { const d = parseYmd(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };

const money = (v) => {
  const n = Number(v) || 0;
  if (n <= 0) return 'Grátis';
  return 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 });
};

const DIRS = { PI: { from: 'Panambi', to: 'Ijuí' }, IP: { from: 'Ijuí', to: 'Panambi' } };
const PLACES = {
  Panambi: ['Centro', 'Rodoviária', 'Praça central'],
  'Ijuí': ['UNIJUÍ', 'Centro', 'Rodoviária'],
};
const QUICK_TIMES = { PI: ['06:40', '07:00', '12:30', '17:30', '18:00'], IP: ['12:00', '17:00', '21:00', '22:30', '22:40'] };

// Carona some da lista 20 min depois do horário de saída.
const rideOver = (r) => departed(r.date, r.time, LIST_GRACE_MIN);
const reqOver = (q) => departed(q.date, q.time_to || q.time_from);

const accepted = (r) => (r.bookings || []).filter((b) => b.status === 'accepted');
const pendings = (r) => (r.bookings || []).filter((b) => b.status === 'pending');
const invitesOf = (r) => (r.bookings || []).filter((b) => b.status === 'offered');
const seatsLeft = (r) => Math.max(0, r.seats - accepted(r).length);

const firstName = (n) => (n || '').trim().split(/\s+/)[0] || '';
const initials = (n) => {
  const p = (n || '?').trim().split(/\s+/);
  return ((p[0]?.[0] || '') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
};
const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };
const courseLine = (p) => [p?.course, p?.institution].filter(Boolean).join(' · ');

function avatar(p, size = 40) {
  if (p?.avatar_url && /^https:\/\//.test(p.avatar_url)) {
    return `<img class="av" style="--s:${size}px" src="${esc(p.avatar_url)}" alt="" referrerpolicy="no-referrer">`;
  }
  return `<span class="av" style="--s:${size}px;--h:${hue(p?.id || p?.name)}" aria-hidden="true">${esc(initials(p?.name))}</span>`;
}

const waLink = (phone, text) => `https://wa.me/55${phoneDigits(phone)}?text=${encodeURIComponent(text)}`;
const waShare = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
function formatPhone(v) {
  const raw = String(v || '');
  // Colou com +55 ou 55 na frente? Remove o código do país.
  const d = (raw.trim().startsWith('+') || raw.replace(/\D/g, '').length > 11 ? phoneDigits(raw) : raw.replace(/\D/g, '')).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
const appUrl = (path = '') => location.origin + location.pathname + '#/' + path;
const vibrate = (ms = 12) => navigator.vibrate?.(ms);

/* ============================== ícones ============================== */

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  car: '<path d="M5 17H3v-4l2-5.2A2 2 0 0 1 6.9 6.5h10.2A2 2 0 0 1 19 7.8l2 5.2v4h-2"/><path d="M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/><path d="M3 13h18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  list: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7 13h4M7 17h7"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-4 0v5M14 10V4a2 2 0 0 0-4 0v6M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15"/>',
  swap: '<path d="M7 3v18M7 21l-3.5-3.5M7 21l3.5-3.5M17 21V3M17 3l-3.5 3.5M17 3l3.5 3.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  share: '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  chev: '<path d="m9 5 7 7-7 7"/>',
  repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  logout: '<path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3"/>',
  chat: '<path d="M20.5 11.5a8.5 8.5 0 0 1-12.4 7.6L3.5 20.5l1.4-4.4A8.5 8.5 0 1 1 20.5 11.5z"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M11 18h2"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
};
const icon = (n, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

const LOGO = `<svg viewBox="0 0 48 48" aria-hidden="true"><rect width="48" height="48" rx="14" fill="url(#lg)"/><defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22c96f"/><stop offset="1" stop-color="#0a7438"/></linearGradient></defs><g fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 18h24l-6-6"/><path d="M36 30H12l6 6"/></g></svg>`;

/* ============================== toast e sheets ============================== */

function toast(msg, type = '') {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = msg;
  // Com um sheet aberto o toast vai para o topo, para não cobrir os botões.
  t.className = `toast ${type} ${sheets.length ? 'top' : $('.tabbar') ? '' : 'low'}`;
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2800);
}

const sheets = [];
function openSheet(html, { onClose, cls = '' } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet-backdrop" data-dismiss></div>
    <div class="sheet ${cls}" role="dialog" aria-modal="true">
      <div class="sheet-grab"><span></span></div>
      <div class="sheet-body">${html}</div>
    </div>`;
  document.body.append(wrap);
  document.body.classList.add('locked');
  requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));

  const sheet = $('.sheet', wrap);
  const body = $('.sheet-body', wrap);
  const handle = {
    wrap, body,
    set(h) { body.innerHTML = h; },
    close() {
      if (wrap.closing) return;
      wrap.closing = true;
      wrap.classList.remove('open');
      sheet.style.transform = '';
      sheets.splice(sheets.indexOf(handle), 1);
      if (!sheets.length) document.body.classList.remove('locked');
      setTimeout(() => wrap.remove(), 300);
      onClose?.();
    },
  };
  wrap.addEventListener('click', (e) => {
    if (e.target.closest('[data-dismiss]')) handle.close();
  });

  // Arrastar para baixo fecha (como nos apps nativos).
  let y0 = null, dy = 0;
  sheet.addEventListener('touchstart', (e) => {
    if (body.scrollTop > 0 && !e.target.closest('.sheet-grab')) return;
    y0 = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none';
  }, { passive: true });
  sheet.addEventListener('touchmove', (e) => {
    if (y0 == null) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    sheet.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  sheet.addEventListener('touchend', () => {
    if (y0 == null) return;
    sheet.style.transition = '';
    if (dy > 110) handle.close(); else sheet.style.transform = '';
    y0 = null;
  });

  sheets.push(handle);
  return handle;
}
const closeAllSheets = () => [...sheets].forEach((s) => s.close());
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && sheets.length) sheets[sheets.length - 1].close();
  if (e.key === 'Enter' && e.target.matches('[data-action][tabindex]')) e.target.click();
});

// Pergunta com opções em um sheet. Resolve com o value escolhido ou null.
function choose({ title, text = '', options }) {
  return new Promise((resolve) => {
    let done = false;
    const sh = openSheet(`<div class="choice">
        <h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}
        <div class="choice-list">
          ${options.map((o, i) => `<button class="btn ${o.cls || 'soft'} block lg" data-choice="${i}">${o.html || esc(o.label)}</button>`).join('')}
          <button class="btn ghost block" data-choice="-1">Voltar</button>
        </div></div>`, { onClose: () => { if (!done) resolve(null); } });
    sh.body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-choice]');
      if (!b) return;
      done = true;
      const i = Number(b.dataset.choice);
      sh.close();
      resolve(i < 0 ? null : options[i].value);
    });
  });
}

/* ============================== estado ============================== */

const state = {
  dir: sessionStorage.getItem('bora_dir') || (new Date().getHours() < 15 ? 'PI' : 'IP'),
  date: today(),
  feed: null,
  trips: null,
  pending: 0,
  newIds: new Set(),
  swapAnim: false,
};
let view = '';
let draft = null;
let navigated = false;
let afterNav = null; // algo para abrir depois da próxima navegação (ex.: sheet de compartilhar)
let currentRide = null; // sheet de detalhes aberto
let offerFor = null; // pedido de carona que o próximo "Oferecer carona" vai atender (convite)
let installPrompt = null;

const me = () => api.getUser();

function setDir(d) { state.dir = d; sessionStorage.setItem('bora_dir', d); }

async function loadFeed() {
  const from = today(), to = ymd(addDays(new Date(), 13));
  const [feed, trips] = await Promise.all([api.feed({ from, to }), api.myTrips()]);
  state.feed = feed;
  state.trips = trips;
  state.pending = badgeCount(trips);
}

/* Novidades para o passageiro: pedido aceito, recusado ou carona cancelada.
   Guardamos o último status visto de cada reserva para mostrar o número na aba Viagens. */
const SEEN_KEY = 'bora_seen';
const seenMap = () => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); } catch { return {}; } };
const newsSig = (b) => (b.ride.status === 'cancelled' ? 'ride-cancelled' : b.status);
const isNews = (b, seen) => !['pending', 'offered'].includes(newsSig(b)) && seen[b.id] !== newsSig(b);
// Convites de carona esperando a minha resposta (contam no número da aba até eu responder).
const openInvites = (t) => (t?.riding || []).filter((b) => b.status === 'offered' && b.ride.status === 'active' && !rideOver(b.ride));
function badgeCount(t) {
  if (!t) return 0;
  const seen = seenMap();
  const pend = t.driving.filter((r) => !rideOver(r)).reduce((n, r) => n + pendings(r).length, 0);
  const news = t.riding.filter((b) => !rideOver(b.ride) && isNews(b, seen)).length;
  return pend + news + openInvites(t).length;
}
// Eu mesmo aceitei o convite: não precisa aparecer como novidade.
function markSeen(id, sig) {
  const seen = seenMap();
  seen[id] = sig;
  localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
}
// Marca as novidades como vistas, mas mantém o destaque enquanto a pessoa está na tela.
function takeNews(t) {
  const seen = seenMap();
  t.riding.forEach((b) => { if (isNews(b, seen)) state.newIds.add(b.id); seen[b.id] = newsSig(b); });
  localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
}

function feedItems(kind, date = state.date) {
  const src = kind === 'rides' ? state.feed?.rides : state.feed?.requests;
  return (src || [])
    .filter((x) => x.direction === state.dir && x.date === date && !(kind === 'rides' ? rideOver(x) : reqOver(x)))
    .sort((a, b) => (a.time || a.time_from).localeCompare(b.time || b.time_from));
}

/* ============================== layout ============================== */

let lastPage = '';
function paint(html, { tab = null, page = tab } = {}) {
  const strip = $('#dateStrip');
  const sl = strip?.scrollLeft;
  const enter = page !== lastPage;
  lastPage = page;
  $('#app').innerHTML = `<main class="view ${enter ? 'enter' : ''}">${html}</main>${tab ? tabbar(tab) : ''}`;
  if (enter) window.scrollTo(0, 0);
  const ns = $('#dateStrip');
  if (ns) {
    if (!enter && sl != null) ns.scrollLeft = sl;
    else { const on = $('.dchip.on', ns); if (on) ns.scrollLeft = on.offsetLeft - ns.clientWidth / 2 + on.clientWidth / 2; }
  }
}

function tabbar(active) {
  const t = (id, href, ic, label, badge = 0) =>
    `<a href="${href}" class="tab ${active === id ? 'on' : ''}" ${active === id ? 'aria-current="page"' : ''}>
      ${icon(ic)}<span>${label}</span>${badge ? `<b class="badge">${badge}</b>` : ''}</a>`;
  return `<nav class="tabbar" aria-label="Navegação">
    ${t('home', '#/', 'car', 'Caronas')}
    ${t('reqs', '#/pedidos', 'hand', 'Pedidos')}
    <button class="tab-fab" data-action="create" aria-label="Oferecer ou pedir carona">${icon('plus')}</button>
    ${t('trips', '#/viagens', 'list', 'Viagens', state.pending)}
    ${t('profile', '#/perfil', 'user', 'Perfil')}
  </nav>`;
}

const skeletons = (n = 3) => Array.from({ length: n }, () => '<div class="card skel"></div>').join('');

/* ============================== feed (caronas e pedidos) ============================== */

function filterBar(kind) {
  const d = DIRS[state.dir];
  const days = Array.from({ length: 14 }, (_, i) => ymd(addDays(new Date(), i)));
  const chips = days.map((s, i) => {
    const dt = parseYmd(s);
    const n = feedItems(kind, s).length;
    const label = i === 0 ? 'Hoje' : i === 1 ? 'Amanhã' : WD_SHORT[dt.getDay()];
    return `<button class="dchip ${s === state.date ? 'on' : ''}" data-action="pick-date" data-date="${s}" aria-pressed="${s === state.date}">
      <small>${label}</small><b>${dt.getDate()}</b><i class="${n ? 'has' : ''}" title="${n} ${kind === 'rides' ? 'caronas' : 'pedidos'}"></i></button>`;
  }).join('');
  return `
    <div class="route-card ${state.swapAnim ? 'swapping' : ''}">
      <div class="route-pts">
        <div class="rp"><i class="dot"></i><div><small>Saindo de</small><b>${d.from}</b></div></div>
        <div class="rp"><i class="dot end"></i><div><small>Indo para</small><b>${d.to}</b></div></div>
      </div>
      <button class="swap-btn" data-action="swap" aria-label="Inverter sentido">${icon('swap')}</button>
    </div>
    <div class="date-strip" id="dateStrip">${chips}</div>`;
}

function statusTag(status) {
  return {
    pending: '<span class="tag amber">Aguardando</span>',
    offered: '<span class="tag amber">Convite</span>',
    accepted: '<span class="tag brand">Confirmado</span>',
    rejected: '<span class="tag muted">Recusado</span>',
  }[status] || '';
}

function seatsDots(r) {
  const taken = accepted(r).length, left = seatsLeft(r);
  const dots = Array.from({ length: r.seats }, (_, i) => `<i class="${i < taken ? 'taken' : ''}"></i>`).join('');
  return `<div class="seats" aria-label="${left} lugares livres">${dots}<span>${left} ${left === 1 ? 'lugar' : 'lugares'}</span></div>`;
}

function rideCard(r) {
  const u = me();
  const d = DIRS[r.direction];
  const left = seatsLeft(r);
  const mine = r.driver_id === u.id;
  const myB = (r.bookings || []).find((b) => b.passenger_id === u.id && b.status !== 'cancelled');
  let tag = '';
  if (mine) tag = '<span class="tag brand">Sua carona</span>';
  else if (myB) tag = statusTag(myB.status);
  else if (left === 0) tag = '<span class="tag muted">Lotado</span>';
  return `<article class="card ride ${left === 0 && !mine && !myB ? 'full' : ''}" data-action="open-ride" data-id="${esc(r.id)}" tabindex="0" role="button">
    <div class="ride-top">
      <div class="ride-time">${esc(r.time)}</div>
      <div class="ride-route">
        <div class="stop"><i></i><div><b>${d.from}</b><small>${esc(r.meeting_point)}</small></div></div>
        <div class="stop end"><i></i><div><b>${d.to}</b>${r.dropoff ? `<small>${esc(r.dropoff)}</small>` : ''}</div></div>
      </div>
      <div class="ride-price">${money(r.price)}${Number(r.price) > 0 ? '<small>por pessoa</small>' : ''}</div>
    </div>
    <div class="ride-bottom">
      ${avatar(r.driver, 34)}
      <div class="who"><b>${esc(firstName(r.driver?.name))}${r.group_id ? ` <span class="weekly" title="Repete toda semana">${icon('repeat')}</span>` : ''}</b><small>${esc(courseLine(r.driver))}</small></div>
      ${tag || seatsDots(r)}
    </div>
  </article>`;
}

const reqWindow = (q) => (q.time_to ? `entre ${q.time_from} e ${q.time_to}` : `por volta das ${q.time_from}`);

// Convite que eu (motorista) já mandei para quem fez este pedido, numa carona minha do mesmo dia e sentido.
function myInviteFor(q) {
  for (const r of state.trips?.driving || []) {
    if (r.date !== q.date || r.direction !== q.direction) continue;
    const b = (r.bookings || []).find((x) => x.passenger_id === q.user_id && x.status === 'offered');
    if (b) return { r, b };
  }
  return null;
}

function reqCard(q) {
  const u = me();
  const d = DIRS[q.direction];
  const mine = q.user_id === u.id;
  const invited = !mine && myInviteFor(q);
  return `<article class="card req">
    <div class="req-top">
      ${avatar(q.user, 44)}
      <div class="who"><b>${esc(q.user?.name)}</b><small>${esc(courseLine(q.user))}</small></div>
      ${mine ? '<span class="tag brand">Seu pedido</span>' : invited ? '<span class="tag amber">Convite enviado</span>' : ''}
    </div>
    <p class="req-line">${icon('clock')}<span>Precisa ir de ${d.from} → ${d.to} <b>${esc(reqWindow(q))}</b></span></p>
    ${q.notes ? `<p class="req-notes">“${esc(q.notes)}”</p>` : ''}
    <div class="req-actions">
      ${mine
        ? `<button class="btn ghost sm" data-action="del-request" data-id="${esc(q.id)}">${icon('trash')} Remover</button>
           <button class="btn soft sm" data-action="share-request" data-id="${esc(q.id)}">${icon('share')} Divulgar</button>`
        : invited
          ? `<button class="btn soft sm" data-action="open-ride" data-id="${esc(invited.r.id)}">Ver carona</button>
             <button class="btn wa sm" data-action="offer-seat" data-id="${esc(q.id)}">${icon('chat')} Reenviar convite</button>`
          : `<button class="btn primary sm" data-action="offer-seat" data-id="${esc(q.id)}">${icon('car')} Oferecer lugar</button>`}
    </div>
  </article>`;
}

function emptyFeed(kind) {
  const d = DIRS[state.dir];
  const when = dayLabel(state.date).toLowerCase();
  const whenTxt = state.date === today() || state.date === tomorrow() ? when : `na ${dayLabel(state.date)}`;
  if (kind === 'rides') {
    return `<div class="empty">
      <div class="empty-art">🚗</div>
      <h3>Nenhuma carona ${d.from} → ${d.to} ${esc(whenTxt)} por enquanto</h3>
      <p>Publique um pedido: quem tiver lugar no seu horário te manda um convite pelo WhatsApp.</p>
      <button class="btn primary" data-action="go-request">${icon('hand')} Pedir carona</button>
    </div>`;
  }
  return `<div class="empty">
    <div class="empty-art">🙌</div>
    <h3>Ninguém pediu carona ${d.from} → ${d.to} ${esc(whenTxt)}</h3>
    <p>Vai de carro? Ofereça os lugares livres e mande no grupo.</p>
    <button class="btn primary" data-action="go-offer">${icon('car')} Oferecer carona</button>
  </div>`;
}

// As duas ações principais sempre à vista, com o mesmo peso, nas abas Caronas e Pedidos.
// (O + da barra de baixo continua como atalho.)
function quickActions() {
  return `<div class="quick" role="group" aria-label="Ações rápidas">
    <button class="quick-btn" data-action="go-request">
      <span class="qi amber">${icon('hand')}</span><span><b>Pedir carona</b><small>Preciso ir</small></span>
    </button>
    <button class="quick-btn" data-action="go-offer">
      <span class="qi brand">${icon('car')}</span><span><b>Oferecer carona</b><small>Vou de carro</small></span>
    </button>
  </div>`;
}

function paintFeed(kind) {
  const u = me();
  const items = state.feed ? feedItems(kind) : null;
  const title = kind === 'rides' ? 'Encontre uma carona' : 'Quem precisa de carona';
  const n = items?.length ?? 0;
  const count = kind === 'rides' ? `${n} ${n === 1 ? 'carona' : 'caronas'}` : `${n} ${n === 1 ? 'pedido' : 'pedidos'}`;
  paint(`
    <header class="hero">
      <div class="hero-top">
        <div><p class="hello">Oi, ${esc(firstName(u.name))} 👋</p><h1>${title}</h1></div>
        <a href="#/perfil" class="hero-av" aria-label="Seu perfil">${avatar(u, 42)}</a>
      </div>
      ${filterBar(kind)}
    </header>
    ${quickActions()}
    <section class="list">
      <div class="list-head"><h2>${esc(dayLabel(state.date, true))}</h2>${items ? `<span>${count}</span>` : ''}</div>
      ${!items ? skeletons() : items.length ? items.map(kind === 'rides' ? rideCard : reqCard).join('') : emptyFeed(kind)}
    </section>`, { tab: kind === 'rides' ? 'home' : 'reqs' });
  state.swapAnim = false;
}

async function renderFeed(kind) {
  view = kind;
  paintFeed(kind);
  try {
    await loadFeed();
    if (view === kind) paintFeed(kind);
  } catch (e) { toast(e.message, 'err'); }
}

/* ============================== detalhe da carona ============================== */

async function openRide(id, { focus = false } = {}) {
  const sh = openSheet('<div class="sheet-loading"><span class="spinner"></span></div>', {
    onClose: () => { if (currentRide === sh) currentRide = null; },
  });
  currentRide = sh;
  sh.reload = async () => {
    const r = await api.getRide(id);
    sh.ride = r;
    if (!r) {
      sh.set(`<div class="empty"><div class="empty-art">🤷</div><h3>Carona não encontrada</h3><p>Ela pode ter sido cancelada pelo motorista.</p><button class="btn soft" data-dismiss>Fechar</button></div>`);
      return;
    }
    sh.set(rideDetail(r));
    if (focus && (r.direction !== state.dir || r.date !== state.date)) {
      setDir(r.direction); state.date = r.date; focus = false;
      if (view === 'rides') paintFeed('rides');
    }
  };
  try { await sh.reload(); } catch (e) { toast(e.message, 'err'); sh.close(); }
}

function rideDetail(r) {
  const u = me();
  const d = DIRS[r.direction];
  const mine = r.driver_id === u.id;
  const left = seatsLeft(r);
  const acc = accepted(r);
  const pend = pendings(r);
  const inv = invitesOf(r);
  const myB = (r.bookings || []).find((b) => b.passenger_id === u.id && b.status !== 'cancelled');
  const when = `${dayLabel(r.date).toLowerCase()} (${dateShort(r.date)}) às ${r.time}`;
  const toDriver = (extra) => waLink(r.driver?.phone, `Oi, ${firstName(r.driver?.name)}! ${extra} Carona ${d.from} → ${d.to} ${when}.`);

  const cancelled = r.status === 'cancelled';
  const left_ = departed(r.date, r.time);
  let people = '';
  if (cancelled) {
    people = '';
  } else if (mine) {
    if (pend.length) {
      people += `<h4 class="sec">Pedindo lugar <span class="count">${pend.length}</span></h4>` +
        pend.map((b) => `<div class="person">
          ${avatar(b.passenger, 44)}
          <div class="who"><b>${esc(b.passenger?.name)}</b><small>${esc(b.message || courseLine(b.passenger))}</small></div>
          <div class="pend-actions">
            <button class="round no" data-action="booking" data-id="${esc(b.id)}" data-status="rejected" aria-label="Recusar">${icon('x')}</button>
            <button class="round yes" data-action="booking" data-id="${esc(b.id)}" data-status="accepted" aria-label="Aceitar" ${left === 0 ? 'disabled' : ''}>${icon('check')}</button>
          </div></div>`).join('');
    }
    people += `<h4 class="sec">Confirmados (${acc.length}/${r.seats})</h4>` + (acc.length
      ? acc.map((b) => `<div class="person">
          ${avatar(b.passenger, 44)}
          <div class="who"><b>${esc(b.passenger?.name)}</b><small>${esc(courseLine(b.passenger))}</small></div>
          <a class="icon-btn wa" href="${esc(waLink(b.passenger?.phone, `Oi, ${firstName(b.passenger?.name)}! Teu lugar na carona ${d.from} → ${d.to} ${when} tá confirmado 🚗`))}" target="_blank" rel="noopener" aria-label="WhatsApp">${icon('chat')}</a>
        </div>`).join('')
      : '<p class="hint">Ninguém confirmado ainda. Divulgue no grupo!</p>');
    if (inv.length) {
      people += `<h4 class="sec">Convidados <span class="count">${inv.length}</span></h4>` +
        inv.map((b) => `<div class="person">
          ${avatar(b.passenger, 44)}
          <div class="who"><b>${esc(b.passenger?.name)}</b><small>Ainda não respondeu o convite</small></div>
          <div class="pend-actions">
            <button class="round no" data-action="withdraw-offer" data-id="${esc(b.id)}" aria-label="Retirar convite">${icon('x')}</button>
            <a class="icon-btn wa" href="${esc(waLink(b.passenger?.phone, inviteText(r, b.passenger)))}" target="_blank" rel="noopener" aria-label="Reenviar convite no WhatsApp">${icon('chat')}</a>
          </div></div>`).join('');
    }
  } else if (acc.length) {
    people = `<h4 class="sec">Quem vai junto</h4><div class="pax">${acc.map((b) =>
      `<div class="pax-item">${avatar(b.passenger, 44)}<span>${esc(firstName(b.passenger?.name))}</span></div>`).join('')}</div>`;
  }

  let banner = '', actions = '';
  if (cancelled) {
    banner = `<div class="banner no"><span class="em">🚫</span><div><b>Carona cancelada</b><small>${mine
      ? 'Você cancelou esta carona.'
      : `${esc(firstName(r.driver?.name))} cancelou esta carona. Procure outro horário ou publique um pedido.`}</small></div></div>`;
    if (!mine) {
      actions = `<button class="btn primary block lg" data-action="go-request">${icon('hand')} Pedir carona</button>
        <a class="btn ghost block" href="${esc(toDriver('Vi que a carona foi cancelada.'))}" target="_blank" rel="noopener">${icon('chat')} Falar com ${esc(firstName(r.driver?.name))}</a>`;
    }
  } else if (mine) {
    actions = `<button class="btn wa block lg" data-action="share-ride" data-id="${esc(r.id)}">${icon('share')} Divulgar no grupo</button>
      <button class="btn danger-ghost block" data-action="cancel-ride" data-id="${esc(r.id)}">Cancelar carona</button>`;
  } else if (myB?.status === 'offered') {
    banner = `<div class="banner wait"><span class="em">🎟️</span><div><b>${esc(firstName(r.driver?.name))} te ofereceu um lugar</b><small>${left_
      ? 'Essa carona já saiu.'
      : 'Aceite para garantir o lugar. Se não precisar mais, avise.'}</small></div></div>`;
    actions = left_ ? `<button class="btn soft block" data-action="go-request">${icon('hand')} Pedir carona em outro horário</button>`
      : `<button class="btn primary block lg" data-action="answer-offer" data-id="${esc(myB.id)}" data-v="yes" ${left === 0 ? 'disabled' : ''}>${left === 0 ? 'Carona lotada' : `Aceitar lugar · ${money(r.price)}`}</button>
      <a class="btn ghost block" href="${esc(toDriver('Vi teu convite no ' + APP + '.'))}" target="_blank" rel="noopener">${icon('chat')} Falar com ${esc(firstName(r.driver?.name))}</a>
      <button class="btn danger-ghost block" data-action="answer-offer" data-id="${esc(myB.id)}" data-v="no">Não preciso mais</button>`;
  } else if (myB?.status === 'pending') {
    banner = `<div class="banner wait"><span class="em">⏳</span><div><b>Pedido enviado</b><small>Aguardando ${esc(firstName(r.driver?.name))} confirmar. Dê um toque no WhatsApp pra agilizar.</small></div></div>`;
    actions = `<a class="btn wa block lg" href="${esc(toDriver('Pedi um lugar na tua carona pelo ' + APP + '.'))}" target="_blank" rel="noopener">${icon('chat')} Avisar no WhatsApp</a>
      <button class="btn danger-ghost block" data-action="cancel-booking" data-id="${esc(myB.id)}">Cancelar pedido</button>`;
  } else if (myB?.status === 'accepted') {
    banner = `<div class="banner ok"><span class="em">✅</span><div><b>Lugar confirmado!</b><small>Combine os detalhes com ${esc(firstName(r.driver?.name))} pelo WhatsApp.</small></div></div>`;
    actions = `<a class="btn wa block lg" href="${esc(toDriver('Tô confirmado na tua carona!'))}" target="_blank" rel="noopener">${icon('chat')} Falar com ${esc(firstName(r.driver?.name))}</a>
      <button class="btn danger-ghost block" data-action="cancel-booking" data-id="${esc(myB.id)}">Desistir do lugar</button>`;
  } else if (myB?.status === 'rejected') {
    banner = `<div class="banner no"><span class="em">😕</span><div><b>Não deu dessa vez</b><small>O motorista não pôde te levar. Veja outros horários ou publique um pedido.</small></div></div>`;
    actions = `<button class="btn soft block lg" data-action="go-request">${icon('hand')} Pedir carona</button>`;
  } else if (left_) {
    actions = `<button class="btn block lg" disabled>Essa carona já saiu</button>
      <button class="btn soft block" data-action="go-request">${icon('hand')} Pedir carona em outro horário</button>`;
  } else if (left > 0) {
    actions = `<button class="btn primary block lg" data-action="book" data-id="${esc(r.id)}">Pedir lugar · ${money(r.price)}</button>
      <a class="btn ghost block" href="${esc(toDriver('Vi tua carona no ' + APP + ' e queria tirar uma dúvida.'))}" target="_blank" rel="noopener">${icon('chat')} Perguntar antes no WhatsApp</a>`;
  } else {
    actions = `<button class="btn block lg" disabled>Carona lotada</button>
      <button class="btn soft block" data-action="go-request">${icon('hand')} Pedir carona em outro horário</button>`;
  }

  return `
    <div class="sd-head">
      <div><p class="eyebrow">${esc(dayLabel(r.date, true))}</p><h2>${d.from} → ${d.to}</h2></div>
      ${cancelled ? '' : `<button class="icon-btn" data-action="share-ride" data-id="${esc(r.id)}" aria-label="Compartilhar">${icon('share')}</button>`}
    </div>
    <div class="timeline">
      <div class="tl-row"><span class="tl-time">${esc(r.time)}</span><i class="tl-dot"></i>
        <div><b>${d.from}</b><small>${icon('pin')}${esc(r.meeting_point)}</small></div></div>
      <div class="tl-row end"><span class="tl-time"></span><i class="tl-dot"></i>
        <div><b>${d.to}</b><small>${icon('pin')}${r.dropoff ? esc(r.dropoff) : 'Combine com o motorista'}</small></div></div>
    </div>
    <div class="stats">
      <div><b>${money(r.price)}</b><small>${Number(r.price) > 0 ? 'por pessoa' : 'sem custo'}</small></div>
      <div><b>${left}<span class="of">/${r.seats}</span></b><small>lugares livres</small></div>
      ${r.group_id ? `<div><b>${icon('repeat')}</b><small>toda semana</small></div>` : ''}
    </div>
    ${r.notes ? `<div class="note">${icon('info')}<p>${esc(r.notes)}</p></div>` : ''}
    <div class="person driver">
      ${avatar(r.driver, 52)}
      <div class="who"><small>Motorista</small><b>${esc(r.driver?.name)}${mine ? ' (você)' : ''}</b><small>${esc(courseLine(r.driver))}</small></div>
    </div>
    ${people}
    ${banner}
    <div class="sheet-actions">${actions}</div>`;
}

/* ============================== compartilhar ============================== */

function rideShareText(r, dates = null) {
  const d = DIRS[r.direction];
  const left = seatsLeft(r);
  let when = `📅 ${dayLabel(r.date, true)} às ${r.time}`;
  if (dates && dates.length > 1) {
    const wds = [...new Set(dates.map((s) => parseYmd(s).getDay()))].sort().map((w) => WD_SHORT[w].toLowerCase());
    when = `🔁 Toda ${wds.join(', ')} às ${r.time} (até ${dateShort(dates[dates.length - 1])})`;
  }
  return [
    `🚗 *Carona ${d.from} → ${d.to}*`,
    when,
    `📍 Saída: ${r.meeting_point}`,
    r.dropoff ? `🏁 Chegada: ${r.dropoff}` : null,
    `💺 ${left} ${left === 1 ? 'lugar livre' : 'lugares livres'} · ${money(r.price)}${Number(r.price) > 0 ? ' (divisão de custos)' : ''}`,
    r.notes ? `💬 ${r.notes}` : null,
    '',
    `Peça seu lugar no ${APP} 👉 ${appUrl('carona/' + r.id)}`,
  ].filter((x) => x !== null).join('\n');
}

function requestShareText(q) {
  const d = DIRS[q.direction];
  return [
    `🙋 *Alguém indo de ${d.from} → ${d.to}?*`,
    `📅 ${dayLabel(q.date, true)}, ${reqWindow(q)}`,
    q.notes ? `💬 ${q.notes}` : null,
    '',
    `Se tiver lugar, me chama! Pedido no ${APP} 👉 ${appUrl(`pedidos/${q.direction}/${q.date}`)}`,
  ].filter((x) => x !== null).join('\n');
}

// Mensagem do motorista para quem pediu carona: o link abre a carona com o botão "Aceitar lugar".
function inviteText(r, person, confirmed = false) {
  const d = DIRS[r.direction];
  const when = `${dayLabel(r.date).toLowerCase()} (${dateShort(r.date)}) às ${r.time}`;
  const price = Number(r.price) > 0 ? ` (${money(r.price)}, pra dividir o combustível)` : '';
  if (confirmed) {
    return `Oi, ${firstName(person?.name)}! Teu lugar na minha carona ${d.from} → ${d.to} ${when} tá confirmado 🚗 Saída: ${r.meeting_point}.\n\nDetalhes no ${APP} 👉 ${appUrl('carona/' + r.id)}`;
  }
  return [
    `Oi, ${firstName(person?.name)}! Vi teu pedido no ${APP} 🙌`,
    `Vou de ${d.from} pra ${d.to} ${when}, saindo de ${r.meeting_point}, e tenho lugar pra ti${price}.`,
    '',
    `Toca aqui pra aceitar 👉 ${appUrl('carona/' + r.id)}`,
  ].join('\n');
}

const waFormat = (t) => esc(t).replace(/\*(.+?)\*/g, '<b>$1</b>').replace(/\n/g, '<br>');

// Prévia da mensagem e botão do WhatsApp. Sem `phone`, vai para o grupo (a pessoa escolhe a conversa).
function shareSheet({ title, subtitle, text, success = false, phone = null, cta = 'Enviar no grupo do WhatsApp' }) {
  openSheet(`<div class="share">
    ${success ? `<div class="share-ok">${icon('check')}</div>` : ''}
    <h3>${esc(title)}</h3>
    <p class="muted">${esc(subtitle)}</p>
    <div class="wa-preview"><div class="bubble">${waFormat(text)}</div></div>
    <a class="btn wa block lg" href="${esc(phone ? waLink(phone, text) : waShare(text))}" target="_blank" rel="noopener">${icon('chat')} ${esc(cta)}</a>
    <div class="row2">
      <button class="btn soft" data-action="copy" data-text="${esc(text)}">${icon('copy')} Copiar texto</button>
      ${navigator.share ? `<button class="btn soft" data-action="native-share" data-text="${esc(text)}">${icon('share')} Outros apps</button>` : ''}
    </div>
  </div>`);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text });
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  toast('Texto copiado! Agora é só colar no grupo 📋');
}

/* ============================== formulários: oferecer / pedir ============================== */

function lastOffer(dir) {
  try { return JSON.parse(localStorage.getItem('bora_last_offer') || '{}')[dir] || {}; } catch { return {}; }
}
function rememberOffer(dr) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem('bora_last_offer') || '{}'); } catch { /* ignora */ }
  all[dr.dir] = { meeting: dr.meeting, dropoff: dr.dropoff, seats: dr.seats, price: dr.price };
  localStorage.setItem('bora_last_offer', JSON.stringify(all));
}

function newOfferDraft() {
  const date = state.date < today() ? today() : state.date;
  const last = lastOffer(state.dir);
  return {
    kind: 'offer', dir: state.dir, date, time: '',
    meeting: last.meeting || '', dropoff: last.dropoff || '',
    seats: last.seats || 3, price: last.price ?? 10, notes: '',
    repeat: false, weekdays: [parseYmd(date).getDay()], weeks: 4,
  };
}
function newReqDraft() {
  const date = state.date < today() ? today() : state.date;
  return { kind: 'request', dir: state.dir, date, from: '', to: '', notes: '', timeTarget: 'from' };
}

function offerDates(dr) {
  if (!dr.repeat) return [dr.date];
  const out = [];
  const start = parseYmd(dr.date);
  for (let i = 0; i < dr.weeks * 7; i++) {
    const d = addDays(start, i);
    if (dr.weekdays.includes(d.getDay())) out.push(ymd(d));
  }
  return out;
}

function dirToggle(dr) {
  return `<div class="dir-toggle">${['PI', 'IP'].map((k) =>
    `<button type="button" class="${dr.dir === k ? 'on' : ''}" data-action="draft-set" data-k="dir" data-v="${k}" aria-pressed="${dr.dir === k}">
      ${DIRS[k].from}<span>→</span>${DIRS[k].to}</button>`).join('')}</div>`;
}

function dateChips(dr) {
  const days = Array.from({ length: 7 }, (_, i) => ymd(addDays(new Date(), i)));
  const custom = !days.includes(dr.date);
  return `<div class="chips scroll">
    ${days.map((s) => `<button type="button" class="chip ${dr.date === s ? 'on' : ''}" data-action="draft-set" data-k="date" data-v="${s}">${dayLabel(s)}</button>`).join('')}
    <button type="button" class="chip ${custom ? 'on' : ''}" data-action="other-date">${icon('calendar')}${custom ? esc(dateShort(dr.date)) : 'Outra data'}</button>
    <input type="date" class="hidden-date" id="otherDate" data-field="date" min="${today()}" value="${esc(dr.date)}" tabindex="-1" aria-hidden="true">
  </div>`;
}

// Sugestões de horário. `key` é o campo que recebe o horário tocado;
// `after` desativa horários que não fazem sentido (ex.: "Até" antes de "A partir de").
function timeChips(dr, key, { after = null, id = '' } = {}) {
  return `<div class="chips" ${id ? `id="${id}"` : ''}>${QUICK_TIMES[dr.dir].map((t) => {
    const off = after && t <= after;
    return `<button type="button" class="chip ${dr[key] === t ? 'on' : ''}" data-action="draft-set" data-k="${key}" data-v="${t}" ${off ? 'disabled' : ''}>${t}</button>`;
  }).join('')}</div>`;
}

// No pedido de carona as sugestões preenchem o campo de horário que está ativo (A partir de / Até).
const TIME_LABEL = { from: 'A partir de', to: 'Até' };
const requestTimeChips = (dr) =>
  timeChips(dr, dr.timeTarget, { after: dr.timeTarget === 'to' ? dr.from : null, id: 'timeChips' });
function updateRequestTimeChips() {
  const box = $('#timeChips');
  if (!box || draft?.kind !== 'request') return;
  box.outerHTML = requestTimeChips(draft);
  document.querySelectorAll('[data-time-target]')
    .forEach((l) => l.classList.toggle('target', l.dataset.timeTarget === draft.timeTarget));
  const lbl = $('#chipsFor b');
  if (lbl) lbl.textContent = TIME_LABEL[draft.timeTarget];
}

function stepper(k, value, min, max, label) {
  return `<div class="stepper">
    <button type="button" data-action="draft-step" data-k="${k}" data-d="-1" data-min="${min}" data-max="${max}" ${value <= min ? 'disabled' : ''} aria-label="Menos">−</button>
    <output aria-live="polite">${label}</output>
    <button type="button" data-action="draft-step" data-k="${k}" data-d="1" data-min="${min}" data-max="${max}" ${value >= max ? 'disabled' : ''} aria-label="Mais">+</button>
  </div>`;
}

function placeList(id, city) {
  const seen = new Set(PLACES[city] || []);
  for (const r of state.feed?.rides || []) {
    const d = DIRS[r.direction];
    if (d.from === city && r.meeting_point) seen.add(r.meeting_point);
    if (d.to === city && r.dropoff) seen.add(r.dropoff);
  }
  return `<datalist id="${id}">${[...seen].slice(0, 12).map((p) => `<option value="${esc(p)}">`).join('')}</datalist>`;
}

function paintOffer() {
  const dr = draft;
  const d = DIRS[dr.dir];
  // Datas cujo horário já passou não serão criadas; a prévia já desconta.
  const dates = offerDates(dr).filter((date) => !dr.time || !rideOver({ date, time: dr.time }));
  const wdChips = [1, 2, 3, 4, 5, 6].map((w) =>
    `<button type="button" class="chip round-chip ${dr.weekdays.includes(w) ? 'on' : ''}" data-action="draft-wd" data-v="${w}" aria-pressed="${dr.weekdays.includes(w)}">${WD_SHORT[w]}</button>`).join('');
  paint(`
    <div class="topbar"><button class="icon-btn" data-action="back" aria-label="Fechar">${icon('x')}</button><h1>Oferecer carona</h1><span></span></div>
    <form class="form" id="offerForm" novalidate>
      ${dr.forRequest ? `<div class="intro">${icon('chat')}<p>Depois de publicar, você manda o convite pra <b>${esc(firstName(dr.forRequest.user?.name))}</b> no WhatsApp. É só tocar no link e aceitar.</p></div>` : ''}
      <section class="fcard"><h3>Para onde você vai?</h3>${dirToggle(dr)}</section>

      <section class="fcard">
        <h3>Quando?</h3>
        ${dateChips(dr)}
        <label class="field"><span>Horário de saída</span>
          <input type="time" class="big" data-field="time" value="${esc(dr.time)}" required></label>
        ${timeChips(dr, 'time')}
      </section>

      <section class="fcard">
        <div class="row-between">
          <div><h3>Repetir toda semana</h3><p class="hint">Pra quem vai sempre nos mesmos dias</p></div>
          <button type="button" class="switch ${dr.repeat ? 'on' : ''}" data-action="draft-toggle" data-k="repeat" role="switch" aria-checked="${dr.repeat}" aria-label="Repetir toda semana"></button>
        </div>
        ${dr.repeat ? `
          <div class="chips">${wdChips}</div>
          <div class="chips">${[2, 4, 8].map((w) => `<button type="button" class="chip ${dr.weeks === w ? 'on' : ''}" data-action="draft-set" data-k="weeks" data-v="${w}">${w} semanas</button>`).join('')}</div>
          <p class="hint strong">${dates.length ? `Vai criar ${dates.length} ${dates.length === 1 ? 'carona' : 'caronas'}, de ${dateShort(dates[0])} até ${dateShort(dates[dates.length - 1])}.` : 'Escolha pelo menos um dia.'}</p>` : ''}
      </section>

      <section class="fcard">
        <h3>Onde?</h3>
        <label class="field"><span>Ponto de saída em ${d.from}</span>
          <input data-field="meeting" list="placesFrom" value="${esc(dr.meeting)}" placeholder="Ex.: Rodoviária, Centro…" maxlength="80" autocomplete="off" required></label>
        <label class="field"><span>Onde deixa em ${d.to} <em>(opcional)</em></span>
          <input data-field="dropoff" list="placesTo" value="${esc(dr.dropoff)}" placeholder="Ex.: UNIJUÍ" maxlength="80" autocomplete="off"></label>
        ${placeList('placesFrom', d.from)}${placeList('placesTo', d.to)}
      </section>

      <section class="fcard two">
        <div><h3>Lugares livres</h3>${stepper('seats', dr.seats, 1, 6, `${dr.seats}`)}</div>
        <div><h3>Valor por pessoa</h3>${stepper('price', dr.price, 0, 50, money(dr.price))}</div>
      </section>
      <p class="hint center">💚 Carona solidária: o valor é só pra dividir o combustível, sem lucro.</p>

      <section class="fcard">
        <h3>Recado <em>(opcional)</em></h3>
        <textarea data-field="notes" rows="3" maxlength="200" placeholder="Ex.: saio pontualmente, dá pra levar mochila…">${esc(dr.notes)}</textarea>
      </section>
    </form>
    <div class="bottom-bar"><button class="btn primary block lg" data-action="publish-ride">${dr.repeat && dates.length > 1 ? `Publicar ${dates.length} caronas` : 'Publicar carona'}</button></div>
  `, { page: 'offer' });
}

function paintRequestForm() {
  const dr = draft;
  paint(`
    <div class="topbar"><button class="icon-btn" data-action="back" aria-label="Fechar">${icon('x')}</button><h1>Pedir carona</h1><span></span></div>
    <form class="form" id="reqForm" novalidate>
      <div class="intro">${icon('hand')}<p>Seu pedido aparece na aba <b>Pedidos</b>. Quem tiver lugar no seu horário te manda um convite pelo WhatsApp: é só tocar no link e aceitar.</p></div>
      <section class="fcard"><h3>Para onde você vai?</h3>${dirToggle(dr)}</section>
      <section class="fcard">
        <h3>Quando?</h3>
        ${dateChips(dr)}
        <div class="two tight">
          <label class="field ${dr.timeTarget === 'from' ? 'target' : ''}" data-time-target="from"><span>A partir de</span><input type="time" class="big" data-field="from" value="${esc(dr.from)}" required></label>
          <label class="field ${dr.timeTarget === 'to' ? 'target' : ''}" data-time-target="to"><span>Até <em>(opcional)</em></span><input type="time" class="big" data-field="to" value="${esc(dr.to)}"></label>
        </div>
        <p class="hint chips-for" id="chipsFor">Sugestões para <b>${TIME_LABEL[dr.timeTarget]}</b></p>
        ${requestTimeChips(dr)}
        <p class="hint">Um intervalo de horário facilita alguém te encaixar.</p>
      </section>
      <section class="fcard">
        <h3>Recado <em>(opcional)</em></h3>
        <textarea data-field="notes" rows="3" maxlength="200" placeholder="Ex.: saio da aula às 21h, posso ir até o centro…">${esc(dr.notes)}</textarea>
      </section>
    </form>
    <div class="bottom-bar"><button class="btn primary block lg" data-action="publish-request">Publicar pedido</button></div>
  `, { page: 'request' });
}

const paintDraft = () => (draft?.kind === 'offer' ? paintOffer() : paintRequestForm());

function renderOffer() {
  view = 'offer';
  draft = newOfferDraft();
  // Veio do "Oferecer lugar" de um pedido: já preenche sentido, dia e horário do pedido.
  const q = offerFor;
  offerFor = null;
  if (q) Object.assign(draft, { forRequest: q, dir: q.direction, date: q.date, time: q.time_from, weekdays: [parseYmd(q.date).getDay()] });
  paintOffer();
}
function renderRequestForm() { view = 'request'; draft = newReqDraft(); paintRequestForm(); }

async function publishRide() {
  const dr = draft;
  if (!dr.time) { $('[data-field=time]')?.focus(); throw new Error('Escolha o horário de saída'); }
  if (!dr.meeting.trim()) { $('[data-field=meeting]')?.focus(); throw new Error('Informe o ponto de saída'); }
  if (dr.repeat && !dr.weekdays.length) throw new Error('Escolha pelo menos um dia da semana');
  const dates = offerDates(dr).filter((date) => !rideOver({ date, time: dr.time }));
  if (!dates.length) throw new Error('Esse horário já passou. Escolha outro.');

  const base = {
    direction: dr.dir, time: dr.time, meeting_point: dr.meeting.trim(), dropoff: dr.dropoff.trim() || null,
    seats: dr.seats, price: dr.price, notes: dr.notes.trim() || null,
    group_id: dates.length > 1 ? uuid() : null,
  };
  const ids = await api.createRides(dates.map((date) => ({ ...base, date })));
  rememberOffer(dr);
  vibrate(30);
  setDir(dr.dir); state.date = dates[0];
  const q = dr.forRequest;
  if (q && q.direction === dr.dir && q.date === dates[0]) {
    // Carona criada para atender um pedido: em vez da mensagem do grupo, o convite para a pessoa.
    afterNav = () => sendOffer(ids[0], q).catch((e) => toast(e.message, 'err'));
    location.replace('#/pedidos');
    return;
  }
  const ride = await api.getRide(ids[0]);
  afterNav = () => shareSheet({
    success: true,
    title: dates.length > 1 ? `${dates.length} caronas publicadas!` : 'Carona publicada!',
    subtitle: 'Agora avise no grupo do WhatsApp. É assim que mais gente fica sabendo.',
    text: rideShareText(ride, dates),
  });
  location.replace('#/');
}

async function publishRequest() {
  const dr = draft;
  if (!dr.from) { $('[data-field=from]')?.focus(); throw new Error('Informe a partir de que horas'); }
  if (dr.to && dr.to < dr.from) throw new Error('O horário final é antes do inicial');
  const q = { direction: dr.dir, date: dr.date, time_from: dr.from, time_to: dr.to || null, notes: dr.notes.trim() || null };
  if (reqOver(q)) throw new Error('Esse horário já passou');
  await api.createRequest(q);
  vibrate(30);
  setDir(dr.dir); state.date = dr.date;
  afterNav = () => shareSheet({
    success: true,
    title: 'Pedido publicado!',
    subtitle: 'Mande também no grupo pra mais gente ver.',
    text: requestShareText(q),
  });
  location.replace('#/pedidos');
}

/* ============================== convite (motorista oferece lugar a um pedido) ============================== */

const findRequest = (id) =>
  [...(state.feed?.requests || []), ...(state.trips?.requests || [])].find((x) => x.id === id);

// Cria (ou reaproveita) o convite e mostra a mensagem pronta para mandar à pessoa no WhatsApp.
async function sendOffer(rideId, q) {
  const status = await api.offerSeat(rideId, q.user_id);
  const r = await api.getRide(rideId);
  vibrate(25);
  const name = firstName(q.user?.name);
  const confirmed = status === 'accepted';
  shareSheet({
    success: true,
    title: confirmed ? `${name} já tinha pedido lugar: confirmado!` : 'Convite pronto!',
    subtitle: confirmed
      ? `Avise ${name} pelo WhatsApp.`
      : `Mande pra ${name} no WhatsApp. Pelo link, é só tocar em "Aceitar lugar".`,
    text: inviteText(r, q.user, confirmed),
    phone: q.user?.phone,
    cta: `Enviar pra ${name}`,
  });
  refresh();
}

/* ============================== minhas viagens ============================== */

function tripCard({ kind, r, b }) {
  const dt = parseYmd(r.date);
  const d = DIRS[r.direction];
  const acc = accepted(r).length;
  const pend = pendings(r).length;
  const inv = invitesOf(r).length;
  const cancelled = r.status === 'cancelled';
  const sub = kind === 'drive'
    ? `Você dirige · ${acc}/${r.seats} confirmados${pend ? ` · <span class="amber-t">${pend} ${pend > 1 ? 'pedidos' : 'pedido'}</span>` : ''}${inv ? ` · ${inv} ${inv > 1 ? 'convites' : 'convite'}` : ''}`
    : cancelled
      ? `${esc(firstName(r.driver?.name))} cancelou esta carona`
      : `Com ${esc(firstName(r.driver?.name))} · saída: ${esc(r.meeting_point)}`;
  const tag = kind === 'drive' ? '<span class="tag brand">Motorista</span>'
    : cancelled ? '<span class="tag red">Cancelada</span>' : statusTag(b.status);
  const isNew = kind === 'ride' && state.newIds.has(b.id);
  return `<article class="card trip ${cancelled ? 'cancelled' : ''} ${isNew ? 'new' : ''}" data-action="open-ride" data-id="${esc(r.id)}" tabindex="0" role="button">
    <div class="trip-date"><small>${r.date === today() ? 'Hoje' : WD_SHORT[dt.getDay()]}</small><b>${dt.getDate()}</b></div>
    <div class="who"><b>${esc(r.time)} · ${d.from} → ${d.to}</b><small>${sub}</small></div>
    ${tag}
  </article>`;
}

function pendingCard({ r, b }) {
  const d = DIRS[r.direction];
  return `<div class="card pend">
    ${avatar(b.passenger, 46)}
    <div class="who"><b>${esc(b.passenger?.name)}</b>
      <small>${esc(dayLabel(r.date))} ${esc(r.time)} · ${d.from} → ${d.to}</small>
      ${b.message ? `<small class="msg">“${esc(b.message)}”</small>` : ''}</div>
    <div class="pend-actions">
      <button class="round no" data-action="booking" data-id="${esc(b.id)}" data-status="rejected" aria-label="Recusar">${icon('x')}</button>
      <button class="round yes" data-action="booking" data-id="${esc(b.id)}" data-status="accepted" aria-label="Aceitar" ${seatsLeft(r) === 0 ? 'disabled' : ''}>${icon('check')}</button>
    </div>
  </div>`;
}

function inviteCard(b) {
  const r = b.ride;
  const d = DIRS[r.direction];
  return `<div class="card pend">
    ${avatar(r.driver, 46)}
    <div class="who" data-action="open-ride" data-id="${esc(r.id)}" tabindex="0" role="button"><b>${esc(r.driver?.name)}</b>
      <small>${esc(dayLabel(r.date))} ${esc(r.time)} · ${d.from} → ${d.to}</small>
      <small>Saída: ${esc(r.meeting_point)} · ${money(r.price)}</small></div>
    <div class="pend-actions">
      <button class="round no" data-action="answer-offer" data-id="${esc(b.id)}" data-v="no" aria-label="Não preciso mais">${icon('x')}</button>
      <button class="round yes" data-action="answer-offer" data-id="${esc(b.id)}" data-v="yes" aria-label="Aceitar lugar" ${seatsLeft(r) === 0 ? 'disabled' : ''}>${icon('check')}</button>
    </div>
  </div>`;
}

function paintTrips() {
  const t = state.trips;
  if (!t) {
    paint(`<header class="page-head"><h1>Minhas viagens</h1></header><div class="section">${skeletons(2)}</div>`, { tab: 'trips' });
    return;
  }
  const driving = t.driving.filter((r) => !rideOver(r));
  const pend = driving.flatMap((r) => pendings(r).map((b) => ({ r, b })));
  takeNews(t);
  state.pending = badgeCount(t);
  const invites = openInvites(t);
  const upcoming = [
    ...driving.map((r) => ({ kind: 'drive', r })),
    ...t.riding.filter((b) => !rideOver(b.ride) && !invites.includes(b) && !(b.status === 'offered' && b.ride.status === 'cancelled'))
      .map((b) => ({ kind: 'ride', r: b.ride, b })),
  ].sort((a, b) => (a.r.date + a.r.time).localeCompare(b.r.date + b.r.time));
  const reqs = t.requests.filter((q) => !reqOver(q));

  paint(`
    <header class="page-head"><h1>Minhas viagens</h1><p>Suas caronas, lugares e pedidos</p></header>
    ${invites.length ? `<section class="section"><h2 class="sec">Te ofereceram lugar <span class="count">${invites.length}</span></h2>${invites.map(inviteCard).join('')}</section>` : ''}
    ${pend.length ? `<section class="section"><h2 class="sec">Pedindo lugar na sua carona <span class="count">${pend.length}</span></h2>${pend.map(pendingCard).join('')}</section>` : ''}
    <section class="section"><h2 class="sec">Próximas viagens</h2>
      ${upcoming.length ? upcoming.map(tripCard).join('') : `<div class="empty small">
        <div class="empty-art">🗓️</div><h3>Nada agendado</h3>
        <p>Quando você oferecer ou pedir lugar numa carona, ela aparece aqui.</p>
        <a class="btn soft" href="#/">Ver caronas</a></div>`}
    </section>
    ${reqs.length ? `<section class="section"><h2 class="sec">Seus pedidos de carona</h2>${reqs.map(reqCard).join('')}</section>` : ''}
  `, { tab: 'trips' });
}

async function renderTrips() {
  view = 'trips';
  state.newIds = new Set();
  paintTrips();
  try {
    state.trips = await api.myTrips();
    if (view === 'trips') paintTrips();
  } catch (e) { toast(e.message, 'err'); }
}

/* ============================== perfil e login ============================== */

function profileForm(p, mode) {
  return `<form id="profileForm" data-mode="${mode}" class="form-plain">
    <label class="field"><span>Nome e sobrenome</span>
      <input name="name" required minlength="2" maxlength="60" autocomplete="name" value="${esc(p?.name)}" placeholder="Como o pessoal te conhece"></label>
    <label class="field"><span>WhatsApp (com DDD)</span>
      <input name="phone" type="tel" inputmode="tel" required autocomplete="tel-national" data-mask="phone" value="${esc(p?.phone)}" placeholder="(55) 99999-9999"></label>
    <div class="two">
      <label class="field"><span>Instituição</span>
        <input name="institution" list="insts" maxlength="40" value="${esc(p?.institution)}" placeholder="UNIJUÍ"></label>
      <label class="field"><span>Curso</span>
        <input name="course" maxlength="40" value="${esc(p?.course)}" placeholder="Ex.: Direito"></label>
    </div>
    <datalist id="insts"><option value="UNIJUÍ"><option value="IFFar"><option value="Escola técnica"></datalist>
    ${mode === 'onboarding' ? `<label class="check"><input type="checkbox" name="terms" required>
      <span>Entendo que no ${APP} a carona é <b>solidária</b>: o valor combinado serve só para dividir os custos, sem lucro.</span></label>` : ''}
    <p class="hint">${icon('phone')} Seu número não aparece na tela. Ele só é usado no botão do WhatsApp.</p>
    <button class="btn primary block lg" type="submit">${mode === 'onboarding' ? 'Criar meu perfil' : 'Salvar'}</button>
  </form>`;
}

const LOGIN_ART = `<svg class="login-svg" viewBox="0 0 320 210" aria-hidden="true">
  <path id="road" d="M40 170 C 120 170, 100 70, 175 70 S 250 40, 282 40" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="28" stroke-linecap="round"/>
  <path d="M40 170 C 120 170, 100 70, 175 70 S 250 40, 282 40" fill="none" stroke="rgba(255,255,255,.85)" stroke-width="2.5" stroke-dasharray="9 11" stroke-linecap="round"/>
  <g><circle cx="40" cy="170" r="11" fill="#fff"/><circle cx="40" cy="170" r="4.5" fill="#0b7a3b"/>
     <text x="40" y="200" text-anchor="middle" fill="#fff" font-size="14" font-weight="700" font-family="system-ui">Panambi</text></g>
  <g><circle cx="282" cy="40" r="11" fill="#fff"/><rect x="277.5" y="35.5" width="9" height="9" rx="2" fill="#0b7a3b"/>
     <text x="282" y="18" text-anchor="middle" fill="#fff" font-size="14" font-weight="700" font-family="system-ui">Ijuí</text></g>
  <g class="login-car">
    <animateMotion dur="6s" repeatCount="indefinite" rotate="auto" keyPoints="0;1;1;0;0" keyTimes="0;.42;.5;.92;1" calcMode="linear">
      <mpath href="#road"/></animateMotion>
    <g transform="translate(-17,-11)">
      <rect x="0" y="6" width="34" height="11" rx="4" fill="#fff"/>
      <path d="M7 7 L11 0.5 H23 L28 7 Z" fill="#fff"/>
      <path d="M12 6 L14 2.5 H17 V6 Z M19 6 V2.5 H22 L24.5 6 Z" fill="#7be3a6"/>
      <circle cx="8.5" cy="18" r="3.6" fill="#073d20"/><circle cx="25.5" cy="18" r="3.6" fill="#073d20"/>
    </g>
  </g>
</svg>`;

const GOOGLE_BTN = `<button class="btn google block lg" data-action="google-login">
  <svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
  Entrar com Google</button>`;

// Tela de login. Modo real: e-mail e senha, com "Esqueci minha senha" por e-mail.
// step: { tab: 'signin' | 'signup', email } | { forgot: true, email } | { sent: 'reset' | 'confirm', email }
const PASS_MIN = 6;
const passField = (name, autocomplete, placeholder) => `<div class="pass">
    <input type="password" name="${name}" required minlength="${PASS_MIN}" autocomplete="${autocomplete}" placeholder="${placeholder}" aria-label="${placeholder}">
    <button type="button" class="pass-eye" data-action="toggle-pass" aria-label="Mostrar senha">${icon('eye')}</button>
  </div>`;
const emailField = (email = '') =>
  `<input type="email" name="email" required autocomplete="email" placeholder="seu@email.com" aria-label="E-mail" value="${esc(email)}">`;

function renderLogin(step = null) {
  view = 'login';
  const local = api.mode === 'local';
  const email = step?.email || '';
  let body;
  if (local) {
    body = `${GOOGLE_BTN}<div class="divider">ou</div>
      <button class="btn soft block lg" data-action="local-start">Criar perfil sem Google</button>
      <p class="tiny">Modo demonstração: o login com Google é simulado e os dados ficam só neste navegador.</p>`;
  } else if (step?.sent) {
    body = `<div class="login-msg">
        <div class="login-msg-ic">📬</div>
        <p>${step.sent === 'reset'
          ? `Enviamos um link para <b>${esc(email)}</b>. Abra o e-mail e toque no link para criar uma senha nova.`
          : `Enviamos um link de confirmação para <b>${esc(email)}</b>. Toque nele para ativar sua conta.`}</p>
        <p class="tiny">Não chegou em alguns minutos? Veja a caixa de spam ou promoções.</p>
      </div>
      <button class="btn soft block lg" data-action="login-tab" data-tab="signin">Voltar para o login</button>`;
  } else if (step?.forgot) {
    body = `<form id="forgotForm" class="form-plain">
        <p><b>Esqueceu a senha?</b> Digite seu e-mail e enviamos um link para você criar outra.</p>
        ${emailField(email)}
        <button class="btn primary block lg" type="submit">Enviar link</button>
        <button class="btn ghost block" type="button" data-action="login-tab" data-tab="signin">Voltar</button>
      </form>`;
  } else {
    const signup = step?.tab === 'signup';
    body = `${CONFIG.GOOGLE_LOGIN ? `${GOOGLE_BTN}<div class="divider">ou</div>` : ''}
      <div class="dir-toggle login-tabs" role="tablist">
        <button type="button" role="tab" class="${signup ? '' : 'on'}" aria-selected="${!signup}" data-action="login-tab" data-tab="signin">Entrar</button>
        <button type="button" role="tab" class="${signup ? 'on' : ''}" aria-selected="${signup}" data-action="login-tab" data-tab="signup">Criar conta</button>
      </div>
      <form id="passForm" class="form-plain" data-tab="${signup ? 'signup' : 'signin'}">
        ${emailField(email)}
        ${passField('password', signup ? 'new-password' : 'current-password', signup ? 'Crie uma senha' : 'Senha')}
        ${signup ? `<p class="tiny left">Use pelo menos ${PASS_MIN} caracteres.</p>` : ''}
        <button class="btn primary block lg" type="submit">${signup ? 'Criar conta' : 'Entrar'}</button>
      </form>
      ${signup ? '' : '<button class="btn ghost block" data-action="login-forgot">Esqueci minha senha</button>'}`;
  }
  paint(`<div class="login">
    <div class="login-art">${LOGIN_ART}</div>
    <div class="login-card">
      <div class="logo">${LOGO}<span>${esc(APP)}</span></div>
      <h1>Caronas entre <span>Panambi ⇄ Ijuí</span></h1>
      <p>Ofereça os lugares vazios do seu carro ou encontre alguém indo no seu horário.</p>
      ${body}
    </div>
  </div>`, { page: 'login' });
}

function renderNewPassword() {
  view = 'new-password';
  paint(`<div class="onb">
    <div class="logo">${LOGO}<span>${esc(APP)}</span></div>
    <h1>Crie uma senha nova</h1>
    <p class="muted">Você entrou pelo link do e-mail. Agora escolha a senha que vai usar daqui pra frente.</p>
    <form id="newPassForm" class="form-plain">
      ${passField('password', 'new-password', 'Senha nova')}
      <p class="tiny left">Use pelo menos ${PASS_MIN} caracteres.</p>
      <button class="btn primary block lg" type="submit">Salvar senha</button>
    </form>
    <button class="btn ghost block" data-action="logout-now">Cancelar</button>
  </div>`, { page: 'new-password' });
}

function renderOnboarding() {
  view = 'onboarding';
  const u = me();
  paint(`<div class="onb">
    <div class="logo">${LOGO}<span>${esc(APP)}</span></div>
    <h1>Quase lá! Crie seu perfil</h1>
    <p class="muted">Assim o pessoal sabe com quem vai viajar.</p>
    ${profileForm(u, 'onboarding')}
    <button class="btn ghost block" data-action="logout-now">Cancelar</button>
  </div>`, { page: 'onboarding' });
  $('input[name=name]')?.focus();
}

function renderProfile() {
  view = 'profile';
  const u = me();
  const local = api.mode === 'local';
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const item = (action, ic, label, extra = '') =>
    `<button class="menu-item ${extra}" data-action="${action}">${icon(ic)}<span>${label}</span>${extra ? '' : icon('chev', 'chev')}</button>`;
  paint(`
    <header class="profile-hero">
      ${avatar(u, 88)}
      <h1>${esc(u.name)}</h1>
      <p>${esc(courseLine(u)) || 'Estudante'}</p>
      <p class="phone">${icon('phone')}${esc(u.phone)}</p>
    </header>
    <div class="menu">
      ${item('edit-profile', 'edit', 'Editar perfil')}
      ${item('how', 'info', 'Como funciona')}
      ${standalone ? '' : item('install', 'phone', 'Instalar no celular')}
    </div>
    ${local ? `<h2 class="sec menu-title">Modo demonstração</h2>
      <div class="menu">
        ${item('switch-user', 'users', 'Entrar como outra pessoa')}
        ${item('reset-demo', 'refresh', 'Restaurar dados de exemplo')}
      </div>` : ''}
    <div class="menu">${item('logout', 'logout', 'Sair', 'danger')}</div>
    <p class="foot">${esc(APP)} · feito por estudantes, para estudantes 💚${local ? '<br>Modo demonstração: os dados ficam só neste aparelho.' : ''}</p>
  `, { tab: 'profile' });
}

const HOW = `<div class="how">
  <h3>Como funciona</h3>
  <ol class="steps">
    <li><b>Vai de carro?</b> Toque no <span class="kbd">+</span> e ofereça os lugares livres. Depois mande o link no grupo.</li>
    <li><b>Precisa ir?</b> Escolha o sentido e o dia em <b>Caronas</b> e toque em <b>Pedir lugar</b>.</li>
    <li><b>O motorista confirma</b> na aba Viagens. Os detalhes vocês combinam pelo WhatsApp.</li>
    <li><b>Nada no seu horário?</b> Publique um pedido. Quem tiver lugar te manda um convite pelo WhatsApp: toque no link e aceite.</li>
    <li><b>Viu um pedido e tem lugar?</b> Toque em <b>Oferecer lugar</b> e mande o convite. Quando a pessoa aceita, o lugar fica confirmado.</li>
  </ol>
  <h4 class="sec">Combinados</h4>
  <ul class="rules">
    <li><span>💚</span>Carona solidária: o valor é só pra dividir o combustível, sem lucro.</li>
    <li><span>⏰</span>Respeite o horário e avise logo se desistir.</li>
    <li><span>🪪</span>Confira nome e foto antes de embarcar.</li>
    <li><span>🔒</span>Seu número não aparece na tela: só o botão do WhatsApp usa ele.</li>
  </ul>
  <button class="btn soft block lg" data-dismiss>Entendi</button>
</div>`;

/* ============================== roteamento ============================== */

// Link de carona aberto por quem ainda não entrou (ex.: convite no WhatsApp): guarda para abrir depois do login.
// O login com Google volta para o endereço sem o "#/carona/…", por isso fica no sessionStorage.
const NEXT_KEY = 'bora_next';

async function route() {
  const u = me();
  if (!u && /^#\/carona\/[^/]+$/.test(location.hash)) sessionStorage.setItem(NEXT_KEY, location.hash);
  if (!u) { closeAllSheets(); return view === 'login' ? undefined : renderLogin(); }
  if (api.isRecovering?.()) { closeAllSheets(); return renderNewPassword(); }
  if (u.needsProfile) { closeAllSheets(); return renderOnboarding(); }
  const next = sessionStorage.getItem(NEXT_KEY);
  if (next) {
    sessionStorage.removeItem(NEXT_KEY);
    if (next !== location.hash) { location.hash = next; return; } // o hashchange chama route() de novo
  }
  const [, page = '', a, b] = (location.hash.replace(/^#/, '') || '/').split('/');
  switch (page) {
    case 'oferecer': return renderOffer();
    case 'pedir': return renderRequestForm();
    case 'viagens': return renderTrips();
    case 'perfil': return renderProfile();
    case 'pedidos':
      if (DIRS[a]) setDir(a);
      if (/^\d{4}-\d{2}-\d{2}$/.test(b || '') && b >= today()) state.date = b;
      if (a) history.replaceState(null, '', '#/pedidos');
      return renderFeed('requests');
    case 'carona':
      history.replaceState(null, '', '#/');
      renderFeed('rides');
      return openRide(a, { focus: true });
    default: return renderFeed('rides');
  }
}

// Atualiza a tela atual sem perder o que a pessoa está digitando.
async function refresh() {
  try {
    if (view === 'rides' || view === 'requests') { await loadFeed(); paintFeed(view); }
    else if (view === 'trips') { state.trips = await api.myTrips(); paintTrips(); }
    else if (view === 'profile') renderProfile();
    if (currentRide) await currentRide.reload();
  } catch { /* silencioso: tenta de novo depois */ }
}

/* ============================== ações ============================== */

const actions = {
  swap() {
    setDir(state.dir === 'PI' ? 'IP' : 'PI');
    state.swapAnim = true;
    vibrate();
    paintFeed(view);
  },
  'pick-date'(el) { state.date = el.dataset.date; vibrate(8); paintFeed(view); },
  'open-ride'(el) { openRide(el.dataset.id); },

  create() {
    openSheet(`<div class="create">
      <h3>O que você precisa?</h3>
      <a href="#/oferecer" class="tile" data-dismiss>
        <span class="tile-ic brand">${icon('car')}</span>
        <div><b>Oferecer carona</b><small>Vou de carro e tenho lugares sobrando</small></div>${icon('chev')}</a>
      <a href="#/pedir" class="tile" data-dismiss>
        <span class="tile-ic amber">${icon('hand')}</span>
        <div><b>Pedir carona</b><small>Preciso ir num horário fora do ônibus</small></div>${icon('chev')}</a>
    </div>`);
  },
  'go-offer'() { closeAllSheets(); location.hash = '#/oferecer'; },
  'go-request'() { closeAllSheets(); location.hash = '#/pedir'; },
  back() { if (navigated) history.back(); else location.hash = '#/'; },

  'draft-set'(el) {
    const k = el.dataset.k;
    let v = el.dataset.v;
    if (k === 'weeks') v = Number(v);
    draft[k] = v;
    // Pedido: escolheu o início pela sugestão? As próximas sugestões vão para o "Até".
    if (draft.kind === 'request' && k === 'from' && !draft.to) draft.timeTarget = 'to';
    if (k === 'date' && draft.kind === 'offer' && !draft.repeat) draft.weekdays = [parseYmd(v).getDay()];
    if (k === 'dir' && draft.kind === 'offer') {
      const last = lastOffer(v);
      draft.meeting = last.meeting || ''; draft.dropoff = last.dropoff || '';
    }
    paintDraft();
  },
  'draft-toggle'(el) { draft[el.dataset.k] = !draft[el.dataset.k]; vibrate(8); paintDraft(); },
  'draft-wd'(el) {
    const w = Number(el.dataset.v);
    draft.weekdays = draft.weekdays.includes(w) ? draft.weekdays.filter((x) => x !== w) : [...draft.weekdays, w];
    paintDraft();
  },
  'draft-step'(el) {
    const k = el.dataset.k;
    draft[k] = Math.min(Number(el.dataset.max), Math.max(Number(el.dataset.min), draft[k] + Number(el.dataset.d)));
    vibrate(6);
    paintDraft();
  },
  'other-date'() {
    const input = $('#otherDate');
    try { input.showPicker(); } catch { input.focus(); input.click(); }
  },
  'publish-ride': publishRide,
  'publish-request': publishRequest,

  async book(el) {
    await api.bookSeat(el.dataset.id);
    vibrate(25);
    toast('Pedido enviado! 🙌 Dê um toque no motorista pelo WhatsApp');
    await currentRide?.reload();
    refresh();
  },
  async booking(el) {
    const st = el.dataset.status;
    await api.setBookingStatus(el.dataset.id, st);
    vibrate(20);
    toast(st === 'accepted' ? 'Lugar confirmado ✅' : 'Pedido recusado');
    await refresh();
  },
  async 'cancel-booking'(el) {
    const ok = await choose({ title: 'Desistir do lugar?', text: 'Avise o motorista pelo WhatsApp, combinado?', options: [{ label: 'Sim, desistir', value: true, cls: 'danger' }] });
    if (!ok) return;
    await api.cancelBooking(el.dataset.id);
    toast('Pronto, você saiu dessa carona');
    await refresh();
  },
  async 'cancel-ride'(el) {
    const r = currentRide?.ride || await api.getRide(el.dataset.id);
    const n = r ? accepted(r).length : 0;
    const warn = n ? `${n} ${n > 1 ? 'pessoas confirmadas' : 'pessoa confirmada'}: avise pelo WhatsApp.` : 'Ela vai sumir da lista.';
    let all = false;
    if (r?.group_id) {
      const v = await choose({ title: 'Cancelar carona', text: `Essa carona se repete toda semana. ${warn}`, options: [
        { label: 'Cancelar só esta', value: 'one', cls: 'soft' },
        { label: 'Esta e as próximas', value: 'all', cls: 'danger' },
      ] });
      if (!v) return;
      all = v === 'all';
    } else {
      const v = await choose({ title: 'Cancelar esta carona?', text: warn, options: [{ label: 'Sim, cancelar', value: true, cls: 'danger' }] });
      if (!v) return;
    }
    await api.cancelRide(el.dataset.id, { all });
    toast('Carona cancelada');
    currentRide?.close();
    refresh();
  },
  async 'share-ride'(el) {
    const r = currentRide?.ride?.id === el.dataset.id ? currentRide.ride : await api.getRide(el.dataset.id);
    if (!r) return;
    shareSheet({ title: 'Divulgar carona', subtitle: 'Esta é a mensagem que vai pro grupo:', text: rideShareText(r) });
  },
  'share-request'(el) {
    const q = findRequest(el.dataset.id);
    if (q) shareSheet({ title: 'Divulgar pedido', subtitle: 'Esta é a mensagem que vai pro grupo:', text: requestShareText(q) });
  },
  async 'del-request'(el) {
    const ok = await choose({ title: 'Remover seu pedido?', text: 'Conseguiu carona? Que bom! 🎉', options: [{ label: 'Remover pedido', value: true, cls: 'danger' }] });
    if (!ok) return;
    await api.deleteRequest(el.dataset.id);
    toast('Pedido removido');
    refresh();
  },
  // Motorista viu um pedido e tem lugar: escolhe uma carona sua (ou cria uma) e manda o convite.
  async 'offer-seat'(el) {
    const q = findRequest(el.dataset.id);
    if (!q) return;
    state.trips = await api.myTrips();
    const name = firstName(q.user?.name);
    const invited = myInviteFor(q);
    if (invited) return sendOffer(invited.r.id, q); // já convidou: só manda a mensagem de novo
    const mine = state.trips.driving
      .filter((r) => r.date === q.date && r.direction === q.direction && !departed(r.date, r.time))
      .sort((a, b) => a.time.localeCompare(b.time));
    let rideId = '__new';
    if (mine.length) {
      rideId = await choose({
        title: `Oferecer lugar pra ${name}`,
        text: `${name} precisa ir ${reqWindow(q)}. Em qual carona sua?`,
        options: [
          ...mine.map((r) => {
            const left = seatsLeft(r);
            return { value: r.id, cls: 'soft', html: `<b>${esc(r.time)}</b> · saída: ${esc(r.meeting_point)} · ${left ? `${left} ${left === 1 ? 'lugar' : 'lugares'}` : 'lotada'}` };
          }),
          { value: '__new', cls: 'soft', label: 'Publicar outra carona' },
        ],
      });
      if (!rideId) return;
    }
    if (rideId === '__new') {
      offerFor = q;
      closeAllSheets();
      location.hash = '#/oferecer';
      return;
    }
    await sendOffer(rideId, q);
  },
  async 'answer-offer'(el) {
    const yes = el.dataset.v === 'yes';
    if (!yes) {
      const ok = await choose({ title: 'Dispensar o convite?', text: 'O lugar fica livre pra outra pessoa. Se puder, avise o motorista.', options: [{ label: 'Não preciso mais', value: true, cls: 'danger' }] });
      if (!ok) return;
    }
    await api.answerOffer(el.dataset.id, yes);
    if (yes) markSeen(el.dataset.id, 'accepted');
    vibrate(25);
    toast(yes ? 'Lugar confirmado ✅ Combine os detalhes pelo WhatsApp' : 'Convite dispensado');
    await currentRide?.reload();
    await refresh();
  },
  async 'withdraw-offer'(el) {
    const ok = await choose({ title: 'Retirar o convite?', text: 'A pessoa não vai mais conseguir aceitar esse lugar.', options: [{ label: 'Retirar convite', value: true, cls: 'danger' }] });
    if (!ok) return;
    await api.withdrawOffer(el.dataset.id);
    toast('Convite retirado');
    await refresh();
  },
  copy(el) { return copyText(el.dataset.text); },
  async 'native-share'(el) { try { await navigator.share({ text: el.dataset.text }); } catch { /* cancelado */ } },

  'edit-profile'() {
    openSheet(`<h3 class="sheet-title">Editar perfil</h3>${profileForm(me(), 'edit')}`);
  },
  how() { openSheet(HOW); },
  async install() {
    if (installPrompt) {
      const p = installPrompt;
      installPrompt = null; // o navegador só deixa usar uma vez
      try { await p.prompt(); await p.userChoice; return; } catch { /* sem permissão: mostra as instruções */ }
    }
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    openSheet(`<div class="how"><h3>Instalar no celular</h3>
      <p class="muted">O ${esc(APP)} vira um ícone na tela inicial e abre como um aplicativo, sem passar pela loja.</p>
      <ol class="steps">${ios
        ? '<li>Abra este site no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> (o quadrado com a seta).</li><li>Escolha <b>Adicionar à Tela de Início</b>.</li>'
        : '<li>Abra este site no <b>Chrome</b>.</li><li>Toque no menu <b>⋮</b> no canto de cima.</li><li>Escolha <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.</li>'}</ol>
      <button class="btn soft block lg" data-dismiss>Entendi</button></div>`);
  },
  async logout() {
    const ok = await choose({ title: 'Sair da sua conta?', options: [{ label: 'Sair', value: true, cls: 'danger' }] });
    if (ok) { await api.signOut(); state.feed = null; state.trips = null; location.hash = '#/'; route(); }
  },
  async 'logout-now'() { await api.signOut(); route(); },

  // login
  async 'local-start'() { await api.startLocal(); route(); },
  async 'demo-login'() {
    const users = api.demoUsers();
    const id = await choose({
      title: 'Entrar como…',
      text: 'Perfis de exemplo para testar os dois lados: motorista e passageiro.',
      options: users.map((p) => ({ value: p.id, cls: 'soft person-opt', html: `${avatar(p, 32)}<span>${esc(p.name)}<small>${esc(p.course)}</small></span>` })),
    });
    if (id) { await api.signInAs(id); state.feed = null; state.trips = null; route(); }
  },
  'switch-user'() { return actions['demo-login'](); },
  async 'reset-demo'() {
    const ok = await choose({ title: 'Restaurar dados de exemplo?', text: 'Apaga tudo o que foi criado neste navegador e volta às caronas de exemplo.', options: [{ label: 'Restaurar', value: true, cls: 'danger' }] });
    if (ok) { await api.resetDemo(); state.feed = null; state.trips = null; location.hash = '#/'; route(); }
  },
  async 'google-login'() {
    if (api.mode !== 'local') return api.signInGoogle();
    // Demonstração: simula a escolha de conta do Google com os perfis de teste.
    const id = await choose({
      title: 'Entrar com Google (simulação)',
      text: 'No app publicado, aqui abre a tela de contas do Google. Na demonstração, escolha um perfil de teste ou crie um novo.',
      options: [
        ...api.demoUsers().map((p) => ({ value: p.id, cls: 'soft person-opt', html: `${avatar(p, 32)}<span>${esc(p.name)}<small>${esc(p.course)}</small></span>` })),
        { value: '__new', cls: 'soft', label: 'Usar outra conta (criar perfil)' },
      ],
    });
    if (!id) return;
    state.feed = null; state.trips = null;
    if (id === '__new') await api.startLocal(); else await api.signInAs(id);
    route();
  },
  'login-tab'(el) { renderLogin({ tab: el.dataset.tab, email: $('input[name=email]')?.value.trim() }); },
  'login-forgot'() { renderLogin({ forgot: true, email: $('input[name=email]')?.value.trim() }); },
  'toggle-pass'(el) {
    const input = el.parentElement.querySelector('input');
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    el.setAttribute('aria-label', show ? 'Esconder senha' : 'Mostrar senha');
    el.classList.toggle('on', show);
  },
};

const forms = {
  async profileForm(f) {
    const fd = new FormData(f);
    const data = {
      name: String(fd.get('name') || '').trim().replace(/\s+/g, ' '),
      phone: formatPhone(String(fd.get('phone') || '')),
      institution: String(fd.get('institution') || '').trim() || null,
      course: String(fd.get('course') || '').trim() || null,
    };
    if (data.name.length < 2) throw new Error('Digite seu nome');
    const digits = data.phone.replace(/\D/g, '');
    if (digits.length < 10) throw new Error('Confira o WhatsApp: precisa do DDD + número');
    await api.saveProfile(data);
    if (f.dataset.mode === 'edit') {
      sheets[sheets.length - 1]?.close();
      toast('Perfil atualizado');
      renderProfile();
    } else {
      toast(`Bem-vindo(a), ${firstName(data.name)}! 🎉`);
      // Chegou por um link de carona (ex.: convite)? route() abre ele; senão, vai para o início.
      if (!sessionStorage.getItem(NEXT_KEY)) location.hash = '#/';
      route();
    }
  },
  async passForm(f) {
    const fd = new FormData(f);
    const email = String(fd.get('email') || '').trim().toLowerCase();
    const password = String(fd.get('password') || '');
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Confira o e-mail digitado');
    if (f.dataset.tab === 'signup') {
      if (password.length < PASS_MIN) throw new Error(`A senha precisa ter pelo menos ${PASS_MIN} caracteres`);
      const { confirm } = await api.signUp(email, password);
      if (confirm) renderLogin({ sent: 'confirm', email });
    } else {
      if (!password) throw new Error('Digite sua senha');
      await api.signInPassword(email, password);
    }
  },
  async forgotForm(f) {
    const email = String(new FormData(f).get('email') || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Confira o e-mail digitado');
    await api.resetPassword(email);
    renderLogin({ sent: 'reset', email });
  },
  async newPassForm(f) {
    const password = String(new FormData(f).get('password') || '');
    if (password.length < PASS_MIN) throw new Error(`A senha precisa ter pelo menos ${PASS_MIN} caracteres`);
    await api.updatePassword(password);
    toast('Senha nova salva ✅');
  },
};

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  e.preventDefault();
  if (el.getAttribute('aria-busy') === 'true') return;
  el.setAttribute('aria-busy', 'true');
  try { await fn(el, e); }
  catch (err) { console.warn(err); vibrate([20, 40, 20]); toast(err.message || 'Algo deu errado', 'err'); }
  finally { el.removeAttribute('aria-busy'); }
});

document.addEventListener('submit', async (e) => {
  const f = e.target;
  const h = forms[f.id];
  if (!h) return;
  e.preventDefault();
  const btn = f.querySelector('[type=submit]');
  btn?.setAttribute('aria-busy', 'true');
  try { await h(f); }
  catch (err) { toast(err.message || 'Algo deu errado', 'err'); }
  finally { btn?.removeAttribute('aria-busy'); }
});

document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.dataset.mask === 'phone') t.value = formatPhone(t.value);
  const f = t.dataset.field;
  if (f && draft) {
    draft[f] = t.value;
    if (f === 'date' && t.value) {
      if (t.value < today()) { draft.date = today(); }
      if (draft.kind === 'offer' && !draft.repeat) draft.weekdays = [parseYmd(draft.date).getDay()];
      paintDraft();
    }
    // Chips de horário: destaca o chip quando a hora digitada bate com ele.
    if (t.type === 'time') {
      if (draft.kind === 'request') updateRequestTimeChips();
      else document.querySelectorAll(`[data-action="draft-set"][data-k="${f}"]`)
        .forEach((c) => c.classList.toggle('on', c.dataset.v === t.value));
    }
  }
});
// Ao tocar em "A partir de" ou "Até", as sugestões passam a preencher esse campo.
document.addEventListener('focusin', (e) => {
  const f = e.target.dataset?.field;
  if (draft?.kind === 'request' && (f === 'from' || f === 'to') && draft.timeTarget !== f) {
    draft.timeTarget = f;
    updateRequestTimeChips();
  }
});

/* ============================== inicialização ============================== */

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installPrompt = e; });
window.addEventListener('offline', () => toast('Sem internet. O que você vê pode estar desatualizado.', 'err'));
window.addEventListener('online', () => { toast('Conexão de volta ✅'); refresh(); });
window.addEventListener('hashchange', async () => {
  navigated = true;
  closeAllSheets();
  await route();
  if (afterNav) { const fn = afterNav; afterNav = null; fn(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden) refresh(); }, 30_000);

(async function boot() {
  try {
    await api.init();
  } catch (e) {
    $('#app').innerHTML = `<div class="empty"><div class="empty-art">📡</div><h3>Não foi possível conectar</h3><p>${esc(e.message)}</p><button class="btn primary" onclick="location.reload()">Tentar de novo</button></div>`;
    return;
  }
  api.onChange(() => { if (view === 'offer' || view === 'request') return; route(); });
  route();
  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
