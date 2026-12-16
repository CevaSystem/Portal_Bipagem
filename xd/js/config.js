// Endereço do projeto Supabase "XD Diadema" e chave PÚBLICA (publishable).
// Esta chave pode ficar no site: sozinha ela não lê nada, porque o banco
// só libera os dados para quem fez login e tem perfil no XD (regras RLS).
// NUNCA colocar aqui a chave "secret" / "service_role".
window.CONFIG_APP = {
  SUPABASE_URL: "https://tcjzjuzewfhpbrdmtmjh.supabase.co",
  SUPABASE_CHAVE_PUBLICA: "sb_publishable_ZOyI_VLzzaQ0Ce4ON6tBZQ_ytRtV4ZG",
  SCHEMA: "public",                       // projeto só do XD
  DOMINIO_LOGIN: "xd.local",             // "joao" vira "joao@xd.local"
  LIMITE_BANCO_MB: 500,                  // plano gratuito
  AVISO_BANCO_MB: 400,
  LINK_EATON: "https://script.google.com/macros/s/AKfycbyldKWGOTSVYJ585pJEjGX9cK0STms-2Q744_ZTHRJqV21fjJUwAxFxZVC5-pcqbrtk0w/exec"
};
