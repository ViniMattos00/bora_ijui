// Regras de negócio no banco real (supabase/schema.sql), rodando num Postgres em memória (PGlite).
// Simula o Supabase: tabela auth.users, função auth.uid() e o papel "authenticated" com RLS.
// Rodar: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { dayFromNow } from './helpers.mjs';

const schema = await readFile(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
const D = dayFromNow(2);
const U = {
  mot: '00000000-0000-4000-8000-000000000001',
  mot2: '00000000-0000-4000-8000-000000000002',
  ana: '00000000-0000-4000-8000-000000000003',
  beto: '00000000-0000-4000-8000-000000000004',
  caio: '00000000-0000-4000-8000-000000000005',
};

async function setup() {
  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated nologin;
  `);
  await db.exec(schema);
  await db.exec(`
    -- Tabelas: só o que o schema.sql concede (como num projeto novo do Supabase, sem liberação automática).
    grant usage on schema auth to authenticated;
    grant execute on all functions in schema auth to authenticated;
  `);
  for (const [k, id] of Object.entries(U)) {
    await db.query('insert into auth.users (id) values ($1)', [id]);
    await db.query('insert into public.profiles (id, name, phone) values ($1, $2, $3)', [id, `Pessoa ${k}`, '(55) 99999-0000']);
  }

  // Executa SQL como um usuário logado (RLS e gatilhos valendo).
  const as = (uid) => async (sql, params = []) => {
    await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
    try { return await db.query(sql, params); } finally { await db.exec('reset role;'); }
  };
  const one = async (sql, params) => (await db.query(sql, params)).rows[0];
  const ride = async (uid, over = {}) => {
    const r = { direction: 'PI', date: D, time: '18:00', meeting_point: 'Centro', seats: 2, price: 10, ...over };
    const res = await as(uid)(
      `insert into rides (driver_id, direction, date, time, meeting_point, seats, price, group_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8) returning id`,
      [uid, r.direction, r.date, r.time, r.meeting_point, r.seats, r.price, r.group_id ?? null]);
    return res.rows[0].id;
  };
  const book = (uid, rideId) => as(uid)('insert into bookings (ride_id, passenger_id) values ($1,$2) returning id', [rideId, uid]);
  const bookingId = async (rideId, uid) => (await one('select id from bookings where ride_id=$1 and passenger_id=$2', [rideId, uid])).id;
  const setStatus = async (uid, rideId, passenger, status) =>
    as(uid)('update bookings set status=$1 where id=$2', [status, await bookingId(rideId, passenger)]);
  const statusOf = async (rideId, uid) => (await one('select status from bookings where ride_id=$1 and passenger_id=$2', [rideId, uid])).status;
  return { db, as, one, ride, book, setStatus, statusOf, bookingId };
}

test('SQL: o schema roda duas vezes sem erro (pode ser reaplicado)', async () => {
  const { db } = await setup();
  await db.exec(schema);
});

test('SQL RN02 motorista publica; ninguém publica em nome de outro', async () => {
  const { as, ride } = await setup();
  await ride(U.mot);
  await assert.rejects(
    as(U.ana)(`insert into rides (driver_id, direction, date, time, meeting_point, seats) values ($1,'PI',$2,'19:00','X',2)`, [U.mot, D]),
    /row-level security/);
});

test('SQL RN03/RN05 bloqueia horário passado e conflito de horário do mesmo motorista', async () => {
  const { ride } = await setup();
  await assert.rejects(ride(U.mot, { date: dayFromNow(-1) }), /já passou/);
  await ride(U.mot, { time: '18:00' });
  await assert.rejects(ride(U.mot, { time: '18:30', direction: 'IP' }), /Você já tem uma carona às 18:00/);
  await ride(U.mot, { time: '18:45' });
  await ride(U.mot2, { time: '18:00' });
});

test('SQL RN04 limites de lugares, valor e horário', async () => {
  const { ride } = await setup();
  await assert.rejects(ride(U.mot, { seats: 0 }), /check/);
  await assert.rejects(ride(U.mot, { seats: 9 }), /check/);
  await assert.rejects(ride(U.mot, { price: 101 }), /check/);
  await assert.rejects(ride(U.mot, { time: '25:00' }), /Horário inválido/);
  await assert.rejects(ride(U.mot, { meeting_point: '  ' }), /check/);
});

test('SQL RN06 pedido de lugar fica pendente; não pode na própria carona, nem duas vezes, nem já aceito', async () => {
  const { as, ride, book, statusOf } = await setup();
  const r = await ride(U.mot);
  await book(U.ana, r);
  assert.equal(await statusOf(r, U.ana), 'pending');
  await assert.rejects(book(U.ana, r), /duplicate key/);
  await assert.rejects(book(U.mot, r), /é sua/);
  await assert.rejects(
    as(U.beto)(`insert into bookings (ride_id, passenger_id, status) values ($1,$2,'accepted')`, [r, U.beto]),
    /row-level security/);
});

test('SQL RN07 aceita até lotar e não deixa passar do número de lugares', async () => {
  const { ride, book, setStatus } = await setup();
  const r = await ride(U.mot, { seats: 2 });
  for (const p of [U.ana, U.beto, U.caio]) await book(p, r);
  await setStatus(U.mot, r, U.ana, 'accepted');
  await setStatus(U.mot, r, U.beto, 'accepted');
  await assert.rejects(setStatus(U.mot, r, U.caio, 'accepted'), /lotada/);
  await assert.rejects(book(U.mot2, r), /lotada/);
});

test('SQL RN08 passageiro não se aceita; terceiros não mexem; motorista só responde pendentes', async () => {
  const { as, ride, book, setStatus, statusOf, bookingId } = await setup();
  const r = await ride(U.mot);
  await book(U.ana, r);
  await assert.rejects(setStatus(U.ana, r, U.ana, 'accepted'), /Ação inválida/);
  const res = await as(U.beto)('update bookings set status=$1 where id=$2', ['accepted', await bookingId(r, U.ana)]);
  assert.equal(res.affectedRows, 0, 'RLS: terceiro não enxerga a reserva para alterar');
  assert.equal(await statusOf(r, U.ana), 'pending');
  await setStatus(U.mot, r, U.ana, 'rejected');
  await assert.rejects(setStatus(U.mot, r, U.ana, 'accepted'), /já foi respondido/);
});

test('SQL RN09 recusado não pede de novo; quem cancelou pode', async () => {
  const { ride, book, setStatus, statusOf } = await setup();
  const r = await ride(U.mot);
  await book(U.ana, r);
  await setStatus(U.mot, r, U.ana, 'rejected');
  await assert.rejects(setStatus(U.ana, r, U.ana, 'pending'), /não pôde te levar/);
  await book(U.beto, r);
  await setStatus(U.beto, r, U.beto, 'cancelled');
  await setStatus(U.beto, r, U.beto, 'pending');
  assert.equal(await statusOf(r, U.beto), 'pending');
});

test('SQL RN10/RN11 confirmação libera outros pedidos e o pedido de carona; bloqueia segundo lugar', async () => {
  const { as, ride, book, setStatus, statusOf, one } = await setup();
  const a = await ride(U.mot, { time: '18:00' });
  const b = await ride(U.mot2, { time: '18:10' });
  const c = await ride(U.mot, { time: '07:00', date: dayFromNow(3) });
  await as(U.ana)(`insert into requests (user_id, direction, date, time_from) values ($1,'PI',$2,'17:00')`, [U.ana, D]);
  await book(U.ana, a);
  await book(U.ana, b);
  await book(U.ana, c);
  await setStatus(U.mot, a, U.ana, 'accepted');
  assert.equal(await statusOf(b, U.ana), 'cancelled');
  assert.equal(await statusOf(c, U.ana), 'pending', 'outro dia não é afetado');
  assert.equal((await one('select count(*)::int n from requests where user_id=$1', [U.ana])).n, 0);
  await assert.rejects(setStatus(U.ana, b, U.ana, 'pending'), /já tem lugar confirmado/);
});

test('SQL RN12 desistência libera o lugar', async () => {
  const { ride, book, setStatus } = await setup();
  const r = await ride(U.mot, { seats: 1 });
  await book(U.ana, r);
  await setStatus(U.mot, r, U.ana, 'accepted');
  await assert.rejects(book(U.beto, r), /lotada/);
  await setStatus(U.ana, r, U.ana, 'cancelled');
  await book(U.beto, r);
});

test('SQL RN13 carona cancelada não recebe pedidos, não volta e não pode ser editada', async () => {
  const { as, ride, book } = await setup();
  const r = await ride(U.mot);
  await assert.rejects(as(U.mot)(`update rides set time='19:00' where id=$1`, [r]), /editar/);
  const other = await as(U.ana)(`update rides set status='cancelled' where id=$1`, [r]);
  assert.equal(other.affectedRows, 0, 'só o motorista cancela');
  await as(U.mot)(`update rides set status='cancelled' where id=$1`, [r]);
  await assert.rejects(book(U.ana, r), /cancelada/);
  await assert.rejects(as(U.mot)(`update rides set status='active' where id=$1`, [r]), /reativada/);
});

test('SQL RN15 não pede lugar em carona que já saiu', async () => {
  const { db, book } = await setup();
  await db.exec(`set session_replication_role = replica;`); // insere sem gatilhos, como se fosse antiga
  const { rows } = await db.query(
    `insert into rides (driver_id, direction, date, time, meeting_point, seats) values ($1,'PI',$2,'08:00','X',2) returning id`,
    [U.mot, dayFromNow(-1)]);
  await db.exec(`set session_replication_role = origin;`);
  await assert.rejects(book(U.ana, rows[0].id), /já saiu/);
});

test('SQL RN16 pedidos de carona: um por dia e sentido, horários coerentes, só o dono apaga', async () => {
  const { as, one } = await setup();
  const ins = (uid, dir, from, to = null, date = D) =>
    as(uid)(`insert into requests (user_id, direction, date, time_from, time_to) values ($1,$2,$3,$4,$5) returning id`, [uid, dir, date, from, to]);
  const { rows } = await ins(U.ana, 'IP', '21:00', '22:30');
  await assert.rejects(ins(U.ana, 'IP', '22:00'), /já tem um pedido/);
  await assert.rejects(ins(U.beto, 'IP', '22:00', '21:00'), /check/);
  await assert.rejects(ins(U.beto, 'IP', '22:00', null, dayFromNow(-1)), /já passou/);
  await assert.rejects(ins(U.beto, 'IP', '22:00').then(() => as(U.ana)(
    `insert into requests (user_id, direction, date, time_from) values ($1,'PI',$2,'07:00')`, [U.beto, D])), /row-level security/);
  const del = await as(U.beto)('delete from requests where id=$1', [rows[0].id]);
  assert.equal(del.affectedRows, 0);
  await as(U.ana)('delete from requests where id=$1', [rows[0].id]);
  assert.equal((await one('select count(*)::int n from requests where user_id=$1', [U.ana])).n, 0);
});

test('SQL RN01 perfil: só cria o próprio e exige telefone válido', async () => {
  const { db, as } = await setup();
  const novo = '00000000-0000-4000-8000-0000000000aa';
  await db.query('insert into auth.users (id) values ($1)', [novo]);
  await assert.rejects(as(novo)(`insert into profiles (id, name, phone) values ($1,'Outro','(55) 99999-0000')`, [U.ana]), /row-level security|duplicate/);
  await assert.rejects(as(novo)(`insert into profiles (id, name, phone) values ($1,'Novo','9999')`, [novo]), /check/);
  await as(novo)(`insert into profiles (id, name, phone) values ($1,'Novo','(55) 99999-0000')`, [novo]);
});

/* ---------- convite: motorista oferece lugar a quem pediu carona ---------- */

const INVITE = `insert into bookings (ride_id, passenger_id, status) values ($1,$2,'offered')`;

test('SQL RN18 convite: motorista oferece, não ocupa lugar; a pessoa aceita; libera pedidos e o pedido de carona', async () => {
  const { as, ride, book, setStatus, statusOf, one } = await setup();
  const r = await ride(U.mot, { time: '18:00' });
  const outra = await ride(U.mot2, { time: '18:10' });
  await as(U.ana)(`insert into requests (user_id, direction, date, time_from) values ($1,'PI',$2,'17:30')`, [U.ana, D]);
  await book(U.ana, outra);
  await as(U.mot)(INVITE, [r, U.ana]);
  assert.equal(await statusOf(r, U.ana), 'offered');
  await setStatus(U.ana, r, U.ana, 'accepted');
  assert.equal(await statusOf(r, U.ana), 'accepted');
  assert.equal(await statusOf(outra, U.ana), 'cancelled');
  assert.equal((await one('select count(*)::int n from requests where user_id=$1', [U.ana])).n, 0);
});

test('SQL RN19 convite: só o motorista da carona convida; nem na própria carona, lotada ou para quem já está confirmado', async () => {
  const { as, ride, book, setStatus } = await setup();
  const r = await ride(U.mot, { seats: 1 });
  await assert.rejects(as(U.beto)(INVITE, [r, U.ana]), /Só o motorista|row-level security/);
  await assert.rejects(as(U.mot)(INVITE, [r, U.mot]), /é sua/);
  await assert.rejects(
    as(U.mot)(`insert into bookings (ride_id, passenger_id, status) values ($1,$2,'accepted')`, [r, U.ana]),
    /row-level security/, 'motorista não confirma ninguém sem a pessoa aceitar');
  const outra = await ride(U.mot2, { time: '18:10' });
  await book(U.caio, outra);
  await setStatus(U.mot2, outra, U.caio, 'accepted');
  await assert.rejects(as(U.mot)(INVITE, [r, U.caio]), /já confirmou lugar/);
  await book(U.beto, r);
  await setStatus(U.mot, r, U.beto, 'accepted');
  await assert.rejects(as(U.mot)(INVITE, [r, U.ana]), /lotada/);
});

test('SQL RN20 convite: a pessoa dispensa ou o motorista retira; terceiros não aceitam; motorista convida de novo', async () => {
  const { as, ride, setStatus, statusOf, bookingId } = await setup();
  const r = await ride(U.mot, { seats: 1 });
  await as(U.mot)(INVITE, [r, U.ana]);
  await as(U.mot)(INVITE, [r, U.beto]);
  const res = await as(U.caio)('update bookings set status=$1 where id=$2', ['accepted', await bookingId(r, U.ana)]);
  assert.equal(res.affectedRows, 0, 'RLS: terceiro não aceita o convite de outra pessoa');
  await assert.rejects(setStatus(U.ana, r, U.ana, 'pending'), /Ação inválida/);
  await setStatus(U.ana, r, U.ana, 'cancelled');
  await setStatus(U.mot, r, U.beto, 'cancelled');
  await assert.rejects(setStatus(U.beto, r, U.beto, 'accepted'), /Ação inválida/);
  await setStatus(U.mot, r, U.ana, 'offered');
  await setStatus(U.ana, r, U.ana, 'accepted');
  assert.equal(await statusOf(r, U.ana), 'accepted');
  await setStatus(U.mot, r, U.beto, 'offered').then(() => assert.fail('devia estar lotada'), (e) => assert.match(e.message, /lotada/));
});
