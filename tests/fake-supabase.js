// Supabase de mentira, só para os testes de tela do login (tests/e2e.mjs).
// O teste entrega este arquivo no lugar do supabase-js do esm.sh. Imita só o que o app usa,
// com as mesmas mensagens de erro do Supabase. Os dados ficam no localStorage ('fake_sb').
// Com localStorage 'fake_sb_confirm' = '1', a conta nova precisa confirmar o e-mail antes de entrar.
const KEY = 'fake_sb';
const load = () => JSON.parse(localStorage.getItem(KEY) || '{"users":{},"profiles":{},"session":null,"resets":[]}');
const save = (st) => localStorage.setItem(KEY, JSON.stringify(st));
const fail = (message) => ({ data: { user: null, session: null }, error: { message } });
const userOf = (st, email) => ({ id: st.users[email].id, email, user_metadata: {}, identities: [{ provider: 'email' }] });

export function createClient() {
  const subs = new Set();
  const notify = (event, session) => setTimeout(() => subs.forEach((fn) => fn(event, session)), 0);

  // Link de "Esqueci minha senha": entra logado e avisa PASSWORD_RECOVERY, como o Supabase.
  // No teste, o access_token é o próprio e-mail.
  let recovery = null;
  const m = /access_token=([^&]+).*type=recovery/.exec(location.hash);
  if (m) {
    const st = load();
    const email = decodeURIComponent(m[1]);
    if (st.users[email]) { st.session = { user: userOf(st, email) }; save(st); recovery = st.session; }
  }

  const auth = {
    async getSession() {
      if (recovery) { notify('PASSWORD_RECOVERY', recovery); recovery = null; }
      return { data: { session: load().session }, error: null };
    },
    onAuthStateChange(fn) {
      subs.add(fn);
      return { data: { subscription: { unsubscribe: () => subs.delete(fn) } } };
    },
    async signUp({ email, password }) {
      if (password.length < 6) return fail('Password should be at least 6 characters.');
      const confirm = localStorage.getItem('fake_sb_confirm') === '1';
      const st = load();
      if (st.users[email]) {
        // Com confirmação ligada o Supabase não revela que o e-mail existe: devolve usuário sem identities.
        return confirm ? { data: { user: { id: 'x', email, identities: [] }, session: null }, error: null }
          : fail('User already registered');
      }
      st.users[email] = { id: crypto.randomUUID(), password, confirmed: !confirm };
      const user = userOf(st, email);
      if (confirm) { save(st); return { data: { user, session: null }, error: null }; }
      st.session = { user };
      save(st);
      notify('SIGNED_IN', st.session);
      return { data: { user, session: st.session }, error: null };
    },
    async signInWithPassword({ email, password }) {
      const st = load();
      const u = st.users[email];
      if (!u || u.password !== password) return fail('Invalid login credentials');
      if (!u.confirmed) return fail('Email not confirmed');
      st.session = { user: userOf(st, email) };
      save(st);
      notify('SIGNED_IN', st.session);
      return { data: { user: st.session.user, session: st.session }, error: null };
    },
    async resetPasswordForEmail(email) {
      const st = load();
      st.resets.push(email);
      save(st);
      return { data: {}, error: null };
    },
    async updateUser({ password }) {
      const st = load();
      if (!st.session) return fail('Auth session missing!');
      const u = st.users[st.session.user.email];
      if (u.password === password) return fail('New password should be different from the old password.');
      u.password = password;
      save(st);
      notify('USER_UPDATED', st.session);
      return { data: { user: st.session.user }, error: null };
    },
    async signOut() {
      const st = load();
      st.session = null;
      save(st);
      notify('SIGNED_OUT', null);
      return { error: null };
    },
    async signInWithOAuth() { return { data: {}, error: null }; },
  };

  // Consultas: perfis de verdade; caronas, reservas e pedidos sempre vazios.
  function from(table) {
    const q = { op: 'select', single: false, id: null, payload: null };
    const b = {
      select() { return b; },
      eq(col, val) { if (col === 'id') q.id = val; return b; },
      maybeSingle() { q.single = true; return b; },
      single() { q.single = true; return b; },
      upsert(p) { q.op = 'upsert'; q.payload = p; return b; },
      insert(p) { q.op = 'insert'; q.payload = p; return b; },
      update(p) { q.op = 'update'; q.payload = p; return b; },
      delete() { q.op = 'delete'; return b; },
      then(resolve, reject) {
        const st = load();
        let data = q.single ? null : [];
        if (table === 'profiles' && q.op === 'upsert') { st.profiles[q.payload.id] = q.payload; save(st); data = null; }
        else if (table === 'profiles' && q.op === 'select' && q.id) data = q.single ? st.profiles[q.id] || null : [st.profiles[q.id]].filter(Boolean);
        return Promise.resolve({ data, error: null }).then(resolve, reject);
      },
    };
    for (const k of ['gte', 'lte', 'gt', 'lt', 'in', 'neq', 'order', 'limit', 'or']) b[k] = () => b;
    return { select: b.select, upsert: b.upsert, insert: b.insert, update: b.update, delete: b.delete };
  }

  return { auth, from };
}
