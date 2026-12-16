// =====================================================================
// CONSULTA RÁPIDA e GERAR EXCEL (MAPA DE CARREGAMENTO + EDI)
// O MC e o EDI saem no MESMO PADRÃO de Valinhos (não mudar colunas, ordem, aba nem nome).
// =====================================================================
PAGINAS.consulta = (() => {
  let ultimoTermo = "";

  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Consulta rápida</h1><p>ID Batch, NF, código da etiqueta, carregamento, conferente...</p></div></div>
      <div class="cartao">
        <form id="conForm" style="display:flex;gap:10px">
          <input class="entrada" id="conTermo" placeholder="DIGITE O TERMO E APERTE ENTER..." style="flex:1;text-transform:uppercase" autocomplete="off" spellcheck="false">
          <button class="botao" type="submit">🔍 Buscar</button></form>
      </div>
      <div class="cartao" style="padding:0;overflow:hidden"><div class="tabela-caixa" style="border:0;border-radius:0;max-height:none" id="conTabela"></div></div>`;
    $("conTermo").value = ultimoTermo;
    $("conForm").addEventListener("submit", (ev) => { ev.preventDefault(); buscar(); });
    if (ultimoTermo) buscar(); else $("conTermo").focus();
  }

  async function buscar() {
    const t = $("conTermo").value.trim().toUpperCase(); if (!t) return;
    ultimoTermo = t;
    $("conTabela").innerHTML = `<div class="carregando">Buscando...</div>`;
    let res;
    try { res = await rpc("consultar", { p_termo: t }); }
    catch (e) { $("conTabela").innerHTML = `<div class="aviso" style="margin:12px">❌ ${esc(mensagemErro(e))}</div>`; return; }
    if (paginaAtual !== "consulta") return;
    if (!res.length) { $("conTabela").innerHTML = ""; toast("⚠️ Nada encontrado."); return; }
    $("conTabela").innerHTML = `<table class="tabela"><thead><tr><th>Data/hora</th><th>Código</th><th>ID Batch</th><th>NF</th><th>Vol</th><th>UF</th>
        <th>Transportadora</th><th>Conferente</th><th>Carregamento</th></tr></thead><tbody>
      ${res.map((r) => `<tr><td>${esc(fmtDataHoraCurta(r.data))}</td><td class="mono" style="font-size:11px">${esc(r.codigo)}</td><td><b>${esc(r.batch)}</b></td>
        <td><b>${esc(r.nf)}</b></td><td>${esc(r.vol)}</td><td>${esc(r.uf)}</td><td>${esc(r.transp)}</td><td>${esc(r.conf)}</td><td><b>${esc(r.carr)}</b></td></tr>`).join("")}
      </tbody></table>${res.length >= 1000 ? `<div class="aviso" style="margin:12px">Mostrando os 1.000 mais recentes. Use um termo mais específico.</div>` : ""}`;
  }

  return { abrir };
})();

PAGINAS.relatorio = (() => {
  let dadosMC = [], dadosEDI = [], nomeCarregamento = "";

  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Gerar Excel</h1><p>Mapa de carregamento (MC) e arquivo EDI, no padrão de Valinhos.</p></div></div>
      <div class="cartao">
        <form id="relForm" style="display:flex;gap:10px">
          <input class="entrada" id="relCarr" placeholder="DIGITE O ID DO CARREGAMENTO (EX: HPE22101530RVO)..." style="flex:1;text-transform:uppercase" autocomplete="off" spellcheck="false">
          <button class="botao" type="submit">🔍 Buscar dados</button></form>
      </div>
      <div class="grade g-2 oculto" id="relArea">
        <div class="cartao" style="padding:0;overflow:hidden">
          <div class="hpe-cab-cartao"><h2 style="margin:0">Mapa de carregamento</h2><button class="botao verde pequeno" id="relMC" type="button">📥 Excel</button></div>
          <div class="tabela-caixa" style="max-height:440px;border:0;border-radius:0" id="relTabMC"></div></div>
        <div class="cartao" style="padding:0;overflow:hidden">
          <div class="hpe-cab-cartao"><h2 style="margin:0">Arquivo EDI</h2><button class="botao verde pequeno" id="relEDI" type="button">📥 Excel</button></div>
          <div class="tabela-caixa" style="max-height:440px;border:0;border-radius:0" id="relTabEDI"></div></div>
      </div>`;
    $("relForm").addEventListener("submit", (ev) => { ev.preventDefault(); buscar(); });
    $("relMC").addEventListener("click", () => baixarExcel("MC"));
    $("relEDI").addEventListener("click", () => baixarExcel("EDI"));
    const c = parametroURL("c");
    if (c) { $("relCarr").value = c; buscar(); } else $("relCarr").focus();
  }

  async function buscar() {
    const carr = $("relCarr").value.trim().toUpperCase(); if (!carr) return;
    mostrarProgresso("Buscando dados...", 60);
    let res;
    try { res = await rpc("relatorio", { p_carr: carr }); }
    catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); return; }
    esconderProgresso();
    if (res.erro) { toast(res.erro, true); $("relArea").classList.add("oculto"); return; }
    nomeCarregamento = carr;
    dadosMC = res.mc;
    // KG_CUBADO com 3 casas e vírgula (igual ao app atual: toFixed(3) + vírgula)
    dadosEDI = res.edi.map((l) => [l[0], Number(l[1]).toFixed(3).replace(".", ","), l[2]]);
    $("relTabMC").innerHTML = `<table class="tabela"><thead><tr><th>Código volume</th><th>NF</th><th>Vol</th><th>Total</th><th>Embalagem</th><th>Carregamento</th></tr></thead><tbody>
      ${dadosMC.map((l) => `<tr><td class="mono" style="font-size:11px">${esc(l[0])}</td><td>${esc(l[1])}</td><td>${esc(l[2])}</td><td>${esc(l[3])}</td>
        <td class="mono" style="color:var(--azul)"><b>${esc(l[4])}</b></td><td><b>${esc(l[5])}</b></td></tr>`).join("")}</tbody></table>`;
    $("relTabEDI").innerHTML = `<table class="tabela"><thead><tr><th>Chave de acesso NF</th><th>KG_CUBADO</th><th>Carregamento</th></tr></thead><tbody>
      ${dadosEDI.map((l) => `<tr><td class="mono" style="font-size:11px;${String(l[0]).startsWith("CHAVE_PENDENTE") ? "color:var(--erro)" : ""}">${esc(l[0])}</td>
        <td style="color:var(--dourado-escuro);font-weight:700">${esc(l[1])}</td><td><b>${esc(l[2])}</b></td></tr>`).join("")}</tbody></table>`;
    $("relArea").classList.remove("oculto");
    if (res.semCubagem && res.semCubagem.length) alert(`⚠️ ATENÇÃO: o EDI saiu com KG_CUBADO 0,000 para o(s) Batch(es) ${res.semCubagem.join(", ")}, que estão sem "Cubagem APP" na Base_HPE.\n\nAtualize a Base HPE com o Protocolo e busque de novo antes de baixar o EDI.`);
    else if (dadosEDI.some((l) => String(l[0]).startsWith("CHAVE_PENDENTE"))) toast("⚠️ Há NFs sem chave de acesso na Base_BI (em vermelho no EDI).", true);
  }

  // 🔥 Mesmo padrão de Valinhos: cabeçalhos, aba "Relatorio" e nome MC_/EDI_ + carregamento
  async function baixarExcel(tipo) {
    try { await carregarXLSX(); } catch (e) { toast(e.message, true); return; }
    const cab = tipo === "MC" ? ["CÓDIGO VOLUME", "NF", "VOLUME", "TOTAL", "EMBALAGEM", "CARREGAMENTO"] : ["Chave de Acesso NF", "KG_CUBADO", "Carregamento"];
    const linhas = tipo === "MC" ? dadosMC : dadosEDI;
    // Tudo como texto para o Excel não engolir os zeros da Chave da NF
    const matriz = [cab].concat(linhas.map((row) => row.map((cell) => String(cell ?? "").trim())));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(matriz), "Relatorio");
    XLSX.writeFile(wb, `${tipo === "MC" ? "MC_" : "EDI_"}${nomeCarregamento}.xlsx`);
  }

  return { abrir };
})();
