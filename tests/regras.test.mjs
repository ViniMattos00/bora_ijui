// Regras de negócio no modo demonstração (js/store-local.js + js/rules.js).
// Cada teste corresponde a uma regra (RN) de docs/casos-de-uso.md.
// Rodar: npm test
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowserStubs, emptyDb, PEOPLE, dayFromNow } from './helpers.mjs';

installBrowserStubs();
const { createLocalStore } = await import('../js/store-local.js');
const { phoneDigits, validPhone, checkRide, conflicts } = await import('../js/rules.js');

const D = dayFromNow(2); // data futura usada nos cenários
let db0;

// Cria um "aparelho" logado como a pessoa informada, compartilhando o mesmo banco.
function as(person) {
  sessionStorage.setItem('bora_me', person.id);
  localStorage.setItem('bora_me', person.id);
  return createLocalStore();
}
const ride = (over = {}) => ({
  direction: 'PI', date: D, time: '18:00', meeting_point: 'Centro', dropoff: 'UNIJUÍ',
  seats: 2, price: 10, notes: null, group_id: null, ...over,
});
async function publish(person, over) { const [id] = await as(person).createRides([ride(over)]); return id; }
async function bookingOf(rideId, person) {
  return (await as(person).getRide(rideId)).bookings.find((b) => b.passenger_id === person.id);
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  db0 = emptyDb();
  localStorage.setItem('bora_db_v1', JSON.stringify(db0));
});

/* ---------- perfil ---------- */

test('RN01 perfil exige nome e WhatsApp com DDD; aceita número com +55', async () => {
  sessionStorage.setItem('bora_me', 'novo');
  const s = createLocalStore();
  await assert.rejects(s.saveProfile({ name: 'A', phone: '(55) 99999-0000' }), /nome/);
  await assert.rejects(s.saveProfile({ name: 'Novo Usuário', phone: '9999-000' }), /WhatsApp/);
  await s.saveProfile({ name: '  Novo Usuário ', phone: '+55 (55) 99999-1234' });
  assert.equal(s.getUser().name, 'Novo Usuário');
  assert.equal(phoneDigits('+55 (55) 99999-1234'), '55999991234');
  assert.equal(phoneDigits('5599999-1234'), '5599999-1234'.replace(/\D/g, ''));
  assert.ok(validPhone('(55) 3375-1234'), 'telefone fixo com 10 dígitos é válido');
  assert.ok(!validPhone('99999-1234'), 'sem DDD é inválido');
});

/* ---------- oferecer carona ---------- */

test('RN02 carona publicada aparece na lista do dia e sentido', async () => {
  const id = await publish(PEOPLE.mot);
  const { rides } = await as(PEOPLE.ana).feed({ from: D, to: D });
  assert.equal(rides.length, 1);
  assert.equal(rides[0].id, id);
  assert.equal(rides[0].driver.name, PEOPLE.mot.name);
});

test('RN03 não publica carona com horário que já passou', async () => {
  await assert.rejects(as(PEOPLE.mot).createRides([ride({ date: dayFromNow(-1) })]), /já passou/);
});

test('RN04 valida campos obrigatórios e limites', async () => {
  const s = as(PEOPLE.mot);
  await assert.rejects(s.createRides([ride({ time: '' })]), /horário/);
  await assert.rejects(s.createRides([ride({ meeting_point: '   ' })]), /ponto de saída/);
  await assert.rejects(s.createRides([ride({ seats: 0 })]), /Lugares/);
  await assert.rejects(s.createRides([ride({ seats: 9 })]), /Lugares/);
  await assert.rejects(s.createRides([ride({ price: -1 })]), /Valor/);
  assert.equal(checkRide(ride()), null);
});

test('RN05 motorista não pode ter duas caronas com menos de 45 min de diferença', async () => {
  await publish(PEOPLE.mot, { time: '18:00' });
  await assert.rejects(publish(PEOPLE.mot, { time: '18:30', direction: 'IP' }), /Você já tem uma carona às 18:00/);
  await publish(PEOPLE.mot, { time: '18:45' }); // exatamente 45 min: permitido
  await publish(PEOPLE.mot2, { time: '18:00' }); // outro motorista: permitido
  assert.ok(conflicts({ date: D, time: '07:00' }, { date: D, time: '07:44' }));
  assert.ok(!conflicts({ date: D, time: '07:00' }, { date: dayFromNow(3), time: '07:00' }));
});

test('RN05b carona repetida não é criada pela metade quando uma data dá conflito', async () => {
  await publish(PEOPLE.mot, { date: dayFromNow(9), time: '07:00' });
  const list = [2, 9, 16].map((n) => ride({ date: dayFromNow(n), time: '07:10', group_id: 'g1' }));
  await assert.rejects(as(PEOPLE.mot).createRides(list), /Você já tem uma carona/);
  const { rides } = await as(PEOPLE.ana).feed({ from: dayFromNow(0), to: dayFromNow(30) });
  assert.equal(rides.length, 1, 'nenhuma das 3 foi criada');
});

