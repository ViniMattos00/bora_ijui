// Regras de negócio compartilhadas entre a interface e o modo demonstração.
// As mesmas regras existem no banco (supabase/schema.sql) para o modo real.

export const CONFLICT_MIN = 45; // motorista não pode ter duas caronas com menos de 45 min de diferença
export const LIST_GRACE_MIN = 20; // carona continua na lista até 20 min depois do horário
export const MAX_SEATS = 8;
export const MAX_PRICE = 100;

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const minutesOf = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + m; };
export const isTime = (t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(t || ''));
export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

// Momento (ms) de uma data + hora no fuso do aparelho.
export function at(date, time) {
  const d = parseYmd(date);
  const [h, m] = (time || '23:59').split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}
// Já passou do horário (com tolerância opcional em minutos)?
export const departed = (date, time, graceMin = 0) => at(date, time) < Date.now() - graceMin * 60e3;

// Normaliza telefone brasileiro: aceita "+55 (55) 9 9999-9999", "55999999999" etc.
export function phoneDigits(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2); // tira o código do país
  if (d.length > 11 && d.startsWith('0')) d = d.replace(/^0+/, '');
  return d.slice(0, 11);
}
export const validPhone = (p) => /^\d{10,11}$/.test(phoneDigits(p));

// Validações de entrada (mensagens prontas para o usuário).
export function checkRide(r) {
  if (!['PI', 'IP'].includes(r.direction)) return 'Sentido inválido';
  if (!isDate(r.date)) return 'Data inválida';
  if (!isTime(r.time)) return 'Escolha o horário de saída';
  if (!String(r.meeting_point || '').trim()) return 'Informe o ponto de saída';
  if (!(Number.isInteger(r.seats) && r.seats >= 1 && r.seats <= MAX_SEATS)) return `Lugares: de 1 a ${MAX_SEATS}`;
  if (!(Number(r.price) >= 0 && Number(r.price) <= MAX_PRICE)) return `Valor: de R$ 0 a R$ ${MAX_PRICE}`;
  if (departed(r.date, r.time)) return 'Esse horário já passou. Escolha outro.';
  return null;
}
export function checkRequest(q) {
  if (!['PI', 'IP'].includes(q.direction)) return 'Sentido inválido';
  if (!isDate(q.date)) return 'Data inválida';
  if (!isTime(q.time_from)) return 'Informe a partir de que horas';
  if (q.time_to && !isTime(q.time_to)) return 'Horário final inválido';
  if (q.time_to && q.time_to < q.time_from) return 'O horário final é antes do inicial';
  if (departed(q.date, q.time_to || q.time_from)) return 'Esse horário já passou';
  return null;
}
// Duas caronas do mesmo motorista no mesmo dia com horários próximos demais.
export const conflicts = (a, b) => a.date === b.date && Math.abs(minutesOf(a.time) - minutesOf(b.time)) < CONFLICT_MIN;
