// =====================================================================
// BIPAGEM HPE (carregamento) – mesmas regras do app atual (Index.html):
// janela de cargas, bipe da etiqueta HPE (e da embalagem, se ligado),
// andamento por Batch, NF filha, excluir, limpar, ressincronizar,
// impressão AUTO/MANUAL e lote, conferência.
// DIFERENÇA COMBINADA (16/12/2026): a etiqueta só é impressa DEPOIS que o banco
// confirma o volume (não existe mais "previsão" nem "TROQUE A ETIQUETA").
// Sem rede, a caixa fica laranja e o app reenvia sozinho com o mesmo id do bipe
// (o banco reconhece e não cria volume a mais).
// =====================================================================
PAGINAS.bipagem = (() => {
  // ---- estado (fica na memória mesmo trocando de página) ----
  let sessao = null;             // { idCarga, transp, tipo, conf }
  let setup = { transps: [], tipos: [], biparEmbalagem: false };
  let linhas = [];               // caixas na tela, a mais nova primeiro
  let etiquetas = {};            // codigo -> dados da etiqueta (reimpressão)
  let progresso = {};            // batch -> andamento
  let batchesComFalta = new Set();
  let embalagemPendente = "";
  let modoImpressao = localStorage.getItem("hpe_modo_impressao") || "AUTO";
  let revalidando = false;
  let ultimoReenvioBases = 0;
  let seq = 0;

  const LIMITE_RESPOSTA_MS = 120000; // sem nenhuma resposta nesse tempo, o envio conta como falha
  const REENVIO_BASES_MS = 120000;   // linha vermelha por falta na base é testada de 2 em 2 min...
  const INTERVALO_BASES_MS = 30000;  // ...e no máximo uma a cada 30 s, para não atrasar a bipagem
  const STATUS_REFAZER = ["NAO_ENCONTRADO", "SEM_BI", "SEM_CUBAGEM"];

  const novoId = () => "l" + Date.now() + "_" + (++seq);
  const idBipe = () => (crypto.randomUUID ? crypto.randomUUID()
    : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const naTela = () => paginaAtual === "bipagem" && $("bipTabela");
  const semSync = () => linhas.filter((l) => l.estado === "enviando" || l.estado === "pendente");
  const aguardandoBase = () => linhas.filter((l) => l.estado === "erro" && l.refazer);
  const salvas = () => linhas.filter((l) => l.estado === "salvo");

  // ==================================================================
  // TELA
  // ==================================================================
  function abrir(el) {
    if (window.HPE_ENTRAR) { const e = window.HPE_ENTRAR; window.HPE_ENTRAR = null; montarVazia(el); retomarCarga(e.idCarga, e.conf); return; }
    if (!sessao) {
      montarVazia(el);
      if (window.HPE_ABRIR_CARGAS) { window.HPE_ABRIR_CARGAS = false; abrirModalCargas(); }
      return;
    }
    montarCarga(el);
  }

  function montarVazia(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Bipagem (carregamento)</h1><p>Abra uma carga nova ou retome uma carga em andamento.</p></div></div>
      <div class="cartao" style="text-align:center;padding:40px 20px">
        <button class="botao dourado" id="bipIniciar" type="button" style="height:64px;font-size:18px;padding:0 40px">📦 INICIAR BIPAGEM (CARREGAMENTO)</button>
      </div>`;
    $("bipIniciar").addEventListener("click", abrirModalCargas);
  }

  function montarCarga(el) {
    el.innerHTML = `
      <div class="hpe-acoes">
        <button class="botao dourado" id="bipConferir" type="button">✅ CONFERIR E GERAR ID</button>
        <button class="botao roxo" id="bipRessinc" type="button" title="Recarrega o que está salvo e tenta de novo as linhas vermelhas consultando as bases atualizadas">⚡ RESSINCRONIZAR</button>
        <button class="botao" id="bipLote" type="button" title="Imprime de uma vez as etiquetas que ainda não saíram (impressão MANUAL)">🖨️ IMPRIMIR LOTE</button>
        <span style="flex:1"></span>
        <button class="botao cinza" id="bipLimpar" type="button">🧹 LIMPAR TELA</button>
        <button class="botao cinza" id="bipSair" type="button">⬅️ SAIR DA CARGA</button>
      </div>
      <div class="hpe-pendencias oculto" id="bipPendencias"></div>
      <div class="cartao">
        <div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">
          <div class="hpe-sessao" id="bipSessao"></div>
          <div class="campo" style="width:200px;margin:0"><label for="bipModo">Impressão</label>
            <select class="entrada" id="bipModo"><option value="AUTO">AUTO (BiP)</option><option value="MANUAL">MANUAL</option></select></div>
        </div>
        <div class="bip-area">
          <div class="${setup.biparEmbalagem ? "bip-cab dois" : ""}" id="bipCampos">
            <div class="campo ${setup.biparEmbalagem ? "" : "oculto"}"><label for="bipEmb">1. Bipe o código da embalagem</label>
              <input class="entrada bip-input" id="bipEmb" placeholder="BIPE A EMBALAGEM (EX: C00015)..."></div>
            <div class="campo"><label for="bipBatch">${setup.biparEmbalagem ? "2. Bipe a etiqueta HPE da caixa (ID Batch)" : "Bipe a etiqueta HPE da caixa (ID Batch)"}</label>
              <input class="entrada bip-input" id="bipBatch" placeholder="BIPE A ETIQUETA DO CLIENTE..."></div>
          </div>
        </div>
      </div>
      <div class="cartao oculto" id="bipCardProg" style="padding:0;overflow:hidden">
        <div class="hpe-cab-cartao"><h2 style="margin:0">📋 Andamento dos pedidos (ID Batch)</h2><b id="bipResumo"></b></div>
        <div class="tabela-caixa" style="max-height:340px;border:0;border-radius:0" id="bipProgresso"></div>
      </div>
      <div class="espaco"></div>
      <div class="cartao" style="padding:0;overflow:hidden"><div class="tabela-caixa" style="border:0;border-radius:0;max-height:none" id="bipTabela"></div></div>`;
    for (const c of ["bipEmb", "bipBatch"]) ["autocomplete", "autocorrect", "autocapitalize"].forEach((a) => $(c).setAttribute(a, "off"));
    $("bipModo").value = modoImpressao;
    $("bipModo").addEventListener("change", () => { modoImpressao = $("bipModo").value; localStorage.setItem("hpe_modo_impressao", modoImpressao); });
    $("bipEmb").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); lerEmbalagem(); } });
    $("bipBatch").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); lerBatch(); } });
    $("bipConferir").addEventListener("click", conferirCarga);
    $("bipRessinc").addEventListener("click", recarregarDoBanco);
    $("bipLote").addEventListener("click", imprimirLote);
    $("bipLimpar").addEventListener("click", limparTelaBipagem);
    $("bipSair").addEventListener("click", sairDaCarga);
    $("bipTabela").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-acao]"); if (!b) return;
      const l = linhas.find((x) => x.id === b.dataset.id); if (!l) return;
      if (b.dataset.acao === "excluir") removerLinha(l);
      if (b.dataset.acao === "imprimir") reimprimirLinha(l);
    });
    $("bipProgresso").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-batch]"); if (b) removerBatch(b.dataset.batch);
    });
    atualizarInfoSessao();
    render();
    prepararProximaEmbalagem();
  }

  // ==================================================================
  // CARGAS (nova ou retomar)
  // ==================================================================
  async function carregarSetup() {
    const [t, tp, cfg] = await Promise.all([
      sb.from("transportadoras").select("nome, regiao, rota, ordem").order("ordem"),
      sb.from("tipos_carregamento").select("nome, ordem").order("ordem"),
      sb.from("configuracoes").select("valor").eq("chave", "bipar_embalagem").maybeSingle()
    ]);
    if (t.error) throw t.error;
    if (tp.error) throw tp.error;
    setup = {
      transps: t.data.map((x) => {
        const reg = String(x.regiao || "").toUpperCase();
        const restante = reg.includes("RESTANTE");
        return { nome: x.nome, rota: x.rota || "---", restante, ufs: restante ? [] : reg.split(/[,;/\s]+/).filter((u) => u.length === 2) };
      }),
      tipos: tp.data.map((x) => x.nome),
      biparEmbalagem: !!(cfg.data && ["true", "sim", "1"].includes(String(cfg.data.valor).toLowerCase()))
    };
  }

  async function abrirModalCargas() {
    const modal = abrirModal("📦 Cargas", `
      <div class="campo"><label for="mcConf">1. Conferente (obrigatório)</label>
        <input class="entrada" id="mcConf" style="font-weight:700;border-color:var(--azul)" placeholder="NOME DO CONFERENTE..."></div>
      <div class="hpe-nova-carga">
        <label>2a. Abrir nova carga</label>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <select class="entrada" id="mcTransp" style="flex:2;min-width:220px"><option value="">Carregando...</option></select>
          <select class="entrada" id="mcTipo" style="flex:1;min-width:160px"><option value="">Carregando...</option></select>
          <button class="botao verde" id="mcNova" type="button">➕ NOVA CARGA</button>
        </div>
      </div>
      <label class="hpe-rotulo">2b. Ou retome uma carga em andamento</label>
      <div class="tabela-caixa" style="max-height:320px" id="mcLista"><div class="carregando">Buscando cargas em andamento...</div></div>`, 900);
    $("mcConf").value = localStorage.getItem("hpe_conferente") || perfilAtual.nome;
    $("mcConf").addEventListener("input", () => { $("mcConf").value = limparNomeConferente($("mcConf").value); });
    $("mcNova").addEventListener("click", novaCarga);
    $("mcLista").addEventListener("click", (ev) => { const b = ev.target.closest("[data-carga]"); if (b) retomarDoModal(b.dataset.carga); });

    try {
      await carregarSetup(); // sempre lê o cadastro atualizado (UFs, rotas e tipos novos aparecem na hora)
      if (!modal.isConnected) return;
      $("mcTransp").innerHTML = setup.transps.length
        ? `<option value="">SELECIONE A TRANSPORTADORA...</option>` + setup.transps.map((t) =>
            `<option value="${esc(t.nome)}">${esc(t.nome)} — ${t.restante ? "DEMAIS UFs" : esc(t.ufs.join(", "))} (ROTA ${esc(t.rota)})</option>`).join("")
        : `<option value="">⚠️ NENHUMA TRANSPORTADORA CADASTRADA</option>`;
      $("mcTipo").innerHTML = setup.tipos.length
        ? `<option value="">TIPO DE CARREGAMENTO...</option>` + setup.tipos.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`).join("")
        : `<option value="">⚠️ NENHUM TIPO CADASTRADO</option>`;
    } catch (e) { toast("❌ Erro ao ler o cadastro: " + mensagemErro(e), true); }

    try {
      const lista = await rpc("cargas_andamento");
      if (!modal.isConnected) return;
      $("mcLista").innerHTML = `<table class="tabela"><thead><tr><th>ID carga</th><th>Transportadora / tipo</th><th>Aberta por</th><th>Abertura</th>
          <th style="text-align:center">Batches</th><th style="text-align:center">Volumes</th><th></th></tr></thead><tbody>
        ${lista.length ? lista.map((c) => `<tr>
          <td><b style="font-size:15px">${esc(c.id)}</b></td>
          <td>${esc(c.transp)}<br><span class="rot-tipo">${esc(c.tipo || "-")}</span></td>
          <td style="font-size:12px">${esc(c.abertaPor)}${c.conferentes && c.conferentes !== c.abertaPor ? `<br><span style="color:var(--texto-3)">bipado por: ${esc(c.conferentes)}</span>` : ""}</td>
          <td style="font-size:12px">${esc(fmtDataHoraCurta(c.abertura))}</td>
          <td style="text-align:center"><b>${c.batches}</b></td>
          <td style="text-align:center;color:var(--azul)"><b>${c.volumes}</b></td>
          <td style="text-align:center"><button class="botao pequeno" type="button" data-carga="${esc(c.id)}">▶️ RETOMAR</button></td></tr>`).join("")
          : `<tr><td class="vazio" colspan="7">Nenhuma carga em andamento. Abra uma nova acima.</td></tr>`}</tbody></table>`;
    } catch (e) { if (modal.isConnected) $("mcLista").innerHTML = `<div class="aviso" style="margin:12px">❌ ${esc(mensagemErro(e))}</div>`; }
  }

  function lerConferenteModal() {
    const conf = limparNomeConferente($("mcConf").value).trim();
    if (!conf) { toast("⚠️ Informe o nome do Conferente!", true); $("mcConf").focus(); return ""; }
    localStorage.setItem("hpe_conferente", conf);
    return conf;
  }

  async function novaCarga() {
    const conf = lerConferenteModal(); if (!conf) return;
    const transp = $("mcTransp").value;
    if (!transp) { toast("⚠️ Selecione a Transportadora da nova carga!", true); return; }
    const tipo = $("mcTipo").value;
    if (!tipo) { toast("⚠️ Selecione o Tipo de Carregamento (AÉREO / RODOVIÁRIO)!", true); return; }
    fecharModal();
    mostrarProgresso("Abrindo nova carga...", 60);
    try {
      const res = await rpc("abrir_carga", { p_transp: transp, p_tipo: tipo, p_conferente: conf });
      esconderProgresso();
      entrarNaCarga({ carga: { id: res.id, transp: res.transp, tipo: res.tipo }, bipes: [], progresso: [] }, conf);
      toast(`✨ Carga ${res.id} (${res.tipo}) aberta! Pode começar os bipes.`);
    } catch (e) { esconderProgresso(); alert("❌ " + mensagemErro(e)); }
  }

  function retomarDoModal(idCarga) {
    const conf = lerConferenteModal(); if (!conf) return;
    fecharModal();
    retomarCarga(idCarga, conf);
  }

  async function retomarCarga(idCarga, conf) {
    mostrarProgresso(`Recuperando carga ${idCarga}...`, 60);
    try {
      if (!setup.transps.length) await carregarSetup();
      const res = await rpc("recuperar_carga", { p_carga: idCarga });
      esconderProgresso();
      entrarNaCarga(res, conf);
      toast(`✅ Carga ${res.carga.id} recuperada: ${res.bipes.filter((b) => !b.filha).length} volumes na tela.${textoFaltas()}`);
    } catch (e) { esconderProgresso(); alert("❌ " + mensagemErro(e)); abrirModalCargas(); }
  }

  function entrarNaCarga(res, conf) {
    sessao = { idCarga: res.carga.id, transp: res.carga.transp, tipo: res.carga.tipo || "", conf };
    linhas = []; etiquetas = {}; progresso = {}; embalagemPendente = "";
    res.bipes.forEach((b) => linhas.unshift(linhaRecuperada(b, false)));
    res.progresso.forEach((p) => (progresso[p.batch] = p));
    marcarFaltasRecuperadas(res.progresso);
    if (paginaAtual === "bipagem") montarCarga($("conteudo")); else location.hash = "#/bipagem";
  }

  function linhaRecuperada(b, pendenteImpressao) {
    if (b.filha) return { id: novoId(), estado: "filha", batch: b.batch, nf: b.nf };
    return { id: novoId(), estado: "salvo", batch: b.batch, nf: b.nf, vol: b.vol, total: b.total, emb: b.emb, cub: b.cub,
             codigo: b.codigo, msg: "✅ Recuperado", impresso: !pendenteImpressao };
  }

  function atualizarInfoSessao() {
    const t = setup.transps.find((x) => x.nome === sessao.transp) || { ufs: [], restante: false, rota: "---" };
    $("bipSessao").innerHTML = `🆔 CARGA <b>${esc(sessao.idCarga)}</b> &nbsp;|&nbsp; 👤 ${esc(sessao.conf)} &nbsp;|&nbsp; 🚚 ${esc(sessao.transp)} &nbsp;|&nbsp;
      ${String(sessao.tipo).includes("AERE") ? "✈️" : "🛣️"} ${esc(sessao.tipo || "-")} &nbsp;|&nbsp; UFs: ${t.restante ? "DEMAIS UFs" : esc(t.ufs.join(", "))}
      &nbsp;|&nbsp; ROTA: ${esc(t.rota)} &nbsp;|&nbsp; 📐 CUBAGEM: ${setup.biparEmbalagem ? "EMBALAGEM" : "CLIENTE"}`;
  }

  function prepararProximaEmbalagem() {
    if (!naTela()) return;
    embalagemPendente = "";
    const emb = $("bipEmb"), bat = $("bipBatch");
    emb.value = ""; emb.classList.remove("hpe-ok");
    if (!setup.biparEmbalagem) { emb.disabled = true; bat.disabled = false; bat.focus(); return; }
    bat.disabled = true; emb.disabled = false; emb.focus();
  }
  // usado pela fila de impressão para devolver o foco ao campo certo
  window.focarCampoAtivo = () => {
    for (const id of ["bipEmb", "bipBatch", "etqBatch"]) {
      const el = $(id);
      if (el && !el.disabled && el.offsetParent !== null) { el.focus(); return; }
    }
  };

  // ==================================================================
  // BIPE
  // ==================================================================
  function lerEmbalagem() {
    const emb = $("bipEmb").value.trim().toUpperCase(); $("bipEmb").value = "";
    if (!emb) return;
    if (!/^C\d{5}$/.test(emb)) { toast("🚫 Embalagem inválida! Padrão: C + 5 números (Ex: C00015). Bipe a EMBALAGEM primeiro.", true); return; }
    embalagemPendente = emb;
    $("bipEmb").value = emb; $("bipEmb").classList.add("hpe-ok");
    $("bipEmb").disabled = true; $("bipBatch").disabled = false; $("bipBatch").focus();
  }

  function lerBatch() {
    const val = $("bipBatch").value.trim().toUpperCase(); $("bipBatch").value = "";
    if (!val) return;
    if (/^C\d{5}$/.test(val)) {
      toast(setup.biparEmbalagem ? "🚫 Isso é uma EMBALAGEM! Agora bipe a etiqueta HPE da caixa." : "🚫 Não precisa bipar a embalagem: bipe só a etiqueta HPE da caixa.", true);
      return;
    }
    const emb = setup.biparEmbalagem ? embalagemPendente : "";
    const l = { id: novoId(), idBipe: idBipe(), estado: "enviando", batch: limparBatch(val), emb: emb || "-",
                cub: setup.biparEmbalagem ? (parseInt(emb.replace(/\D/g, "")) || 0) / 1000 : null, msg: "Sincronizando..." };
    linhas.unshift(l);
    render();
    prepararProximaEmbalagem();
    enviarBipe(l);
  }

  // Envia a caixa para o banco. O id do bipe viaja junto: o reenvio não cria volume a mais
  async function enviarBipe(l) {
    l.enviadoEm = Date.now();
    let res;
    try {
      res = await rpc("bipar", { p_batch: l.batch, p_embalagem: l.emb === "-" ? "" : l.emb, p_carga: sessao.idCarga, p_conferente: sessao.conf, p_id_bipe: l.idBipe });
    } catch (e) {
      delete l.enviadoEm; delete l.reenvio;
      if (ehFalhaDeRede(e)) falhaDeEnvio(l);
      else { marcarErro(l, "❌ " + mensagemErro(e)); render(); }
      return;
    }
    tratarRetornoBipe(l, res);
  }

  // 🔄 Sem resposta: a caixa pode ou não ter sido salva. Fica laranja e o app reenvia sozinho
  function falhaDeEnvio(l) {
    if (l.estado === "salvo" || !linhas.includes(l)) return;
    const n = (l.tentativas || 0) + 1;
    delete l.enviadoEm; delete l.reenvio; delete l.refazer;
    l.estado = "pendente"; l.tentativas = n;
    l.proxima = Date.now() + Math.min(60000, 5000 * Math.pow(2, n - 1)); // 5s, 10s, 20s, 40s, depois de 1 em 1 min
    l.msg = `🔄 SEM RESPOSTA · Sincronizando de novo (tentativa ${n})...`;
    if (n === 1) toast(`🔄 Batch ${l.batch}: sem resposta do servidor. O app vai reenviar sozinho, não feche a janela.`, true);
    render();
  }

  function tratarRetornoBipe(l, res) {
    delete l.enviadoEm; delete l.reenvio;
    if (l.estado === "salvo" || !linhas.includes(l)) return; // resposta atrasada de um envio anterior
    if (res.progresso && (res.status === "OK" || progresso[res.progresso.batch])) progresso[res.progresso.batch] = res.progresso;

    // Qualquer recusa (fora da Base_BI, UF errada, excedente...) vira linha vermelha: sem alert para não travar a bipagem
    if (res.status !== "OK") {
      marcarErro(l, res.msg, l.estado === "erro");
      // Falta na base pode ser resolvida com a base atualizada: o app tenta de novo de tempos em tempos.
      // UF errada e caixa excedente são recusas de verdade e continuam vermelhas
      if (STATUS_REFAZER.includes(res.status)) { l.refazer = true; l.proxima = Date.now() + REENVIO_BASES_MS; }
      render();
      return;
    }

    const et = res.etiqueta;
    etiquetas[et.codigoBarras] = et;
    Object.assign(l, { estado: "salvo", nf: et.nf, vol: et.vol, total: et.total, codigo: et.codigoBarras, cub: res.cubVol, msg: res.msg });
    delete l.tentativas; delete l.proxima; delete l.refazer; delete l.tentavel;
    // O RESSINCRONIZAR pode já ter trazido esta caixa do banco: não deixa a linha duplicada
    linhas = linhas.filter((x) => x === l || x.codigo !== et.codigoBarras || x.estado === "filha");
    (res.filhas || []).forEach((f) => {
      if (!linhas.some((x) => x.estado === "filha" && x.batch === String(f.batch) && x.nf === String(f.nf)))
        linhas.unshift({ id: novoId(), estado: "filha", batch: String(f.batch), nf: String(f.nf) });
    });
    // ✅ Confirmado pelo banco: agora sim a etiqueta sai (no AUTO)
    if (modoImpressao === "AUTO") { enfileirarImpressao(et); l.impresso = true; }
    // Uma caixa confirmada mostra que a conexão voltou: as pendentes não precisam esperar a próxima tentativa
    linhas.forEach((x) => { if (x.estado === "pendente" && !x.enviadoEm) x.proxima = 0; });
    render();
  }

  function marcarErro(l, msg, silencioso = false) {
    Object.assign(l, { estado: "erro", msg, tentavel: true, nf: null, vol: null });
    delete l.tentativas; delete l.proxima; delete l.refazer;
    if (!silencioso) toast(msg, true);
  }

  // ==================================================================
  // REENVIO AUTOMÁTICO E PENDÊNCIAS (a cada 5 s, uma caixa por vez)
  // ==================================================================
  function verificarPendencias() {
    if (!sessao) return;
    if (naTela()) atualizarAvisoPendencias();
    if (revalidando) return;
    const agora = Date.now();
    linhas.forEach((l) => { if (l.enviadoEm && agora - l.enviadoEm > LIMITE_RESPOSTA_MS) falhaDeEnvio(l); });
    if (linhas.some((l) => l.reenvio)) return;
    let alvo = semSync().slice().reverse().find((l) => l.estado === "pendente" && !l.enviadoEm && agora >= (l.proxima || 0));
    if (!alvo && agora - ultimoReenvioBases >= INTERVALO_BASES_MS) {
      alvo = aguardandoBase().slice().reverse().find((l) => !l.enviadoEm && agora >= (l.proxima || 0));
      if (alvo) { ultimoReenvioBases = agora; alvo.proxima = agora + REENVIO_BASES_MS; }
    }
    if (!alvo) return;
    alvo.reenvio = true;
    enviarBipe(alvo);
  }
  setInterval(verificarPendencias, 5000);
  window.addEventListener("online", () => { linhas.forEach((l) => { if (l.estado === "pendente") l.proxima = 0; }); verificarPendencias(); });

  function atualizarAvisoPendencias() {
    const partes = [];
    const n1 = semSync().filter((l) => l.tentativas).length;
    if (n1) partes.push(`🔄 ${n1} caixa(s) sem confirmação do servidor. O app está reenviando: NÃO FECHE ESTA JANELA.`);
    const n2 = aguardandoBase().length;
    if (n2) partes.push(`🔴 ${n2} caixa(s) aguardando atualização das bases.`);
    const n3 = Object.values(progresso).filter((p) => batchesComFalta.has(p.batch) && p.bipados < p.total).length;
    if (n3) partes.push(`🔴 ${n3} Batch(es) com volume faltando no banco: veja o Andamento e bipe essas caixas de novo.`);
    const av = $("bipPendencias"); if (!av) return;
    av.textContent = partes.join("  ");
    av.classList.toggle("oculto", !partes.length);
  }

  // Conferência ao recuperar a carga: Batch salvo com menos volumes que o total fica vermelho no Andamento
  function marcarFaltasRecuperadas(lista) { batchesComFalta = new Set((lista || []).filter((p) => p.bipados < p.total).map((p) => p.batch)); }
  const textoFaltas = () => (batchesComFalta.size ? ` ⚠️ ${batchesComFalta.size} Batch(es) com volume faltando!` : "");
  // Ex.: "NF 1739036 vol 3, 5"
  function volumesFaltando(p) {
    return p.nfs.map((n) => {
      const usados = new Set(n.usados || []);
      const faltam = [];
      for (let v = 1; v <= n.total; v++) if (!usados.has(v)) faltam.push(v);
      return faltam.length ? `NF ${n.nf} vol ${faltam.join(", ")}` : "";
    }).filter((x) => x).join(" | ");
  }

  // 🚪 Avisa antes de fechar a janela/guia com caixa sem confirmação ou etiqueta sem imprimir
  window.temPendenciasBipagem = () => !!sessao && (semSync().length > 0 || aguardandoBase().length > 0 || linhasDoLote(false).length > 0);
  window.addEventListener("beforeunload", (e) => { if (window.temPendenciasBipagem()) { e.preventDefault(); e.returnValue = ""; } });

  // ==================================================================
  // DESENHO DA TABELA E DO ANDAMENTO
  // ==================================================================
  function render() {
    if (!naTela()) return;
    renderTabela();
    renderProgresso();
    atualizarAvisoPendencias();
    const n = linhasDoLote(false).length;
    $("bipLote").textContent = n ? `🖨️ IMPRIMIR LOTE (${n})` : "🖨️ IMPRIMIR LOTE";
  }

  function renderTabela() {
    const cubTxt = (l) => (l.cub > 0 || /^C\d{5}$/.test(String(l.emb || "").toUpperCase()) ? textoCubagem(l.cub) : "CLIENTE");
    const linhaHTML = (l) => {
      if (l.estado === "filha") return `<tr class="linha-filha"><td><b>${esc(l.batch)}</b></td><td><b>${esc(l.nf)}</b></td><td>0 / 0</td><td>-</td><td>-</td>
        <td class="mono">NF FILHA</td><td><b>🌟 NF FILHA (0 VOL)</b></td>
        <td style="text-align:center"><button class="botao perigo pequeno" data-acao="excluir" data-id="${l.id}" type="button">Excluir</button></td></tr>`;
      const cls = l.estado === "erro" ? "linha-erro" : l.estado === "pendente" ? "linha-pendente" : "";
      const corSt = l.estado === "salvo" ? "var(--ok)" : l.estado === "enviando" ? "var(--dourado-escuro)" : "";
      const acao = l.estado === "salvo"
        ? `<button class="botao pequeno" data-acao="imprimir" data-id="${l.id}" type="button" title="Reimprimir">🖨️</button>
           <button class="botao perigo pequeno" data-acao="excluir" data-id="${l.id}" type="button">Excluir</button>`
        : l.estado === "erro" ? `<button class="botao perigo pequeno" data-acao="excluir" data-id="${l.id}" type="button">Excluir</button>` : "";
      return `<tr class="${cls}"><td><b>${esc(l.batch)}</b></td><td>${l.nf ? `<b>${esc(l.nf)}</b>` : l.estado === "erro" ? "-" : "..."}</td>
        <td>${l.vol ? `${esc(l.vol)} / ${esc(l.total)}` : l.estado === "erro" ? "-" : "..."}</td>
        <td class="mono" style="color:var(--azul)"><b>${esc(l.emb || "-")}</b></td>
        <td style="color:var(--dourado-escuro);font-weight:700">${l.estado === "salvo" || l.cub != null ? cubTxt(l) : "CLIENTE"}</td>
        <td class="mono" style="font-size:11px">${esc(l.codigo || "-")}</td>
        <td style="font-weight:700;color:${corSt}">${esc(l.msg || "")}${l.estado === "salvo" && !l.impresso ? ' <span class="selo">a imprimir</span>' : ""}</td>
        <td style="text-align:center;white-space:nowrap">${acao}</td></tr>`;
    };
    $("bipTabela").innerHTML = `<table class="tabela"><thead><tr><th>ID Batch</th><th>NF</th><th>Vol</th><th>Embalagem</th><th>Cubagem</th>
        <th>Código etiqueta</th><th>Status</th><th style="text-align:center">Ação</th></tr></thead><tbody>
      ${linhas.length ? linhas.map(linhaHTML).join("") : `<tr><td class="vazio" colspan="8">Nenhuma caixa bipada nesta carga ainda.</td></tr>`}</tbody></table>`;
  }

  function renderProgresso() {
    const lista = Object.values(progresso);
    $("bipCardProg").classList.toggle("oculto", !lista.length);
    if (!lista.length) return;
    lista.sort((a, b) => (a.bipados >= a.total) - (b.bipados >= b.total)); // pendentes primeiro, completos no fim
    let volsTot = 0, volsLidos = 0, completos = 0;
    $("bipProgresso").innerHTML = `<table class="tabela"><thead><tr><th>ID Batch</th><th>Cliente</th><th>UF</th><th>NFs (bipado / total)</th>
        <th>Volumes</th><th style="text-align:center">Status</th><th style="text-align:center">Ação</th></tr></thead><tbody>
      ${lista.map((p) => {
        volsTot += p.total; volsLidos += p.bipados;
        const ok = p.total > 0 && p.bipados >= p.total;
        if (ok) completos++;
        const pct = p.total > 0 ? Math.min(100, Math.round((p.bipados / p.total) * 100)) : 0;
        const chips = p.nfs.map((n) => n.total === 0 ? `<span class="chip filha">NF ${esc(n.nf)}: FILHA</span>`
          : `<span class="chip ${n.bipados >= n.total ? "ok" : ""}">NF ${esc(n.nf)}: ${n.bipados}/${n.total}</span>`).join("");
        const comFalta = !ok && batchesComFalta.has(p.batch);
        const status = ok ? `<b style="color:var(--ok)">✅ COMPLETO</b>`
          : comFalta ? `<span>🔴 FALTAM ${p.total - p.bipados}<br><span style="font-size:11px">${esc(volumesFaltando(p))}</span></span>`
          : `<b style="color:var(--azul)">⏳ FALTAM ${p.total - p.bipados}</b>`;
        return `<tr class="${comFalta ? "linha-erro" : ""}"><td><b style="font-size:15px">${esc(p.batch)}</b></td>
          <td style="font-size:12px">${esc(p.cliente)}</td><td><b>${esc(p.uf)}</b></td><td>${chips}</td>
          <td><div style="font-weight:700;margin-bottom:4px">${p.bipados} / ${p.total}</div><div class="barra-hpe ${ok ? "ok" : ""}"><div style="width:${pct}%"></div></div></td>
          <td style="text-align:center">${status}</td>
          <td style="text-align:center"><button class="botao perigo pequeno" type="button" data-batch="${esc(p.batch)}" title="Exclui o Batch e todos os volumes dele desta carga">Excluir Batch</button></td></tr>`;
      }).join("")}</tbody></table>`;
    $("bipResumo").textContent = `${completos}/${lista.length} pedidos completos | ${volsLidos}/${volsTot} volumes`;
  }

  // ==================================================================
  // EXCLUSÃO, REIMPRESSÃO E RESSINCRONIZAR
  // (o app atual pede só confirmação para excluir; a carga conferida não perde volume)
  // ==================================================================
  function confirmar(texto) {
    if (confirm(texto)) return true;
    toast("⚠️ Exclusão cancelada.");
    return false;
  }

  async function removerLinha(l) {
    if (l.estado === "erro" && l.enviadoEm) { toast("⏳ Essa caixa está sendo consultada no servidor. Tente de novo em instantes."); return; }
    if (l.estado === "erro") { linhas = linhas.filter((x) => x !== l); render(); toast("🗑️ Linha descartada (não estava salva). Retire a caixa do carregamento!"); return; }
    if (l.estado === "filha") {
      if (!confirmar(`Excluir a NF filha ${l.nf} da carga ${sessao.idCarga}?`)) return;
      mostrarProgresso("Excluindo NF filha...", 50);
      try {
        const ok = await rpc("excluir_filha", { p_carga: sessao.idCarga, p_batch: l.batch, p_nf: l.nf });
        esconderProgresso();
        linhas = linhas.filter((x) => x !== l); render();
        toast(ok ? `🗑️ NF filha ${l.nf} excluída da carga.` : "⚠️ NF filha não estava no banco, removida da tela.");
      } catch (e) { esconderProgresso(); alert("⛔ NÃO FOI POSSÍVEL EXCLUIR:\n\n" + mensagemErro(e)); }
      return;
    }
    if (l.estado !== "salvo") { toast("⏳ Aguarde a sincronização dessa caixa."); return; }
    if (!confirmar(`Excluir o volume ${l.codigo} da carga ${sessao.idCarga}?`)) return;
    mostrarProgresso("Excluindo...", 50);
    try {
      const res = await rpc("excluir_volume", { p_codigo: l.codigo });
      esconderProgresso();
      linhas = linhas.filter((x) => x !== l);
      delete etiquetas[l.codigo];
      if (res.progresso) progresso[res.progresso.batch] = res.progresso;
      // Sem nenhum volume salvo desse Batch nesta carga, ele sai do andamento (e as filhas dele saem da tela, como no banco)
      if (!linhas.some((x) => x.batch === l.batch && x.estado === "salvo")) {
        delete progresso[l.batch];
        linhas = linhas.filter((x) => !(x.estado === "filha" && x.batch === l.batch));
      }
      render();
      toast(res.ok ? "🗑️ Excluído!" : "⚠️ Volume não estava no banco, removido da tela.");
    } catch (e) { esconderProgresso(); alert("⛔ NÃO FOI POSSÍVEL EXCLUIR:\n\n" + mensagemErro(e)); }
  }

  async function removerBatch(batch) {
    if (semSync().some((l) => l.batch === batch)) { toast("⏳ Esse Batch tem caixa sincronizando. Aguarde para excluir."); return; }
    if (!confirmar(`Excluir o BATCH ${batch} inteiro (todos os volumes e NFs filhas dele) da carga ${sessao.idCarga}?`)) return;
    mostrarProgresso(`Excluindo o Batch ${batch} da carga...`, 50);
    try {
      const res = await rpc("excluir_batch", { p_carga: sessao.idCarga, p_batch: batch });
      esconderProgresso();
      linhas.filter((l) => l.batch === batch).forEach((l) => delete etiquetas[l.codigo]);
      linhas = linhas.filter((l) => l.batch !== batch);
      delete progresso[batch];
      render();
      toast(`🗑️ Batch ${batch} excluído: ${res.volumes} volume(s) e ${res.filhas} NF filha(s). Retire as caixas da carga!`);
      prepararProximaEmbalagem();
    } catch (e) { esconderProgresso(); alert("⛔ NÃO FOI POSSÍVEL EXCLUIR O BATCH:\n\n" + mensagemErro(e)); }
  }

  // 🧹 LIMPAR TELA: só a tela (dados continuam no banco) ou tela + apagar tudo da carga no banco
  async function limparTelaBipagem() {
    if (!linhas.length) { toast("A tela já está limpa."); return; }
    if (semSync().length) { toast("⏳ Ainda há caixas sincronizando. Aguarde para limpar a tela."); return; }
    if (confirm("🧹 LIMPAR APENAS A TELA?\n\nOs volumes continuam salvos na carga (o RESSINCRONIZAR traz tudo de volta).\n\n[OK] = Limpar só a tela\n[Cancelar] = Ver opção de apagar também do banco")) {
      limparSoTela(); toast("🧹 Tela limpa. Os volumes continuam salvos na carga."); return;
    }
    if (!confirm(`⚠️ ATENÇÃO: APAGAR DO BANCO tudo o que foi bipado na carga ${sessao.idCarga}?\n\nTodos os volumes e NFs filhas saem da carga (a carga continua aberta, vazia).\n\n[OK] = Apagar tudo\n[Cancelar] = Não fazer nada`)) return;
    if (!confirmar(`Excluir TUDO o que foi bipado nesta carga da carga ${sessao.idCarga}?`)) return;
    mostrarProgresso(`Apagando os bipes da carga ${sessao.idCarga}...`, 50);
    try {
      const res = await rpc("apagar_bipes", { p_carga: sessao.idCarga });
      esconderProgresso();
      limparSoTela();
      toast(`🗑️ Carga ${sessao.idCarga} zerada: ${res.volumes} volume(s) e ${res.filhas} NF filha(s) apagados.`);
    } catch (e) { esconderProgresso(); alert("⛔ NÃO FOI POSSÍVEL APAGAR:\n\n" + mensagemErro(e)); }
  }
  function limparSoTela() { linhas = []; etiquetas = {}; progresso = {}; batchesComFalta = new Set(); render(); prepararProximaEmbalagem(); }

  async function buscarEtiqueta(codigo) {
    if (etiquetas[codigo]) return etiquetas[codigo];
    const res = await rpc("etiqueta_por_codigo", { p_codigo: codigo });
    if (res.erro) throw new Error(res.erro);
    etiquetas[codigo] = res.etiqueta;
    return res.etiqueta;
  }

  async function reimprimirLinha(l) {
    try {
      const et = await buscarEtiqueta(l.codigo);
      enfileirarImpressao(et); l.impresso = true; render();
      toast("🖨️ Reimpressão enviada!");
    } catch (e) { toast("❌ " + mensagemErro(e), true); }
  }

  // ⚡ RESSINCRONIZAR: recarrega o que está salvo e tenta de novo as linhas vermelhas (o banco consulta as bases na hora)
  async function recarregarDoBanco() {
    revalidando = true; // o reenvio automático espera terminar
    mostrarProgresso("Recarregando do banco...", 30);
    try {
      await carregarSetup();
      if (naTela()) atualizarInfoSessao();
      const res = await rpc("recuperar_carga", { p_carga: sessao.idCarga });
      const pendImpressao = new Set(linhasDoLote(false).map((l) => l.codigo)); // não perde as etiquetas que faltam imprimir
      // Caixa ainda sem confirmação continua na tela: o reenvio dela decide se já estava salva
      const fica = linhas.filter((l) => l.estado === "erro" || l.estado === "enviando" || l.estado === "pendente");
      const codigosFica = new Set(fica.map((l) => l.codigo).filter((c) => c));
      const doBanco = res.bipes.filter((b) => b.filha || !codigosFica.has(b.codigo)).map((b) => linhaRecuperada(b, pendImpressao.has(b.codigo))).reverse();
      linhas = fica.concat(doBanco);
      progresso = {};
      res.progresso.forEach((p) => (progresso[p.batch] = p));
      marcarFaltasRecuperadas(res.progresso);
      render();
      const qtdSalvos = res.bipes.filter((b) => !b.filha).length;
      const [tentadas, liberadas] = await revalidarLinhasVermelhas();
      esconderProgresso();
      toast(`⚡ ${qtdSalvos} volumes sincronizados${tentadas ? ` | ${liberadas} de ${tentadas} linha(s) vermelha(s) liberada(s)` : ""}.${textoFaltas()}`);
    } catch (e) { esconderProgresso(); toast("❌ Erro: " + mensagemErro(e), true); }
    finally { revalidando = false; render(); prepararProximaEmbalagem(); }
  }

  // Tenta de novo, uma por uma (da mais antiga para a mais nova), as linhas vermelhas
  async function revalidarLinhasVermelhas() {
    const lista = linhas.filter((l) => l.estado === "erro" && l.tentavel && !l.enviadoEm && (l.emb !== "-" || !setup.biparEmbalagem)).reverse();
    let liberadas = 0;
    for (let i = 0; i < lista.length; i++) {
      mostrarProgresso(`Revalidando linhas vermelhas nas bases (${i + 1}/${lista.length})...`, 40 + Math.round((55 * (i + 1)) / lista.length));
      lista[i].msg = "Revalidando..."; render();
      await enviarBipe(lista[i]);
      if (lista[i].estado === "salvo") liberadas++;
    }
    return [lista.length, liberadas];
  }

  // ==================================================================
  // IMPRESSÃO EM LOTE (MODO MANUAL)
  // ==================================================================
  // Pendente = caixa salva cuja etiqueta ainda não saiu. todas = true pega também as já impressas
  function linhasDoLote(todas) {
    return linhas.filter((l) => l.estado === "salvo" && l.codigo && (todas || !l.impresso)).reverse(); // da mais antiga para a mais nova
  }

  async function imprimirLote() {
    let lote = linhasDoLote(false);
    if (!lote.length) {
      const todas = linhasDoLote(true);
      if (!todas.length) { toast("⚠️ Nenhuma caixa salva na tela para imprimir!", true); return; }
      if (!confirm(`Não há etiquetas pendentes.\n\nReimprimir TODAS as ${todas.length} etiquetas da tela?`)) return;
      lote = todas;
    } else if (!confirm(`Imprimir ${lote.length} etiqueta(s) pendente(s) agora?`)) return;

    // Caixas recuperadas do banco não têm a etiqueta na memória: baixa do banco, uma por uma
    const faltam = lote.filter((l) => !etiquetas[l.codigo]);
    for (let i = 0; i < faltam.length; i++) {
      mostrarProgresso(`Preparando lote... (${i + 1}/${faltam.length})`, Math.round((i / faltam.length) * 100));
      try { await buscarEtiqueta(faltam[i].codigo); } catch (e) { /* segue: avisa no fim */ }
    }
    if (faltam.length) esconderProgresso();
    let enviadas = 0;
    lote.forEach((l) => { const et = etiquetas[l.codigo]; if (!et) return; enfileirarImpressao(et); l.impresso = true; enviadas++; });
    render();
    const falharam = lote.length - enviadas;
    toast(`🖨️ Lote de ${enviadas} etiqueta(s) enviado para a impressora` + (falharam ? ` | ${falharam} não encontrada(s): use o 🖨️ da linha` : "") + ".");
  }

  // ==================================================================
  // CONFERÊNCIA E SAÍDA
  // ==================================================================
  async function conferirCarga() {
    if (!linhas.length) { toast("⚠️ Nenhum volume bipado!", true); return; }
    if (semSync().length) { toast("⏳ Aguarde o salvamento de todas as caixas!", true); return; }
    const vermelhas = linhas.filter((l) => l.estado === "erro").length;
    if (vermelhas) { alert(`⛔ CONFERÊNCIA BLOQUEADA!\n\nExistem ${vermelhas} linha(s) em VERMELHO.\nRetire essas caixas do carregamento e exclua as linhas para poder conferir.`); return; }
    if (!confirm(`Conferir a carga ${sessao.idCarga} (${sessao.transp}) e gerar o ID de carregamento?`)) return;
    mostrarProgresso("Conferindo volumes x pedidos...", 80);
    try {
      const res = await rpc("conferir", { p_carga: sessao.idCarga });
      esconderProgresso();
      if (res.status === "OK") {
        alert(`✅ CARGA ${sessao.idCarga} CONFERIDA!\n\nID DE CARREGAMENTO: ${res.id}\n\nPedidos (Batch): ${res.batches}\nVolumes: ${res.qtd}`);
        encerrarSessao();
      } else if (res.status === "DIVERGENCIA") abrirModalDivergencia(res.dados);
      else alert("⚠️ " + res.msg);
    } catch (e) { esconderProgresso(); alert("❌ ERRO: " + mensagemErro(e)); }
  }

  function abrirModalDivergencia(dados) {
    const modal = abrirModal("🛑 Conferência bloqueada!", `
      <p style="margin:0 0 14px;font-size:15px">Os pedidos abaixo não batem com a quantidade de volumes que o Batch pede:</p>
      <div class="tabela-caixa" style="max-height:340px"><table class="tabela"><thead><tr><th>ID Batch</th><th>Cliente</th>
        <th style="text-align:center">Esperado</th><th style="text-align:center">Lido</th><th>Pendência</th></tr></thead><tbody>
        ${dados.map((d) => `<tr><td><b style="font-size:15px">${esc(d.batch)}</b></td><td style="font-size:12px">${esc(d.cliente)}</td>
          <td style="text-align:center">${esc(d.esperado)}</td><td style="text-align:center">${esc(d.lidos)}</td>
          <td style="color:var(--erro);font-weight:700;font-size:12px">${esc(d.faltantes)}</td></tr>`).join("")}</tbody></table></div>
      <button class="botao perigo largo" id="divFechar" type="button" style="margin-top:18px;height:52px">FECHAR E CONTINUAR BIPANDO</button>`, 860);
    modal.querySelector("#divFechar").addEventListener("click", () => { fecharModal(); prepararProximaEmbalagem(); });
  }

  async function sairDaCarga() {
    const n = semSync().length;
    if (n && !confirm(`⚠️ ${n} caixa(s) ainda NÃO foram confirmadas pelo servidor.\n\nSe sair agora, elas podem ficar fora da carga e precisarão ser bipadas de novo.\n\n[OK] = Sair mesmo assim\n[Cancelar] = Ficar e aguardar`)) return;
    const qtd = salvas().length;
    if (qtd === 0) {
      // Carga sem nenhum volume: oferece cancelar para não poluir a lista de cargas em andamento
      if (confirm(`A carga ${sessao.idCarga} está VAZIA.\n\n[OK] = Cancelar esta carga\n[Cancelar] = Só sair (ela continua em andamento)`)) {
        const id = sessao.idCarga;
        rpc("cancelar_carga_vazia", { p_carga: id })
          .then((ok) => toast(ok ? `🗑️ Carga ${id} cancelada.` : "⚠️ A carga já tem volumes no banco, continua em andamento."))
          .catch((e) => toast(mensagemErro(e), true));
      }
    } else if (!confirm(`Sair da carga ${sessao.idCarga}?\n\nOs ${qtd} volumes continuam salvos e a carga pode ser retomada pelo ID em "INICIAR BIPAGEM".`)) return;
    encerrarSessao();
  }

  function encerrarSessao() {
    sessao = null; linhas = []; etiquetas = {}; progresso = {}; batchesComFalta = new Set(); embalagemPendente = "";
    location.hash = "#/inicio";
  }

  return { abrir };
})();
