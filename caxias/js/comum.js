// =====================================================================
// EATON – CAXIAS (novo) – funções comuns: conexão, login, menu, formatação,
// janela de espera, senha do líder, leitura do código Eaton, etiquetas e exportação.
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
// usado pelo Banco de Dados (filtros "eqnorm")
const normalizarCodigo = (v) => String(v ?? "").trim().toUpperCase();
const semZeros = (v) => String(v ?? "").replace(/^0+/, "");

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
function hojeISO(deslocDias = 0) {
  const d = new Date(Date.now() + deslocDias * 86400000);
  return d.toLocaleDateString("en-CA", { timeZone: FUSO });
}
const inicioDiaISO = (dataISO) => dataISO + "T00:00:00-03:00";
const fimDiaISO = (dataISO) => dataISO + "T23:59:59.999-03:00";

function seloStatus(status) {
  const cls = status === "COMPLETO" ? "ok" : /BIPANDO|AGUARD/.test(status || "") ? "alerta" : status ? "erro" : "";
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
  if (/sem acesso/i.test(m)) return "Seu usuário não tem perfil ativo no Caxias. Fale com um líder.";
  if (/só líderes/i.test(m)) return "Área só para líderes.";
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return "Sem conexão com o servidor. Verifique a internet.";
  if (/timeout|canceling statement/i.test(m)) return "A consulta demorou demais. Tente de novo.";
  return m;
}
// Falha de rede (vale reenviar) x recusa do banco (mensagem de verdade)
const ehFalhaDeRede = (e) => !e || !e.code || /Failed to fetch|NetworkError|Load failed|timeout|fetch/i.test(e.message || "");

// Chama uma função do banco (RPC) e já trata o erro
async function rpc(nome, args) {
  const { data, error } = await sb.rpc(nome, args || {});
  if (error) throw error;
  return data;
}

// ---------- Janela (modal) ----------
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
  const primeiro = fundo.querySelector("input:not([type=hidden]):not([disabled]):not([type=checkbox]), select, textarea");
  if (primeiro) setTimeout(() => primeiro.focus(), 30);
  return fundo.querySelector(".modal");
}
function fecharModal() {
  document.querySelectorAll(".modal-fundo").forEach((m) => m.remove());
  document.removeEventListener("keydown", escFecha);
  if (window.focarCampoAtivo) setTimeout(window.focarCampoAtivo, 50);
}
function escFecha(ev) { if (ev.key === "Escape") fecharModal(); }

// Janela de espera com barra (igual ao "progress-overlay" do app atual)
function mostrarProgresso(texto, pct) {
  let d = $("esperaCX");
  if (!d) {
    d = document.createElement("div"); d.id = "esperaCX"; d.className = "espera";
    d.innerHTML = `<div class="espera-caixa"><h3 id="esperaTexto"></h3><div class="espera-barra"><div id="esperaBarra"></div></div></div>`;
    document.body.appendChild(d);
  }
  $("esperaTexto").textContent = texto || "Aguarde...";
  $("esperaBarra").style.width = (pct || 0) + "%";
}
function esconderProgresso() {
  const d = $("esperaCX"); if (!d) return;
  $("esperaBarra").style.width = "100%";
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

// ---------- 🔒 Senha do líder (antes "AdminCaxias26"/"LiderCaxias2026" na tela) ----------
// As senhas ficam cifradas no banco (Administração). A tela confere antes, para dar o aviso
// na hora, e o banco confere DE NOVO na ação (a senha vai junto em p_senha).
function pedirSenhaLider(opcoes, acao) {
  const o = Object.assign({ titulo: "EXCLUSÃO RESTRITA", texto: "Esta ação exige autorização.", botao: "🔓 LIBERAR" }, opcoes || {});
  const modal = abrirModal(o.titulo, `
    <form id="formSenhaLider" autocomplete="off" style="text-align:center">
      <div style="font-size:52px;line-height:1">🛑</div>
      <p class="ajuda" style="margin:10px 0 14px">${o.texto}</p>
      <div class="campo"><label for="senhaLider">Informe a senha do líder</label>
        <input class="entrada" id="senhaLider" type="password" autocomplete="off" style="text-align:center;font-size:18px" required></div>
      <div class="msg-erro" id="senhaLiderErro"></div>
      <div class="modal-botoes"><button class="botao claro" type="button" id="senhaLiderCancelar">❌ CANCELAR</button>
        <button class="botao" type="submit" id="senhaLiderOk" style="background:var(--erro)">${o.botao}</button></div></form>`, 430);
  modal.querySelector("#senhaLiderCancelar").addEventListener("click", () => { fecharModal(); if (o.aoCancelar) o.aoCancelar(); });
  modal.querySelector("#formSenhaLider").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const senha = $("senhaLider").value;
    $("senhaLiderOk").disabled = true; $("senhaLiderErro").textContent = "";
    try {
      const r = await rpc("validar_senha_lider", { p_senha: senha });
      if (!r || !r.ok) {
        toast("🚫 SENHA INCORRETA!", true);
        $("senhaLiderErro").textContent = "🚫 SENHA INCORRETA!";
        $("senhaLider").value = ""; $("senhaLider").focus(); $("senhaLiderOk").disabled = false;
        return;
      }
      fecharModal();
      await acao(senha, r.nome);
    } catch (e) {
      const el = $("senhaLiderErro");
      if (el) { el.textContent = mensagemErro(e); $("senhaLiderOk").disabled = false; } else toast("❌ " + mensagemErro(e), true);
    }
  });
}

