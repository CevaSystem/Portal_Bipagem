// Endereço do projeto Supabase "Apps CEVA" e chave PÚBLICA (publishable).
// Esta chave pode ficar no site: sozinha ela não lê nada, porque o banco
// só libera os dados para quem fez login e tem perfil no HPE (regras RLS).
// NUNCA colocar aqui a chave "secret" / "service_role".
window.CONFIG_APP = {
  SUPABASE_URL: "https://zrzqwxvnboqkwgbmlhjl.supabase.co",
  SUPABASE_CHAVE_PUBLICA: "sb_publishable_wqHMIaH6ynbFiSXI7PXlbQ_ZG5J9wto",
  SCHEMA: "hpe",                          // cada app do projeto tem o seu schema
  DOMINIO_LOGIN: "apps.local",           // "joao" vira "joao@apps.local"
  LIMITE_BANCO_MB: 500,                  // plano gratuito (dividido com os outros apps do projeto)
  AVISO_BANCO_MB: 400
};
