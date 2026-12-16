// =====================================================================
// SAÍDA POR CARREGAMENTO – mesmo fluxo do app atual (2 fases):
//  setup (cliente, conferente, registro, placa) -> FASE 1 CT-e -> FASE 2 volumes
//  -> FINALIZAR (validar com o EDI) -> contingência com senha -> SALVAR (EXPEDIDO).
// Tudo fica gravado no banco (tabelas saidas / saida_ctes / saida_volumes): dá
// para recuperar o carregamento em outro aparelho. Bipes vão em lotes de até 10,
// um lote por vez, com reenvio automático (igual ao app atual).
// =====================================================================
PAGINAS.saida = (() => {
  let sessao = null;             // { id, conf, reg, placa, cliente, modelo }
  let fase = "CTES";
  let ctes = new Map();          // cteNorm -> { cte, estado, fora, dup, tr }
  let vols = new Map();          // volNorm -> { volume, cte, entrada, nf, idx, tot, estado, tr }
  let itens = [];                // linhas com botão EXCLUIR { tipo: "cte"|"vol", chave, aviso, tr }
  let filaCtes = [], loteCtes = false, ctesErro = new Set();
  let filaVols = [], loteVols = false;
  let filaExc = [], loteExc = false;
  let avisadosDup = new Set(), avisouEdi = false;
  let abertas = [];
  // validação / contingência
  let rel = null, contList = [], contSet = new Set(), faltPorCte = {}, neList = [], sobrasList = [], jaExpList = [];

  function abrir(el) {
    el.innerHTML = `
      <div class="topo">
        <div><h1>📤 Saída – Carregamento</h1><p>Fase 1: CT-e · Fase 2: volumes · Validação com o EDI.</p></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="botao azul-claro" id="saiSync" type="button">🔄 RESSINCRONIZAR</button>
          <button class="botao vermelho" id="saiEncerrar" type="button">🗑 ENCERRAR</button>
          <button class="botao cinza" id="saiVoltar" type="button">⬅ VOLTAR</button>
        </div>
      </div>
      <div class="cartao">
        <div class="xd-cab quatro">
          <div class="campo"><label for="saiCli">Cliente</label><select class="entrada" id="saiCli"><option value="">Carregando...</option></select></div>
          <div class="campo"><label for="saiConf">Conferente</label><input class="entrada" id="saiConf" placeholder="Seu nome..." autocomplete="off" spellcheck="false" style="text-transform:uppercase"></div>
          <div class="campo"><label for="saiReg">Registro carregamento</label><input class="entrada" id="saiReg" placeholder="Registro do veículo no Orion..." autocomplete="off" spellcheck="false" style="text-transform:uppercase"></div>
          <div class="campo"><label for="saiPlaca">Placa do veículo</label><input class="entrada" id="saiPlaca" placeholder="ABC1234 ou ABC1D23" maxlength="7" autocomplete="off" spellcheck="false"></div>
        </div>
        <button class="botao roxo largo" id="saiIniciar" type="button">INICIAR / RECUPERAR CARREGAMENTO</button>

        <div id="faseCtes" class="oculto">
          <div class="xd-area roxa">
            <label for="saiBipeCte">FASE 1 - BIPE OS CT-e (chave de 44 dígitos)</label>
            <input class="xd-bipe roxo" id="saiBipeCte" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
          </div>
          <button class="botao xd-finalizar" id="saiFimCtes" type="button">✅ FINALIZAR BIPAGEM DE CT-e E IR PARA VOLUMES</button>
          <div class="espaco"></div>
          <div class="tabela-caixa"><table class="tabela"><thead><tr><th>CT-e</th><th>Status</th><th>Ação</th></tr></thead><tbody id="saiCorpoCtes"></tbody></table></div>
        </div>

        <div id="faseVols" class="oculto">
          <div class="espaco"></div>
          <div class="xd-resumo" id="saiResumo"></div>
          <div class="xd-area roxa">
            <label for="saiBipeVol" id="saiRotuloVol">FASE 2 - BIPE OS VOLUMES (apenas números)</label>
            <input class="xd-bipe roxo" id="saiBipeVol" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
          </div>
          <button class="botao xd-finalizar" id="saiFimCarr" type="button">📋 FINALIZAR CARREGAMENTO (validar com EDI)</button>
          <div class="espaco"></div>
          <div class="tabela-caixa"><table class="tabela"><thead><tr><th>Hora</th><th>Volume</th><th>CT-e</th><th>Status</th><th>Ação</th></tr></thead><tbody id="saiCorpoVols"></tbody></table></div>
        </div>
      </div>`;
    prepararCampoPlaca($("saiPlaca"));
    ["saiConf", "saiReg"].forEach((id) => $(id).addEventListener("input", () => { $(id).value = $(id).value.toUpperCase(); }));
    $("saiIniciar").addEventListener("click", iniciar);
    $("saiBipeCte").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); biparCte(); } });
    $("saiBipeVol").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); biparVol(); } });
    $("saiFimCtes").addEventListener("click", finalizarCtes);
    $("saiFimCarr").addEventListener("click", validar);
    $("saiSync").addEventListener("click", ressincronizar);
    $("saiEncerrar").addEventListener("click", encerrar);
    $("saiVoltar").addEventListener("click", () => irPara("inicio"));
    $("saiResumo").addEventListener("click", (ev) => { if (ev.target.closest("#saiVoltarCtes")) voltarCtes(); });
    const cliqueExcluir = (ev) => { const b = ev.target.closest("[data-item]"); if (b) excluirItem(Number(b.dataset.item)); };
    $("saiCorpoCtes").addEventListener("click", cliqueExcluir);
    $("saiCorpoVols").addEventListener("click", cliqueExcluir);
    window.temPendenciasBipagem = () => filaCtes.length > 0 || loteCtes || filaVols.length > 0 || loteVols || filaExc.length > 0 || loteExc;
    window.focarCampoAtivo = focar;
    zerar();
    carregarClientes().then(() => { if ($("saiCli")) $("saiCli").innerHTML = opcoesClientes(); }).catch((e) => toast(mensagemErro(e), true));
    procurarAbertos();
  }

  function sair() { window.temPendenciasBipagem = null; window.focarCampoAtivo = null; }

  function focar() {
    const id = fase === "VOLUMES" ? "saiBipeVol" : "saiBipeCte";
    if (sessao && $(id)) setTimeout(() => $(id).focus(), 50);
  }

  function zerar() {
    sessao = null; fase = "CTES";
    ctes = new Map(); vols = new Map(); itens = [];
    filaCtes = []; loteCtes = false; ctesErro = new Set();
    filaVols = []; loteVols = false; filaExc = []; loteExc = false;
    avisadosDup = new Set(); avisouEdi = false;
    rel = null; contList = []; contSet = new Set();
  }

  // ---------- Carregamentos em aberto ----------
  async function procurarAbertos() {
    mostrarEspera("Buscando carregamentos em aberto...");
    try { abertas = await rpc("listar_saidas_abertas"); } catch (e) { abertas = []; toast(mensagemErro(e), true); }
    esconderEspera();
    if (paginaAtual !== "saida" || !abertas.length) return;   // nada em aberto -> setup em branco
    const modal = abrirModal("🔄 Carregamentos em Aberto", `
      <p style="font-size:14px;color:var(--texto-2);margin:0">Recupere um carregamento em andamento ou inicie um novo.</p>
      <div class="xd-lista">${abertas.map((c, i) => `<div class="xd-lista-item">
        <div style="font-size:14px;line-height:1.4"><b>Cli:</b> ${esc(c.cliente || "-")} | <b>Conf:</b> ${esc(c.conf)} | <b>Reg:</b> ${esc(c.registro)}
          <br><small class="cor-roxo" style="font-weight:400">Placa: ${esc(c.placa || "-")} &nbsp;|&nbsp; ${c.fase === "VOLUMES" ? "Bipando volumes" : "Bipando CT-e"}</small>
          <div style="color:var(--texto-2);font-size:12px;margin-top:4px"><b>${fmtNum(c.ctes)}</b> CT-e | <b>${fmtNum(c.volumes)}</b> volume(s) · desde ${esc(c.criada)}</div></div>
        <button class="botao roxo pequeno" type="button" data-rec="${i}">Recuperar</button></div>`).join("")}</div>
      <button class="botao verde largo" type="button" id="carNovo">➕ INICIAR NOVO CARREGAMENTO</button>
      <button class="botao claro largo" type="button" id="carVoltar" style="margin-top:8px">⬅ VOLTAR AO PAINEL</button>`, 600, { semFechar: true });
    modal.querySelectorAll("[data-rec]").forEach((b) => b.addEventListener("click", () => {
      const c = abertas[Number(b.dataset.rec)];
      fecharModal();
      // sessão antiga sem cliente gravado: assume GM (como o app atual)
      const cli = c.cliente || "GM";
      if (![...$("saiCli").options].some((o) => o.value === cli)) $("saiCli").insertAdjacentHTML("beforeend", `<option value="${esc(cli)}">${esc(cli)}</option>`);
      $("saiCli").value = cli; $("saiConf").value = c.conf; $("saiReg").value = c.registro; $("saiPlaca").value = c.placa;
      iniciar();
    }));
    modal.querySelector("#carNovo").addEventListener("click", fecharModal);
    modal.querySelector("#carVoltar").addEventListener("click", () => { fecharModal(); irPara("inicio"); });
  }

  // ---------- Iniciar / recuperar ----------
  async function iniciar() {
    const cliente = $("saiCli").value.trim();
    const conf = $("saiConf").value.trim().toUpperCase();
    const reg = $("saiReg").value.trim().toUpperCase();
    const placa = $("saiPlaca").value.trim().toUpperCase();
    if (!cliente) { alert("Selecione o Cliente."); return; }
    if (!conf || !reg) { alert("Preencha Conferente e Registro."); return; }
    if (!placaValida(placa)) { alert("❌ Placa inválida! Use ABC1234 ou ABC1D23."); return; }
    const btn = $("saiIniciar"); btn.disabled = true;
    mostrarEspera("Carregando...");
    let res;
    try { res = await rpc("iniciar_saida", { p_conferente: conf, p_registro: reg, p_placa: placa, p_cliente: cliente }); }
    catch (e) { esconderEspera(); btn.disabled = false; alert("Erro: " + mensagemErro(e)); return; }
    esconderEspera(); btn.disabled = false;
    if (!res || !res.sucesso) { alert((res && res.msg) || "Falha ao iniciar."); return; }

    zerar();
    sessao = { id: res.saidaId, conf, reg, placa: res.placa || placa, cliente: res.cliente || cliente, modelo: res.modeloBipagem || "VOLUME" };
    $("saiPlaca").value = sessao.placa;
    if (![...$("saiCli").options].some((o) => o.value === sessao.cliente)) $("saiCli").insertAdjacentHTML("beforeend", `<option value="${esc(sessao.cliente)}">${esc(sessao.cliente)}</option>`);
    $("saiCli").value = sessao.cliente;
    ["saiCli", "saiConf", "saiReg", "saiPlaca"].forEach((id) => ($(id).disabled = true));
    btn.classList.add("oculto");
    $("saiRotuloVol").textContent = sessao.modelo === "NF" ? "FASE 2 - BIPE OS VOLUMES (etiqueta)" : "FASE 2 - BIPE OS VOLUMES (apenas números)";

    $("saiCorpoCtes").innerHTML = ""; $("saiCorpoVols").innerHTML = "";
    (res.ctes || []).forEach((c) => {
      const cn = normCodigo(c);
      if (!cn || ctes.has(cn)) return;
      const o = { cte: cn, estado: "conferindo", fora: false, dup: "", tr: null };
      ctes.set(cn, o); linhaCte(o);
    });
    (res.volumes || []).forEach((v) => {
      const vn = normVol(v.volume);
      if (vols.has(vn)) return;
      const o = { volume: v.volume, cte: v.cte || "", entrada: v.entrada || "", nf: v.nf, idx: v.idx, tot: v.tot, estado: "final", tr: null };
      vols.set(vn, o); linhaVol(o, "", "fim");
    });
    if (ctes.size) reavaliarCtes();
    if (res.fase === "VOLUMES") mostrarFaseVolumes(); else mostrarFaseCtes();
    if (res.recuperado) alert(`♻ Carregamento recuperado!\nCT-e: ${(res.ctes || []).length} | Volumes: ${(res.volumes || []).length}`);
    // Mesmo registro com placa ou cliente diferente: só avisa (pode ter sido digitado errado da 1ª vez)
    if (res.placaDivergente) alert(`⚠ ATENÇÃO: este REGISTRO já tem um carregamento em andamento com a placa ${res.placaAnterior}.\nVocê digitou ${placa}.\nSe forem caminhões DIFERENTES, pare e confira o registro antes de continuar - os dois podem estar se misturando na mesma sessão.`);
    if (res.clienteDivergente) alert(`⚠ ATENÇÃO: este REGISTRO já tem um carregamento em andamento do cliente ${res.clienteAnterior}.\nVocê selecionou ${cliente}.\nConfira o registro antes de continuar - os dois podem estar se misturando na mesma sessão.`);
  }

  function mostrarFaseCtes() {
    fase = "CTES";
    $("faseCtes").classList.remove("oculto"); $("faseVols").classList.add("oculto");
    focar();
  }
  function mostrarFaseVolumes() {
    fase = "VOLUMES";
    $("faseCtes").classList.add("oculto"); $("faseVols").classList.remove("oculto");
    desenharResumo();
    vols.forEach((v) => { if (v.estado === "final") marcarVol(v); });   // CT-e novo bipado depois: os volumes se ajustam
    focar();
  }

  function desenharResumo() {
    const lista = [...ctes.keys()].sort();
    $("saiResumo").innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
        <b class="cor-roxo">📋 CT-e bipados: ${lista.length}</b>
        <button class="botao roxo pequeno" type="button" id="saiVoltarCtes">⬅ VOLTAR PARA CT-e</button></div>
      <div style="margin-top:8px">${lista.length ? lista.map((c) => `<span class="xd-chip roxo">${esc(c)}</span>`).join("") : '<span style="color:#888;font-size:12px">Nenhum CT-e.</span>'}</div>`;
  }

  async function voltarCtes() {
    mostrarEspera("Voltando para CT-e...");
    try { await rpc("voltar_ctes", { p_saida: sessao.id }); esconderEspera(); mostrarFaseCtes(); }
    catch (e) { esconderEspera(); alert("Falha ao voltar: " + mensagemErro(e)); }
  }

  // ---------- Linhas ----------
  function novoItem(tipo, chave, aviso, tr) {
    const i = itens.length;
    itens.push({ tipo, chave, aviso, tr });
    return `<button class="xd-excluir" type="button" data-item="${i}">EXCLUIR</button>`;
  }

  function textoCte(o) {
    if (o.estado === "salvando") return ["⏳ salvando...", "cor-cinza"];
    if (o.estado === "conferindo") return ["⏳ conferindo EDI...", "cor-cinza"];
    if (o.estado === "pendente") return ["⏳ PENDENTE (rede) - reenviando...", "cor-alerta"];
    if (o.estado === "erro") return ["❌ FALHA AO SALVAR - exclua e bipe de novo", "cor-erro"];
    if (o.dup) return [o.dup, "cor-erro"];
    if (o.fora) return ["⚠ FORA DO EDI (atualizar base)", "cor-erro"];
    return ["✅ no EDI", "cor-ok"];
  }
  function linhaCte(o) {
    const tr = document.createElement("tr");
    const bt = novoItem("cte", o.cte, false, tr);
    const [t, c] = textoCte(o);
    tr.innerHTML = `<td><b>${esc(o.cte)}</b></td><td class="${c}">${esc(t)}</td><td>${bt}</td>`;
    o.tr = tr;
    $("saiCorpoCtes").prepend(tr);
  }
  function marcarCte(o) { if (o.tr && o.tr.isConnected) { const [t, c] = textoCte(o); o.tr.cells[1].textContent = t; o.tr.cells[1].className = c; } }
  function linhaAviso(tipo, chave, corpo, html) {
    const tr = document.createElement("tr");
    tr.innerHTML = html.replace("{BOTAO}", novoItem(tipo, chave, true, tr));
    $(corpo).prepend(tr);
  }

  function textoVol(o) {
    if (o.estado === "salvando") return ["⏳ salvando...", "cor-cinza"];
    if (o.estado === "pendente") return ["⏳ PENDENTE (rede) - reenviando...", "cor-alerta"];
    if (o.estado === "erro") return ["❌ FALHA AO SALVAR - bipe de novo", "cor-erro"];
    if (!o.entrada) return ["❌ NAO DEU ENTRADA", "cor-erro"];
    if (o.entrada === "X") return ["⚠ JA EXPEDIDO", "cor-alerta"];
    if (!o.cte) return ["❌ NAO CONSTA NO EDI", "cor-erro"];
    if (!ctes.has(normCodigo(o.cte))) return [`❌ CTe ${o.cte} NAO ESTA NO CARREGAMENTO`, "cor-erro"];
    return [`✅ OK (CTe ${o.cte})`, "cor-ok"];
  }
  // Modelo NF: a 3ª coluna mostra NF + índice/total; senão o CT-e
  function celulaCteVol(o) {
    const nf = sessao && sessao.modelo === "NF" ? parseEtiquetaTnt(o.volume) : null;
    return nf ? `NF ${nf.nf} (${nf.volIdx}/${nf.volTotal})` : (o.cte || "-");
  }
  function linhaVol(o, hora, onde) {
    const tr = document.createElement("tr");
    const bt = novoItem("vol", normVol(o.volume), false, tr);
    const [t, c] = textoVol(o);
    tr.innerHTML = `<td>${esc(hora || horaAgora())}</td><td><b>${esc(o.volume)}</b></td><td>${esc(celulaCteVol(o))}</td><td class="${c}">${esc(t)}</td><td>${bt}</td>`;
    o.tr = tr;
    if (onde === "fim") $("saiCorpoVols").appendChild(tr); else $("saiCorpoVols").prepend(tr);
  }
  function marcarVol(o) {
    if (!o.tr || !o.tr.isConnected) return;
    const [t, c] = textoVol(o);
    o.tr.cells[2].textContent = celulaCteVol(o);
    o.tr.cells[3].textContent = t; o.tr.cells[3].className = c;
  }

  // ---------- FASE 1: CT-e ----------
  function biparCte() {
    const inp = $("saiBipeCte");
    const bruto = inp.value.trim().replace(/\D/g, "");
    inp.value = "";
    if (!bruto) return;
    if (bruto.length < 44) { alert("❌ Chave inválida (precisa 44 dígitos)."); return; }
    const cte = bruto.substring(25, 34).replace(/^0+/, "") || "0";
    if (ctes.has(cte)) {   // duplicado -> só aviso visual
      linhaAviso("cte", cte, "saiCorpoCtes", `<td><b>${esc(cte)}</b></td><td class="cor-alerta">⚠ DUPLICADO NA TELA</td><td>{BOTAO}</td>`);
      return;
    }
    const o = { cte, estado: "salvando", fora: false, dup: "", tr: null };
    ctes.set(cte, o); ctesErro.delete(cte);
    linhaCte(o);
    filaCtes.push({ cte, tentativas: 0 });
    agendarCtes();
    focar();
  }

  async function agendarCtes() {
    if (loteCtes || !filaCtes.length || !sessao) return;
    loteCtes = true;
    const lote = filaCtes.splice(0, 10);
    try {
      const res = await rpc("bipar_ctes_saida", { p_saida: sessao.id, p_ctes: lote.map((x) => x.cte) });
      loteCtes = false;
      const outra = {}; (res.emOutraSessao || []).forEach((x) => (outra[x.cte] = x.registro));
      const exp = new Set(res.expedidosAntes || []);
      const fora = new Set((res.foraEdi || []).map(normCodigo));
      const novosFora = [];
      lote.forEach((it) => {
        const o = ctes.get(it.cte);
        if (!o) return;                       // excluído enquanto salvava
        o.estado = "final"; o.fora = fora.has(it.cte);
        marcarCte(o);
        if (outra[it.cte]) marcarDuplicado(o, "outraSessao", outra[it.cte]);
        else if (exp.has(it.cte)) marcarDuplicado(o, "expedido");
        if (o.fora) novosFora.push(it.cte);
      });
      // CT-e fora do EDI: o EDI pode estar desatualizado -> oferece importar um novo (uma vez por sessão)
      if (novosFora.length && !avisouEdi) {
        avisouEdi = true;
        if (confirm(`⚠ O CT-e ${novosFora[0]} não está no EDI atual.\nO EDI pode estar desatualizado. Deseja importar um EDI novo agora?`)) {
          abrirModalEDI(() => reavaliarCtes());
        }
      }
      if (filaCtes.length) agendarCtes();
    } catch (e) {
      loteCtes = false;
      const rede = ehFalhaDeRede(e);
      let espera = 2000;
      lote.forEach((it) => {
        const o = ctes.get(it.cte);
        if (!o) return;
        it.tentativas++;
        espera = Math.max(espera, 2000 * it.tentativas);
        if (rede && it.tentativas < 5) { filaCtes.unshift(it); o.estado = "pendente"; marcarCte(o); }
        else { o.estado = "erro"; marcarCte(o); ctes.delete(it.cte); ctesErro.add(it.cte); }
      });
      if (!rede) alert("❌ " + mensagemErro(e));
      setTimeout(agendarCtes, espera);
    }
  }

  // CT-e já EXPEDIDO antes ou em uso em OUTRO carregamento aberto: pergunta uma vez se exclui
  function marcarDuplicado(o, tipo, registro) {
    o.dup = tipo === "outraSessao" ? `⚠ CT-e EM USO no registro ${registro} - possível duplicidade!` : "⚠ CT-e JÁ FOI EXPEDIDO ANTES - possível duplicidade!";
    marcarCte(o);
    if (avisadosDup.has(o.cte)) return;
    avisadosDup.add(o.cte);
    const pergunta = tipo === "outraSessao"
      ? `O CT-e ${o.cte} já está sendo bipado em OUTRO carregamento aberto (registro ${registro}).\nIsso pode ser erro de leitura ou duplicidade.\n\nOK = EXCLUIR este CT-e da tela.\nCancelar = manter mesmo assim (não recomendado).`
      : `O CT-e ${o.cte} JÁ FOI EXPEDIDO em um carregamento anterior.\nBipar de novo pode causar duplicidade na saída.\n\nOK = EXCLUIR este CT-e da tela.\nCancelar = manter mesmo assim (não recomendado).`;
    if (confirm(pergunta)) {
      const i = itens.findIndex((x) => x.tipo === "cte" && !x.aviso && x.chave === o.cte && x.tr === o.tr);
      if (i >= 0) excluirItem(i);
    }
  }

  // Confere de novo no servidor quais CT-e estão no EDI (depois de importar EDI / recuperar)
  async function reavaliarCtes() {
    if (!sessao || !ctes.size || filaExc.length || loteExc) return;
    const lista = [...ctes.values()].filter((o) => o.estado === "final" || o.estado === "conferindo").map((o) => o.cte);
    if (!lista.length) return;
    try {
      const res = await rpc("bipar_ctes_saida", { p_saida: sessao.id, p_ctes: lista });
      const fora = new Set((res.foraEdi || []).map(normCodigo));
      lista.forEach((c) => { const o = ctes.get(c); if (o) { o.estado = "final"; o.fora = fora.has(c); marcarCte(o); } });
    } catch (e) {
      lista.forEach((c) => { const o = ctes.get(c); if (o && o.estado === "conferindo") { o.estado = "final"; marcarCte(o); } });
    }
  }

  async function finalizarCtes() {
    if (filaCtes.length || loteCtes) { alert(`⏳ Ainda salvando os CT-e (${filaCtes.length} na fila). Aguarde alguns segundos e clique de novo.`); return; }
    if (filaExc.length || loteExc) { alert("⏳ Ainda confirmando exclusões no servidor. Aguarde alguns segundos e clique de novo."); return; }
    if (ctesErro.size) { alert(`❌ ${ctesErro.size} CT-e não foram salvos (linhas vermelhas).\nExclua e bipe de novo antes de continuar.`); return; }
    if (!ctes.size) { alert("Bipe ao menos 1 CT-e."); return; }
    if (!confirm(`Finalizar a bipagem de ${ctes.size} CT-e(s) e ir para os volumes?`)) return;
    mostrarEspera("Mudando para volumes...");
    try {
      const res = await rpc("finalizar_ctes", { p_saida: sessao.id, p_ctes_cliente: [...ctes.keys()] });
      esconderEspera();
      if (!res.sucesso) { alert(res.msg); return; }
      if (res.recuperados > 0) alert(`⚠ ${res.recuperados} CT-e não tinham sido gravados no servidor e foram recuperados automaticamente.`);
      (res.emOutraSessao || []).forEach((x) => { const o = ctes.get(x.cte); if (o) marcarDuplicado(o, "outraSessao", x.registro); });
      (res.expedidosAntes || []).forEach((c) => { const o = ctes.get(c); if (o) marcarDuplicado(o, "expedido"); });
      mostrarFaseVolumes();
    } catch (e) { esconderEspera(); alert("Falha ao mudar de fase: " + mensagemErro(e)); }
  }

  // ---------- FASE 2: volumes ----------
  function biparVol() {
    const inp = $("saiBipeVol");
    const vol = inp.value.trim().toUpperCase();
    inp.value = "";
    if (!vol) return;
    if (sessao.modelo === "NF") { if (!parseEtiquetaTnt(vol)) { alert("❌ ETIQUETA INVÁLIDA (formato não reconhecido)!"); return; } }
    else if (!/^\d+$/.test(vol)) { alert("❌ APENAS NÚMEROS!"); return; }
    const vn = normVol(vol);
    if (vols.has(vn)) {
      linhaAviso("vol", vn, "saiCorpoVols", `<td>${esc(horaAgora())}</td><td><b>${esc(vol)}</b></td><td>-</td><td class="cor-alerta">⚠ DUPLICADO NA TELA</td><td>{BOTAO}</td>`);
      return;
    }
    const o = { volume: vol, cte: "", entrada: "", nf: null, idx: null, tot: null, estado: "salvando", tr: null };
    vols.set(vn, o);
    linhaVol(o);
    filaVols.push({ vn, volume: vol, tentativas: 0 });
    agendarVols();
    focar();
  }

  async function agendarVols() {
    if (loteVols || !filaVols.length || !sessao) return;
    loteVols = true;
    const lote = filaVols.splice(0, 10);
    lote.forEach((it) => { const o = vols.get(it.vn); if (o && it.tentativas > 0) { o.estado = "pendente"; marcarVol(o); } });
    try {
      const res = await rpc("bipar_volumes_saida", { p_saida: sessao.id, p_volumes: lote.map((x) => x.volume) });
      loteVols = false;
      const info = {}; (res.itens || []).forEach((x) => (info[normVol(x.volume)] = x));
      lote.forEach((it) => {
        const o = vols.get(it.vn); if (!o) return;
        const x = info[it.vn] || {};
        Object.assign(o, { cte: x.cte || "", entrada: x.entrada || "", nf: x.nf, idx: x.idx, tot: x.tot, estado: "final" });
        marcarVol(o);
      });
      if (filaVols.length) agendarVols();
    } catch (e) {
      loteVols = false;
      const rede = ehFalhaDeRede(e);
      let espera = 2000;
      lote.forEach((it) => {
        const o = vols.get(it.vn); if (!o) return;
        it.tentativas++;
        espera = Math.max(espera, 2000 * it.tentativas);
        if (rede && it.tentativas < 3) { filaVols.unshift(it); o.estado = "pendente"; marcarVol(o); }
        else { o.estado = "erro"; marcarVol(o); vols.delete(it.vn); }   // libera para bipar de novo
      });
      if (!rede) alert("❌ " + mensagemErro(e));
      setTimeout(agendarVols, espera);
    }
  }

  // ---------- Exclusões (fila que nunca desiste: senão o item "fantasma" voltava na validação) ----------
  function excluirItem(i) {
    const it = itens[i];
    if (!it) return;
    if (it.tr) it.tr.remove();
    if (it.aviso) { focar(); return; }              // duplicata visual
    if (it.tipo === "cte") {
      const o = ctes.get(it.chave);
      if (o && o.tr === it.tr) ctes.delete(it.chave);
      ctesErro.delete(it.chave);
      filaCtes = filaCtes.filter((x) => x.cte !== it.chave);
      filaExc.push({ tipo: "CTE", valor: it.chave, tentativas: 0 });
      if (fase === "VOLUMES") desenharResumo();
    } else {
      const o = vols.get(it.chave);
      if (o && o.tr === it.tr) vols.delete(it.chave);
      filaVols = filaVols.filter((x) => x.vn !== it.chave);
      filaExc.push({ tipo: "VOLUME", valor: it.chave, tentativas: 0 });
    }
    agendarExc();
    focar();
  }

  async function agendarExc() {
    if (loteExc || !filaExc.length || !sessao) return;
    loteExc = true;
    const lote = filaExc.splice(0, 10);
    try {
      await rpc("excluir_itens_saida", { p_saida: sessao.id, p_itens: lote.map((x) => ({ tipo: x.tipo, valor: x.valor })) });
      loteExc = false;
      if (filaExc.length) agendarExc();
    } catch (e) {
      loteExc = false;
      let maior = 0;
      lote.forEach((x) => { x.tentativas++; maior = Math.max(maior, x.tentativas); filaExc.unshift(x); });
      setTimeout(agendarExc, Math.min(30000, Math.max(2000, 2000 * maior)));
    }
  }

  const ocupado = () => filaVols.length || loteVols || filaCtes.length || loteCtes;

  // ---------- Validação com o EDI ----------
  async function validar() {
    if (ocupado()) { alert("⏳ Ainda salvando bipes no servidor. Aguarde alguns segundos e clique de novo."); return; }
    if (filaExc.length || loteExc) { alert("⏳ Ainda confirmando exclusões no servidor. Aguarde alguns segundos e clique de novo."); return; }
    if (!confirm("Finalizar o carregamento e validar com o EDI?")) return;
    const btn = $("saiFimCarr"); btn.disabled = true; btn.textContent = "Validando...";
    mostrarEspera("Validando com o EDI...");
    try {
      const res = await rpc("validar_saida", { p_saida: sessao.id, p_ctes_cliente: [...ctes.keys()] });
      esconderEspera();
      if (!res.sucesso) { alert(res.msg); return; }
      rel = res; contList = []; contSet = new Set();
      abrirValidacao();
    } catch (e) { esconderEspera(); alert("Erro: " + mensagemErro(e)); }
    finally { const b = $("saiFimCarr"); if (b) { b.disabled = false; b.textContent = "📋 FINALIZAR CARREGAMENTO (validar com EDI)"; } }
  }

  function abrirValidacao() {
    const modal = abrirModal("📋 Validação do Carregamento", `
      <div id="valConteudo" style="font-size:14px;max-height:60vh;overflow-y:auto"></div>
      <button class="botao verde largo" type="button" id="valSalvar" style="margin-top:15px;height:50px">💾 SALVAR CARREGAMENTO (dar baixa / EXPEDIR)</button>
      <button class="botao claro largo" type="button" id="valFechar" style="margin-top:8px">FECHAR</button>`, 800);
    modal.querySelector("#valSalvar").addEventListener("click", salvar);
    modal.querySelector("#valFechar").addEventListener("click", () => { fecharModal(); focar(); });
    modal.querySelector("#valConteudo").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-cont]");
      if (b) abrirContingencia(b.dataset.cont, b.dataset.cte || "");
      if (ev.target.closest("[data-resync]")) ressincronizar();
    });
    desenharValidacao();
  }

  function desenharValidacao() {
    const box = $("valConteudo");
    if (!box || !rel) return;
    const fora = (x) => !contSet.has(normVol(x.volume));
    const faltRest = (rel.faltantes || []).filter(fora);
    neList = (rel.naoEntrada || []).filter(fora);
    sobrasList = (rel.sobras || []).filter(fora);
    jaExpList = (rel.jaExpedido || []).filter(fora);
    faltPorCte = {};
    faltRest.forEach((f) => (faltPorCte[f.cte] = faltPorCte[f.cte] || []).push(f.volume));
    const tudoVerde = !faltRest.length && !neList.length && !sobrasList.length && !jaExpList.length;
    // "sobra" liberada foi bipada de verdade (conta como OK); "falta" liberada não é expedida agora
    const okCount = (rel.resumo.okCount || 0) + contList.filter((c) => c.tipo === "sobra").length;
    const chips = (lista, cls, texto) => lista.map((x) => `<span class="xd-chip ${cls}">${esc(texto ? texto(x) : x)}</span>`).join("");
    const botaoCont = (tipo, cte) => `<button class="botao dourado pequeno" type="button" data-cont="${tipo}" ${cte ? `data-cte="${esc(cte)}"` : ""}>⚠ CONTINGÊNCIA</button>`;

    let h = `<div class="xd-caixas">
      <div><b class="cor-azul">${fmtNum(rel.resumo.ctes)}</b><span>CT-e</span></div>
      <div><b class="cor-ok">${fmtNum(okCount)}</b><span>VOL. OK</span></div>
      <div><b class="cor-erro">${fmtNum(faltRest.length)}</b><span>FALTAM</span></div>
      <div><b class="cor-alerta">${fmtNum(sobrasList.length)}</b><span>SOBRAM</span></div></div>`;
    h += tudoVerde ? `<div class="cor-ok" style="text-align:center;padding:10px">✅ Tudo certo! Pode salvar o carregamento.</div>`
      : `<div class="cor-erro" style="text-align:center;padding:8px;font-size:13px">Resolva as divergências abaixo (bipe, contingência ou exclua) para liberar o SALVAR.</div>`;

    Object.keys(faltPorCte).sort().forEach((cte) => {
      const v = faltPorCte[cte];
      h += `<div class="xd-bloco"><div class="xd-bloco-cab"><b class="cor-erro">CT-e ${esc(cte)} — faltam ${v.length}</b>${botaoCont("falta", cte)}</div>
        <div class="xd-bloco-chips">${chips(v, "vermelho")}</div></div>`;
    });
    if (neList.length) h += `<div class="xd-bloco"><div class="xd-bloco-cab"><b class="cor-erro">NÃO deram entrada — ${neList.length}</b>
        <div style="display:flex;gap:6px"><button class="botao pequeno" type="button" data-resync="1">🔄 RESSINCRONIZAR</button>${botaoCont("ne")}</div></div>
        <div class="xd-bloco-chips">${chips(neList, "vermelho", (x) => x.volume)}</div></div>`;
    if (sobrasList.length) h += `<div class="xd-bloco laranja"><div class="xd-bloco-cab"><b class="cor-alerta">Bipados a mais / fora dos CT-e — ${sobrasList.length}</b>${botaoCont("sobra")}</div>
        <div style="font-size:12px;color:#888;margin:4px 0">Libere em contingência ou exclua na tela de bipagem.</div>
        <div class="xd-bloco-chips">${chips(sobrasList, "laranja", (x) => x.volume + (x.cte && x.cte !== "?" ? ` (CTe ${x.cte})` : ""))}</div></div>`;
    if (jaExpList.length) h += `<div class="xd-bloco laranja"><div class="xd-bloco-cab"><b class="cor-alerta">Já expedidos antes — ${jaExpList.length}</b>${botaoCont("jaexp")}</div>
        <div style="font-size:12px;color:#888;margin:4px 0">Libere em contingência ou exclua na tela de bipagem.</div>
        <div class="xd-bloco-chips">${chips(jaExpList, "laranja", (x) => x.volume)}</div></div>`;
    if (contList.length) h += `<div class="xd-bloco verde"><b class="cor-ok">Liberados em contingência — ${contList.length}</b>
        <div style="font-size:12px;color:#888;margin:4px 0">Volumes "faltante" liberados ficam AGUARDANDO SAIDA (não são expedidos agora) - só expedem quando forem realmente bipados numa carga futura.</div>
        <div class="xd-bloco-chips">${chips(contList, "verde", (c) => `${c.volume} (${c.nome})${c.tipo === "falta" ? " - sem expedir" : ""}`)}</div></div>`;
    if (rel.ctesSemEdi && rel.ctesSemEdi.length) h += `<div style="margin-top:10px;font-size:12px;color:#888">CT-e sem correspondência no EDI: ${esc(rel.ctesSemEdi.join(", "))}</div>`;
    box.innerHTML = h;
    const btn = $("valSalvar");
    btn.disabled = !tudoVerde;
    btn.classList.toggle("cinza", !tudoVerde); btn.classList.toggle("verde", tudoVerde);
  }

  // ---------- Contingência (senha + justificativa obrigatória) ----------
  function abrirContingencia(tipo, cte) {
    let lista = [];
    if (tipo === "falta") lista = (faltPorCte[cte] || []).map((v) => ({ volume: v, cte }));
    else if (tipo === "ne") lista = neList.map((x) => ({ volume: x.volume, cte: x.cte || "" }));
    else if (tipo === "sobra") lista = sobrasList.map((x) => ({ volume: x.volume, cte: x.cte || "" }));
    else if (tipo === "jaexp") lista = jaExpList.map((x) => ({ volume: x.volume, cte: x.cte || "" }));
    if (!lista.length) return;
    const qual = tipo === "falta" ? ` do CT-e <b>${esc(cte)}</b>` : tipo === "sobra" ? " que estão <b>FORA dos CT-e</b>" : tipo === "jaexp" ? " que <b>JÁ foram expedidos</b> antes" : " que <b>NÃO deram entrada</b>";
    const { modal, fechar } = abrirModalSobre("⚠ Liberação em Contingência", `
      <p style="font-size:14px;color:var(--texto-2);margin:0 0 12px">Você vai <b>liberar em contingência</b> ${lista.length} volume(s)${qual}.<br><br>
        <span class="cor-erro" style="font-weight:400">Existe risco em liberar volume(s) nessas condições.</span> Confirme com a senha de autorização para prosseguir.</p>
      <input class="entrada" type="password" id="contSenha" placeholder="Senha de autorização" style="width:100%" autocomplete="off">
      <textarea class="entrada" id="contJust" placeholder="Justificativa da contingência (motivo da liberação)..." style="width:100%;height:80px;padding:10px;margin-top:10px;resize:vertical"></textarea>
      <div class="msg-erro" id="contErro"></div>
      <button class="botao vermelho largo" type="button" id="contOk">AUTORIZAR LIBERAÇÃO</button>
      <button class="botao claro largo" type="button" id="contCancelar" style="margin-top:8px">CANCELAR</button>`, 460);
    const confirmar = async () => {
      const senha = $("contSenha").value, just = $("contJust").value.trim();
      if (!senha) { $("contErro").textContent = "Digite a senha."; return; }
      if (!just) { $("contErro").textContent = "Informe a justificativa da contingência."; return; }
      $("contOk").disabled = true;
      try {
        const r = await rpc("validar_senha_contingencia", { p_senha: senha });
        if (!r || !r.ok) { $("contErro").textContent = "❌ Senha inválida."; $("contOk").disabled = false; return; }
        lista.forEach((v) => {
          const vn = normVol(v.volume);
          if (!contSet.has(vn)) { contSet.add(vn); contList.push({ volume: v.volume, cte: v.cte || "", nome: r.nome, justificativa: just, tipo }); }
        });
        fechar();
        desenharValidacao();
      } catch (e) { $("contErro").textContent = "Erro ao validar: " + mensagemErro(e); $("contOk").disabled = false; }
    };
    modal.querySelector("#contOk").addEventListener("click", confirmar);
    modal.querySelector("#contSenha").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) confirmar(); });
    modal.querySelector("#contCancelar").addEventListener("click", fechar);
  }

  // ---------- Ressincronizar: confere de novo EDI e entrada de tudo que está na tela ----------
  async function ressincronizar() {
    if (!sessao) { alert("Inicie um carregamento primeiro."); return; }
    if (ocupado() || filaExc.length || loteExc) { alert("⏳ Ainda salvando bipes/exclusões no servidor. Aguarde alguns segundos e clique de novo."); return; }
    mostrarEspera("Ressincronizando com o EDI...");
    try {
      const lista = [...vols.values()].filter((o) => o.estado === "final");
      const semEntrada = lista.filter((o) => !o.entrada).length;
      for (let i = 0; i < lista.length; i += 500) {
        const parte = lista.slice(i, i + 500);
        const res = await rpc("bipar_volumes_saida", { p_saida: sessao.id, p_volumes: parte.map((o) => o.volume) });
        const info = {}; (res.itens || []).forEach((x) => (info[normVol(x.volume)] = x));
        parte.forEach((o) => { const x = info[normVol(o.volume)]; if (x) { Object.assign(o, { cte: x.cte || "", entrada: x.entrada || "", nf: x.nf, idx: x.idx, tot: x.tot }); marcarVol(o); } });
      }
      await reavaliarCtes();
      const agora = lista.filter((o) => !o.entrada).length;
      if (rel && $("valConteudo")) {
        const res = await rpc("validar_saida", { p_saida: sessao.id, p_ctes_cliente: [...ctes.keys()] });
        if (res.sucesso) { rel = res; desenharValidacao(); }
      }
      esconderEspera();
      alert(semEntrada ? `✅ EDI atualizado.\n${semEntrada - agora} de ${semEntrada} volume(s) agora deram entrada.` : "✅ EDI atualizado.");
    } catch (e) { esconderEspera(); alert("Falha ao ressincronizar: " + mensagemErro(e)); }
  }

  // ---------- Salvar (dá baixa) ----------
  async function salvar() {
    if (filaExc.length || loteExc) { alert("⏳ Ainda confirmando exclusões no servidor. Aguarde alguns segundos e clique em Salvar de novo."); return; }
    let msg = "Salvar o carregamento e dar baixa (EXPEDIDO) nos volumes?";
    if (contList.length) msg += `\n\n${contList.length} volume(s) serão liberados em CONTINGÊNCIA.`;
    if (!confirm(msg)) return;
    const btn = $("valSalvar"); btn.disabled = true;
    mostrarEspera("Salvando carregamento...");
    try {
      const res = await rpc("salvar_saida", { p_saida: sessao.id, p_contingencias: contList, p_ctes_cliente: [...ctes.keys()] });
      esconderEspera();
      if (!res || !res.sucesso) { btn.disabled = false; alert((res && res.msg) || "Falha ao salvar."); return; }
      fecharModal();
      alert(`✅ Carregamento salvo!\nID: ${res.idCarregamento}\nExpedidos: ${res.expedidos}` +
        (res.contingencia ? `\nEm contingência: ${res.contingencia}` : "") +
        (res.semEntrada ? `\nSem entrada (anotado no CT-e): ${res.semEntrada}` : "") +
        (res.faltantesLiberados ? `\nFaltantes liberados SEM expedir (aguardando carga futura): ${res.faltantesLiberados}` : "") +
        (res.avisos && res.avisos.length ? `\n⚠ ${res.avisos.length} aviso(s):\n${res.avisos.join("\n")}` : ""));
      zerar();
      irPara("inicio");
    } catch (e) { esconderEspera(); btn.disabled = false; alert("Erro: " + mensagemErro(e)); }
  }

  // ---------- Encerrar (apaga a sessão temporária) ----------
  function encerrar() {
    if (!sessao) { irPara("inicio"); return; }
    const modal = abrirModal("🗑 Encerrar carregamento", `
      <p style="font-size:14px;color:var(--texto-2);margin:0 0 14px">Isto vai <b>APAGAR os itens temporários</b> desta sessão (CT-e e volumes bipados).
        Você terá que <b>iniciar o carregamento novamente</b> depois. Deseja continuar?</p>
      <button class="botao vermelho largo" type="button" id="encSim">SIM, ENCERRAR</button>
      <button class="botao claro largo" type="button" id="encNao" style="margin-top:8px">CANCELAR</button>`, 500);
    modal.querySelector("#encNao").addEventListener("click", fecharModal);
    modal.querySelector("#encSim").addEventListener("click", async () => {
      $("encSim").disabled = true; $("encSim").textContent = "Apagando... aguarde.";
      try { await rpc("encerrar_saida", { p_saida: sessao.id }); fecharModal(); zerar(); irPara("inicio"); }
      catch (e) { fecharModal(); alert("Falha ao encerrar: " + mensagemErro(e)); }
    });
  }

  return { abrir, sair };
})();
