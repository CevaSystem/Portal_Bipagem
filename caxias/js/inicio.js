// =====================================================================
// INÍCIO: botões da tela inicial + STATUS DOS CARREGAMENTOS (obterDashboardCaxias)
// Status vermelho (FALTA VOLUME / DUPLICIDADE / DIVERGÊNCIA) vira botão que abre o Acerto.
// =====================================================================
PAGINAS.inicio = (() => {
  let linhas = [];   // lista em memória; os botões passam só o índice
  let filtro = "HOJE";

  const COR = { "COMPLETO": "var(--ok)", "BIPANDO VOLUMES": "var(--azul)", "FALTA BIPE NF": "var(--dourado)",
    "AGUARDANDO LÍDER": "#8e44ad", "AGUARDANDO NF": "var(--dourado)" };
  const ROTULO = { "BIPANDO VOLUMES": "BIPANDO VOLUMES 📦", "FALTA BIPE NF": "FALTA BIPE NF 🔑", "AGUARDANDO LÍDER": "AGUARD. LÍDER 🚀" };

  function abrir(el) {
    el.innerHTML = `
      <div class="cartao" style="text-align:center;padding:30px 20px">
        <h1 style="color:var(--azul);margin:0 0 22px">BEM-VINDO À OPERAÇÃO CAXIAS</h1>
        <button class="botao verde" id="iniBipar" type="button" style="height:60px;font-size:16px;padding:0 40px;max-width:100%">📦 INICIAR BIPAGEM (PALLET / CARGA)</button>
        <div style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap;border-top:1px solid var(--borda);margin-top:24px;padding-top:20px">
          <a class="botao claro" href="#/transferencia">🔄 TRANSFERÊNCIA</a>
          <a class="botao claro" href="#/consulta">🔍 CONSULTA RÁPIDA</a>
          <a class="botao claro" href="#/rastreio">⏱️ TIMELINE / RASTREIO</a>
          <a class="botao claro" href="#/relatorio">📊 GERAR EXCEL (EDI/MAPA)</a>
          <a class="botao claro" href="#/etiquetas" style="color:var(--dourado-escuro)">🖨️ GERAR ETIQUETAS</a>
          <a class="botao claro" href="#/bases" style="color:var(--ok)">📤 ATUALIZAR BASE XML</a>
        </div>
      </div>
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
    $("iniBipar").addEventListener("click", () => { location.hash = "#/bipagem"; });
    $("iniTabela").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-acerto]");
      if (b) location.hash = "#/acerto?c=" + encodeURIComponent(linhas[Number(b.dataset.acerto)].carregamento);
    });
    carregar();
  }

  async function carregar() {
    $("iniTabela").innerHTML = `<div class="carregando">Buscando informações da base...</div>`;
    try { linhas = await rpc("dashboard", { p_filtro: filtro }); }
    catch (e) { $("iniTabela").innerHTML = `<div class="aviso" style="margin:12px">❌ ${esc(mensagemErro(e))}</div>`; return; }
    if (paginaAtual !== "inicio") return;
    $("iniTabela").innerHTML = `<table class="tabela"><thead><tr>
        <th style="text-align:center">Data / hora</th><th>Carregamento / veículo</th><th style="text-align:center">NFs esperadas</th>
        <th style="text-align:center">NFs bipadas</th><th style="text-align:center">Vol esperados</th><th style="text-align:center">Vol bipados</th>
        <th style="text-align:center">Status</th></tr></thead><tbody>
      ${linhas.length ? linhas.map((r, i) => `<tr>
        <td style="text-align:center;color:var(--texto-2)">${esc(r.data)}</td>
        <td><b style="font-size:15px">${esc(r.carregamento)}</b>${ehCargaFechada(r.carregamento) ? `<br><a href="#/relatorio?c=${encodeURIComponent(r.carregamento)}" style="font-size:12px">📥 Excel EDI / Mapa</a>` : ""}</td>
        <td style="text-align:center"><b>${fmtNum(r.nfsEsperadas)}</b></td>
        <td style="text-align:center;color:#8e44ad"><b>${fmtNum(r.nfsBipadas)}</b></td>
        <td style="text-align:center">${fmtNum(r.esperados)}</td>
        <td style="text-align:center;color:var(--azul)"><b>${fmtNum(r.lidos)}</b></td>
        <td style="text-align:center;font-weight:700;color:${COR[r.status] || "var(--erro)"}">${COR[r.status]
          ? esc(ROTULO[r.status] || r.status)
          : `<button class="botao pequeno" data-acerto="${i}" type="button" style="background:var(--erro)">${esc(r.status)} 🔍</button>`}</td></tr>`).join("")
        : `<tr><td class="vazio" colspan="7">Nenhum carregamento encontrado.</td></tr>`}</tbody></table>`;
  }

  return { abrir };
})();
