// Endereço do projeto Supabase "Apps CEVA" e chave PÚBLICA (publishable).
// Esta chave pode ficar no site: sozinha ela não lê nada, porque o banco
// só libera os dados para quem fez login e tem perfil no Caxias (regras RLS).
// NUNCA colocar aqui a chave "secret" / "service_role".
window.CONFIG_APP = {
  SUPABASE_URL: "https://zrzqwxvnboqkwgbmlhjl.supabase.co",
  SUPABASE_CHAVE_PUBLICA: "sb_publishable_wqHMIaH6ynbFiSXI7PXlbQ_ZG5J9wto",
  SCHEMA: "caxias",                       // cada app do projeto tem o seu schema
  DOMINIO_LOGIN: "apps.local",           // "joao" vira "joao@apps.local"
  PLANTA: "CAXIAS",                      // planta do cabeçalho do app atual (prefixo CXS no ID e na etiqueta)
  LIMITE_BANCO_MB: 500,                  // plano gratuito (dividido com os outros apps do projeto)
  AVISO_BANCO_MB: 400
};
