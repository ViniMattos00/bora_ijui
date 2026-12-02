// Utilidades dos testes: datas relativas e um localStorage/sessionStorage em memória
// para rodar o modo demonstração (js/store-local.js) dentro do Node.

export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dayFromNow = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
  clear() { this.map.clear(); }
}

export function installBrowserStubs() {
  globalThis.localStorage = new MemoryStorage();
  globalThis.sessionStorage = new MemoryStorage();
}

// Perfis fixos usados nos cenários.
export const PEOPLE = {
  mot: { id: 'u-motorista', name: 'Marta Motorista', phone: '(55) 99999-0001', institution: 'UNIJUÍ', course: 'Direito' },
  mot2: { id: 'u-motorista2', name: 'Otávio Outro', phone: '(55) 99999-0002', institution: 'UNIJUÍ', course: 'Medicina' },
  ana: { id: 'u-ana', name: 'Ana Passageira', phone: '(55) 99999-0003', institution: 'UNIJUÍ', course: 'Psicologia' },
  beto: { id: 'u-beto', name: 'Beto Passageiro', phone: '(55) 99999-0004', institution: 'UNIJUÍ', course: 'Nutrição' },
  caio: { id: 'u-caio', name: 'Caio Passageiro', phone: '(55) 99999-0005', institution: 'UNIJUÍ', course: 'Agronomia' },
};

// Banco vazio só com os perfis (sem as caronas de exemplo).
export function emptyDb() {
  return {
    profiles: Object.values(PEOPLE).map((p) => ({ ...p, avatar_url: null, created_at: new Date().toISOString() })),
    rides: [], bookings: [], requests: [],
  };
}
