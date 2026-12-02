// Modo demonstração: todos os dados ficam no localStorage deste navegador.
// Tem a mesma interface do store-supabase.js, então o app não sabe a diferença.

import { checkRide, checkRequest, conflicts, departed, validPhone } from './rules.js';

const DB_KEY = 'bora_db_v1';
const ME_KEY = 'bora_me';

const uid = () =>
  globalThis.crypto?.randomUUID?.() ??
  'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayFromNow = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };
const nowIso = () => new Date().toISOString();

function seed() {
  const P = (id, name, phone, institution, course) =>
    ({ id, name, phone, institution, course, avatar_url: null, demo: true, created_at: nowIso() });
  const profiles = [
    P('demo-ana', 'Ana Luiza Kramer', '(55) 90000-0001', 'UNIJUÍ', 'Medicina'),
    P('demo-bruno', 'Bruno Schneider', '(55) 90000-0002', 'UNIJUÍ', 'Engenharia Civil'),
    P('demo-carla', 'Carla Weber', '(55) 90000-0003', 'UNIJUÍ', 'Direito'),
    P('demo-diego', 'Diego Fontana', '(55) 90000-0004', 'UNIJUÍ', 'Agronomia'),
    P('demo-fe', 'Fernanda Lopes', '(55) 90000-0005', 'UNIJUÍ', 'Psicologia'),
    P('demo-gabriel', 'Gabriel Rossi', '(55) 90000-0006', 'UNIJUÍ', 'Nutrição'),
  ];
  const rides = [], bookings = [], requests = [];

  const ride = (driver, offset, direction, time, meeting, dropoff, seats, price, notes = null, group = null, date = null) => {
    const r = {
      id: uid(), driver_id: driver, direction, date: date || ymd(dayFromNow(offset)), time,
      meeting_point: meeting, dropoff, seats, price, notes, group_id: group, status: 'active', created_at: nowIso(),
    };
    rides.push(r);
    return r;
  };
  const book = (r, who, status = 'accepted', message = null) =>
    bookings.push({ id: uid(), ride_id: r.id, passenger_id: who, status, message, created_at: nowIso() });
  const ask = (who, offset, direction, from, to, notes) =>
    requests.push({ id: uid(), user_id: who, direction, date: ymd(dayFromNow(offset)), time_from: from, time_to: to, notes, created_at: nowIso() });

  // Carona fixa: Ana vai toda segunda e quarta de manhã.
  const g = uid();
  for (let i = 0; i < 14; i++) {
    const d = dayFromNow(i);
    if (d.getDay() === 1 || d.getDay() === 3) {
      const r = ride('demo-ana', i, 'PI', '07:10', 'Rodoviária', 'UNIJUÍ', 3, 10,
        'Saio pontualmente. Se alguém precisar, volto às 12h30.', g, ymd(d));
      if (i < 3) book(r, 'demo-carla');
    }
  }

  let r;
  r = ride('demo-diego', 0, 'PI', '13:20', 'Praça central', 'UNIJUÍ', 4, 12, 'Tenho espaço pra mochila e notebook.');
  book(r, 'demo-bruno');
  ride('demo-carla', 0, 'IP', '16:50', 'UNIJUÍ', 'Centro', 2, 10, 'Vou sair antes da última aula hoje.');
  r = ride('demo-fe', 0, 'PI', '18:00', 'Centro', 'UNIJUÍ', 3, 10);
  book(r, 'demo-gabriel');
  book(r, 'demo-ana', 'pending', 'Posso te esperar no posto?');
  r = ride('demo-gabriel', 0, 'IP', '22:40', 'UNIJUÍ – estacionamento', 'Centro', 2, 10);
  book(r, 'demo-ana');
  book(r, 'demo-fe');

  ride('demo-fe', 1, 'PI', '17:30', 'Centro', 'UNIJUÍ', 3, 10);
  r = ride('demo-diego', 1, 'IP', '12:15', 'UNIJUÍ', 'Centro', 3, 12);
  book(r, 'demo-gabriel');
  ride('demo-bruno', 1, 'IP', '21:10', 'UNIJUÍ', 'Rodoviária', 4, 10, 'Saio no intervalo, quem tiver só a primeira aula pode vir.');
  ride('demo-bruno', 2, 'PI', '17:40', 'Posto da entrada da cidade', 'UNIJUÍ', 4, 10);
  ride('demo-fe', 2, 'IP', '22:30', 'UNIJUÍ', 'Centro', 3, 10);
  ride('demo-gabriel', 3, 'PI', '06:50', 'Centro', 'UNIJUÍ', 3, 10);
  ride('demo-carla', 3, 'IP', '18:20', 'Centro de Ijuí', 'Praça central', 2, 10);
  ride('demo-diego', 4, 'PI', '17:20', 'Praça central', 'UNIJUÍ', 4, 12);

  ask('demo-bruno', 0, 'IP', '19:30', '21:00', 'Tenho só a primeira aula hoje.');
  ask('demo-gabriel', 0, 'PI', '12:00', '13:00', null);
  ask('demo-carla', 1, 'PI', '06:30', '07:30', 'Tenho prova às 8h!');
  ask('demo-ana', 2, 'IP', '17:00', '18:00', 'Posso dividir a gasolina.');

  return { profiles, rides, bookings, requests };
}

