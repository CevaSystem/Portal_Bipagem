// =====================================================================
// App GM (novo) – funções comuns: conexão, login, menu, formatação
// =====================================================================
const sb = supabase.createClient(CONFIG_APP.SUPABASE_URL, CONFIG_APP.SUPABASE_CHAVE_PUBLICA);
const FUSO = "America/Sao_Paulo";
let perfilAtual = null;          // { nome, papel }
const PAGINAS = {};              // cada arquivo de página se registra aqui
let paginaAtual = null;
const NOME_PAPEL = { ADMIN: "ADMIN", LIDER: "LÍDER", OPERADOR: "OPERADOR" };
const ehLider = () => !!perfilAtual && (perfilAtual.papel === "LIDER" || perfilAtual.papel === "ADMIN");
const ehAdmin = () => !!perfilAtual && perfilAtual.papel === "ADMIN";

// ---------- Utilidades ----------
const $ = (id) => document.getElementById(id);

// SEGURO: todo texto vindo do banco passa por aqui antes de ir para o HTML
function esc(v) {
  if (v === null || v === undefined) return "";
  return String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Mesma regra do app atual (normalizarCodigoGM) e do banco (normalizar_codigo)
function normalizarCodigo(valor) {
  const s = String(valor ?? "").trim().toUpperCase().replace(/^'/, "");
  const semZeros = (x) => x.replace(/^0+/, "") || "0";
  if (/^\d+$/.test(s)) return semZeros(s);
  if (/^\d+-\d+$/.test(s)) { const [a, b] = s.split("-"); return semZeros(a) + "-" + semZeros(b); }
  return s;
}

const fmtNum = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("pt-BR"));
function fmtDataHora(v) {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d)) return esc(v);
  return d.toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
// "15:10" ou "15/12 15:10" (horário de Brasília)
function fmtCurto(v, comDia) {
  if (!v) return "";
  const o = { timeZone: FUSO, hour: "2-digit", minute: "2-digit" };
  if (comDia) Object.assign(o, { day: "2-digit", month: "2-digit" });
  return new Date(v).toLocaleString("pt-BR", o).replace(",", "");
}
function fmtData(v) {
  if (!v) return "";
  // "2026-12-15" (data pura) não pode sofrer fuso
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) { const [a, m, d] = v.split("-"); return `${d}/${m}/${a}`; }
  return new Date(v).toLocaleDateString("pt-BR", { timeZone: FUSO });
}
function fmtBytes(b) {
  if (b === null || b === undefined) return "—";
  if (b < 1024) return b + " B";
  if (b < 1024 ** 2) return (b / 1024).toFixed(0) + " kB";
  if (b < 1024 ** 3) return (b / 1024 ** 2).toFixed(1).replace(".", ",") + " MB";
  return (b / 1024 ** 3).toFixed(2).replace(".", ",") + " GB";
}
// Data de hoje no horário de Brasília, no formato aaaa-mm-dd
function hojeISO(deslocDias = 0) {
  const d = new Date(Date.now() + deslocDias * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: FUSO });
}
// Início do dia (Brasília) em ISO com fuso, para filtros de data
const inicioDiaISO = (dataISO) => dataISO + "T00:00:00-03:00";
const fimDiaISO = (dataISO) => dataISO + "T23:59:59.999-03:00";

function seloStatus(status) {
  const cls = status === "FINALIZADO" ? "ok" : status === "EM ANDAMENTO" ? "alerta" : "";
  return `<span class="selo ${cls}">${esc(status)}</span>`;
}

let timerToast;
function toast(texto, erro = false) {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); document.body.appendChild(t); }
  t.className = "toast" + (erro ? " erro" : "");
  t.textContent = texto;
  clearTimeout(timerToast);
  timerToast = setTimeout(() => t.remove(), 4500);
}

function mensagemErro(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/sem acesso/i.test(m)) return "Seu usuário não tem perfil ativo. Fale com um líder.";
  if (/só líderes/i.test(m)) return "Área só para líderes.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Sem conexão com o servidor. Verifique a internet.";
  if (/timeout|canceling statement/i.test(m)) return "A consulta demorou demais. Use um filtro menor (ex.: período mais curto).";
  return m;
}

// Chama uma função do banco (RPC) e já trata o erro
async function rpc(nome, args) {
  const { data, error } = await sb.rpc(nome, args || {});
  if (error) throw error;
  return data;
}