// ---------- Código do volume (mesmas regras do app atual) ----------
const ehInterno = (c) => /^(VLS|PFZ|CXS)/.test(c);
const ehCargaFechada = (c) => /^(VLS|PFZ|CXS)/.test(String(c || "").trim().toUpperCase());

// Valida o que foi bipado e devolve o código limpo, ou { erro }
function lerCodigoVolume(bruto) {
  let val = String(bruto || "").trim().toUpperCase();
  if (!ehInterno(val)) {
    const m = val.match(/^\d+/);
    if (!m) return { erro: "🚫 Código inválido!" };
    val = m[0];
    if (val.length === 44) return { erro: "🚫 Você bipou uma Chave de NF! Bipe o Volume." };
    if (val.length < 30 || val.length > 32) return { erro: "🚫 Código Eaton inválido!" };
  } else {
    if (val.length < 29) return { erro: "🚫 Código Interno muito curto!" };
    val = val.substring(0, 29);
  }
  return { codigo: val };
}
// CNPJ, NF, volume e total de dentro do código (Eaton: CNPJ 14 + NF 9 + vol 4 + total)
function partesDoCodigo(c) {
  if (ehInterno(c)) return { cnpj: "---", nf: semZeros(c.substring(17, 23)), vol: parseInt(semZeros(c.substring(23, 26))) || 1, total: parseInt(semZeros(c.substring(26, 29))) || 1 };
  return { cnpj: c.substring(0, 14), nf: semZeros(c.substring(14, 23)), vol: parseInt(semZeros(c.substring(23, 27))) || 1, total: parseInt(semZeros(c.substring(27))) || 1 };
}
const nfDaChave = (ch) => semZeros(String(ch).substring(25, 34));

// ---------- Base de rotas na memória (preCarregarRotas) ----------
// { nf: { uf, destinatario, rota, endereco1, endereco2, qtdVol, agendado, cnpj } } + lista de CNPJs retira
async function carregarMapaRotas() {
  const m = await rpc("mapa_rotas");
  const rotas = {};
  for (const [nf, a] of Object.entries(m.rotas || {})) {
    rotas[nf] = { uf: a[0], destinatario: a[1], rota: a[2], endereco1: a[3], endereco2: a[4], qtdVol: a[5], agendado: a[6], cnpj: a[7] };
  }
  return { rotas, retira: m.retira || [] };
}

// Prefixo da etiqueta + ddMMyyyyHHmm + UF + NF(6) + vol(3) + total(3) (gerarStringCodigoBarras)
function gerarCodigoBarras(prefixo, nf, vol, total, ufDestino) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  const uf = ufDestino ? String(ufDestino).trim().substring(0, 2).toUpperCase() : "XX";
  return `${prefixo}${p.day}${p.month}${p.year}${p.hour}${p.minute}${uf}${String(nf).padStart(6, "0")}${String(vol).padStart(3, "0")}${String(total).padStart(3, "0")}`;
}
const prefixoPlanta = () => (CONFIG_APP.PLANTA === "PORTO FELIZ" ? "PFZ" : "CXS");

