// =====================================================================
// STATUS DOS CARREGAMENTOS (tela inicial do app atual) + REABRIR CARGA
// =====================================================================
PAGINAS.inicio = (() => {
  let linhas = [];   // lista em memória; os botões passam só o índice
  let filtro = "HOJE";

  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Bem-vindo à operação HPE</h1><p>Status dos carregamentos.</p></div>
        <button class="botao dourado" id="iniBipar" type="button" style="height:52px;font-size:16px;padding:0 28px">📦 INICIAR BIPAGEM (CARREGAMENTO)</button></div>
      <div class="cartao">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap">
          <h2 style="margin:0">📊 Status carregamentos</h2>
          <select class="entrada" id="iniFiltro" style="width:auto;height:38px">
            <option value="HOJE">📅 HOJE</option><option value="ONTEM">🔙 ONTEM</option>
            <option value="ANTERIORES">⏳ DIAS ANTERIORES</option><option value="TODOS">📋 TODOS</option></select>
        </div>
        <div class="tabela-caixa" id="iniTabela"><div class="carregando">Carregando...</div></div>
      </div>`;
    $("iniFiltro").value = filtro;
    $("iniFiltro").addEventListener("change", () => { filtro = $("iniFiltro").value; carregar(); });
    $("iniBipar").addEventListener("click", () => { window.HPE_ABRIR_CARGAS = true; location.hash = "#/bipagem"; });
    $("iniTabela").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-reabrir]");
      if (b) formReabrir(linhas[Number(b.dataset.reabrir)]);
    });
    carregar();
  }

  async function carregar() {
    $("iniTabela").innerHTML = `<div class="carregando">Buscando informações da base...</div>`;
    try { linhas = await rpc("dashboard", { p_filtro: filtro }); }
    catch (e) { $("iniTabela").innerHTML = `<div class="aviso" style="margin:12px">❌ ${esc(mensagemErro(e))}</div>`; return; }
    if (paginaAtual !== "inicio") return;
    $("iniTabela").innerHTML = `<table class="tabela"><thead><tr>
        <th style="text-align:center">Data / hora</th><th>Carregamento</th><th>Transportadora</th><th>Conferente</th>
        <th style="text-align:center">Batches</th><th style="text-align:center">Volumes</th><th style="text-align:center">Status</th></tr></thead><tbody>
      ${linhas.length ? linhas.map((r, i) => `<tr>
        <td style="text-align:center;color:var(--texto-2)">${esc(fmtDataHoraCurta(r.data))}</td>
        <td><b style="font-size:15px">${esc(r.carregamento)}</b>${r.status === "CONFERIDO" ? `<br><a href="#/relatorio?c=${encodeURIComponent(r.carregamento)}" style="font-size:12px">📥 Excel EDI / Mapa</a>` : ""}</td>
        <td>${esc(r.transportadora)}${r.tipo ? `<br><span class="rot-tipo">${esc(r.tipo)}</span>` : ""}</td>
        <td>${esc(r.conferente)}</td>
        <td style="text-align:center"><b>${fmtNum(r.batches)}</b></td>
        <td style="text-align:center;color:var(--azul)"><b>${fmtNum(r.volumes)}</b></td>
        <td style="text-align:center">${r.status === "CONFERIDO"
          ? `<span class="selo ok">✅ CONFERIDO</span><br><button class="botao claro pequeno" data-reabrir="${i}" type="button" style="margin-top:4px">🔓 Reabrir</button>`
          : `<span class="selo alerta">BIPANDO 📦</span>`}</td></tr>`).join("")
        : `<tr><td class="vazio" colspan="7">Nenhum carregamento encontrado.</td></tr>`}</tbody></table>`;
  }

  // 🔓 REABRIR: volta para BIPANDO; ao conferir de novo sai um ID novo. Precisa de líder.
  function formReabrir(r) {
    const modal = abrirModal("Reabrir carga", `
      <form id="formReabrir" autocomplete="off">
        <p style="margin:0 0 14px">O carregamento <b>${esc(r.carregamento)}</b> volta para <b>BIPANDO</b>. Ao conferir de novo, sai um <b>ID de carregamento novo</b>.</p>
        <div class="campo"><label for="reConf">Conferente que vai continuar a carga</label>
          <input class="entrada" id="reConf" required value="${esc(localStorage.getItem("hpe_conferente") || perfilAtual.nome)}"></div>
        <div class="modal-botoes"><button class="botao claro" type="button" id="reCancelar">Cancelar</button>
          <button class="botao dourado" type="submit">🔓 Reabrir</button></div></form>`, 460);
    $("reConf").addEventListener("input", () => { $("reConf").value = limparNomeConferente($("reConf").value); });
    modal.querySelector("#reCancelar").addEventListener("click", fecharModal);
    modal.querySelector("#formReabrir").addEventListener("submit", (ev) => {
      ev.preventDefault();
      const conf = limparNomeConferente($("reConf").value).trim();
      if (!conf) { toast("⚠️ Informe o nome do Conferente!", true); return; }
      fecharModal();
      comLider("Reabrir carga (líder)", `Para reabrir o carregamento <b>${esc(r.carregamento)}</b>, um líder entra com o próprio usuário e senha.`, async (cli) => {
        mostrarProgresso(`Reabrindo ${r.carregamento}...`, 40);
        try {
          const res = await rpc("reabrir", { p_carregamento: r.carregamento }, cli);
          esconderProgresso();
          localStorage.setItem("hpe_conferente", conf);
          toast(`🔓 Carga ${res.idCarga} reaberta (${res.volumes} volumes). O ID ${r.carregamento} foi cancelado.`);
          // Reaberta: entra na carga com tudo na tela (bipar mais ou excluir)
          window.HPE_ENTRAR = { idCarga: res.idCarga, conf };
          location.hash = "#/bipagem";
        } catch (e) { esconderProgresso(); alert("❌ NÃO FOI POSSÍVEL REABRIR:\n\n" + mensagemErro(e)); }
      });
    });
  }

  return { abrir };
})();
