// Modo real: dados no Supabase (Postgres + login). Mesma interface do store-local.js.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const RIDE_SEL =
  '*, driver:profiles!rides_driver_id_fkey(*), ' +
  'bookings!bookings_ride_id_fkey(*, passenger:profiles!bookings_passenger_id_fkey(*))';
const REQ_SEL = '*, user:profiles!requests_user_id_fkey(*)';

function friendly(error) {
  const msg = error?.message || 'Erro de conexão';
  // Login e senha
  if (/invalid login credentials/i.test(msg)) return 'E-mail ou senha incorretos';
  if (/already (been )?registered|already exists/i.test(msg)) return 'Esse e-mail já tem conta. Entre com sua senha ou toque em "Esqueci minha senha".';
  if (/email not confirmed/i.test(msg)) return 'Falta confirmar o e-mail: abra o link que enviamos para você';
  if (/password should be at least|password.*(short|length)/i.test(msg)) return 'A senha precisa ter pelo menos 6 caracteres';
  if (/should be different from the old/i.test(msg)) return 'A senha nova precisa ser diferente da antiga';
  if (/weak password|pwned|leaked/i.test(msg)) return 'Essa senha é fácil de adivinhar. Escolha outra.';
  if (/rate limit|security purposes|too many/i.test(msg)) return 'Muitas tentativas seguidas. Espere um minuto e tente de novo.';
  if (/unable to validate email|invalid.*email|email.*invalid/i.test(msg)) return 'Confira o e-mail digitado';
  if (/duplicate key.*requests/i.test(msg)) return 'Você já tem um pedido nesse dia e sentido';
  if (/duplicate key/i.test(msg)) return 'Você já pediu lugar nessa carona';
  if (/row-level security/i.test(msg)) return 'Você não tem permissão para isso';
  if (/Failed to fetch|NetworkError/i.test(msg)) return 'Sem conexão. Tente de novo.';
  return msg;
}
const ok = ({ data, error }) => { if (error) throw new Error(friendly(error)); return data; };

