// =====================================================================
// CONSULTA RÁPIDA, TIMELINE / RASTREIO e EXCEL (MAPA DE CARREGAMENTO + EDI)
// =====================================================================

// ---------- 🔍 CONSULTA GERAL (NF, volume, chave, carregamento) ----------
PAGINAS.consulta = (() => {
  function abrir(el) {
    el.innerHTML = `<div class="topo"><div><h1>🔍 Consulta rápida</h1><p>Consulta geral (NF, volume, chave, carregamento).</p></div></div>
      <div class="cartao"><div style="display:flex;gap:10px">
        <input class="entrada" id="coTermo" placeholder="DIGITE O TERMO E APERTE ENTER..." style="flex:1;text-transform:uppercase" autocomplete="off" spellcheck="false">
        <button class="botao" id="coBuscar" type="button">🔍 BUSCAR</button></div></div>
      <div class="espaco"></div>
      <div class="tabela-caixa"><table class="tabela"><thead><tr><th>Data/hora</th><th>Volume</th><th>NF</th><th>Tipo</th><th>Carregamento</th><th>Cub calculada</th></tr></thead>
        <tbody id="coCorpo"></tbody></table></div>`;
    $("coBuscar").addEventListener("click", buscar);
    $("coTermo").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) buscar(); });
    $("coTermo").focus();
  }
  async function buscar() {
    const t = $("coTermo").value.trim().toUpperCase(); if (!t) return;
    mostrarProgresso("Buscando...", 60);
    let res;
    try { res = await rpc("consultar", { p_termo: t }); } catch (e) { esconderProgresso(); toast("❌ Erro na busca: " + mensagemErro(e), true); return; }
    esconderProgresso();
    if (!res || !res.length) { $("coCorpo").innerHTML = ""; toast("⚠️ Nada encontrado.", true); return; }
    $("coCorpo").innerHTML = res.map((r) => `<tr><td>${esc(r.data)}</td><td style="font-size:11px" class="mono">${esc(r.volume)}</td><td><b>${esc(r.nf)}</b></td>
      <td>${esc(r.tipo)}</td><td><b>${esc(r.carr)}</b></td><td style="color:var(--dourado-escuro);font-weight:700">${esc(String(r.cub).replace(".", ","))}</td></tr>`).join("");
    if (res.length >= 2000) toast("Mostrando as 2.000 linhas mais recentes. Refine a busca para ver o resto.");
  }
  return { abrir };
})();

// ---------- ⏱️ RASTREAMENTO LOGÍSTICO (TIMELINE) ----------
PAGINAS.rastreio = (() => {
  function abrir(el) {
    el.innerHTML = `<div class="topo"><div><h1>⏱️ Rastreamento logístico (timeline)</h1><p>Preencha <b>pelo menos um</b> dos campos abaixo para buscar no histórico.</p></div></div>
      <div class="cartao"><div class="filtros" style="margin:0">
        <div class="campo" style="flex:2 1 260px"><label for="raCarr">Carregamento - rascunho - código - chave NF</label>
          <input class="entrada" id="raCarr" placeholder="Ex: MANHA_RODOVIARIO_1, CXS123..." style="width:100%" autocomplete="off" spellcheck="false"></div>
        <div class="campo"><label for="raData">Data da operação</label><input class="entrada" id="raData" type="date"></div>
        <div class="campo"><label for="raPlt">Nº do pallet</label><input class="entrada" id="raPlt" type="number" placeholder="Ex: 01"></div>
        <button class="botao" id="raBuscar" type="button" style="height:38px">🔍 CONSULTAR TIMELINE</button>
      </div></div>
      <div class="espaco"></div><div id="raLista"></div>`;
    $("raBuscar").addEventListener("click", buscar);
    $("raCarr").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) buscar(); });
  }
  async function buscar() {
    const carr = $("raCarr").value.trim(), data = $("raData").value, plt = $("raPlt").value;
    if (!carr && !data && !plt) { toast("⚠️ Preencha pelo menos um campo para buscar!", true); return; }
    mostrarProgresso("Buscando no Diário de Bordo...", 60);
    let res;
    try { res = await rpc("historico_rastreio", { p_carr: carr, p_data: data, p_plt: plt }); } catch (e) { esconderProgresso(); toast("❌ Erro na busca: " + mensagemErro(e), true); return; }
    esconderProgresso();
    if (!res || !res.length) { $("raLista").innerHTML = `<div class="cartao cx-st-erro" style="text-align:center">Nenhum registro encontrado com estes filtros.</div>`; return; }
    $("raLista").innerHTML = `<h2 style="color:var(--azul)">📜 Resultado da busca (histórico cronológico)</h2><div class="cx-tl">` + res.map((r) => {
      let ic = "📌", cor = "#888";
      if (r.acao.includes("ENTRADA")) { ic = "📥"; cor = "var(--ok)"; }
      else if (r.acao.includes("EXCLUSÃO")) { ic = "🗑️"; cor = "var(--erro)"; }
      else if (r.acao.includes("TRANSFERÊNCIA")) { ic = "🔄"; cor = "var(--dourado)"; }
      else if (r.acao.includes("FECHAMENTO")) { ic = "🚀"; cor = "#8e44ad"; }
      return `<div class="cx-tl-item" style="border-left-color:${cor}">
        <div class="cx-tl-topo"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><span style="font-size:22px">${ic}</span>
          <span class="cx-tl-acao" style="background:${cor}">${esc(r.acao)}</span><b style="color:var(--azul)">${esc(r.codigo)}</b></div>
          <span style="color:var(--texto-3);font-size:12px;font-weight:700">🕒 ${esc(r.dataHora)}${r.usuario ? " · " + esc(r.usuario) : ""}</span></div>
        <div class="cx-tl-de"><div><b>DE:</b> <span>${esc(r.origem)}</span></div><div><b>PARA:</b> <span>${esc(r.destino)}</span></div></div>
        <div class="cx-tl-obs"><i>📝 <b>Obs:</b> ${esc(r.obs)}</i></div></div>`;
    }).join("") + `</div>`;
  }
  return { abrir };
})();