/* ---------- pedir lugar ---------- */

test('RN06 passageiro pede lugar: fica pendente; não pode pedir duas vezes nem na própria carona', async () => {
  const id = await publish(PEOPLE.mot);
  await as(PEOPLE.ana).bookSeat(id);
  assert.equal((await bookingOf(id, PEOPLE.ana)).status, 'pending');
  await assert.rejects(as(PEOPLE.ana).bookSeat(id), /já pediu lugar/);
  await assert.rejects(as(PEOPLE.mot).bookSeat(id), /é sua/);
});

test('RN07 motorista aceita até lotar; depois não aceita nem recebe pedidos', async () => {
  const id = await publish(PEOPLE.mot, { seats: 2 });
  for (const p of [PEOPLE.ana, PEOPLE.beto, PEOPLE.caio]) await as(p).bookSeat(id);
  const drv = as(PEOPLE.mot);
  await drv.setBookingStatus((await bookingOf(id, PEOPLE.ana)).id, 'accepted');
  await drv.setBookingStatus((await bookingOf(id, PEOPLE.beto)).id, 'accepted');
  await assert.rejects(drv.setBookingStatus((await bookingOf(id, PEOPLE.caio)).id, 'accepted'), /lotada/);
  await as(PEOPLE.caio).cancelBooking((await bookingOf(id, PEOPLE.caio)).id);
  await assert.rejects(as(PEOPLE.caio).bookSeat(id), /lotada/);
});

test('RN08 só o motorista responde, e só pedidos pendentes', async () => {
  const id = await publish(PEOPLE.mot);
  await as(PEOPLE.ana).bookSeat(id);
  const b = await bookingOf(id, PEOPLE.ana);
  await assert.rejects(as(PEOPLE.beto).setBookingStatus(b.id, 'accepted'), /Só o motorista/);
  await assert.rejects(as(PEOPLE.ana).setBookingStatus(b.id, 'accepted'), /Só o motorista/);
  await as(PEOPLE.mot).setBookingStatus(b.id, 'rejected');
  await assert.rejects(as(PEOPLE.mot).setBookingStatus(b.id, 'accepted'), /já foi respondido/);
});

test('RN09 recusado não pode pedir de novo; quem cancelou pode', async () => {
  const id = await publish(PEOPLE.mot);
  await as(PEOPLE.ana).bookSeat(id);
  await as(PEOPLE.mot).setBookingStatus((await bookingOf(id, PEOPLE.ana)).id, 'rejected');
  await assert.rejects(as(PEOPLE.ana).bookSeat(id), /não pôde te levar/);

  await as(PEOPLE.beto).bookSeat(id);
  await as(PEOPLE.beto).cancelBooking((await bookingOf(id, PEOPLE.beto)).id);
  await as(PEOPLE.beto).bookSeat(id);
  assert.equal((await bookingOf(id, PEOPLE.beto)).status, 'pending');
});

test('RN10 com lugar confirmado, não pede lugar em outra carona no mesmo dia e sentido', async () => {
  const a = await publish(PEOPLE.mot, { time: '18:00' });
  const b = await publish(PEOPLE.mot2, { time: '18:10' });
  const volta = await publish(PEOPLE.mot2, { time: '23:00', direction: 'IP' });
  await as(PEOPLE.ana).bookSeat(a);
  await as(PEOPLE.mot).setBookingStatus((await bookingOf(a, PEOPLE.ana)).id, 'accepted');
  await assert.rejects(as(PEOPLE.ana).bookSeat(b), /já tem lugar confirmado/);
  await as(PEOPLE.ana).bookSeat(volta); // sentido contrário: pode
});

test('RN11 ao confirmar, os outros pedidos pendentes e o pedido de carona da pessoa são liberados', async () => {
  const a = await publish(PEOPLE.mot, { time: '18:00' });
  const b = await publish(PEOPLE.mot2, { time: '18:10' });
  await as(PEOPLE.ana).createRequest({ direction: 'PI', date: D, time_from: '17:00', time_to: '19:00', notes: null });
  await as(PEOPLE.ana).bookSeat(a);
  await as(PEOPLE.ana).bookSeat(b);
  await as(PEOPLE.mot).setBookingStatus((await bookingOf(a, PEOPLE.ana)).id, 'accepted');
  assert.equal((await bookingOf(b, PEOPLE.ana)).status, 'cancelled', 'pedido na outra carona foi liberado');
  const { requests } = await as(PEOPLE.ana).feed({ from: D, to: D });
  assert.equal(requests.length, 0, 'pedido de carona resolvido some da lista');
  await assert.rejects(as(PEOPLE.mot2).setBookingStatus((await bookingOf(b, PEOPLE.ana)).id, 'accepted'), /já foi respondido/);
});

