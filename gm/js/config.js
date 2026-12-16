// Endereço do projeto Supabase e chave PÚBLICA (publishable).
// Esta chave pode ficar no site: sozinha ela não lê nada, porque o banco
// só libera os dados para quem fez login e tem perfil (regras RLS).
// NUNCA colocar aqui a chave "secret" / "service_role".
window.CONFIG_APP = {
  SUPABASE_URL: "https://romweswrstjmqraksyyp.supabase.co",
  SUPABASE_CHAVE_PUBLICA: "sb_publishable_ZoLY2dMCKD_UK6RfuKR2tA_1XxoOUkI",
  DOMINIO_LOGIN: "appgm.local",          // "joao" vira "joao@appgm.local"
  LIMITE_BANCO_MB: 500,                  // plano gratuito
  AVISO_BANCO_MB: 400
};
