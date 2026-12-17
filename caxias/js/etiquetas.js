// =====================================================================
// 🖨️ GERAR ETIQUETAS (Etiquetas.html): escolhe a planta (prefixo), bipa a chave da NF
// (ou digita o número) e imprime 1 etiqueta por volume da Base de Rotas. Log em etiquetas_log.
// =====================================================================
PAGINAS.etiquetas = (() => {
  let rotas = null, bipes = [], planta = "", iniciado = false, seq = 0;
  const restantes = {};   // linha → etiquetas que faltam imprimir

  function abrir(el) {
    el.innerHTML = `
      <div class="hpe-acoes" style="justify-content:space-between">
        <button class="botao verde oculto" id="etFinalizar" type="button">🚀 FINALIZAR E SALVAR LOG</button>
        <button class="botao cinza" id="etLimpar" type="button" style="margin-left:auto">🧹 LIMPAR / CANCELAR</button></div>
      <div class="cartao"><div class="form-grade">
        <div class="campo"><label for="etPlanta">Selecione a planta (prefixo da etiqueta)</label>
          <div style="display:flex;gap:8px"><select class="entrada" id="etPlanta" style="flex:1">
            <option value="" disabled selected>SELECIONE A UNIDADE...</option><option value="CXS">CAXIAS (CXS)</option>
            <option value="VLS">VALINHOS (VLS)</option><option value="PFZ">PORTO FELIZ (PFZ)</option></select>
            <button class="botao" id="etIniciar" type="button">🔒 INICIAR</button></div></div>
        <div class="campo"><label for="etNf">Bipe a chave da NF (44 dígitos) ou digite o número da NF</label>
          <input class="entrada grande" id="etNf" placeholder="AGUARDANDO INÍCIO..." disabled style="background:#fff3cd" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></div>
      </div></div>
      <div class="espaco"></div>
      <div class="tabela-caixa"><table class="tabela"><thead><tr><th>NF</th><th>Chave lida</th><th>Qtd vol</th><th>Status da impressão</th></tr></thead><tbody id="etCorpo"></tbody></table></div>`;
    $("etIniciar").addEventListener("click", iniciar);
    $("etLimpar").addEventListener("click", limpar);
    $("etFinalizar").addEventListener("click", finalizar);
    $("etNf").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); bipar(); } });
    window.focarCampoAtivo = () => { const e = $("etNf"); if (e && !e.disabled && !document.querySelector(".modal-fundo")) e.focus(); };
    desenhar();
  }

  function desenhar() {
    if (paginaAtual !== "etiquetas" || !$("etCorpo")) return;
    $("etPlanta").value = planta; $("etPlanta").disabled = iniciado; $("etIniciar").disabled = iniciado;
    $("etNf").disabled = !iniciado; $("etNf").placeholder = iniciado ? "BIPE A CHAVE DA NOTA..." : "AGUARDANDO INÍCIO...";
    $("etFinalizar").classList.toggle("oculto", !iniciado);
    $("etCorpo").innerHTML = bipes.map((b) => {
      const falta = restantes[b.id] || 0;
      const st = b.tipo === "FILHA" ? ["✅ NF FILHA (0 Etiquetas)", "cx-st-filha"] : falta > 0 ? [`⏳ GERANDO ${falta} ETIQUETAS...`, "cx-st-azul"] : ["✅ ETIQUETAS IMPRESSAS", "cx-st-ok"];
      return `<tr><td style="font-weight:700;font-size:16px">${esc(b.nf)}</td><td class="mono" style="font-size:12px">${esc(b.exibir)}</td>
        <td style="font-weight:700;font-size:16px">${esc(b.volumes)}</td><td class="${st[1]}">${st[0]}</td></tr>`;
    }).join("");
  }

  async function iniciar() {
    planta = $("etPlanta").value;
    if (!planta) { toast("⚠️ Selecione a Planta primeiro!", true); return; }
    iniciado = true; desenhar();
    mostrarProgresso("Baixando Malha de Rotas...", 50);
    try { rotas = (await carregarMapaRotas()).rotas; }
    catch (e) { esconderProgresso(); iniciado = false; desenhar(); alert("❌ Erro ao baixar a Base de Rotas:\n" + mensagemErro(e)); return; }
    esconderProgresso(); desenhar(); $("etNf").focus();
    toast("✨ Pronto! Metralhadora de Etiquetas Liberada.");
  }

  function bipar() {
    const inp = $("etNf"); const val = inp.value.trim().replace(/\D/g, ""); inp.value = "";
    if (!val) return;
    let nf, chave, exibir;
    if (val.length === 44) { nf = nfDaChave(val); chave = val; exibir = val; }
    else if (val.length <= 10) { nf = semZeros(val); chave = "NF_MANUAL_" + nf; exibir = "NF DIGITADA MANUALMENTE"; }
    else { toast("⚠️ Digite uma Chave (44) ou apenas o Número da NF!", true); return; }
    if (bipes.some((b) => b.nf === nf)) { toast("🔔 NF já gerada na lista!", true); return; }
    const info = rotas[nf];
    if (!info) { toast(`❌ NF ${nf} NÃO encontrada na Base de Rotas!`, true); return; }
    const qtd = parseInt(info.qtdVol) || 0;
    const b = { id: ++seq, chave, nf, volumes: qtd, tipo: qtd === 0 ? "FILHA" : "MÃE", planta, exibir };
    bipes.unshift(b);
    restantes[b.id] = qtd;
    desenhar();
    for (let i = 1; i <= qtd; i++) {
      const d = { ...info, nf, vol: i, total: qtd };
      d.codigoBarras = gerarCodigoBarras(planta, nf, i, qtd, info.uf);
      d.aoImprimir = () => { restantes[b.id] = Math.max(0, (restantes[b.id] || 0) - 1); desenhar(); };
      enfileirarImpressao(d);
    }
  }

  async function finalizar() {
    if (!bipes.length) return;
    if (impressoraOcupada()) { toast("⏳ Aguarde a impressora terminar a fila!", true); return; }
    if (!confirm("Salvar as notas lidas no Banco de Dados (Log)?")) return;
    mostrarProgresso("Salvando Log...", 80);
    try {
      const msg = await rpc("salvar_log_etiquetas", { p_dados: bipes.slice().reverse().map((b) => ({ planta: b.planta, chave: b.chave, nf: b.nf, volumes: b.volumes, tipo: b.tipo })) });
      esconderProgresso(); alert(msg); limpar();
    } catch (e) { esconderProgresso(); alert("❌ ERRO: " + mensagemErro(e)); }
  }

  function limpar() {
    bipes = []; planta = ""; iniciado = false; filaImpressao.length = 0;
    Object.keys(restantes).forEach((k) => delete restantes[k]);
    desenhar();
  }

  return { abrir };
})();