// Gráficos: Chart.js chega com "defer"; espera ficar pronto
function esperarChart() {
  return new Promise((ok) => {
    if (window.Chart) return ok();
    const t = setInterval(() => { if (window.Chart) { clearInterval(t); ok(); } }, 50);
  });
}

// ---------- Janela (modal) ----------
// Abre uma janela por cima da página. Fecha com o X, Esc ou clicando fora.
function abrirModal(titulo, corpoHTML, largura) {
  fecharModal();
  const fundo = document.createElement("div");
  fundo.className = "modal-fundo";
  fundo.innerHTML = `<div class="modal" style="max-width:${largura || 560}px" role="dialog" aria-modal="true">
    <div class="modal-cab"><h2>${esc(titulo)}</h2><button class="modal-x" type="button" aria-label="Fechar">×</button></div>
    <div class="modal-corpo">${corpoHTML}</div></div>`;
  fundo.addEventListener("mousedown", (ev) => { if (ev.target === fundo) fecharModal(); });
  fundo.querySelector(".modal-x").addEventListener("click", fecharModal);
  document.body.appendChild(fundo);
  document.addEventListener("keydown", escFecha);
  const primeiro = fundo.querySelector("input:not([type=hidden]):not([disabled]), select, textarea");
  if (primeiro) setTimeout(() => primeiro.focus(), 30);
  return fundo.querySelector(".modal");
}
function fecharModal() {
  document.querySelectorAll(".modal-fundo").forEach((m) => m.remove());
  document.removeEventListener("keydown", escFecha);
}
function escFecha(ev) { if (ev.key === "Escape") fecharModal(); }

// Converte timestamp do banco para o campo <input type="datetime-local"> (horário de Brasília)
function paraCampoDataHora(v) {
  if (!v) return "";
  const d = new Date(v);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
const doCampoDataHora = (v) => (v ? (v.length === 16 ? v + ":00" : v) + "-03:00" : null);

// ---------- Bipagem: leitor, trava de digitação e liberação pelo líder ----------
// Mesmas regras do app atual (ehTeclaEnter, bloquearDigitacao, limparNomeConferente).
const ehTeclaEnter = (e) => e.key === "Enter" || e.keyCode === 13 || e.which === 13;

// Só letras (com acento) e espaço, em maiúsculo. Ex.: "romario'" -> "ROMARIO"
function limparNomeConferente(valor) {
  return String(valor || "").toUpperCase().replace(/[^A-ZÀ-ÖØ-Ý ]/g, "").replace(/ {2,}/g, " ");
}

// Token desta aba do navegador (identifica quem está com a carga travada)
function tokenSessao() {
  let t = sessionStorage.getItem("appgm_token");
  if (!t) { t = Math.random().toString(36).slice(2) + Date.now().toString(36); sessionStorage.setItem("appgm_token", t); }
  return t;
}

let digitacaoLiberadaAte = 0;
const MINUTOS_DIGITACAO_LIBERADA = 5;
const digitacaoLiberada = () => Date.now() < digitacaoLiberadaAte;

// Campo que aceita SÓ o leitor: se passar 60ms sem tecla nova, foi uma pessoa digitando e o campo é apagado.
// Colar também é bloqueado. O líder pode liberar por 5 minutos.
function ligarTravaDigitacao(campo) {
  let timer;
  campo.setAttribute("autocomplete", "off"); campo.setAttribute("autocorrect", "off");
  campo.setAttribute("autocapitalize", "off"); campo.setAttribute("spellcheck", "false");
  campo.addEventListener("input", () => {
    if (digitacaoLiberada()) return;
    clearTimeout(timer);
    timer = setTimeout(() => { campo.value = ""; }, 60);
  });
  campo.addEventListener("paste", (ev) => { if (!digitacaoLiberada()) ev.preventDefault(); });
}

function atualizarBotoesLider() {
  document.querySelectorAll(".btn-lider").forEach((b) => {
    const lib = digitacaoLiberada();
    b.textContent = lib ? "🔓 DIGITAÇÃO LIBERADA (BLOQUEAR)" : "🔒 DIGITAR (LÍDER)";
    b.classList.toggle("liberado", lib);
  });
}
let timerTravaLider;
function travarDigitacaoNovamente() { digitacaoLiberadaAte = 0; clearTimeout(timerTravaLider); atualizarBotoesLider(); }

// Pede usuário e senha de um LÍDER/ADMIN e confere no Supabase, SEM trocar quem está logado
function alternarDigitacaoLider(campoFoco) {
  if (digitacaoLiberada()) { travarDigitacaoNovamente(); return; }
  const modal = abrirModal("Liberar digitação (líder)", `
    <form id="formLider" autocomplete="off">
      <p class="ajuda" style="margin:0 0 12px">Um líder entra com o próprio usuário e senha. A digitação fica liberada por ${MINUTOS_DIGITACAO_LIBERADA} minutos em todas as telas de bipe.</p>
      <div class="campo"><label for="liderUsuario">Usuário do líder</label><input class="entrada" id="liderUsuario" autocapitalize="off" spellcheck="false" required></div>
      <div class="campo"><label for="liderSenha">Senha</label><input class="entrada" id="liderSenha" type="password" required></div>
      <div class="msg-erro" id="liderErro"></div>
      <div class="modal-botoes"><button class="botao claro" type="button" id="liderCancelar">Cancelar</button>
        <button class="botao dourado" type="submit" id="liderOk">Liberar</button></div></form>`, 420);
  modal.querySelector("#liderCancelar").addEventListener("click", fecharModal);
  modal.querySelector("#formLider").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    $("liderOk").disabled = true; $("liderErro").textContent = "";
    // cliente separado, sem guardar sessão: não desloga quem está usando a tela
    const cli = supabase.createClient(CONFIG_APP.SUPABASE_URL, CONFIG_APP.SUPABASE_CHAVE_PUBLICA,
      { auth: { persistSession: false, autoRefreshToken: false, storageKey: "appgm_verif_lider" } });
    try {
      const { data, error } = await cli.auth.signInWithPassword({ email: emailDoUsuario($("liderUsuario").value), password: $("liderSenha").value });
      if (error) throw new Error("Usuário ou senha incorretos.");
      const { data: p } = await cli.from("perfis").select("papel, ativo").eq("user_id", data.user.id).maybeSingle();
      await cli.auth.signOut({ scope: "local" });
      if (!p || !p.ativo || !["LIDER", "ADMIN"].includes(p.papel)) throw new Error("Este usuário não é líder.");
      digitacaoLiberadaAte = Date.now() + MINUTOS_DIGITACAO_LIBERADA * 60000;
      clearTimeout(timerTravaLider);
      timerTravaLider = setTimeout(travarDigitacaoNovamente, MINUTOS_DIGITACAO_LIBERADA * 60000);
      atualizarBotoesLider();
      fecharModal();
      toast(`Digitação liberada por ${MINUTOS_DIGITACAO_LIBERADA} minutos.`);
      const c = campoFoco && $(campoFoco); if (c) c.focus();
    } catch (e) { $("liderErro").textContent = e.message; $("liderOk").disabled = false; }
  });
}