function load() {
  try {
    const db = JSON.parse(localStorage.getItem(DB_KEY) || 'null');
    if (db && Array.isArray(db.rides)) return db;
  } catch { /* dados corrompidos: recria */ }
  const db = seed();
  localStorage.setItem(DB_KEY, JSON.stringify(db));
  return db;
}

export function createLocalStore() {
  let db = load();
  // sessionStorage permite abrir duas abas como pessoas diferentes durante o teste.
  let meId = sessionStorage.getItem(ME_KEY) || localStorage.getItem(ME_KEY);
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  const save = () => localStorage.setItem(DB_KEY, JSON.stringify(db));
  const setMe = (id) => {
    meId = id;
    if (id) { sessionStorage.setItem(ME_KEY, id); localStorage.setItem(ME_KEY, id); }
    else { sessionStorage.removeItem(ME_KEY); localStorage.removeItem(ME_KEY); }
  };

  // Outra aba mudou os dados: recarrega.
  globalThis.addEventListener?.('storage', (e) => {
    if (e.key === DB_KEY) { db = load(); emit(); }
  });

  const prof = (id) => db.profiles.find((p) => p.id === id) || { id, name: 'Usuário', phone: '' };
  const me = () => (meId ? db.profiles.find((p) => p.id === meId) : null);
  const need = () => { if (!me()) throw new Error('Entre na sua conta primeiro'); return me(); };
  const fail = (msg) => { throw new Error(msg); };
  const hydrateRide = (r) => ({
    ...r,
    driver: prof(r.driver_id),
    bookings: db.bookings.filter((b) => b.ride_id === r.id).map((b) => ({ ...b, passenger: prof(b.passenger_id) })),
  });
  const byWhen = (a, b) => (a.date + (a.time || a.time_from)).localeCompare(b.date + (b.time || b.time_from));
  const today = () => ymd(new Date());
  const rideOf = (id) => db.rides.find((r) => r.id === id);
  const acceptedCount = (rideId) => db.bookings.filter((b) => b.ride_id === rideId && b.status === 'accepted').length;
  const shortDate = (s) => s.split('-').reverse().slice(0, 2).join('/');

  // Passageiro já tem lugar confirmado em outra carona no mesmo dia e sentido?
  function confirmedElsewhere(userId, ride) {
    return db.bookings.some((b) => {
      if (b.passenger_id !== userId || b.status !== 'accepted' || b.ride_id === ride.id) return false;
      const o = rideOf(b.ride_id);
      return o && o.status === 'active' && o.date === ride.date && o.direction === ride.direction;
    });
  }
  // Regras para entrar (ou voltar) na fila de uma carona.
  function checkCanBook(userId, r) {
    if (!r || r.status !== 'active') fail('Essa carona foi cancelada');
    if (r.driver_id === userId) fail('Essa carona é sua');
    if (departed(r.date, r.time)) fail('Essa carona já saiu');
    if (acceptedCount(r.id) >= r.seats) fail('Carona lotada');
    if (confirmedElsewhere(userId, r)) fail('Você já tem lugar confirmado em outra carona nesse dia e sentido');
  }
  // Regras para o motorista oferecer (convidar) um lugar a alguém.
  function checkCanOffer(driverId, userId, r) {
    if (!r || r.status !== 'active') fail('Essa carona foi cancelada');
    if (r.driver_id !== driverId) fail('Só o motorista pode oferecer lugar');
    if (userId === driverId) fail('Essa carona é sua');
    if (departed(r.date, r.time)) fail('Essa carona já saiu');
    if (acceptedCount(r.id) >= r.seats) fail('Carona lotada');
    if (confirmedElsewhere(userId, r)) fail('Essa pessoa já confirmou lugar em outra carona nesse horário');
  }
  // Lugar confirmado: libera os outros pedidos e convites da pessoa no mesmo dia e sentido,
  // e tira da lista o pedido de carona dela, que já foi resolvido.
  function confirm(b, r) {
    b.status = 'accepted';
    db.bookings.forEach((o) => {
      const or = rideOf(o.ride_id);
      if (o.id !== b.id && o.passenger_id === b.passenger_id && (o.status === 'pending' || o.status === 'offered')
          && or && or.date === r.date && or.direction === r.direction) o.status = 'cancelled';
    });
    db.requests = db.requests.filter((q) => !(q.user_id === b.passenger_id && q.date === r.date && q.direction === r.direction));
  }

  return {
    mode: 'local',
    async init() {},
    onChange(fn) { listeners.add(fn); },

    getUser() {
      const p = me();
      if (p) return p;
      if (meId) return { id: meId, needsProfile: true, name: '' };
      return null;
    },
    async startLocal() { setMe(uid()); emit(); },
    async signInAs(id) { setMe(id); emit(); },
    demoUsers() { return db.profiles.filter((p) => p.demo); },
    async resetDemo() { localStorage.removeItem(DB_KEY); db = load(); setMe(null); emit(); },
    async signOut() { setMe(null); emit(); },

    async saveProfile(data) {
      if (!meId) fail('Sessão expirada');
      const name = String(data.name || '').trim();
      if (name.length < 2 || name.length > 60) fail('Digite seu nome');
      if (!validPhone(data.phone)) fail('Confira o WhatsApp: precisa do DDD + número');
      const row = { ...data, name };
      const existing = db.profiles.find((p) => p.id === meId);
      if (existing) Object.assign(existing, row);
      else db.profiles.push({ id: meId, avatar_url: null, created_at: nowIso(), ...row });
      save();
    },

    async feed({ from, to }) {
      const inRange = (x) => x.date >= from && x.date <= to;
      return {
        rides: db.rides.filter((r) => r.status === 'active' && inRange(r)).sort(byWhen).map(hydrateRide),
        requests: db.requests.filter(inRange).sort(byWhen).map((q) => ({ ...q, user: prof(q.user_id) })),
      };
    },

    // Devolve também caronas canceladas, para o passageiro saber o que aconteceu.
    async getRide(id) {
      const r = rideOf(id);
      return r ? hydrateRide(r) : null;
    },

    async createRides(list) {
      const u = need();
      if (!list.length) fail('Nenhuma data escolhida');
      const mine = db.rides.filter((r) => r.driver_id === u.id && r.status === 'active');
      for (const r of list) {
        const err = checkRide(r);
        if (err) fail(err);
        const clash = mine.find((o) => conflicts(o, r)) || list.find((o) => o !== r && conflicts(o, r));
        if (clash) fail(`Você já tem uma carona às ${clash.time} em ${shortDate(clash.date)}`);
      }
      const ids = list.map((r) => {
        const row = { ...r, id: uid(), driver_id: u.id, status: 'active', created_at: nowIso() };
        db.rides.push(row);
        return row.id;
      });
      save();
      return ids;
    },

    async cancelRide(id, { all = false } = {}) {
      const u = need();
      const r = rideOf(id);
      if (!r || r.driver_id !== u.id) fail('Só o motorista pode cancelar');
      db.rides
        .filter((x) => x.id === id || (all && r.group_id && x.group_id === r.group_id && x.date >= r.date))
        .forEach((x) => { x.status = 'cancelled'; });
      save();
    },

    async createRequest(q) {
      const u = need();
      const err = checkRequest(q);
      if (err) fail(err);
      if (db.requests.some((x) => x.user_id === u.id && x.date === q.date && x.direction === q.direction)) {
        fail('Você já tem um pedido nesse dia e sentido');
      }
      const row = { ...q, id: uid(), user_id: u.id, created_at: nowIso() };
      db.requests.push(row);
      save();
      return row.id;
    },

    async deleteRequest(id) {
      const u = need();
      db.requests = db.requests.filter((q) => !(q.id === id && q.user_id === u.id));
      save();
    },

    async bookSeat(rideId, message = null) {
      const u = need();
      const r = rideOf(rideId);
      const existing = db.bookings.find((b) => b.ride_id === rideId && b.passenger_id === u.id);
      if (existing?.status === 'pending' || existing?.status === 'accepted') fail('Você já pediu lugar nessa carona');
      if (existing?.status === 'rejected') fail('O motorista não pôde te levar nessa carona');
      if (existing?.status === 'offered') fail('O motorista já te ofereceu um lugar: toque em Aceitar lugar');
      checkCanBook(u.id, r);
      if (existing) Object.assign(existing, { status: 'pending', message });
      else db.bookings.push({ id: uid(), ride_id: rideId, passenger_id: u.id, status: 'pending', message, created_at: nowIso() });
      save();
    },

    async setBookingStatus(id, status) {
      const u = need();
      if (!['accepted', 'rejected'].includes(status)) fail('Ação inválida');
      const b = db.bookings.find((x) => x.id === id);
      const r = b && rideOf(b.ride_id);
      if (!r || r.driver_id !== u.id) fail('Só o motorista pode responder');
      if (b.status !== 'pending') fail('Esse pedido já foi respondido ou cancelado');
      if (status === 'accepted') {
        if (r.status !== 'active') fail('Essa carona foi cancelada');
        if (acceptedCount(r.id) >= r.seats) fail('Carona lotada');
        if (confirmedElsewhere(b.passenger_id, r)) fail('Essa pessoa já confirmou lugar em outra carona nesse horário');
      }
      if (status === 'accepted') confirm(b, r);
      else b.status = status;
      save();
    },

    // Motorista oferece um lugar a quem pediu carona (convite). Devolve o status final:
    // 'offered' (convite enviado) ou 'accepted' (a pessoa já tinha pedido lugar e foi confirmada).
    async offerSeat(rideId, userId) {
      const u = need();
      const r = rideOf(rideId);
      const existing = db.bookings.find((b) => b.ride_id === rideId && b.passenger_id === userId);
      if (existing && ['offered', 'accepted'].includes(existing.status) && r?.driver_id === u.id) return existing.status;
      checkCanOffer(u.id, userId, r);
      if (existing?.status === 'pending') confirm(existing, r);
      else if (existing) existing.status = 'offered';
      else db.bookings.push({ id: uid(), ride_id: rideId, passenger_id: userId, status: 'offered', message: null, created_at: nowIso() });
      save();
      return existing?.status || 'offered';
    },

    // Quem recebeu o convite aceita (lugar confirmado) ou dispensa.
    async answerOffer(id, accept) {
      const u = need();
      const b = db.bookings.find((x) => x.id === id && x.passenger_id === u.id);
      if (!b || b.status !== 'offered') fail('Esse convite não está mais valendo');
      const r = rideOf(b.ride_id);
      if (accept) {
        if (!r || r.status !== 'active') fail('Essa carona foi cancelada');
        if (departed(r.date, r.time)) fail('Essa carona já saiu');
        if (acceptedCount(r.id) >= r.seats) fail('Carona lotada');
        if (confirmedElsewhere(u.id, r)) fail('Você já tem lugar confirmado em outra carona nesse dia e sentido');
        confirm(b, r);
      } else b.status = 'cancelled';
      save();
    },

    // Motorista retira um convite que ainda não foi respondido.
    async withdrawOffer(id) {
      const u = need();
      const b = db.bookings.find((x) => x.id === id);
      const r = b && rideOf(b.ride_id);
      if (!r || r.driver_id !== u.id) fail('Só o motorista pode retirar o convite');
      if (b.status !== 'offered') fail('Esse convite já foi respondido');
      b.status = 'cancelled';
      save();
    },

    async cancelBooking(id) {
      const u = need();
      const b = db.bookings.find((x) => x.id === id && x.passenger_id === u.id);
      if (!b) fail('Pedido não encontrado');
      if (!['pending', 'offered', 'accepted'].includes(b.status)) fail('Esse pedido não está mais ativo');
      b.status = 'cancelled';
      save();
    },

    async myTrips() {
      const u = need();
      const t = today();
      const driving = db.rides
        .filter((r) => r.driver_id === u.id && r.status === 'active' && r.date >= t)
        .sort(byWhen).map(hydrateRide);
      // Inclui caronas canceladas pelo motorista, para o passageiro ficar sabendo.
      const riding = db.bookings
        .filter((b) => b.passenger_id === u.id && b.status !== 'cancelled')
        .map((b) => ({ ...b, ride: rideOf(b.ride_id) }))
        .filter((b) => b.ride && b.ride.date >= t)
        .map((b) => ({ ...b, ride: hydrateRide(b.ride) }));
      const requests = db.requests
        .filter((q) => q.user_id === u.id && q.date >= t)
        .sort(byWhen).map((q) => ({ ...q, user: prof(q.user_id) }));
      return { driving, riding, requests };
    },
  };
}
