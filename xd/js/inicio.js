// =====================================================================
// PAINEL (dashboard do app atual): botões grandes + Recebimento de
// Sorocaba (placa x data) + RELATÓRIO, ATUALIZAR e IMPORTAR EDI.
// Os dados de Sorocaba vêm do banco do GM novo (sincronizar_sorocaba).
// =====================================================================
PAGINAS.inicio = (() => {
  let grupos = null;           // lista do painel (fica guardada ao trocar de tela, como no app atual)
  let pendCache = {};          // pendentes por "placa|data" (busca só na 1ª vez que abre o "+")
  let avisoSync = "";
  let pedido = 0;

  function abrir(el) {
    el.innerHTML = `
      <div class="topo">
        <div><h1>📦 Cross Docking XD</h1><p>Entrada e saída de volumes em Diadema.</p></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="botao teal" id="botaoRelatorio" type="button">📄 RELATÓRIO</button>
          <button class="botao verde" id="botaoAtualizar" type="button">🔄 ATUALIZAR</button>
        </div>
      </div>
      <div class="xd-botoes">
        <button class="xd-grande entrada" type="button" data-ir="entrada">📥 ENTRADA</button>
        <button class="xd-grande saida" type="button" data-ir="saida">📤 SAÍDA (CARREGAMENTO)</button>
        <button class="xd-grande consulta" type="button" data-ir="consulta">🔍 CONSULTA</button>
        <button class="xd-grande eaton" type="button" id="botaoEaton">🔗 EATON</button>
      </div>
      <div class="cartao">
        <div class="xd-cab-soro">
          <h2>🚚 Recebimento de Sorocaba (Placa x Data)</h2>
          <button class="botao teal pequeno" id="botaoEdi" type="button">⬆ IMPORTAR EDI (.txt)</button>
        </div>
        <input class="entrada" id="buscaSoro" placeholder="Buscar placa..." autocomplete="off" spellcheck="false" style="width:100%;margin-bottom:10px">
        <div id="avisoSoro"></div>
        <div class="tabela-caixa" style="max-height:780px" id="caixaSoro"><div class="carregando">Carregando...</div></div>
      </div>`;
    el.querySelectorAll("[data-ir]").forEach((b) => b.addEventListener("click", () => irPara(b.dataset.ir)));
    $("botaoEaton").addEventListener("click", () => window.open(CONFIG_APP.LINK_EATON, "_blank", "noopener"));
    $("botaoRelatorio").addEventListener("click", abrirModalRelatorio);
    $("botaoAtualizar").addEventListener("click", () => carregar(true));
    $("botaoEdi").addEventListener("click", () => abrirModalEDI(() => carregar(false)));
    $("buscaSoro").addEventListener("input", desenhar);
    $("caixaSoro").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-soro]");
      if (b) alternarPendentes(Number(b.dataset.soro));
    });
    // Só busca do servidor na 1ª vez; ao voltar das outras telas mantém o que estava (igual ao app atual)
    if (grupos) desenhar(); else carregar(false);
  }

  // forcar = botão ATUALIZAR: lê o GM novo agora (senão, no máximo 1 leitura a cada 2 minutos)
  async function carregar(forcar) {
    const meu = ++pedido;
    pendCache = {};
    if ($("caixaSoro")) $("caixaSoro").innerHTML = `<div class="carregando">Carregando recebimentos...</div>`;
    const b = $("botaoAtualizar"); if (b) b.disabled = true;
    try {
      const s = await rpc("sincronizar_sorocaba", { p_forcar: !!forcar });
      avisoSync = s && s.ok === false ? `Não foi possível ler o GM novo agora (${s.obs || "erro"}). Mostrando a última leitura.` : "";
      const lista = await rpc("dashboard_sorocaba");
      if (meu !== pedido) return;
      grupos = lista || [];
      if (paginaAtual === "inicio") desenhar();
    } catch (e) {
      if (meu === pedido && paginaAtual === "inicio" && $("caixaSoro")) $("caixaSoro").innerHTML = `<div class="aviso" style="margin:12px">Falha ao carregar: ${esc(mensagemErro(e))}</div>`;
    } finally { const b2 = $("botaoAtualizar"); if (b2) b2.disabled = false; }
  }

  const filtrados = () => {
    const termo = ($("buscaSoro") ? $("buscaSoro").value : "").trim().toUpperCase();
    return (grupos || []).filter((g) => (g.placa + " " + g.data + " " + g.ids).toUpperCase().includes(termo));
  };
  const corStatus = (s) => (s === "CONCLUIDO" ? "cor-ok" : s === "EM ANDAMENTO" ? "cor-alerta" : "cor-erro");
  const iconeStatus = (s) => (s === "CONCLUIDO" ? "✅" : s === "EM ANDAMENTO" ? "⏳" : "⚠");

  function desenhar() {
    if (!$("caixaSoro")) return;
    $("avisoSoro").innerHTML = avisoSync ? `<div class="aviso" style="margin-bottom:10px">${esc(avisoSync)}</div>` : "";
    const lista = filtrados();
    if (!lista.length) { $("caixaSoro").innerHTML = `<div class="carregando">Nenhum recebimento encontrado.</div>`; return; }
    $("caixaSoro").innerHTML = `<table class="tabela"><thead><tr><th>Placa</th><th>Data</th><th>Carga</th>
      <th style="text-align:center">Esperado</th><th style="text-align:center">Bipado</th><th style="text-align:center">Faltam</th><th>Status</th></tr></thead><tbody>
      ${lista.map((g, i) => `<tr>
        <td><button class="xd-mais" type="button" data-soro="${i}" id="soroBtn${i}">+ ${esc(g.placa)}</button></td>
        <td>${esc(g.data)}</td>
        <td style="font-size:12px;color:var(--texto-2);white-space:normal">${esc(g.ids || "-")}</td>
        <td class="num" style="text-align:center">${fmtNum(g.esperado)}</td>
        <td class="num cor-azul" style="text-align:center">${fmtNum(g.bipado)}</td>
        <td class="num ${g.faltam > 0 ? "cor-erro" : "cor-ok"}" style="text-align:center">${fmtNum(g.faltam)}</td>
        <td class="${corStatus(g.status)}">${iconeStatus(g.status)} ${esc(g.status)}</td></tr>
        <tr id="soroPend${i}" class="oculto"><td colspan="7" class="xd-pend"><div id="soroBox${i}">Carregando...</div></td></tr>`).join("")}
      </tbody></table>`;
  }

  async function alternarPendentes(i) {
    const g = filtrados()[i];
    const linha = $("soroPend" + i), btn = $("soroBtn" + i);
    if (!g || !linha) return;
    if (!linha.classList.contains("oculto")) { linha.classList.add("oculto"); btn.textContent = "+ " + g.placa; return; }
    linha.classList.remove("oculto");
    btn.textContent = "− " + g.placa;
    const chave = g.placa + "|" + g.data;
    if (pendCache[chave]) return mostrarPendentes($("soroBox" + i), pendCache[chave]);
    $("soroBox" + i).textContent = "Carregando pendentes...";
    try {
      const pend = await rpc("pendentes_sorocaba", { p_placa: g.placa, p_data: g.data });
      pendCache[chave] = pend || [];
      if ($("soroBox" + i)) mostrarPendentes($("soroBox" + i), pendCache[chave]);
    } catch (e) { if ($("soroBox" + i)) $("soroBox" + i).textContent = mensagemErro(e); }
  }

  function mostrarPendentes(box, pend) {
    if (!pend.length) { box.innerHTML = `<b class="cor-ok">✅ Tudo bipado nesta placa/data.</b>`; return; }
    box.innerHTML = `<div style="font-size:13px;color:var(--texto-2);margin-bottom:8px"><b>${fmtNum(pend.length)}</b> volume(s) pendente(s):</div>` +
      pend.map((x) => `<span class="xd-chip">${esc(x.volume)}</span>`).join("");
  }

  return { abrir, recarregar: () => carregar(false) };
})();