// Bipe grave de erro (mesmo som do app atual)
function emitirBeepErro() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.connect(g); g.connect(ctx.destination);
    osc.type = "sawtooth"; osc.frequency.value = 150;
    g.gain.setValueAtTime(0.3, ctx.currentTime);
    osc.start(); osc.stop(ctx.currentTime + 0.6);
  } catch (e) {}
}

// ---------- Alertas de horário e justificativas (a cada 60s, igual ao app atual) ----------
// Os avisos não fecham com Enter: o operador precisa ver e clicar no botão.
let timerAlertas = null;
let ultimoMinutoAlertado = "";
let coresOndasAlerta = null;

function iniciarAlertas() {
  clearInterval(timerAlertas);
  verificarAlertas(false);
  timerAlertas = setInterval(() => verificarAlertas(false), 60000);
}

async function verificarAlertas(incluirJustificativas) {
  if (!perfilAtual) return;
  let r;
  try { r = await rpc("alertas_ativos", { p_incluir_just: !!incluirJustificativas }); } catch (e) { return; }
  if (r.minuto !== ultimoMinutoAlertado) {
    if (r.alertaUltimoDia) { ultimoMinutoAlertado = r.minuto; mostrarAvisoTravado("fimmes", "⚠️", "ATENÇÃO!!!", "var(--erro)", `<p class="aviso-grande">Realizar fechamento parcial dessa rota</p>`); }
    if (r.alertaDiario) {
      ultimoMinutoAlertado = r.minuto;
      if (!coresOndasAlerta) { try { coresOndasAlerta = (await rpc("bip_configuracoes")).ondas; } catch (e) { coresOndasAlerta = []; } }
      const cor = (o) => { const x = coresOndasAlerta.find((k) => k.nome === o); return x ? x.cor : "#333"; };
      mostrarAvisoTravado("onda", "⏰", "ATENÇÃO!!", "var(--dourado)", `<p style="font-size:18px;font-weight:700;color:var(--texto-2)">Horário de corte para a onda:</p>
        ${r.ondasDiario.map((o) => `<div class="aviso-onda" style="color:${esc(cor(o))}">${esc(o)}</div>`).join("")}`);
    }
  }
  if (incluirJustificativas && r.pendentesJustificativa.length && paginaAtual === "inventario") abrirJustificativas(r.pendentesJustificativa);
}

