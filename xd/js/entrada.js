// =====================================================================
// ENTRADA – mesmo fluxo da tela "Registro de Entrada" do app atual:
// recuperar trabalho em aberto, bipar (cada caixa vai na hora para o banco
// com status EM ENTRADA), FINALIZAR (gera ID e muda para AGUARDANDO SAIDA),
// LIMPAR TELA (só a tela, ou tela + apagar da base) e EXCLUIR por linha.
// =====================================================================
PAGINAS.entrada = (() => {
  let idCarga = "";              // ID único da carga de entrada em andamento
  let linhas = [];               // linhas da tabela { cod, aviso, tr } (o botão EXCLUIR passa só o índice)
  let validos = new Set();       // códigos válidos na tela (gravados ou aguardando rede)
  let erros = new Set();         // códigos com erro na tela (bloqueiam finalizar)
  let fila = [];                 // falhas de rede para reenviar { cod, conf, cli, placa, idBipe, linha }
  let sincronizando = false;
  let timerReenvio = null;
  let trabalhos = [];

  function abrir(el) {
    el.innerHTML = `
      <div class="topo">
        <div><h1>📥 Registro de Entrada</h1><p>As caixas entram como EM ENTRADA e passam para AGUARDANDO SAIDA ao finalizar.</p></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="botao vermelho" id="entLimpar" type="button">🧹 LIMPAR TELA</button>
          <button class="botao cinza" id="entVoltar" type="button">⬅ VOLTAR</button>
        </div>
      </div>
      <div class="cartao">
        <div class="xd-cab">
          <div class="campo"><label for="entConf">Conferente</label><input class="entrada" id="entConf" placeholder="Seu nome..." autocomplete="off" spellcheck="false" style="text-transform:uppercase"></div>
          <div class="campo"><label for="entCli">Cliente</label><select class="entrada" id="entCli"><option value="">Carregando...</option></select></div>
          <div class="campo"><label for="entPlaca">Placa do veículo</label><input class="entrada" id="entPlaca" placeholder="ABC1234 ou ABC1D23" maxlength="7" autocomplete="off" spellcheck="false"></div>
        </div>
        <button class="botao dourado largo" id="entSync" type="button">🔄 RESSINCRONIZAR (<span id="entQtdSync">0</span>)</button>
        <div class="xd-area">
          <label id="entRotulo" for="entBipe">BIPE AQUI (APENAS NÚMEROS)</label>
          <input class="xd-bipe" id="entBipe" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
        </div>
        <button class="botao xd-finalizar" id="entFinalizar" type="button">✅ FINALIZAR ENTRADA (gerar ID e mudar p/ AGUARDANDO SAIDA)</button>
        <div class="espaco"></div>
        <div class="tabela-caixa"><table class="tabela"><thead><tr><th>Hora</th><th>Código lido</th><th>CT-e</th><th>Plano</th><th>Status</th><th>Ação</th></tr></thead>
          <tbody id="entCorpo"></tbody></table></div>
      </div>`;
    prepararCampoPlaca($("entPlaca"));
    $("entConf").addEventListener("input", () => { $("entConf").value = $("entConf").value.toUpperCase(); });
    $("entCli").addEventListener("change", atualizarRotulo);
    $("entBipe").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); bipar(); } });
    $("entSync").addEventListener("click", sincronizarPendentes);
    $("entFinalizar").addEventListener("click", finalizar);
    $("entLimpar").addEventListener("click", abrirModalLimpar);
    $("entVoltar").addEventListener("click", () => irPara("inicio"));
    $("entCorpo").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-linha]");
      if (b) excluirLinha(Number(b.dataset.linha));
    });
    window.temPendenciasBipagem = () => fila.length > 0;
    window.focarCampoAtivo = () => { const i = $("entBipe"); if (i) i.focus(); };
    timerReenvio = setInterval(() => { if (fila.length) sincronizarPendentes(); }, 15000);
    limparTela();
    carregarClientes().then(() => { if ($("entCli")) { $("entCli").innerHTML = opcoesClientes(); atualizarRotulo(); } })
      .catch((e) => toast(mensagemErro(e), true));
    verificarTrabalhos();
  }

  function sair() {
    clearInterval(timerReenvio);
    window.temPendenciasBipagem = null;
    window.focarCampoAtivo = null;
  }

  function atualizarRotulo() {
    const r = $("entRotulo"); if (!r) return;
    r.textContent = modeloDoCliente($("entCli").value) === "NF" ? "BIPE AQUI (ETIQUETA)" : "BIPE AQUI (APENAS NÚMEROS)";
  }

  // ---------- Trabalhos em aberto (guardião de recuperação) ----------
  async function verificarTrabalhos() {
    const modal = abrirModal("🔄 Trabalhos em Aberto", `<p style="font-size:14px;color:var(--texto-2);margin:0">Verificando trabalhos em aberto...</p>`, 520, { semFechar: true });
    try { trabalhos = await rpc("trabalhos_entrada"); }
    catch (e) { fecharModal(); toast("Não foi possível verificar trabalhos em aberto: " + mensagemErro(e), true); focar(); return; }
    if (paginaAtual !== "entrada") return;
    if (!trabalhos.length) { fecharModal(); focar(); return; }
    modal.querySelector(".modal-corpo").innerHTML = `
      <p style="font-size:14px;color:var(--texto-2);margin:0">Encontramos trabalhos já iniciados e não finalizados. Continuar um deles ou iniciar do zero?</p>
      <div class="xd-lista">${trabalhos.map((r, i) => `<div class="xd-lista-item">
        <div style="font-size:14px;line-height:1.4"><b>Conf:</b> ${esc(r.conf)} | <b>Cli:</b> ${esc(r.cli)}
          <br><small class="cor-roxo" style="font-weight:400">Placa: ${esc(r.placa || "-")} &nbsp;|&nbsp; ID: ${esc(r.idCarga || "-")}</small>
          <div style="color:var(--texto-2);font-size:12px;margin-top:4px"><b>${fmtNum(r.vols)}</b> volume(s)</div></div>
        <button class="botao pequeno" type="button" data-rec="${i}">Recuperar</button></div>`).join("")}</div>
      <button class="botao verde largo" type="button" id="recNovo">➕ INICIAR NOVO TRABALHO EM BRANCO</button>
      <button class="botao claro largo" type="button" id="recVoltar" style="margin-top:8px">⬅ VOLTAR AO PAINEL</button>`;
    modal.querySelectorAll("[data-rec]").forEach((b) => b.addEventListener("click", () => recuperar(trabalhos[Number(b.dataset.rec)])));
    modal.querySelector("#recNovo").addEventListener("click", () => { fecharModal(); limparTela(); focar(); });
    modal.querySelector("#recVoltar").addEventListener("click", () => { fecharModal(); irPara("inicio"); });
  }

  async function recuperar(item) {
    fecharModal();
    limparTela();
    idCarga = item.idCarga || "";
    $("entConf").value = item.conf; $("entPlaca").value = item.placa || "";
    if (![...$("entCli").options].some((o) => o.value === item.cli)) $("entCli").insertAdjacentHTML("beforeend", `<option value="${esc(item.cli)}">${esc(item.cli)}</option>`);
    $("entCli").value = item.cli;
    ["entConf", "entCli", "entPlaca"].forEach((id) => ($(id).disabled = true));
    atualizarRotulo();
    mostrarEspera("Recuperando caixas...");
    try {
      const hist = await rpc("recuperar_entrada", { p_conferente: item.conf, p_cliente: item.cli, p_id_carga: idCarga });
      for (const h of hist || []) {
        if (validos.has(h.cod)) continue;
        validos.add(h.cod);
        const l = novaLinha(h.cod, h.msg, "cor-ok", false, h.hora, "fim");
        l.tr.cells[2].textContent = h.ctrc || "-"; l.tr.cells[3].textContent = h.plano || "-";
      }
    } catch (e) { toast(mensagemErro(e), true); }
    esconderEspera();
    atualizarBotoes(); focar();
  }

  const focar = () => { const i = $("entBipe"); if (i) setTimeout(() => i.focus(), 50); };

  // Gera um ID único para a carga de entrada (CG + carimbo + aleatório) – igual ao app atual
  function gerarIdCarga() {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date()).map((x) => [x.type, x.value]));
    return "CG" + p.day + p.month + p.hour + p.minute + p.second + Math.random().toString(36).substring(2, 6).toUpperCase();
  }

  // ---------- Linhas da tabela ----------
  function novaLinha(cod, msg, cls, aviso, hora, onde) {
    const tr = document.createElement("tr");
    const i = linhas.length;
    tr.innerHTML = `<td>${esc(hora || horaAgora())}</td><td><b>${esc(cod)}</b></td><td class="cor-roxo" style="font-weight:400">-</td>
      <td class="cor-roxo">-</td><td class="${cls}">${esc(msg)}</td><td><button class="xd-excluir" type="button" data-linha="${i}">EXCLUIR</button></td>`;
    const l = { cod, aviso, tr };
    linhas.push(l);
    if (onde === "fim") $("entCorpo").appendChild(tr); else $("entCorpo").prepend(tr);
    return l;
  }
  function status(l, msg, cls) { if (l && l.tr.isConnected) { l.tr.cells[4].textContent = msg; l.tr.cells[4].className = cls; } }

  // ---------- Bipe ----------
  function bipar() {
    const inp = $("entBipe");
    const cod = inp.value.trim().toUpperCase();
    inp.value = "";
    if (!cod) return;
    const conf = $("entConf").value.trim().toUpperCase();
    const cli = $("entCli").value.trim();
    const placa = $("entPlaca").value.trim().toUpperCase();

    // Cliente modelo "NF" (ex.: HPE) bipa a etiqueta TNT completa; os outros (GM incluso) só números
    if (modeloDoCliente(cli) === "NF") {
      if (!RE_ETIQUETA_TNT.test(cod)) { alert("❌ ETIQUETA INVÁLIDA (formato não reconhecido)!"); return; }
    } else if (!/^\d+$/.test(cod)) { alert("❌ APENAS NÚMEROS!"); return; }
    if (!conf || !cli) { alert("Preencha Conferente e Cliente!"); return; }
    if (!placa) { alert("Preencha a Placa do veículo!"); return; }
    if (!placaValida(placa)) { alert("❌ Placa inválida!\nUse o padrão ABC1234 ou ABC1D23."); return; }

    if (validos.has(cod) || erros.has(cod)) { novaLinha(cod, "⚠ DUPLICADO NA TELA", "cor-alerta", true); return; }

    // trava conferente e placa (o cliente continua editável, como no app atual)
    $("entConf").disabled = true; $("entPlaca").disabled = true;
    validos.add(cod);
    const linha = novaLinha(cod, "⏳ Enviando...", "cor-cinza", false);
    if (!idCarga) idCarga = gerarIdCarga();
    enviar({ cod, conf, cli, placa, idBipe: novoId(), linha });
    sincronizarPendentes();    // a cada bipe novo, tenta reenviar o que ficou pendente
  }

  async function enviar(item) {
    try {
      const res = await rpc("registrar_entrada", { p_conferente: item.conf, p_cliente: item.cli, p_codigo: item.cod,
        p_placa: item.placa, p_id_carga: idCarga, p_id_bipe: item.idBipe });
      processarResposta(res, item);
    } catch (e) {
      if (ehFalhaDeRede(e)) falhaRede(item);
      else processarResposta({ sucesso: false, msg: "❌ " + mensagemErro(e) }, item);
    }
  }

  function processarResposta(res, item) {
    if (!linhas.includes(item.linha) || !item.linha.tr.isConnected) return;   // linha já excluída / tela limpa
    // DUPLICADO na entrada: bloqueia finalizar igual um erro (exclua da tela antes de finalizar)
    if (res.duplicado || !res.sucesso) {
      status(item.linha, res.msg, "cor-erro");
      validos.delete(item.cod); erros.add(item.cod);
    } else {
      status(item.linha, res.msg, "cor-ok");
      item.linha.tr.cells[2].textContent = res.ctrc || "-";
      item.linha.tr.cells[3].textContent = res.plano || "-";
      erros.delete(item.cod);
    }
    atualizarBotoes();
  }

  function falhaRede(item) {
    status(item.linha, "⏳ FALHA DE REDE (Pendente)", "cor-alerta");
    fila.push(item);
    atualizarBotoes();
  }

  // Reenvia UM de cada vez (o mesmo id do bipe: o banco não grava duas vezes)
  async function sincronizarPendentes() {
    if (!fila.length || sincronizando) return;
    sincronizando = true;
    const lote = fila; fila = [];
    atualizarBotoes();
    for (const it of lote) status(it.linha, "⏳ Sincronizando...", "cor-cinza");
    for (const it of lote) {
      if (!validos.has(it.cod)) continue;          // excluída da tela enquanto esperava
      await enviar(it);
    }
    sincronizando = false;
    atualizarBotoes();
    if (fila.length && lote.length && fila.length < lote.length) sincronizarPendentes();
  }

  function atualizarBotoes() {
    if (!$("entQtdSync")) return;
    $("entQtdSync").textContent = fila.length;
    $("entFinalizar").classList.toggle("bloqueado", erros.size > 0 || fila.length > 0);
  }

  // EXCLUIR por linha: linha válida -> apaga da BASE (confirma); erro/aviso -> só da tela
  async function excluirLinha(i) {
    const l = linhas[i];
    if (!l) return;
    if (l.aviso) { l.tr.remove(); focar(); return; }       // "DUPLICADO NA TELA" é só um aviso visual
    const eraErro = erros.has(l.cod), eraValido = validos.has(l.cod);
    if (eraValido && !eraErro && !confirm(`Excluir a caixa ${l.cod} da BASE? Esta ação não pode ser desfeita.`)) return;
    erros.delete(l.cod); validos.delete(l.cod);
    fila = fila.filter((x) => x.cod !== l.cod);
    l.tr.remove();
    atualizarBotoes();
    if (eraValido && !eraErro) {
      try { await rpc("excluir_entrada", { p_codigos: [l.cod] }); }
      catch (e) { toast("A caixa saiu da tela, mas não foi apagada da base: " + mensagemErro(e), true); }
    }
    focar();
  }

  // ---------- Finalizar ----------
  async function finalizar() {
    if (erros.size > 0) { alert(`❌ Existe(m) ${erros.size} erro(s) na tela.\nExclua o(s) item(ns) com erro antes de finalizar.`); return; }
    if (fila.length > 0 || sincronizando) { alert("⏳ Há itens pendentes de sincronização.\nSincronize antes de finalizar."); return; }
    if (linhas.some((l) => l.tr.isConnected && l.tr.cells[4].textContent.startsWith("⏳"))) { alert("⏳ Ainda enviando caixas. Aguarde alguns segundos e clique de novo."); return; }
    if (validos.size === 0) { alert("Não há caixas bipadas para finalizar!"); return; }
    const cli = $("entCli").value.trim();
    const placa = $("entPlaca").value.trim().toUpperCase();
    if (!placa || !placaValida(placa)) { alert("❌ Placa inválida ou vazia!\nUse o padrão ABC1234 ou ABC1D23."); return; }
    if (!confirm(`Finalizar ${validos.size} caixa(s) do cliente ${cli}?\nElas passarão para AGUARDANDO SAIDA e ganharão um ID de lote.`)) return;
    const btn = $("entFinalizar"); btn.disabled = true;
    mostrarEspera("Finalizando entrada...");
    try {
      const res = await rpc("finalizar_entrada", { p_codigos: [...validos], p_cliente: cli });
      esconderEspera();
      if (!res || !res.sucesso) {
        if (res && res.nfsIncompletas && res.nfsIncompletas.length) mostrarNfsPendentes(res.nfsIncompletas);
        else alert((res && res.msg) || "Falha ao finalizar entrada.");
        return;
      }
      alert(res.msg);
      limparTela();
      irPara("inicio");
    } catch (e) {
      esconderEspera();
      alert("Erro ao finalizar: " + mensagemErro(e));
    } finally { if ($("entFinalizar")) $("entFinalizar").disabled = false; }
  }

  // NF(s) com volume faltando (modelo NF, ex.: HPE)
  function mostrarNfsPendentes(pend) {
    const modal = abrirModal("⚠ NF(s) com volume faltando", `
      <p style="font-size:14px;color:var(--texto-2);margin:0 0 10px">A entrada não foi finalizada. Bipe os volumes marcados abaixo e tente finalizar de novo.</p>
      <div class="xd-lista" style="max-height:400px;padding:10px">${pend.map((p) => `<div style="border:1px solid #f3c1bd;border-radius:8px;padding:10px 12px;margin-bottom:10px">
        <div class="cor-erro" style="font-size:14px">NF ${esc(p.nf)} <span style="color:#888;font-weight:400;font-size:12px">(faltam ${p.faltam.length} de ${esc(p.total)})</span></div>
        <div style="margin-top:8px">${p.faltam.map((i) => `<span class="xd-chip vermelho">vol ${esc(i)}/${esc(p.total)}</span>`).join("")}</div></div>`).join("")}</div>
      <button class="botao vermelho largo" type="button" id="nfEntendi">ENTENDI, VOU BIPAR O QUE FALTA</button>`, 540);
    modal.querySelector("#nfEntendi").addEventListener("click", () => { fecharModal(); focar(); });
  }

  // ---------- Limpeza ----------
  function abrirModalLimpar() {
    const modal = abrirModal("🧹 Opções de Limpeza", `
      <p style="font-size:14px;color:var(--texto-2);margin:0 0 14px">O que deseja fazer com os itens <b>atualmente listados na tela</b>?</p>
      <button class="xd-opcao" style="background:#34495e" type="button" id="limpar1">1. APENAS LIMPAR A TELA (Manter na Base)</button>
      <button class="xd-opcao" style="background:var(--erro)" type="button" id="limpar2">2. LIMPAR TELA E APAGAR/REVERTER (Bipes Atuais)</button>
      <button class="botao claro largo" type="button" id="limparCancelar">CANCELAR</button>`, 500);
    modal.querySelector("#limpar1").addEventListener("click", () => { fecharModal(); limparTela(); focar(); });
    modal.querySelector("#limpar2").addEventListener("click", limparEApagar);
    modal.querySelector("#limparCancelar").addEventListener("click", fecharModal);
  }

  async function limparEApagar() {
    if (validos.size === 0 && erros.size === 0) { alert("Sua tela está vazia, não há o que apagar!"); fecharModal(); return; }
    if (!confirm("Certeza que deseja APAGAR da base os itens válidos que estão na tela?")) return;
    fecharModal();
    mostrarEspera("Apagando da base...");
    try {
      const res = await rpc("excluir_entrada", { p_codigos: [...validos] });
      esconderEspera();
      alert(res.msg);
      limparTela(); focar();
    } catch (e) { esconderEspera(); alert("Erro: " + mensagemErro(e)); }
  }

  function limparTela() {
    idCarga = ""; linhas = []; validos = new Set(); erros = new Set(); fila = [];
    if (!$("entCorpo")) return;
    $("entCorpo").innerHTML = "";
    $("entBipe").value = ""; $("entPlaca").value = "";
    ["entConf", "entCli", "entPlaca"].forEach((id) => ($(id).disabled = false));
    atualizarBotoes();
  }

  return { abrir, sair };
})();
