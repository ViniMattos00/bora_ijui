// Escolhe a fonte de dados: Supabase (uso real) ou localStorage (demonstração).
import { CONFIG } from './config.js';
import { createLocalStore } from './store-local.js';

const useSupabase = Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);

export const api = useSupabase
  ? (await import('./store-supabase.js')).createSupabaseStore(CONFIG)
  : createLocalStore();