function mostrarAvisoTravado(id, icone, titulo, cor, corpo) {
  const ant = document.getElementById("aviso_" + id); if (ant) ant.remove();
  const d = document.createElement("div");
  d.className = "aviso-travado"; d.id = "aviso_" + id;
  d.innerHTML = `<div class="aviso-travado-caixa" style="border-top-color:${cor}"><div style="font-size:52px">${icone}</div>
    <h2 style="color:${cor}">${esc(titulo)}</h2>${corpo}
    <button class="botao largo" type="button" style="background:${cor};height:54px;font-size:16px">CIENTE E FECHAR</button></div>`;
  d.addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) e.preventDefault(); });
  d.querySelector("button").addEventListener("click", () => d.remove());
  document.body.appendChild(d);
  emitirBeepErro();
  if (document.activeElement) document.activeElement.blur();
}

// Janela roxa: volumes com 2+ dias no chão precisam de motivo. Pode ser ignorada, mas volta.
async function abrirJustificativas(vols) {
  if (document.getElementById("aviso_just")) return;
  let motivos;
  try { motivos = await rpc("inv_motivos"); } catch (e) { return; }
  const ops = `<option value="">-- Selecione um motivo --</option>` + motivos.map((m) => `<option>${esc(m)}</option>`).join("");
  const d = document.createElement("div");
  d.className = "aviso-travado"; d.id = "aviso_just";
  d.innerHTML = `<div class="aviso-travado-caixa" style="border-top-color:#8e44ad;max-width:640px;text-align:left">
    <h2 style="color:#8e44ad;margin-top:0">📋 AÇÃO NECESSÁRIA: JUSTIFICAR AGING</h2>
    <p style="color:var(--texto-2)">Os volumes abaixo completaram 2 dias ou mais no chão e precisam ser justificados.</p>
    <div class="tabela-caixa" style="max-height:50vh"><table class="tabela"><thead><tr><th>Volume</th><th>Justificativa</th></tr></thead><tbody>
      ${vols.map((v, i) => `<tr><td><b>${esc(v)}</b></td><td><select class="entrada" data-just="${i}" style="height:38px;width:100%">${ops}</select></td></tr>`).join("")}
    </tbody></table></div>
    <div class="modal-botoes" style="margin-top:14px"><button class="botao claro" type="button" id="justIgnorar">Ignorar por agora</button>
      <button class="botao" type="button" id="justSalvar" style="background:#8e44ad">Gravar justificativas</button></div></div>`;
  d.addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) e.preventDefault(); });
  document.body.appendChild(d);
  if (document.activeElement) document.activeElement.blur();
  d.querySelector("#justIgnorar").addEventListener("click", () => d.remove());
  d.querySelector("#justSalvar").addEventListener("click", async () => {
    const dados = [...d.querySelectorAll("[data-just]")].filter((s) => s.value).map((s) => ({ vol: vols[Number(s.dataset.just)], just: s.value }));
    if (!dados.length) { toast("Nenhuma justificativa selecionada para salvar.", true); return; }
    const b = d.querySelector("#justSalvar"); b.disabled = true; b.textContent = "⏳ Salvando...";
    try {
      await rpc("inv_salvar_justificativas", { p_dados: dados });
      d.remove();
      toast(`${dados.length} justificativa(s) gravada(s).`);
      if (paginaAtual === "inventario" && PAGINAS.inventario.recarregar) PAGINAS.inventario.recarregar();
    } catch (e) { toast("Erro ao gravar: " + mensagemErro(e), true); b.disabled = false; b.textContent = "Gravar justificativas"; }
  });
}

