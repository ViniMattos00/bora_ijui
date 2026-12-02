// Configuração do app.
//
// Sem SUPABASE_URL / SUPABASE_ANON_KEY o app roda em MODO DEMONSTRAÇÃO:
// os dados ficam salvos só no navegador (bom para testar a interface).
//
// Para usar de verdade com o grupo, crie um projeto gratuito no Supabase,
// rode o arquivo supabase/schema.sql e cole aqui a URL e a chave "anon public"
// (Project Settings → API). Veja o passo a passo no README.md.

export const CONFIG = {
  APP_NAME: 'Bora',
  SUPABASE_URL: 'https://porccnltqvuqbihfradt.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_3TGmXKmwsLPZ_CCbelSdhg_HPv6IdkY',
  // Mostra o botão "Entrar com Google" (precisa ativar o provedor Google no Supabase).
  GOOGLE_LOGIN: false,
};
