// =====================================================================
// XD Diadema (novo) – funções comuns: conexão, login, menu, formatação,
// janelas, espera e exportação. Mesma base do App HPE.
// =====================================================================
const sb = supabase.createClient(CONFIG_APP.SUPABASE_URL, CONFIG_APP.SUPABASE_CHAVE_PUBLICA, { db: { schema: CONFIG_APP.SCHEMA } });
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

// Mesma regra do banco (public.norm) e do app atual (normVolCli): sem apóstrofo e sem zeros à esquerda
const normCodigo = (v) => String(v ?? "").trim().replace(/^'/, "").trim().replace(/^0+/, "");
const normVol = (v) => normCodigo(v) || "0";
// usado pelo Banco de Dados (filtros "eqnorm")
const normalizarCodigo = normCodigo;

// Placa válida: antiga ABC1234 ou Mercosul ABC1D23
const placaValida = (p) => /^[A-Z]{3}[0-9]{4}$/.test(p) || /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(p);

// Etiqueta "TNT" (HPE, modelo NF): PREFIXO(3) DATA(8) HORA(4) TIPO(2) SEQ(2) NF(7) VOLUME(3) TOTAL(3) = 32
const RE_ETIQUETA_TNT = /^[A-Z]{3}\d{8}\d{4}[A-Z]{2}\d{2}\d{7}\d{3}\d{3}$/;
function parseEtiquetaTnt(codigo) {
  const c = String(codigo || "").trim().toUpperCase();
  if (!RE_ETIQUETA_TNT.test(c)) return null;
  return { nf: normVol(c.substr(19, 7)), volIdx: parseInt(c.substr(26, 3), 10), volTotal: parseInt(c.substr(29, 3), 10) };
}

// Identificador único de cada bipe (reenvio seguro: o banco não grava duas vezes)
function novoId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (Math.random() * 16) >> (c / 4)).toString(16));
}