// ---------- 📊 GERAR EXCEL (MAPA DE CARREGAMENTO E EDI) ----------
PAGINAS.relatorio = (() => {
  let mc = [], edi = [], carrAtual = "";
  function abrir(el) {
    el.innerHTML = `<div class="topo"><div><h1>📥 Gerar Excel (Mapa de carregamento e EDI)</h1></div></div>
      <div class="cartao"><div style="display:flex;gap:10px">
        <input class="entrada" id="reCarr" placeholder="DIGITE O CARREGAMENTO FINAL..." style="flex:1;text-transform:uppercase" autocomplete="off" spellcheck="false">
        <button class="botao" id="reBuscar" type="button">🔍 BUSCAR DADOS</button></div></div>
      <div class="espaco"></div>
      <div id="reArea" class="cx-duas oculto">
        <div class="cartao" style="padding:0"><div class="hpe-cab-cartao"><h2 style="margin:0">MAPA DE CARREGAMENTO</h2><button class="botao verde pequeno" id="reMc" type="button">📥 EXCEL</button></div>
          <div class="tabela-caixa" style="border:0;max-height:420px"><table class="tabela"><thead><tr><th>Código volume</th><th>NF</th><th>Vol</th><th>Total</th><th>Embalagem</th><th>Carregamento</th></tr></thead><tbody id="reCorpoMc"></tbody></table></div></div>
        <div class="cartao" style="padding:0"><div class="hpe-cab-cartao"><h2 style="margin:0">ARQUIVO EDI</h2><button class="botao verde pequeno" id="reEdi" type="button">📥 EXCEL</button></div>
          <div class="tabela-caixa" style="border:0;max-height:420px"><table class="tabela"><thead><tr><th>Chave de acesso NF</th><th>KG_CUBADO</th><th>Carregamento</th></tr></thead><tbody id="reCorpoEdi"></tbody></table></div></div>
      </div>`;
    $("reBuscar").addEventListener("click", buscar);
    $("reCarr").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) buscar(); });
    $("reMc").addEventListener("click", () => baixar("MC"));
    $("reEdi").addEventListener("click", () => baixar("EDI"));
    carregarXLSX().catch(() => {});
    const c = parametroURL("c");
    if (c) { $("reCarr").value = c; buscar(); } else $("reCarr").focus();
  }
  const peso = (v) => (Number(v) || 0).toFixed(3).replace(".", ",");
  async function buscar() {
    const carr = $("reCarr").value.trim().toUpperCase(); if (!carr) return;
    mostrarProgresso("Buscando dados...", 60);
    let res;
    try { res = await rpc("relatorio", { p_carr: carr }); } catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); return; }
    esconderProgresso();
    if (res.erro) { toast(res.erro, true); $("reArea").classList.add("oculto"); return; }
    carrAtual = carr; mc = res.mc; edi = res.edi.map((l) => [l[0], peso(l[1]), l[2]]);
    $("reCorpoMc").innerHTML = mc.map((l) => `<tr><td style="font-size:11px" class="mono">${esc(l[0])}</td><td>${esc(l[1])}</td><td>${esc(l[2])}</td><td>${esc(l[3])}</td>
      <td class="mono" style="color:var(--azul)"><b>${esc(l[4])}</b></td><td><b>${esc(l[5])}</b></td></tr>`).join("");
    $("reCorpoEdi").innerHTML = edi.map((l) => `<tr><td style="font-size:11px" class="mono">${esc(l[0])}</td><td style="color:var(--dourado-escuro);font-weight:700">${esc(l[1])}</td><td><b>${esc(l[2])}</b></td></tr>`).join("");
    $("reArea").classList.remove("oculto");
  }
  async function baixar(tipo) {
    try { await carregarXLSX(); } catch (e) { toast("❌ " + e.message, true); return; }
    const cab = tipo === "MC" ? ["CÓDIGO VOLUME", "NF", "VOLUME", "TOTAL", "EMBALAGEM", "CARREGAMENTO"] : ["Chave de Acesso NF", "KG_CUBADO", "Carregamento"];
    // Tudo como texto: o Excel não come os zeros da chave da NF (igual ao app atual)
    const matriz = [cab, ...(tipo === "MC" ? mc : edi).map((r) => r.map((c) => String(c ?? "").trim()))];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(matriz), "Relatorio");
    XLSX.writeFile(wb, `${tipo}_${carrAtual}.xlsx`);
  }
  return { abrir };
})();