test('RN12 passageiro que desiste libera o lugar', async () => {
  const id = await publish(PEOPLE.mot, { seats: 1 });
  await as(PEOPLE.ana).bookSeat(id);
  await as(PEOPLE.mot).setBookingStatus((await bookingOf(id, PEOPLE.ana)).id, 'accepted');
  await assert.rejects(as(PEOPLE.beto).bookSeat(id), /lotada/);
  await as(PEOPLE.ana).cancelBooking((await bookingOf(id, PEOPLE.ana)).id);
  await as(PEOPLE.beto).bookSeat(id);
});

test('RN13 carona cancelada some da lista, mas o passageiro fica sabendo', async () => {
  const id = await publish(PEOPLE.mot);
  await as(PEOPLE.ana).bookSeat(id);
  await as(PEOPLE.mot).setBookingStatus((await bookingOf(id, PEOPLE.ana)).id, 'accepted');
  await assert.rejects(as(PEOPLE.ana).cancelRide(id), /Só o motorista/);
  await as(PEOPLE.mot).cancelRide(id);
  assert.equal((await as(PEOPLE.ana).feed({ from: D, to: D })).rides.length, 0);
  const trips = await as(PEOPLE.ana).myTrips();
  assert.equal(trips.riding.length, 1);
  assert.equal(trips.riding[0].ride.status, 'cancelled');
  assert.equal((await as(PEOPLE.ana).getRide(id)).status, 'cancelled');
  await assert.rejects(as(PEOPLE.beto).bookSeat(id), /cancelada/);
});

test('RN14 cancelar carona repetida: "só esta" ou "esta e as próximas"', async () => {
  const dates = [2, 9, 16].map(dayFromNow);
  const ids = await as(PEOPLE.mot).createRides(dates.map((date) => ride({ date, group_id: 'g1' })));
  await as(PEOPLE.mot).cancelRide(ids[0]);
  let { rides } = await as(PEOPLE.ana).feed({ from: dayFromNow(0), to: dayFromNow(30) });
  assert.deepEqual(rides.map((r) => r.id), ids.slice(1));
  await as(PEOPLE.mot).cancelRide(ids[1], { all: true });
  ({ rides } = await as(PEOPLE.ana).feed({ from: dayFromNow(0), to: dayFromNow(30) }));
  assert.equal(rides.length, 0);
});

test('RN15 não pede lugar em carona que já saiu', async () => {
  const past = { ...ride({ date: dayFromNow(-1) }), id: 'r-passada', driver_id: PEOPLE.mot.id, status: 'active' };
  db0.rides.push(past);
  localStorage.setItem('bora_db_v1', JSON.stringify(db0));
  await assert.rejects(as(PEOPLE.ana).bookSeat('r-passada'), /já saiu/);
});

/* ---------- pedidos de carona ---------- */

test('RN16 pedido de carona: validações, um por dia e sentido, só o dono remove', async () => {
  const s = as(PEOPLE.ana);
  const q = { direction: 'IP', date: D, time_from: '21:00', time_to: '22:30', notes: 'Saio cedo' };
  await assert.rejects(s.createRequest({ ...q, time_from: '' }), /a partir de que horas/);
  await assert.rejects(s.createRequest({ ...q, time_to: '20:00' }), /antes do inicial/);
  await assert.rejects(s.createRequest({ ...q, date: dayFromNow(-1) }), /já passou/);
  const id = await s.createRequest(q);
  await assert.rejects(s.createRequest({ ...q, time_from: '22:00', time_to: null }), /já tem um pedido/);
  await s.createRequest({ ...q, direction: 'PI', time_from: '07:00', time_to: null }); // outro sentido: pode
  await as(PEOPLE.beto).deleteRequest(id); // não é dele: nada acontece
  assert.equal((await as(PEOPLE.ana).feed({ from: D, to: D })).requests.length, 2);
  await as(PEOPLE.ana).deleteRequest(id);
  assert.equal((await as(PEOPLE.ana).feed({ from: D, to: D })).requests.length, 1);
});

test('RN17 "Minhas viagens" mostra o que a pessoa dirige, onde pediu lugar e seus pedidos', async () => {
  const id = await publish(PEOPLE.mot);
  await as(PEOPLE.ana).bookSeat(id);
  await as(PEOPLE.ana).createRequest({ direction: 'IP', date: D, time_from: '22:00', time_to: null, notes: null });
  const drv = await as(PEOPLE.mot).myTrips();
  assert.equal(drv.driving.length, 1);
  assert.equal(drv.driving[0].bookings[0].status, 'pending');
  const pax = await as(PEOPLE.ana).myTrips();
  assert.equal(pax.riding.length, 1);
  assert.equal(pax.requests.length, 1);
});