const fmtNum = (n) => (n === null || n === undefined ? "—" : Number(n).toLocaleString("pt-BR"));
function fmtDataHora(v) {
  if (!v) return "";
  const d = new Date(v);
  if (isNaN(d)) return esc(v);
  return d.toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function fmtData(v) {
  if (!v) return "";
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
const horaAgora = () => new Date().toLocaleTimeString("pt-BR", { timeZone: FUSO });
function hojeISO(deslocDias = 0) {
  const d = new Date(Date.now() + deslocDias * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: FUSO });
}
const inicioDiaISO = (dataISO) => dataISO + "T00:00:00-03:00";
const fimDiaISO = (dataISO) => dataISO + "T23:59:59.999-03:00";

function seloStatus(status) {
  const cls = ["EXPEDIDO", "SALVA", "CONCLUIDO"].includes(status) ? "ok"
    : ["EM ENTRADA", "EM SAIDA", "ABERTA", "EM ANDAMENTO"].includes(status) ? "alerta"
    : ["ENCERRADA", "PENDENTE"].includes(status) ? "erro" : "";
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
  if (/sem acesso/i.test(m)) return "Seu usuário não tem perfil ativo no XD. Fale com um líder.";
  if (/só líderes/i.test(m)) return "Área só para líderes.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Sem conexão com o servidor. Verifique a internet.";
  if (/timeout|canceling statement/i.test(m)) return "A consulta demorou demais. Tente de novo.";
  return m;
}
// Falha de rede (vale reenviar) x recusa do banco (mensagem de verdade)
const ehFalhaDeRede = (e) => !e || !e.code || /Failed to fetch|NetworkError|Load failed|timeout|fetch/i.test(e.message || "");

// Chama uma função do banco (RPC) e já trata o erro
async function rpc(nome, args, cliente) {
  const { data, error } = await (cliente || sb).rpc(nome, args || {});
  if (error) throw error;
  return data;
}

// ---------- Janela (modal) ----------
function abrirModal(titulo, corpoHTML, largura, opcoes) {
  fecharModal();
  const fundo = document.createElement("div");
  fundo.className = "modal-fundo";
  fundo.innerHTML = `<div class="modal" style="max-width:${largura || 560}px" role="dialog" aria-modal="true">
    <div class="modal-cab"><h2>${esc(titulo)}</h2>${opcoes && opcoes.semFechar ? "" : '<button class="modal-x" type="button" aria-label="Fechar">×</button>'}</div>
    <div class="modal-corpo">${corpoHTML}</div></div>`;
  if (!(opcoes && opcoes.semFechar)) {
    fundo.addEventListener("mousedown", (ev) => { if (ev.target === fundo) fecharModal(); });
    fundo.querySelector(".modal-x").addEventListener("click", fecharModal);
    document.addEventListener("keydown", escFecha);
  }
  document.body.appendChild(fundo);
  const primeiro = fundo.querySelector("input:not([type=hidden]):not([disabled]), select, textarea");
  if (primeiro) setTimeout(() => primeiro.focus(), 30);
  return fundo.querySelector(".modal");
}
function fecharModal() {
  document.querySelectorAll(".modal-fundo").forEach((m) => m.remove());
  document.removeEventListener("keydown", escFecha);
}
function escFecha(ev) { if (ev.key === "Escape") fecharModal(); }

// Segunda janela por cima de outra (ex.: senha de contingência sobre a validação)
function abrirModalSobre(titulo, corpoHTML, largura) {
  const fundo = document.createElement("div");
  fundo.className = "modal-fundo sobre";
  fundo.style.zIndex = 80;
  fundo.innerHTML = `<div class="modal" style="max-width:${largura || 440}px" role="dialog" aria-modal="true">
    <div class="modal-cab"><h2>${esc(titulo)}</h2><button class="modal-x" type="button" aria-label="Fechar">×</button></div>
    <div class="modal-corpo">${corpoHTML}</div></div>`;
  const fechar = () => fundo.remove();
  fundo.querySelector(".modal-x").addEventListener("click", fechar);
  document.body.appendChild(fundo);
  const primeiro = fundo.querySelector("input:not([type=hidden]):not([disabled]), select, textarea");
  if (primeiro) setTimeout(() => primeiro.focus(), 30);
  return { modal: fundo.querySelector(".modal"), fechar };
}

// Espera com rodinha (igual ao "spinner" do app atual)
function mostrarEspera(texto) {
  let d = $("esperaXD");
  if (!d) { d = document.createElement("div"); d.id = "esperaXD"; d.className = "xd-espera"; d.innerHTML = "<div></div>"; document.body.appendChild(d); }
  d.firstChild.textContent = texto || "Carregando...";
}
function esconderEspera() { const d = $("esperaXD"); if (d) d.remove(); }

// Janela de espera com barra (importações e relatório)
function mostrarProgresso(texto, pct) {
  let d = $("progressoXD");
  if (!d) {
    d = document.createElement("div"); d.id = "progressoXD"; d.className = "espera";
    d.innerHTML = `<div class="espera-caixa"><h3 id="progressoTexto"></h3><div class="espera-barra"><div id="progressoBarra"></div></div></div>`;
    document.body.appendChild(d);
  }
  $("progressoTexto").textContent = texto || "Aguarde...";
  $("progressoBarra").style.width = (pct || 0) + "%";
}
function esconderProgresso() {
  const d = $("progressoXD"); if (!d) return;
  $("progressoBarra").style.width = "100%";
  setTimeout(() => d.remove(), 300);
}

// Converte timestamp do banco para o campo <input type="datetime-local"> (horário de Brasília)
function paraCampoDataHora(v) {
  if (!v) return "";
  const d = new Date(v);
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
const doCampoDataHora = (v) => (v ? (v.length === 16 ? v + ":00" : v) + "-03:00" : null);

const ehTeclaEnter = (e) => e.key === "Enter" || e.keyCode === 13 || e.which === 13;

// Campo de placa: só letras e números, maiúsculo (igual ao app atual)
function prepararCampoPlaca(el) {
  el.addEventListener("input", () => { el.value = el.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
}

// ---------- Clientes (cadastro: CONFIG da planilha) ----------
let clientesCache = null;        // [{ nome, modelo }]
async function carregarClientes(forcar) {
  if (clientesCache && !forcar) return clientesCache;
  const { data, error } = await sb.from("clientes").select("nome, modelo").order("ordem").order("nome");
  if (error) throw error;
  clientesCache = data || [];
  return clientesCache;
}
const modeloDoCliente = (nome) => ((clientesCache || []).find((c) => c.nome === nome) || {}).modelo || "VOLUME";
function opcoesClientes(sel) {
  return `<option value="">SELECIONE...</option>` + (clientesCache || []).map((c) => `<option value="${esc(c.nome)}" ${c.nome === sel ? "selected" : ""}>${esc(c.nome)}</option>`).join("");
}

// ---------- Bibliotecas carregadas só quando usadas ----------
const promessasLib = {};
function carregarLib(url, global) {
  if (window[global]) return Promise.resolve();
  if (!promessasLib[url]) {
    promessasLib[url] = new Promise((ok, falha) => {
      const s = document.createElement("script");
      s.src = url;
      s.onload = ok; s.onerror = () => { delete promessasLib[url]; falha(new Error("Não foi possível carregar " + global + ". Verifique a internet.")); };
      document.head.appendChild(s);
    });
  }
  return promessasLib[url];
}
const carregarXLSX = () => carregarLib("https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js", "XLSX");

// ---------- Exportação ----------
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
    return mostrarLogin("Usuário sem acesso ao XD. Fale com um líder.");
  }
  perfilAtual = perfil;
  $("usuarioNome").textContent = perfil.nome;
  $("usuarioPapel").textContent = NOME_PAPEL[perfil.papel];
  document.querySelectorAll(".so-lider").forEach((el) => el.classList.toggle("oculto", !ehLider()));
  $("telaLogin").classList.add("oculto");
  $("telaApp").classList.remove("oculto");
  carregarClientes().catch(() => {});
  abrirPaginaDaURL();
}

async function iniciarApp() {
  $("linkEaton").href = CONFIG_APP.LINK_EATON;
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
  $("botaoSair").addEventListener("click", async () => {
    if (window.temPendenciasBipagem && window.temPendenciasBipagem() &&
        !confirm("Há bipes ainda não confirmados pelo servidor. Sair mesmo assim?")) return;
    await sb.auth.signOut(); perfilAtual = null; mostrarLogin();
  });
  $("botaoMenu").addEventListener("click", () => $("telaApp").classList.toggle("menu-aberto"));
  window.addEventListener("hashchange", abrirPaginaDaURL);
  // Fechar a aba com bipe ainda não confirmado: o navegador pergunta antes
  window.addEventListener("beforeunload", (ev) => {
    if (window.temPendenciasBipagem && window.temPendenciasBipagem()) { ev.preventDefault(); ev.returnValue = ""; }
  });

  const { data: { session } } = await sb.auth.getSession();
  if (session) entrarNoApp(); else mostrarLogin();
}

// ---------- Navegação entre páginas ----------
function irPara(nome) {
  if (location.hash === "#/" + nome) abrirPaginaDaURL(); else location.hash = "#/" + nome;
}
function abrirPaginaDaURL() {
  if (!perfilAtual) return;
  const nome = (location.hash.replace(/^#\/?/, "").split("?")[0]) || "inicio";
  const pag = PAGINAS[nome];
  if (!pag || (pag.soLider && !ehLider())) { location.hash = "#/inicio"; return; }
  if (paginaAtual && PAGINAS[paginaAtual] && PAGINAS[paginaAtual].sair) PAGINAS[paginaAtual].sair();
  paginaAtual = nome;
  document.querySelectorAll("#menu a[data-pagina]").forEach((a) => a.classList.toggle("ativo", a.dataset.pagina === nome));
  $("telaApp").classList.remove("menu-aberto");
  fecharModal();
  $("conteudo").innerHTML = "";
  window.scrollTo(0, 0);
  pag.abrir($("conteudo"));
}