// =====================================================================
// RELATÓRIO XLSX (por data de ENTRADA), mesmas colunas da Base_XD.
// Abre em janela (botão do painel) ou como página (menu).
// =====================================================================
const CABECALHO_RELATORIO = ["DATA_ENTRADA", "CONFERENTE_ENTRADA", "CLIENTE", "CODIGO_BARRAS", "STATUS", "DATA_SAIDA", "CONFERENTE_SAIDA",
  "REGISTRO_CARREGAMENTO", "ID_ENTRADA", "ID_SAIDA", "NR_CTRC", "NR_PLANO_CARGA", "PLACA_ENTRADA", "PLACA_SAIDA", "ID_CARGA",
  "", "", "", "Obs Carregamento", "Justificativa_Contingencia"];

function montarFormRelatorio(el, aoTerminar) {
  el.innerHTML = `
    <p class="ajuda" style="margin:0 0 14px;font-size:14px;color:var(--texto-2)">Selecione o período. O filtro considera a <b>data de bipagem de entrada</b>.</p>
    <div class="form-grade">
      <div class="campo"><label for="relIni">De</label><input class="entrada" type="date" id="relIni" value="${hojeISO()}"></div>
      <div class="campo"><label for="relFim">Até</label><input class="entrada" type="date" id="relFim" value="${hojeISO()}"></div>
    </div>
    <button class="botao teal largo" id="botaoExtrair" type="button">⬇ EXTRAIR XLSX</button>`;
  $("botaoExtrair").addEventListener("click", () => extrairRelatorio(aoTerminar));
}

