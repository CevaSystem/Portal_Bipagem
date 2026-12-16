// =====================================================================
// CONSULTA DE VOLUME / CT-e – mesmas colunas da tela do app atual.
// Procura em todo o histórico (ignora zeros à esquerda).
// =====================================================================
PAGINAS.consulta = (() => {
  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>🔍 Consulta de Volume / CT-e</h1><p>Procura em todo o histórico (Base_XD + Base Geral + o que foi bipado aqui).</p></div></div>
      <div class="cartao">
        <div class="busca-grande">
          <input class="entrada" id="conTermo" placeholder="Número do volume ou do CT-e..." autocomplete="off" spellcheck="false">
          <button class="botao roxo" id="conBotao" type="button">🔍 CONSULTAR</button>
        </div>
        <div id="conStatus" style="font-size:13px;margin:12px 0;min-height:18px;font-weight:700"></div>
        <div class="tabela-caixa"><table class="tabela"><thead><tr>
          <th>Volume</th><th>CT-e</th><th>Plano</th><th>Cliente</th><th>Status</th><th>Entrada</th><th>Saída</th><th>Placa ent</th><th>Placa sai</th>
          <th>Registro</th><th>ID entrada</th><th>ID saída</th><th>Contingência</th><th>Justificativa</th></tr></thead><tbody id="conCorpo"></tbody></table></div>
      </div>`;
    $("conTermo").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) consultar(); });
    $("conBotao").addEventListener("click", consultar);
    setTimeout(() => $("conTermo").focus(), 100);
  }

  const corStatus = (s) => (s === "EXPEDIDO" ? "cor-ok" : s === "AGUARDANDO SAIDA" ? "cor-azul" : s === "EM ENTRADA" || s === "EM SAIDA" ? "cor-alerta" : "");

  async function consultar() {
    const termo = $("conTermo").value.trim();
    if (!termo) { alert("Digite um número de volume ou CT-e."); return; }
    const btn = $("conBotao"), st = $("conStatus");
    btn.disabled = true;
    st.className = ""; st.textContent = "⏳ Buscando...";
    $("conCorpo").innerHTML = "";
    try {
      const res = await rpc("consultar", { p_termo: termo });
      const regs = (res && res.registros) || [];
      if (!regs.length) { st.className = "cor-erro"; st.textContent = `Nenhum registro encontrado para "${termo}".`; return; }
      st.className = "cor-ok"; st.textContent = `✅ ${regs.length} registro(s) encontrado(s).`;
      const v = (x) => esc(x || "-");
      $("conCorpo").innerHTML = regs.map((r) => `<tr>
        <td><b>${v(r.CODIGO_BARRAS)}</b></td><td>${v(r.NR_CTRC)}</td><td class="cor-roxo">${v(r.NR_PLANO_CARGA)}</td><td>${v(r.CLIENTE)}</td>
        <td class="${corStatus(r.STATUS)}">${v(r.STATUS)}</td>
        <td style="font-size:12px">${v(r.DATA_ENTRADA)}<br><span class="cor-roxo" style="font-weight:400">${v(r.CONFERENTE_ENTRADA)}</span></td>
        <td style="font-size:12px">${v(r.DATA_SAIDA)}<br><span class="cor-roxo" style="font-weight:400">${v(r.CONFERENTE_SAIDA)}</span></td>
        <td>${v(r.PLACA_ENTRADA)}</td><td>${v(r.PLACA_SAIDA)}</td><td>${v(r.REGISTRO_CARREGAMENTO)}</td>
        <td style="font-size:12px">${v(r.ID_ENTRADA)}</td><td style="font-size:12px">${v(r.ID_SAIDA)}</td>
        <td class="quebra" style="font-size:12px;color:var(--erro)">${v(r.OBS_CONTINGENCIA)}</td>
        <td class="quebra" style="font-size:12px;color:var(--texto-2)">${v(r.OBS_JUSTIFICATIVA_CONTINGENCIA)}</td></tr>`).join("");
    } catch (e) {
      st.textContent = "";
      alert("Erro ao consultar: " + mensagemErro(e));
    } finally { btn.disabled = false; }
  }

  return { abrir };
})();