// Dados da etiqueta a partir da Base de Rotas (NF fora da base = aviso, como no app atual)
function dadosEtiqueta(rotas, nf, vol, total) {
  const r = rotas[nf] ? { ...rotas[nf] } : { uf: "--", endereco1: null, endereco2: "DESTINO NÃO ENCONTRADO", destinatario: "NF " + nf + " FORA DA BASE", rota: "---", agendado: "" };
  r.nf = nf; r.vol = vol; r.total = total;
  return r;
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
const carregarJsBarcode = () => carregarLib("https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js", "JsBarcode");

// ---------- Impressão de etiquetas (fila, uma por vez, 100 × 70 mm) ----------
// RÁPIDO: o app atual mandava cada etiqueta direto para o iframe; aqui elas entram numa fila
// (uma por vez), para duas caixas bipadas em seguida não sobrescreverem a etiqueta uma da outra.
let filaImpressao = []; let imprimindo = false;
function enfileirarImpressao(dados) { filaImpressao.push(dados); processarFilaImpressao(); }
const impressoraOcupada = () => imprimindo || filaImpressao.length > 0;

async function processarFilaImpressao() {
  if (imprimindo || filaImpressao.length === 0) return;
  imprimindo = true;
  const dados = filaImpressao.shift();
  let iframe = $("iframeImpressao");
  if (!iframe) { iframe = document.createElement("iframe"); iframe.id = "iframeImpressao"; iframe.style.display = "none"; document.body.appendChild(iframe); }
  try {
    await carregarJsBarcode();
    const doc = iframe.contentWindow.document;
    doc.open(); doc.write(montarLayoutEtiqueta(dados)); doc.close();
  } catch (erro) {
    imprimindo = false;
    toast("❌ Não foi possível montar a etiqueta " + (dados.codigoBarras || "") + ": " + erro.message, true);
    processarFilaImpressao();
    return;
  }
  setTimeout(() => {
    // A janela de impressão congela a página: esconde a espera ANTES dela abrir
    const esp = $("esperaCX"); if (esp && !dados.manterEspera) esp.remove();
    iframe.contentWindow.print();
    if (typeof dados.aoImprimir === "function") dados.aoImprimir();
    // Tempo para a Zebra respirar e chama a próxima da fila
    setTimeout(() => { imprimindo = false; if (window.focarCampoAtivo) window.focarCampoAtivo(); processarFilaImpressao(); }, 800);
  }, 100);
}

// Mesmo layout do app atual (Index.html → montarLayoutEtiqueta), com a caixinha "A" do agendamento
function montarLayoutEtiqueta(d) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(svg, d.codigoBarras, { format: "CODE128", width: 2, height: 80, displayValue: false, margin: 15 });
  const endereco = d.endereco1 ? `<b>${esc(d.endereco1)}</b><br/>${esc(d.endereco2)}` : esc(d.endereco2 || "");
  const agendado = String(d.agendado || "").trim().toUpperCase() === "A";
  const boxA = agendado ? `<div style="position:absolute;right:0;top:0;bottom:0;width:8.5mm;border-left:1.5px solid #000;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:900;background:#fff;">A</div>` : "";
  return `<!DOCTYPE html><html><head><style>
    @page { size: 100mm 70mm; margin: 0; }
    body { margin: 0; padding: 2mm; font-family: Arial, sans-serif; width: 100mm; height: 70mm; box-sizing: border-box; background: white; font-weight: bold; color: #000; }
    .container { display: grid; grid-template-columns: 22mm 46mm 1fr; grid-template-rows: 14mm 12mm 12mm 1fr; gap: 1.5mm; height: 100%; box-sizing: border-box; padding: 2mm; }
    .box { border: 1px solid #000; box-sizing: border-box; overflow: hidden; background: white; }
    .logo-box { grid-column: 1; grid-row: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; }
    .logo-box h2 { margin: 0; font-size: 14px; letter-spacing: 1px; font-weight: 900; }
    .logo-box p { margin: 0; font-size: 7.5px; font-weight: bold; }
    .nf-box { grid-column: 2; grid-row: 1; display: flex; flex-direction: row; }
    .nf-box .item { display: flex; flex-direction: column; justify-content: center; align-items: center; flex: 1; height: 100%; }
    .nf-box .item:first-child { border-right: 1.5px solid #000; }
    .nf-box span.title { font-size: 8.5px; font-weight: 900; margin-bottom: 2px; }
    .nf-box strong { font-size: 18px; font-weight: 900; letter-spacing: -0.5px; }
    .nf-box .de-text { font-size: 11px; font-weight: bold; margin: 0 3px; }
    .uf-box { grid-column: 3; grid-row: 1 / span 2; display: flex; justify-content: center; align-items: center; font-size: 45px; font-weight: 900; letter-spacing: -2px; }
    .endereco-box { grid-column: 1 / span 2; grid-row: 2; padding: 1mm 2mm; font-size: 10px; display: flex; flex-direction: column; justify-content: center; overflow: hidden; line-height: 1.2; }
    .dest-box { grid-column: 1 / span 2; grid-row: 3; padding: 1mm 2mm; padding-right: ${agendado ? "10mm" : "2mm"}; font-size: 11.5px; font-weight: 900; line-height: 1.2; display: flex; align-items: center; position: relative; }
    .barcode-box { grid-column: 1 / span 2; grid-row: 4; display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 1mm; }
    .barcode-box svg { max-width: 100%; max-height: 75%; }
    .texto-codigo { font-size: 11px; font-weight: 900; margin-top: 2px; text-align: center; white-space: nowrap; }
    .rota-box { grid-column: 3; grid-row: 3 / span 2; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; }
    .rota-box span { font-size: 14px; font-weight: 900; margin-bottom: 2mm; }
    .rota-box strong { font-size: 26px; font-weight: 900; }
  </style></head><body>
    <div class="container">
      <div class="box logo-box"><h2>CEVA</h2><p>LOGISTICS</p></div>
      <div class="box nf-box">
        <div class="item"><span class="title">NOTA FISCAL</span><strong>${esc(d.nf)}</strong></div>
        <div class="item"><span class="title">VOLUME</span><strong>${esc(d.vol)}<span class="de-text">de</span>${esc(d.total)}</strong></div>
      </div>
      <div class="box uf-box">${esc(d.uf)}</div>
      <div class="box endereco-box"><div>${endereco}</div></div>
      <div class="box dest-box"><div>${esc(d.destinatario)}</div>${boxA}</div>
      <div class="box barcode-box">${svg.outerHTML}<div class="texto-codigo">${esc(d.codigoBarras)}</div></div>
      <div class="box rota-box"><span>CÓDIGO ROTA</span><strong>${esc(d.rota)}</strong></div>
    </div></body></html>`;
}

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
    return mostrarLogin("Usuário sem acesso ao Caxias. Fale com um líder.");
  }
  perfilAtual = perfil;
  $("usuarioNome").textContent = perfil.nome;
  $("usuarioPapel").textContent = NOME_PAPEL[perfil.papel];
  document.querySelectorAll(".so-lider").forEach((el) => el.classList.toggle("oculto", !ehLider()));
  $("telaLogin").classList.add("oculto");
  $("telaApp").classList.remove("oculto");
  abrirPaginaDaURL();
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
  $("botaoSair").addEventListener("click", async () => {
    if (window.temPendenciasBipagem && window.temPendenciasBipagem() &&
        !confirm("Há caixas ainda não confirmadas pelo servidor. Sair mesmo assim?")) return;
    await sb.auth.signOut(); perfilAtual = null; mostrarLogin();
  });
  $("botaoMenu").addEventListener("click", () => $("telaApp").classList.toggle("menu-aberto"));
  window.addEventListener("hashchange", abrirPaginaDaURL);
  window.addEventListener("beforeunload", (ev) => {
    if (window.temPendenciasBipagem && window.temPendenciasBipagem()) { ev.preventDefault(); ev.returnValue = ""; }
  });

  const { data: { session } } = await sb.auth.getSession();
  if (session) entrarNoApp(); else mostrarLogin();
}

// ---------- Navegação entre páginas ----------
// Parâmetros na URL: #/relatorio?c=CXS17121030R
function parametroURL(nome) {
  const q = location.hash.split("?")[1] || "";
  return new URLSearchParams(q).get(nome);
}
function abrirPaginaDaURL() {
  if (!perfilAtual) return;
  const nome = (location.hash.replace(/^#\/?/, "").split("?")[0]) || "inicio";
  const pag = PAGINAS[nome];
  if (!pag || (pag.soLider && !ehLider())) { location.hash = "#/inicio"; return; }
  if (paginaAtual && PAGINAS[paginaAtual].sair) PAGINAS[paginaAtual].sair();
  window.focarCampoAtivo = null;
  paginaAtual = nome;
  document.querySelectorAll("#menu a[data-pagina]").forEach((a) => a.classList.toggle("ativo", a.dataset.pagina === nome));
  $("telaApp").classList.remove("menu-aberto");
  $("conteudo").innerHTML = "";
  window.scrollTo(0, 0);
  pag.abrir($("conteudo"));
}