/* ---------- convite: motorista oferece lugar a quem pediu carona ---------- */

test('RN18 motorista oferece lugar: vira convite; a pessoa aceita e fica confirmada; o pedido de carona sai da lista', async () => {
  const id = await publish(PEOPLE.mot, { time: '18:00' });
  const outra = await publish(PEOPLE.mot2, { time: '18:10' });
  await as(PEOPLE.ana).createRequest({ direction: 'PI', date: D, time_from: '17:30', time_to: '18:30', notes: null });
  await as(PEOPLE.ana).bookSeat(outra);
  assert.equal(await as(PEOPLE.mot).offerSeat(id, PEOPLE.ana.id), 'offered');
  const b = await bookingOf(id, PEOPLE.ana);
  assert.equal(b.status, 'offered');
  const accepted = (await as(PEOPLE.ana).getRide(id)).bookings.filter((x) => x.status === 'accepted');
  assert.equal(accepted.length, 0, 'convite não ocupa lugar');
  assert.equal(await as(PEOPLE.mot).offerSeat(id, PEOPLE.ana.id), 'offered', 'oferecer de novo só reenvia');
  const trips = await as(PEOPLE.ana).myTrips();
  assert.equal(trips.riding.find((x) => x.ride_id === id).status, 'offered', 'convite aparece em Viagens');
  await as(PEOPLE.ana).answerOffer(b.id, true);
  assert.equal((await bookingOf(id, PEOPLE.ana)).status, 'accepted');
  assert.equal((await bookingOf(outra, PEOPLE.ana)).status, 'cancelled', 'outro pedido do mesmo horário foi liberado');
  assert.equal((await as(PEOPLE.ana).feed({ from: D, to: D })).requests.length, 0, 'pedido de carona resolvido');
  await assert.rejects(as(PEOPLE.ana).answerOffer(b.id, true), /não está mais valendo/);
});

test('RN19 convite: só o motorista oferece; não na própria carona, lotada ou para quem já está confirmado; quem já pediu é confirmado', async () => {
  const id = await publish(PEOPLE.mot, { seats: 1 });
  await assert.rejects(as(PEOPLE.beto).offerSeat(id, PEOPLE.ana.id), /Só o motorista/);
  await assert.rejects(as(PEOPLE.mot).offerSeat(id, PEOPLE.mot.id), /é sua/);
  const outra = await publish(PEOPLE.mot2, { time: '18:10' });
  await as(PEOPLE.caio).bookSeat(outra);
  await as(PEOPLE.mot2).setBookingStatus((await bookingOf(outra, PEOPLE.caio)).id, 'accepted');
  await assert.rejects(as(PEOPLE.mot).offerSeat(id, PEOPLE.caio.id), /já confirmou lugar/);
  await as(PEOPLE.ana).bookSeat(id);
  assert.equal(await as(PEOPLE.mot).offerSeat(id, PEOPLE.ana.id), 'accepted', 'já tinha pedido: confirma direto');
  await assert.rejects(as(PEOPLE.mot).offerSeat(id, PEOPLE.beto.id), /lotada/);
});

test('RN20 convite pode ser dispensado pela pessoa ou retirado pelo motorista; só quem foi convidado responde', async () => {
  const id = await publish(PEOPLE.mot, { seats: 1 });
  await as(PEOPLE.mot).offerSeat(id, PEOPLE.ana.id);
  await as(PEOPLE.mot).offerSeat(id, PEOPLE.beto.id);
  const ana = await bookingOf(id, PEOPLE.ana);
  const beto = await bookingOf(id, PEOPLE.beto);
  await assert.rejects(as(PEOPLE.caio).answerOffer(ana.id, true), /não está mais valendo/);
  await assert.rejects(as(PEOPLE.ana).bookSeat(id), /já te ofereceu um lugar/);
  await as(PEOPLE.ana).answerOffer(ana.id, false);
  assert.equal((await bookingOf(id, PEOPLE.ana)).status, 'cancelled');
  await assert.rejects(as(PEOPLE.beto).withdrawOffer(beto.id), /Só o motorista/);
  await as(PEOPLE.mot).withdrawOffer(beto.id);
  await assert.rejects(as(PEOPLE.beto).answerOffer(beto.id, true), /não está mais valendo/);
  assert.equal(await as(PEOPLE.mot).offerSeat(id, PEOPLE.ana.id), 'offered', 'pode convidar de novo quem dispensou');
  await as(PEOPLE.ana).answerOffer((await bookingOf(id, PEOPLE.ana)).id, true);
  await assert.rejects(as(PEOPLE.mot).offerSeat(id, PEOPLE.beto.id), /lotada/);
});
