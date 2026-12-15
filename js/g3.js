// =====================================================================
// EXPRESSO G3 (contingência Galpão 3) – bipa só MAPAS e gera a carga de uma vez
// Mesmo fluxo do Entrada_G3.html: tudo ou nada; se algum mapa já existir,
// nada é salvo e as linhas culpadas ficam vermelhas.
// =====================================================================
PAGINAS.g3 = (() => {
  const REGEX_MAPA = /^\d{5,20}-\d{1,4}$/;
  let mapasG3 = [];        // { id, mapa, qtd, hora, status: PENDENTE|DUPLICADO|ERRO }
  let operador = "", onda = "";
  let ondas = null;

  function abrir(el) {
    el.innerHTML = `
      <div class="topo">
        <div><h1>🚚 Expresso G3</h1><p>Contingência Galpão 3: bipe todos os mapas e clique em GERAR CARGA.</p></div>
        <div class="fichas">
          <button class="botao pequeno dourado oculto" id="g3Ressinc" type="button">🔄 REPROCESSAR ERROS</button>
          <button class="botao pequeno claro btn-lider" id="g3Lider" type="button">🔒 DIGITAR (LÍDER)</button>
          <button class="botao pequeno perigo" id="g3Limpar" type="button">🧹 LIMPAR TELA</button>
        </div>
      </div>
      <div class="cartao bip-cartao" style="border-left:6px solid #e67e22">
        <div class="aviso" style="margin-bottom:16px">Bipe todos os mapas de forma contínua. Quando terminar o lote, clique em GERAR CARGA para inserir na base.</div>
        <div class="bip-cab dois">
          <div class="campo"><label for="g3Operador">Conferente G3</label><input class="entrada" id="g3Operador" autocomplete="off"></div>
          <div class="campo"><label for="g3Onda">Onda (cor)</label><select class="entrada" id="g3Onda" style="font-weight:700"><option value="">Carregando...</option></select></div>
        </div>
        <div class="bip-area">
          <input class="entrada bip-input" id="g3Input" placeholder="BIPE O MAPA (Ex: 000123456-20)..." style="border-color:#e67e22">
          <button class="botao bip-finalizar" id="g3Gerar" type="button">🏁 FINALIZAR E GERAR CARGA</button>
        </div>
      </div>
      <div class="bip-totais" style="margin:16px 0 8px">
        <div>🗺️ MAPAS LIDOS <b id="g3TotMapas">0</b></div>
        <div>📦 VOLUMES PROJETADOS <b id="g3TotVols" style="color:var(--ok)">0</b></div>
      </div>
      <div class="tabela-caixa"><table class="tabela"><thead><tr><th>Hora</th><th>Mapa</th><th style="text-align:center">Qtd. vols</th><th>Status</th><th style="text-align:center">Ação</th></tr></thead>
        <tbody id="g3Tbody"></tbody></table></div>`;

    const inp = $("g3Input");
    ligarTravaDigitacao(inp);
    inp.addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); const v = inp.value; inp.value = ""; bipar(v); } });
    $("g3Operador").addEventListener("input", (e) => { e.target.value = limparNomeConferente(e.target.value); operador = e.target.value.trim(); });
    $("g3Onda").addEventListener("change", (e) => { onda = e.target.value; pintar(); });
    $("g3Gerar").addEventListener("click", gerar);
    $("g3Ressinc").addEventListener("click", gerar);
    $("g3Limpar").addEventListener("click", () => { if (!mapasG3.length || confirm("Limpar a tela? Os mapas ainda não enviados serão descartados.")) resetar(); });
    $("g3Lider").addEventListener("click", () => alternarDigitacaoLider("g3Input"));
    $("g3Tbody").addEventListener("click", (ev) => { const b = ev.target.closest("[data-remover]"); if (b) remover(b.dataset.remover); });
    atualizarBotoesLider();
    if (!operador && perfilAtual) operador = limparNomeConferente(perfilAtual.nome).trim();
    carregarOndas();
    desenhar();
    setTimeout(() => $("g3Operador").focus(), 50);
  }

  async function carregarOndas() {
    if (!ondas) { try { ondas = (await rpc("bip_configuracoes")).ondas; } catch (e) { ondas = []; toast(mensagemErro(e), true); } }
    if (!$("g3Onda")) return;
    $("g3Onda").innerHTML = `<option value="">Selecione a onda...</option>` + ondas.map((o) => `<option>${esc(o.nome)}</option>`).join("");
    $("g3Onda").value = onda;
    pintar();
  }
  function pintar() { const o = ondas && ondas.find((x) => x.nome === onda); if ($("g3Onda")) $("g3Onda").style.color = o ? o.cor : ""; }

  function aviso(titulo, texto) {
    emitirBeepErro();
    const m = abrirModal(titulo, `<p style="white-space:pre-line;font-size:16px;font-weight:600">${esc(texto)}</p>
      <div class="modal-botoes"><button class="botao" type="button" id="g3AvisoOk" style="background:var(--erro)">Entendi</button></div>`, 480);
    m.querySelector("#g3AvisoOk").addEventListener("click", () => { fecharModal(); $("g3Input") && $("g3Input").focus(); });
    setTimeout(() => m.querySelector("#g3AvisoOk").focus(), 50);
  }

  function bipar(valor) {
    const cod = String(valor || "").trim().toUpperCase();
    if (!cod) return;
    if (!REGEX_MAPA.test(cod)) { aviso("❌ Código inválido!", `O código "${cod}" não é um mapa válido (Ex: 000000000-00).`); return; }
    if (mapasG3.some((b) => normalizarCodigo(b.mapa) === normalizarCodigo(cod))) { aviso("⚠️ Duplicidade na tela!", "Este mapa já foi bipado nesta remessa."); return; }
    const qtd = parseInt(cod.split("-")[1], 10);
    mapasG3.push({ id: "g" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), mapa: cod, qtd, hora: new Date().toLocaleTimeString("pt-BR"), status: "PENDENTE" });
    desenhar();
  }

  function remover(id) { mapasG3 = mapasG3.filter((b) => b.id !== id); desenhar(); $("g3Input").focus(); }

  const TXT = { PENDENTE: ["alerta", "⏳ Na fila..."], AGUARDANDO: ["alerta", "⏳ Aguardando..."], DUPLICADO: ["erro", "❌ JÁ EXISTE NA BASE"], ERRO: ["erro", "❌ ERRO DE REDE"] };
  function desenhar() {
    if (!$("g3Tbody")) return;
    $("g3Operador").value = operador;
    $("g3Tbody").innerHTML = mapasG3.slice().reverse().map((b) => `<tr class="${b.status === "DUPLICADO" ? "recusado" : ""}">
      <td>${esc(b.hora)}</td><td><b>${esc(b.mapa)}</b></td><td style="text-align:center"><b style="color:var(--azul-2)">${b.qtd} vols</b></td>
      <td><span class="selo ${TXT[b.status][0]}">${TXT[b.status][1]}</span></td>
      <td style="text-align:center"><button class="botao pequeno perigo" data-remover="${b.id}" type="button">Excluir</button></td></tr>`).join("")
      || `<tr><td colspan="5" class="vazio">Nenhum mapa bipado</td></tr>`;
    $("g3TotMapas").textContent = mapasG3.length;
    $("g3TotVols").textContent = mapasG3.reduce((a, b) => a + b.qtd, 0);
    $("g3Ressinc").classList.toggle("oculto", !mapasG3.some((b) => b.status === "ERRO"));
  }

  async function gerar() {
    if (!operador || !onda) { aviso("Campos obrigatórios", "Preencha o Conferente e a Cor antes de gerar a carga!"); return; }
    if (!mapasG3.length) { aviso("Sem mapas", "Não há novos mapas na fila para enviar!"); return; }
    const btn = $("g3Gerar");
    btn.disabled = true; btn.textContent = "⏳ VALIDANDO LOTE...";
    try {
      const r = await rpc("bip_g3_gerar", { p_mapas: mapasG3.map((b) => b.mapa), p_operador: operador, p_onda: onda });
      if (r.sucesso) {
        resetar();
        const m = abrirModal("Carga gerada", `<div style="text-align:center"><div style="font-size:52px">✅</div>
          <p style="font-size:17px">A carga <b>${esc(r.id)}</b> foi gerada com <b>${fmtNum(r.vols)}</b> volumes virtuais.<br>Ela já está disponível no Dashboard.</p>
          <button class="botao dourado" type="button" id="g3Ok" style="min-width:160px">OK</button></div>`, 460);
        m.querySelector("#g3Ok").addEventListener("click", () => { fecharModal(); $("g3Input").focus(); });
      } else if (r.temDuplicados) {
        const dup = new Set(r.duplicados);
        mapasG3.forEach((b) => (b.status = dup.has(b.mapa) ? "DUPLICADO" : "AGUARDANDO"));
        desenhar();
        aviso("⛔ Carga não gerada!", "Foram encontrados mapas que JÁ EXISTEM na base de dados.\nNenhum mapa foi salvo. Exclua as linhas vermelhas e clique em Gerar Carga novamente.");
      } else aviso("❌ Erro", r.msg);
    } catch (e) {
      mapasG3.forEach((b) => { if (b.status !== "DUPLICADO") b.status = "ERRO"; });
      desenhar();
      aviso("Sem conexão", "A conexão com o servidor caiu. Verifique a internet e clique em REPROCESSAR ERROS.\n\n" + mensagemErro(e));
    } finally {
      if ($("g3Gerar")) { $("g3Gerar").disabled = false; $("g3Gerar").textContent = "🏁 FINALIZAR E GERAR CARGA"; }
    }
  }

  function resetar() {
    mapasG3 = [];
    operador = perfilAtual ? limparNomeConferente(perfilAtual.nome).trim() : "";
    desenhar();
  }

  return { abrir };
})();
