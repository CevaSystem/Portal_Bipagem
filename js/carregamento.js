// =====================================================================
// CONTROLE DE CARREGAMENTO – mesmo fluxo do Carregamento.html
//  * Cargas do dia (o painel que ficava no Dashboard do app atual),
//    com Junção de ondas e Reabrir carga
//  * Folha A4 com códigos de barras (JsBarcode); ao imprimir, grava os
//    dados do veículo (registro_cargas) e abre a impressão
// =====================================================================
PAGINAS.carregamento = (() => {
  const LINHAS = 24;          // 24 linhas x 3 colunas = 72 mapas por folha
  const POR_FOLHA = LINHAS * 3;
  let dia = hojeISO();
  let cargasDia = [];
  let ondas = null;
  let rel = null;             // relatório aberto
  let pedido = 0;

  // Campos com código de barras ao lado: [campo, rótulo]
  const ESQ = [["rota", "Rota:"], ["transp", "Transportadora:"], ["placa", "Placa:"], ["cavalo", "Cavalo/Carreta:"]];
  const DIR = [["motorista", "Motorista:"], ["fone", "ID/Fone:"], ["mope", "MOPP:"], ["conferente", "Conferente:"]];

  function abrir(el) {
    el.innerHTML = `
      <div class="topo">
        <div><h1>🚛 Controle de Carregamento</h1><p>Cargas do dia, junção de ondas e a folha de carregamento para imprimir.</p></div>
        <div class="fichas">
          <button class="botao pequeno" id="carJuntar" type="button" style="background:var(--ok)">🔗 Junção de ondas</button>
          <button class="botao pequeno perigo" id="carReabrir" type="button">🔄 Reabrir carga</button>
        </div>
      </div>
      <div class="cartao">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px">
          <h2 style="margin:0">Cargas do dia <small id="carQtd"></small></h2>
          <div class="fichas"><input type="date" class="entrada" id="carDia"><button class="botao claro pequeno" id="carAtualizar" type="button">🔄 Atualizar</button></div>
        </div>
        <div id="carCargas"><div class="carregando">Carregando...</div></div>
      </div>
      <div class="espaco"></div>
      <div class="cartao" style="border-left:6px solid var(--dourado)">
        <div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">
          <div class="campo" style="flex:1;min-width:220px;margin:0"><label for="carId">🔍 Buscar onda (ID do carregamento) – pode juntar: GM-1, GM-2</label>
            <input class="entrada grande" id="carId" value="GM-" autocomplete="off" spellcheck="false"></div>
          <button class="botao dourado" id="carBuscar" type="button" style="height:58px">BUSCAR</button>
          <button class="botao perigo" id="carLimpar" type="button" style="height:58px">🧹 LIMPAR</button>
          <button class="botao" id="carImprimir" type="button" style="height:58px">🖨️ IMPRIMIR PDF</button>
        </div>
      </div>
      <div class="espaco"></div>
      <div class="rel-rolagem"><div id="carFolhas"></div></div>`;

    injetarEstiloFolha();
    $("carDia").value = dia;
    $("carDia").addEventListener("change", (e) => { dia = e.target.value || hojeISO(); carregarDia(); });
    $("carAtualizar").addEventListener("click", carregarDia);
    $("carJuntar").addEventListener("click", abrirJuncao);
    $("carReabrir").addEventListener("click", abrirReabrir);
    $("carBuscar").addEventListener("click", () => buscar($("carId").value));
    $("carId").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); buscar($("carId").value); } });
    $("carLimpar").addEventListener("click", () => { rel = null; $("carId").value = "GM-"; desenharFolhas(); });
    $("carImprimir").addEventListener("click", imprimirEGravar);
    $("carCargas").addEventListener("click", (ev) => { const c = ev.target.closest("[data-carga]"); if (c) clicarCarga(cargasDia[Number(c.dataset.carga)]); });
    $("carFolhas").addEventListener("input", aoDigitar);
    $("carFolhas").addEventListener("click", (ev) => { const b = ev.target.closest("[data-remover]"); if (b) removerMapa(Number(b.dataset.remover)); });
    if (rel) $("carId").value = rel.lote;
    desenharFolhas();
    carregarDia();
  }

  async function carregarOndas() {
    if (!ondas) { try { ondas = (await rpc("bip_configuracoes")).ondas; } catch (e) { ondas = []; } }
  }
  function corDaOnda(nome) {
    const n = String(nome || "").toUpperCase();
    const o = (ondas || []).find((x) => x.nome === n) || (ondas || []).find((x) => x.nome === n.split(" ")[0]);
    return o ? o.cor : "#002c5f";
  }

  // ------------------------------------------------------------------ CARGAS DO DIA
  async function carregarDia() {
    const meu = ++pedido;
    if ($("carCargas")) $("carCargas").innerHTML = `<div class="carregando">Carregando...</div>`;
    let lista;
    try { [lista] = await Promise.all([rpc("cargas_do_dia", { p_data: dia }), carregarOndas()]); }
    catch (e) { if (meu === pedido && $("carCargas")) $("carCargas").innerHTML = `<div class="aviso">${esc(mensagemErro(e))}</div>`; return; }
    if (meu !== pedido || paginaAtual !== "carregamento") return;
    cargasDia = lista;
    $("carQtd").textContent = lista.length ? `(${lista.length})` : "";
    if (!lista.length) { $("carCargas").innerHTML = `<div class="carregando">Nenhuma atividade registrada para esta data.</div>`; return; }

    // Agrupa por galpão (Galpão 1, 2, 3 primeiro)
    const grupos = {};
    lista.forEach((c, i) => { (grupos[c.galpao] = grupos[c.galpao] || []).push(i); });
    const peso = (g) => { const m = /(\d+)/.exec(g); return m ? Number(m[1]) : 99; };
    $("carCargas").innerHTML = Object.keys(grupos).sort((a, b) => peso(a) - peso(b) || a.localeCompare(b)).map((g) => `
      <div class="car-galpao">📍 ${esc(g.replace(/_/g, " "))}</div>
      <div class="car-grade">${grupos[g].map((i) => cartaoCarga(lista[i], i)).join("")}</div>`).join("");
  }

  function cartaoCarga(c, i) {
    const cor = corDaOnda(c.ondas[0]);
    const andamento = c.status === "EM ANDAMENTO";
    let conf = "";
    if (c.conferencia) {
      const ok = /TUDO OK/.test(c.conferencia.status || "");
      conf = `<div class="car-conf ${ok ? "ok" : "erro"}"><b>Auditoria CT-e</b> · ${esc(fmtCurto(c.conferencia.data, true))} · Plano ${esc(c.conferencia.plano || "")}
        <div>${ok ? "✅ SUCESSO (sem divergências)" : "⚠️ " + esc(c.conferencia.status)}</div></div>`;
    }
    return `<div class="car-cartao" data-carga="${i}" style="border-top-color:${esc(cor)}" title="${andamento ? "Em andamento" : "Abrir a folha de carregamento"}">
      <div class="car-topo"><span class="selo ${andamento ? "alerta" : "ok"}">${esc(c.status)}</span>${c.impresso ? `<span class="selo">🖨️ impressa</span>` : ""}</div>
      <div class="car-ondas" style="color:${esc(cor)}">${esc(c.ondas.join(" / ") || "—")}</div>
      <div class="car-id">ID: <b>${esc(c.id)}</b> <span>📅 ${esc(fmtData(c.ultimo).slice(0, 5))}</span>${c.tipo === "G3" ? ` <span class="selo">G3</span>` : ""}</div>
      <div class="car-num"><b>${fmtNum(c.qtdMapas)}</b> mapas · <b class="grande">${fmtNum(c.volumes)}</b> vols</div>
      ${conf}</div>`;
  }

  function clicarCarga(c) {
    if (!c) return;
    if (c.status === "EM ANDAMENTO") { aviso("Carga em andamento", "Esta carga está em andamento! Entre na Bipagem e selecione-a na janela de recuperação."); return; }
    $("carId").value = c.id;
    buscar(c.id);
    setTimeout(() => $("carFolhas").scrollIntoView({ behavior: "smooth", block: "start" }), 300);
  }

  // ------------------------------------------------------------------ JUNÇÃO / REABRIR
  function abrirJuncao() {
    const prontas = cargasDia.filter((c) => c.status === "FINALIZADO");
    const m = abrirModal("🔗 Junção de ondas", `
      <p style="margin-top:0;color:var(--texto-2)">Marque as cargas ou digite os IDs separados por vírgula. Tudo fica no <b>primeiro</b> ID (mestre) e a carga fica FINALIZADA.</p>
      <div class="tabela-caixa" style="max-height:300px;margin-bottom:12px">
        ${prontas.length ? prontas.map((c) => `<label class="car-check"><input type="checkbox" value="${esc(c.id)}">
          <b>${esc(c.id)}</b> <span class="selo" style="background:${esc(corDaOnda(c.ondas[0]))};color:#fff">${esc(c.ondas.join(" / "))}</span>
          <small>${fmtNum(c.volumes)} vols</small></label>`).join("")
        : `<div class="carregando">Nenhuma carga finalizada nesta data.</div>`}
      </div>
      <div class="campo"><label>IDs digitados (opcional)</label><input class="entrada" id="juntarIds" placeholder="Ex: 11380, GM-11383" autocomplete="off"></div>
      <div class="modal-botoes"><button class="botao claro" type="button" id="juntarCancelar">Cancelar</button>
        <button class="botao" type="button" id="juntarOk" style="background:var(--ok)">MESCLAR ONDAS</button></div>`, 520);
    const marcados = [];
    m.querySelectorAll("input[type=checkbox]").forEach((ch) => ch.addEventListener("change", () => {
      const i = marcados.indexOf(ch.value);
      if (ch.checked && i < 0) marcados.push(ch.value); else if (!ch.checked && i >= 0) marcados.splice(i, 1);
    }));
    m.querySelector("#juntarCancelar").addEventListener("click", fecharModal);
    m.querySelector("#juntarOk").addEventListener("click", async () => {
      const digitados = m.querySelector("#juntarIds").value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean)
        .map((s) => (s.startsWith("GM-") ? s : "GM-" + s));
      const ids = [...new Set([...marcados, ...digitados])];
      if (ids.length < 2) { toast("É necessário pelo menos DUAS cargas para fazer uma junção!", true); return; }
      if (!confirm(`Tem certeza que deseja UNIFICAR as seguintes ${ids.length} cargas?\n\n${ids.join(" + ")}\n\nTudo será agrupado no ID mestre: ${ids[0]}`)) return;
      const b = m.querySelector("#juntarOk"); b.disabled = true; b.textContent = "MESCLANDO...";
      try {
        const r = await rpc("carga_juntar", { p_ids: ids });
        if (!r.sucesso) { toast("❌ " + r.msg, true); b.disabled = false; b.textContent = "MESCLAR ONDAS"; return; }
        fecharModal();
        toast("✅ Ondas mescladas com sucesso sob o ID: " + r.idMestre);
        carregarDia();
      } catch (e) { toast(mensagemErro(e), true); b.disabled = false; b.textContent = "MESCLAR ONDAS"; }
    });
  }

  function abrirReabrir() {
    const m = abrirModal("🔄 Reabrir carga fechada", `
      <p style="margin-top:0;color:var(--texto-2)">A carga volta para <b>EM ANDAMENTO</b> e pode ser continuada na tela de bipagem.</p>
      <div class="campo"><label>ID da carga</label><input class="entrada grande" id="reabrirId" value="GM-" autocomplete="off"></div>
      <div class="modal-botoes"><button class="botao claro" type="button" id="reabrirCancelar">Cancelar</button>
        <button class="botao" type="button" id="reabrirOk" style="background:var(--erro)">REABRIR</button></div>`, 420);
    const inp = m.querySelector("#reabrirId");
    setTimeout(() => { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }, 50);
    m.querySelector("#reabrirCancelar").addEventListener("click", fecharModal);
    const ir = async () => {
      const id = inp.value.trim().toUpperCase();
      if (!id || id === "GM-") return;
      const b = m.querySelector("#reabrirOk"); b.disabled = true; b.textContent = "Processando...";
      try {
        const r = await rpc("carga_reabrir", { p_id: id });
        if (!r.sucesso) { toast("ID não encontrado (ou a carga não está finalizada).", true); b.disabled = false; b.textContent = "REABRIR"; return; }
        fecharModal();
        toast(`Carga ${id} reaberta! Acessando a tela de bipagem...`);
        location.hash = r.tipo === "ROTA_PRETA" ? "#/preta" : "#/saida";
      } catch (e) { toast(mensagemErro(e), true); b.disabled = false; b.textContent = "REABRIR"; }
    };
    m.querySelector("#reabrirOk").addEventListener("click", ir);
    inp.addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); ir(); } });
  }

  function aviso(titulo, texto) {
    const m = abrirModal(titulo, `<p style="white-space:pre-line;font-size:16px;font-weight:600">${esc(texto)}</p>
      <div class="modal-botoes"><button class="botao" type="button" id="carAvisoOk">ENTENDI</button></div>`, 460);
    m.querySelector("#carAvisoOk").addEventListener("click", fecharModal);
    setTimeout(() => m.querySelector("#carAvisoOk").focus(), 50);
  }

  // ------------------------------------------------------------------ RELATÓRIO
  async function buscar(valor) {
    const lote = String(valor || "").trim().toUpperCase();
    if (!lote || lote === "GM-") return;
    const b = $("carBuscar"); b.disabled = true; b.textContent = "⏳";
    try {
      const d = await rpc("carga_relatorio", { p_ids: lote });
      if (!d) { aviso("Onda vazia", "Nenhum volume encontrado."); return; }
      if (d.bloqueado) { aviso("Acesso negado", d.msg); return; }
      const agora = new Date();
      const lac = (d.lacres || "").split(" - ");
      const zeros = d.mapas.filter((m) => m.trans === 0).map((m) => `[⚠️ AVISO] MAPA ${m.cru} ZERO CAIXAS!`).join("\n");
      rel = {
        lote, emissao: agora.toLocaleDateString("pt-BR") + " " + agora.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        rota: d.rota, transp: d.transp || "CEVA", motorista: d.motorista, fone: d.fone, placa: d.placa, mope: d.mope,
        cavalo: d.cavalo, conferente: d.conferente, aplog: d.aplog, inicio: d.inicio, fim: d.fim,
        l1: lac[0] || "", l2: lac[1] || "", l3: lac[2] || "", l4: lac[3] || "",
        obs: [d.obs, zeros].filter(Boolean).join("\n"), mapas: d.mapas, jaImpresso: d.jaImpresso
      };
      desenharFolhas();
    } catch (e) { toast(mensagemErro(e), true); }
    finally { if ($("carBuscar")) { $("carBuscar").disabled = false; $("carBuscar").textContent = "BUSCAR"; } }
  }

  function folhaVazia() {
    return { lote: "", emissao: "", rota: "", transp: "CEVA", motorista: "", fone: "", placa: "", mope: "", cavalo: "", conferente: "",
      aplog: "", inicio: "", fim: "", l1: "", l2: "", l3: "", l4: "", obs: "", mapas: [] };
  }

  const inp = (campo, r, extra = "") => `<input class="input-papel" data-campo="${campo}" value="${esc(r[campo] || "")}" ${extra} autocomplete="off" spellcheck="false">`;
  const svg = (campo) => `<div class="svg-container"><svg class="svg-bar" data-barra="${campo}"></svg></div>`;

  function totais(r) {
    let gm = 0, tr = 0;
    r.mapas.forEach((m) => { gm += m.gm || 0; tr += m.trans || 0; });
    return { mapas: r.mapas.length, gm, tr, dif: gm - tr };
  }

  function cabecalhoGrade() {
    const c = `<th style="width:16%">OD/Qtd</th><th style="width:10%">Mapa</th><th style="width:4%">GM</th><th style="width:5%">Trans.</th><th style="width:4%">Dif.</th>`;
    return `<thead><tr>${c}${c}${c}</tr></thead>`;
  }

  function gradeMapas(r, pagina) {
    const fatia = r.mapas.slice(pagina * POR_FOLHA, (pagina + 1) * POR_FOLHA);
    let html = "";
    for (let l = 0; l < LINHAS; l++) {
      html += "<tr>";
      for (let col = 0; col < 3; col++) {
        const idx = l + col * LINHAS;
        const m = fatia[idx];
        if (!m) { html += `<td class="td-mapa"></td><td></td><td></td><td class="col-trans"></td><td></td>`; continue; }
        const dif = m.gm - m.trans;
        html += `<td class="td-mapa">${esc(m.cru)} <span class="btn-remover-mapa no-print" data-remover="${pagina * POR_FOLHA + idx}" title="Excluir mapa">❌</span></td>
          <td>${esc(m.mapa)}</td><td>${m.gm}</td><td class="col-trans">${m.trans}</td><td style="${dif !== 0 ? "color:red;font-weight:bold" : ""}">${dif}</td>`;
      }
      html += "</tr>";
    }
    const temZero = fatia.some((m) => m.trans === 0);
    return `<table class="tb-grid">${cabecalhoGrade()}<tbody>${html}</tbody></table>
      ${temZero ? `<div class="aviso-zerados">⚠️ Existem mapas com 0 caixas na base!</div>` : ""}`;
  }

  function desenharFolhas() {
    if (!$("carFolhas")) return;
    const r = rel || folhaVazia();
    const t = totais(r);
    const linhaEsqDir = (i) => {
      const [ce, le] = ESQ[i], [cd, ld] = DIR[i];
      return `<tr><td class="lbl">${le}</td><td>${inp(ce, r, ce === "transp" ? "readonly" : "")}</td><td>${svg(ce)}</td>
        <td class="lbl">${ld}</td><td>${inp(cd, r)}</td><td>${svg(cd)}</td></tr>`;
    };
    const paginas = Math.max(1, Math.ceil(r.mapas.length / POR_FOLHA));
    let html = `<div class="folha-a4">
      <table class="tb-carr">
        <colgroup><col style="width:14%"><col style="width:20%"><col style="width:16%"><col style="width:14%"><col style="width:20%"><col style="width:16%"></colgroup>
        <tr><td colspan="4" class="cabecalho-cinza" style="text-align:center;font-size:20px;font-weight:bold;padding:4px">CONTROLE DE CARREGAMENTO</td>
          <td style="text-align:center;font-size:9px;font-weight:bold;background:#f8f9fa">Emissão:<br><input class="input-papel" style="font-size:11px" value="${esc(r.emissao)}" readonly></td>
          <td style="text-align:center;font-size:9px;font-weight:bold">Lote:<br><input class="input-papel" style="font-size:13px;color:#e74c3c" value="${esc(r.lote)}" readonly></td></tr>
        ${linhaEsqDir(0)}${linhaEsqDir(1)}${linhaEsqDir(2)}${linhaEsqDir(3)}
        <tr><td class="lbl">Lacre_1</td><td>${inp("l1", r)}</td><td rowspan="4" class="txt-lacres" data-lacres>${esc(lacres(r))}</td>
          <td class="lbl">AP.Logistics</td><td>${inp("aplog", r)}</td><td>${svg("aplog")}</td></tr>
        <tr><td class="lbl">Lacre_2</td><td>${inp("l2", r)}</td><td class="lbl">Horário Início</td><td>${inp("inicio", r)}</td><td>${svg("inicio")}</td></tr>
        <tr><td class="lbl">Lacre_3</td><td>${inp("l3", r)}</td><td class="lbl">Horário Final</td><td>${inp("fim", r)}</td><td>${svg("fim")}</td></tr>
        <tr><td class="lbl">Lacre_4</td><td>${inp("l4", r)}</td><td class="lbl">Total Mapas</td><td colspan="2"><input class="input-papel" value="${t.mapas || (rel ? 0 : "")}" readonly></td></tr>
        <tr><td class="lbl">Lacres Totais:</td><td colspan="2"><div style="width:100%;height:45px;display:flex;justify-content:center;align-items:center;overflow:hidden">
            <svg data-barra="lacres" style="height:100%;width:auto;shape-rendering:crispEdges"></svg></div></td>
          <td class="lbl" style="font-size:8px">Total Container Mapa Despacho</td><td colspan="2"><input class="input-papel" value="${rel ? t.gm : ""}" readonly></td></tr>
        <tr><td class="lbl" rowspan="2">Obs:</td><td colspan="2" rowspan="2"><textarea class="obs-papel" data-campo="obs">${esc(r.obs)}</textarea></td>
          <td class="lbl" style="font-size:8px">Total Container Carregado</td><td colspan="2"><input class="input-papel" value="${rel ? t.tr : ""}" readonly></td></tr>
        <tr><td class="lbl" style="background:#ccc;font-size:9px">Divergência</td>
          <td colspan="2" class="col-div-verde"><input class="input-papel" style="font-size:12px;color:${t.dif !== 0 ? "red" : "black"}" value="${rel ? t.dif : ""}" readonly></td></tr>
      </table>
      ${gradeMapas(r, 0)}</div>`;
    for (let p = 1; p < paginas; p++) html += `<div class="folha-a4">${gradeMapas(r, p)}</div>`;
    $("carFolhas").innerHTML = html;
    if (rel && rel.jaImpresso) $("carFolhas").insertAdjacentHTML("afterbegin", `<div class="aviso info no-print" style="max-width:210mm;margin:0 auto 12px">Esta carga já foi impressa antes: os dados do veículo foram recuperados.</div>`);
    desenharBarras();
  }

  const lacres = (r) => [r.l1, r.l2, r.l3, r.l4].map((x) => String(x || "").trim()).filter(Boolean).join(" - ");

  // Hora vira fração do dia no código de barras (igual ao app atual: "21:50" -> 0.909722)
  function valorBarra(campo, v) {
    v = String(v || "").trim().toUpperCase();
    if ((campo === "inicio" || campo === "fim") && /^\d{1,2}:\d{2}$/.test(v)) {
      const [h, m] = v.split(":").map(Number);
      v = parseFloat((h / 24 + m / 1440).toFixed(6)).toString();
    }
    return v;
  }

  async function desenharBarras(soCampo) {
    try { await carregarJsBarcode(); } catch (e) { return; }
    if (!$("carFolhas")) return;
    const r = rel || folhaVazia();
    $("carFolhas").querySelectorAll("[data-barra]").forEach((el) => {
      const campo = el.dataset.barra;
      if (soCampo && campo !== soCampo) return;
      el.innerHTML = "";
      if (campo === "lacres") {
        const t = lacres(r);
        if (t) try { JsBarcode(el, t, { format: "CODE128", width: 2, height: 50, displayValue: false, margin: 10, background: "#ffffff" }); } catch (e) { el.innerHTML = ""; }
        return;
      }
      const v = valorBarra(campo, r[campo]);
      if (v) try { JsBarcode(el, v, { format: "CODE128", width: 1.2, height: 20, displayValue: false, margin: 0, background: "transparent" }); } catch (e) { el.innerHTML = ""; }
    });
  }

  function aoDigitar(ev) {
    const campo = ev.target.dataset && ev.target.dataset.campo;
    if (!campo) return;
    if (!rel) rel = folhaVazia();
    rel[campo] = ev.target.value;
    if (/^l\d$/.test(campo)) { const t = $("carFolhas").querySelector("[data-lacres]"); if (t) t.textContent = lacres(rel); desenharBarras("lacres"); }
    else if (campo !== "obs") desenharBarras(campo);
  }

  function removerMapa(i) {
    if (!rel || !rel.mapas[i]) return;
    const cru = rel.mapas[i].cru;
    if (!confirm("Excluir o mapa " + cru + " da folha?")) return;
    rel.mapas.splice(i, 1);
    rel.obs = rel.obs.split("\n").filter((l) => l !== `[⚠️ AVISO] MAPA ${cru} ZERO CAIXAS!`).join("\n").trim();
    desenharFolhas();
  }

  async function imprimirEGravar() {
    const id = $("carId").value.trim().toUpperCase();
    if (!rel || !id || id === "GM-") { imprimir(); return; }   // folha em branco: só imprime
    const t = totais(rel);
    const b = $("carImprimir"); b.disabled = true; b.textContent = "⏳ SALVANDO...";
    try {
      await rpc("registro_salvar", { p: {
        idCarga: rel.lote || id, rota: rel.rota, motorista: rel.motorista, transp: rel.transp, fone: rel.fone, placa: rel.placa,
        mope: rel.mope, cavalo: rel.cavalo, conferente: rel.conferente, lacres: lacres(rel), aplog: rel.aplog,
        inicio: rel.inicio, fim: rel.fim, totMapas: String(t.mapas), totVols: String(t.tr),
        obs: rel.obs.split("\n").filter((l) => !l.startsWith("[⚠️ AVISO]")).join("\n").trim()   // tira os avisos do sistema
      } });
      rel.jaImpresso = true;
      imprimir();
      carregarDia();
    } catch (e) { toast("Não foi possível gravar: " + mensagemErro(e), true); }
    finally { if ($("carImprimir")) { b.disabled = false; b.textContent = "🖨️ IMPRIMIR PDF"; } }
  }

  // Imprime só as folhas: copia para um quadro escondido, trocando os campos por texto
  function imprimir() {
    const copia = $("carFolhas").cloneNode(true);
    copia.querySelectorAll(".no-print").forEach((e) => e.remove());
    copia.querySelectorAll("input").forEach((e) => { const s = document.createElement("div"); s.className = "input-papel"; s.setAttribute("style", e.getAttribute("style") || ""); s.textContent = e.value; e.replaceWith(s); });
    copia.querySelectorAll("textarea").forEach((e) => { const s = document.createElement("div"); s.className = "obs-papel"; s.textContent = e.value; e.replaceWith(s); });
    const quadro = document.createElement("iframe");
    quadro.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
    document.body.appendChild(quadro);
    const doc = quadro.contentDocument;
    doc.open();
    doc.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Controle de Carregamento ${esc(rel ? rel.lote : "")}</title>
      <style>${CSS_FOLHA}
        html,body{margin:0;padding:0;background:#fff}
        .folha-a4{box-shadow:none;margin:0;height:295mm;padding:5mm;page-break-after:always;break-after:page}
        .folha-a4:last-child{page-break-after:auto;break-after:auto}
        .input-papel{min-height:14px}
        @page{size:A4 portrait;margin:0}</style></head><body>${copia.innerHTML}</body></html>`);
    doc.close();
    setTimeout(() => {
      quadro.contentWindow.focus();
      quadro.contentWindow.print();
      setTimeout(() => quadro.remove(), 1000);
    }, 300);
  }

  // ------------------------------------------------------------------ ESTILO DA FOLHA (igual ao Carregamento.html)
  const CSS_FOLHA = `
    .folha-a4{background:#fff;width:210mm;height:296mm;margin:0 auto 20px;padding:6mm;box-sizing:border-box;box-shadow:0 0 15px rgba(0,0,0,.2);font-family:Arial,sans-serif;color:#000;position:relative;overflow:hidden}
    .tb-carr{width:100%;border-collapse:collapse;margin-bottom:4px;table-layout:fixed}
    .tb-carr th,.tb-carr td{border:1px solid #000;padding:2px 4px;font-size:10px;vertical-align:middle}
    .tb-carr .lbl{background:#f0f0f0;font-weight:bold}
    .input-papel{display:block;width:100%;box-sizing:border-box;border:none;background:transparent;font-family:'Courier New',Courier,monospace;font-size:12px;font-weight:bold;outline:none;text-align:center;text-transform:uppercase;color:#000;padding:0}
    .obs-papel{display:block;width:100%;height:100%;min-height:40px;border:none;outline:none;resize:none;font-family:Arial;font-size:9px;color:red;font-weight:bold;white-space:pre-wrap;background:transparent;padding:0}
    .txt-lacres{text-align:center;font-size:10px;font-weight:bold;background:#f9f9f9;padding:2px}
    .svg-container{width:100%;height:20px;display:flex;justify-content:center;align-items:center;overflow:hidden}
    .svg-bar{height:100%;width:auto;max-width:100%;shape-rendering:crispEdges}
    .tb-grid{width:100%;border-collapse:collapse;text-align:center;table-layout:fixed}
    .tb-grid th,.tb-grid td{border:1px solid #000;padding:1px;font-size:9px;position:relative;height:19px}
    .tb-grid th{background-color:#004b87!important;color:#fff!important;font-weight:bold;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .col-trans{background-color:#fce4d6!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .col-div-verde{background-color:#92d050!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .cabecalho-cinza{background-color:#e0e0e0!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .td-mapa{font-family:monospace;font-weight:bold;font-size:10px}
    .btn-remover-mapa{position:absolute;right:1px;top:1px;cursor:pointer;font-size:8px;color:red;background:#fff;border-radius:50%;padding:0 1px}
    .aviso-zerados{color:red;font-weight:bold;font-size:10px;text-align:center;margin-top:2px;border:1px dashed red;background:#fff5f5}`;

  function injetarEstiloFolha() {
    if (document.getElementById("estiloFolhaA4")) return;
    const s = document.createElement("style");
    s.id = "estiloFolhaA4";
    s.textContent = CSS_FOLHA;
    document.head.appendChild(s);
  }

  // JsBarcode só é baixado quando a tela é usada
  let promessaBarcode = null;
  function carregarJsBarcode() {
    if (window.JsBarcode) return Promise.resolve();
    if (!promessaBarcode) {
      promessaBarcode = new Promise((ok, falha) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/jsbarcode@3.11.5/dist/JsBarcode.all.min.js";
        s.onload = ok; s.onerror = () => { promessaBarcode = null; falha(new Error("Não foi possível carregar o código de barras.")); };
        document.head.appendChild(s);
      });
    }
    return promessaBarcode;
  }

  function sair() { pedido++; }

  return { abrir, sair };
})();