export function createSupabaseStore(cfg) {
  const sb = createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  let user = null;
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  const redirectTo = location.origin + location.pathname;
  // Chegou pelo link de "Esqueci minha senha"? (o Supabase coloca type=recovery no endereço)
  let recovering = /type=recovery/.test(location.hash + location.search);

  async function loadUser(session) {
    if (!session) { user = null; return; }
    const u = session.user;
    const meta = u.user_metadata || {};
    const { data } = await sb.from('profiles').select('*').eq('id', u.id).maybeSingle();
    user = data
      ? { ...data, email: u.email }
      : {
          id: u.id, email: u.email, needsProfile: true,
          name: meta.full_name || meta.name || '',
          avatar_url: meta.avatar_url || meta.picture || null,
        };
  }
  const need = () => { if (!user || user.needsProfile) throw new Error('Entre na sua conta primeiro'); return user; };

  return {
    mode: 'supabase',

    async init() {
      const { data: { session } } = await sb.auth.getSession();
      await loadUser(session);
      // Limpa os tokens que o login deixa na URL.
      if (/access_token|error_description|[?&]code=/.test(location.href)) {
        history.replaceState(null, '', location.pathname + '#/');
      }
      sb.auth.onAuthStateChange((event, s) => {
        if (event === 'PASSWORD_RECOVERY') recovering = true;
        if (!['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED', 'PASSWORD_RECOVERY'].includes(event)) return;
        // setTimeout: o Supabase recomenda não chamar a API dentro do callback.
        setTimeout(async () => { await loadUser(s); emit(); }, 0);
      });
    },
    onChange(fn) { listeners.add(fn); },
    getUser() { return user; },
    // Logado pelo link de recuperação: o app pede a senha nova antes de qualquer coisa.
    isRecovering() { return recovering && !!user; },

    async signInGoogle() {
      ok(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } }));
    },
    // Cria a conta. Se o Supabase exigir confirmação de e-mail, devolve { confirm: true } (ainda sem login).
    async signUp(email, password) {
      const data = ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo } }));
      // Com confirmação ligada, e-mail já cadastrado volta como usuário "vazio" (sem identities).
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error(friendly({ message: 'already registered' }));
      }
      if (data.session) { await loadUser(data.session); emit(); return { confirm: false }; }
      return { confirm: true };
    },
    async signInPassword(email, password) {
      const data = ok(await sb.auth.signInWithPassword({ email, password }));
      await loadUser(data.session); emit();
    },
    async resetPassword(email) {
      ok(await sb.auth.resetPasswordForEmail(email, { redirectTo }));
    },
    async updatePassword(password) {
      ok(await sb.auth.updateUser({ password }));
      recovering = false;
      const { data: { session } } = await sb.auth.getSession();
      await loadUser(session); emit();
    },
    async signOut() { await sb.auth.signOut(); user = null; recovering = false; emit(); },

    async saveProfile(data) {
      if (!user) throw new Error('Sessão expirada');
      ok(await sb.from('profiles').upsert({ id: user.id, avatar_url: user.avatar_url || null, ...data }));
      const { data: { session } } = await sb.auth.getSession();
      await loadUser(session);
    },

    async feed({ from, to }) {
      const [rides, requests] = await Promise.all([
        sb.from('rides').select(RIDE_SEL).eq('status', 'active').gte('date', from).lte('date', to)
          .order('date').order('time'),
        sb.from('requests').select(REQ_SEL).gte('date', from).lte('date', to)
          .order('date').order('time_from'),
      ]);
      return { rides: ok(rides), requests: ok(requests) };
    },

    async getRide(id) {
      // Devolve também caronas canceladas, para o passageiro saber o que aconteceu.
      return ok(await sb.from('rides').select(RIDE_SEL).eq('id', id).maybeSingle());
    },

    async createRides(list) {
      const u = need();
      const rows = ok(await sb.from('rides').insert(list.map((r) => ({ ...r, driver_id: u.id }))).select('id, date, time'));
      return rows.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map((r) => r.id);
    },

    async cancelRide(id, { all = false } = {}) {
      const u = need();
      const r = ok(await sb.from('rides').select('id, group_id, date').eq('id', id).single());
      let q = sb.from('rides').update({ status: 'cancelled' }).eq('driver_id', u.id);
      q = all && r.group_id ? q.eq('group_id', r.group_id).gte('date', r.date) : q.eq('id', id);
      ok(await q);
    },

    async createRequest(q) {
      const u = need();
      return ok(await sb.from('requests').insert({ ...q, user_id: u.id }).select('id').single()).id;
    },
    async deleteRequest(id) {
      const u = need();
      ok(await sb.from('requests').delete().eq('id', id).eq('user_id', u.id));
    },

    async bookSeat(rideId, message = null) {
      const u = need();
      const existing = ok(await sb.from('bookings').select('id, status')
        .eq('ride_id', rideId).eq('passenger_id', u.id).maybeSingle());
      if (existing) {
        if (existing.status === 'rejected') throw new Error('O motorista não pôde te levar nessa carona');
        if (existing.status === 'offered') throw new Error('O motorista já te ofereceu um lugar: toque em Aceitar lugar');
        if (existing.status !== 'cancelled') throw new Error('Você já pediu lugar nessa carona');
        ok(await sb.from('bookings').update({ status: 'pending', message }).eq('id', existing.id));
      } else {
        ok(await sb.from('bookings').insert({ ride_id: rideId, passenger_id: u.id, message }));
      }
    },
    async setBookingStatus(id, status) {
      need();
      ok(await sb.from('bookings').update({ status }).eq('id', id));
    },
    // Motorista oferece um lugar a quem pediu carona (convite). Devolve o status final:
    // 'offered' (convite enviado) ou 'accepted' (a pessoa já tinha pedido lugar e foi confirmada).
    async offerSeat(rideId, userId) {
      need();
      const existing = ok(await sb.from('bookings').select('id, status')
        .eq('ride_id', rideId).eq('passenger_id', userId).maybeSingle());
      if (!existing) {
        ok(await sb.from('bookings').insert({ ride_id: rideId, passenger_id: userId, status: 'offered' }));
        return 'offered';
      }
      if (existing.status === 'offered' || existing.status === 'accepted') return existing.status;
      const status = existing.status === 'pending' ? 'accepted' : 'offered';
      ok(await sb.from('bookings').update({ status }).eq('id', existing.id));
      return status;
    },
    // Quem recebeu o convite aceita (lugar confirmado) ou dispensa.
    async answerOffer(id, accept) {
      const u = need();
      const b = ok(await sb.from('bookings').select('id, status').eq('id', id).eq('passenger_id', u.id).maybeSingle());
      if (!b || b.status !== 'offered') throw new Error('Esse convite não está mais valendo');
      ok(await sb.from('bookings').update({ status: accept ? 'accepted' : 'cancelled' }).eq('id', id));
    },
    // Motorista retira um convite que ainda não foi respondido.
    async withdrawOffer(id) {
      need();
      ok(await sb.from('bookings').update({ status: 'cancelled' }).eq('id', id).eq('status', 'offered'));
    },
    async cancelBooking(id) {
      need();
      ok(await sb.from('bookings').update({ status: 'cancelled' }).eq('id', id));
    },

    async myTrips() {
      const u = need();
      const t = ymd(new Date());
      const [driving, riding, requests] = await Promise.all([
        sb.from('rides').select(RIDE_SEL).eq('driver_id', u.id).eq('status', 'active').gte('date', t)
          .order('date').order('time'),
        sb.from('bookings').select(`*, ride:rides!bookings_ride_id_fkey(${RIDE_SEL})`)
          .eq('passenger_id', u.id).neq('status', 'cancelled'),
        sb.from('requests').select(REQ_SEL).eq('user_id', u.id).gte('date', t).order('date').order('time_from'),
      ]);
      return {
        driving: ok(driving),
        riding: ok(riding).filter((b) => b.ride && b.ride.date >= t),
        requests: ok(requests),
      };
    },
  };
}