// ---------- Exportação ----------
// CSV com ";" e BOM: o Excel em português abre direto com acentos corretos
function baixarCSV(nomeArquivo, colunas, linhas) {
  const cel = (v) => {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const partes = [colunas.map((c) => cel(c.titulo)).join(";")];
  for (const l of linhas) partes.push(colunas.map((c) => cel(c.texto ? c.texto(l) : l[c.campo])).join(";"));
  const blob = new Blob(["﻿" + partes.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nomeArquivo;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Excel (.xlsx): a biblioteca só é baixada quando alguém exporta
let promessaXLSX = null;
function carregarXLSX() {
  if (window.XLSX) return Promise.resolve();
  if (!promessaXLSX) {
    promessaXLSX = new Promise((ok, falha) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
      s.onload = ok; s.onerror = () => { promessaXLSX = null; falha(new Error("Não foi possível carregar o Excel.")); };
      document.head.appendChild(s);
    });
  }
  return promessaXLSX;
}
async function baixarXLSX(nomeArquivo, nomeAba, colunas, linhas) {
  await carregarXLSX();
  const dados = [colunas.map((c) => c.titulo)];
  for (const l of linhas) dados.push(colunas.map((c) => (c.texto ? c.texto(l) : l[c.campo]) ?? ""));
  const ws = XLSX.utils.aoa_to_sheet(dados);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, nomeAba.slice(0, 31));
  XLSX.writeFile(wb, nomeArquivo);
}

// ---------- Login ----------
function emailDoUsuario(u) {
  u = u.trim().toLowerCase();
  return u.includes("@") ? u : `${u}@${CONFIG_APP.DOMINIO_LOGIN}`;
}

async function carregarPerfil() {
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data, error } = await sb.from("perfis").select("nome, papel, ativo").eq("user_id", user.id).maybeSingle();
  if (error) throw error;
  return data && data.ativo ? data : null;
}

function mostrarLogin(msg) {
  $("telaApp").classList.add("oculto");
  $("telaLogin").classList.remove("oculto");
  $("loginErro").textContent = msg || "";
  setTimeout(() => $("loginUsuario").focus(), 50);
}

async function entrarNoApp() {
  let perfil;
  try { perfil = await carregarPerfil(); }
  catch (e) { return mostrarLogin(mensagemErro(e)); }
  if (!perfil) {
    await sb.auth.signOut();
    return mostrarLogin("Usuário sem perfil ativo. Fale com um líder.");
  }
  perfilAtual = perfil;
  $("usuarioNome").textContent = perfil.nome;
  $("usuarioPapel").textContent = NOME_PAPEL[perfil.papel];
  document.querySelectorAll(".so-lider").forEach((el) => el.classList.toggle("oculto", !ehLider()));
  $("telaLogin").classList.add("oculto");
  $("telaApp").classList.remove("oculto");
  abrirPaginaDaURL();
  iniciarAlertas();
}

async function iniciarApp() {
  $("formLogin").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const botao = $("botaoEntrar");
    botao.disabled = true; botao.textContent = "Entrando...";
    $("loginErro").textContent = "";
    const { error } = await sb.auth.signInWithPassword({ email: emailDoUsuario($("loginUsuario").value), password: $("loginSenha").value });
    botao.disabled = false; botao.textContent = "Entrar";
    if (error) {
      $("loginErro").textContent = /invalid/i.test(error.message) ? "Usuário ou senha incorretos." : mensagemErro(error);
      return;
    }
    $("loginSenha").value = "";
    entrarNoApp();
  });
  $("botaoSair").addEventListener("click", async () => { clearInterval(timerAlertas); await sb.auth.signOut(); perfilAtual = null; mostrarLogin(); });
  $("botaoMenu").addEventListener("click", () => $("telaApp").classList.toggle("menu-aberto"));
  window.addEventListener("hashchange", abrirPaginaDaURL);

  const { data: { session } } = await sb.auth.getSession();
  if (session) entrarNoApp(); else mostrarLogin();
}

// ---------- Navegação entre páginas ----------
function abrirPaginaDaURL() {
  if (!perfilAtual) return;
  let nome = (location.hash.replace(/^#\/?/, "").split("?")[0]) || "dashboard";
  const pag = PAGINAS[nome];
  if (!pag || (pag.soLider && !ehLider())) { location.hash = "#/dashboard"; return; }
  if (paginaAtual && PAGINAS[paginaAtual].sair) PAGINAS[paginaAtual].sair();
  paginaAtual = nome;
  document.querySelectorAll("#menu a[data-pagina]").forEach((a) => a.classList.toggle("ativo", a.dataset.pagina === nome));
  $("telaApp").classList.remove("menu-aberto");
  $("conteudo").innerHTML = "";
  window.scrollTo(0, 0);
  pag.abrir($("conteudo"));
}