async function extrairRelatorio(aoTerminar) {
  const ini = $("relIni").value, fim = $("relFim").value;
  if (!ini || !fim) { alert("Preencha as duas datas."); return; }
  if (ini > fim) { alert("A data inicial não pode ser maior que a final."); return; }
  const btn = $("botaoExtrair");
  btn.disabled = true; btn.textContent = "Gerando... aguarde";
  try {
    await carregarXLSX();
    const linhas = [CABECALHO_RELATORIO];
    const LOTE = 10000;
    for (let ofs = 0; ; ofs += LOTE) {
      mostrarProgresso(`Lendo registros... ${fmtNum(linhas.length - 1)}`, 10 + Math.min(80, ofs / 2000));
      const parte = await rpc("relatorio", { p_ini: ini, p_fim: fim, p_offset: ofs, p_limite: LOTE });
      linhas.push(...(parte || []));
      if (!parte || parte.length < LOTE) break;
    }
    esconderProgresso();
    const br = (d) => d.split("-").reverse().join("-");
    const ws = XLSX.utils.aoa_to_sheet(linhas);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Relatorio");
    XLSX.writeFile(wb, `Relatorio_XD_${br(ini)}_a_${br(fim)}.xlsx`);
    if (aoTerminar) aoTerminar();
    alert(`✅ Relatório gerado: ${fmtNum(linhas.length - 1)} registro(s).`);
  } catch (e) {
    esconderProgresso();
    alert("Erro ao gerar relatório: " + mensagemErro(e));
  } finally {
    const b = $("botaoExtrair"); if (b) { b.disabled = false; b.textContent = "⬇ EXTRAIR XLSX"; }
  }
}

function abrirModalRelatorio() {
  const modal = abrirModal("📄 Extrair Relatório (XLSX)", `<div id="formRel"></div>`, 480);
  montarFormRelatorio(modal.querySelector("#formRel"), fecharModal);
}

PAGINAS.relatorio = {
  abrir(el) {
    el.innerHTML = `<div class="topo"><div><h1>📄 Relatório (XLSX)</h1><p>Mesmas colunas da Base_XD da planilha.</p></div></div>
      <div class="cartao" style="max-width:560px" id="formRel"></div>`;
    montarFormRelatorio($("formRel"));
  }
};
