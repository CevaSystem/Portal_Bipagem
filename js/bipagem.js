// =====================================================================
// BIPAGEM – motor único da Saída GM e da Rota Preta
// Mesmo fluxo do app atual (Entrada.html / Entrada_Preta.html):
//  * bipa o MAPA (ex.: 0010969189-6 = 6 volumes) e depois os VOLUMES (8 ou 10 números);
//  * Saída GM: o volume vai para o mapa em foco (clicar no card muda o foco);
//  * Rota Preta: o volume vai para o primeiro mapa incompleto (cascata), onda sempre PRETA;
//  * salva em lote a cada 1,5s; o que falha fica em vermelho e é reenviado sozinho;
//  * cópia local no navegador (se a internet ou a página cair, os bipes voltam no CONTINUAR);
//  * só um operador por carga (trava renovada a cada 2 min).
// =====================================================================
function criarTelaBipagem(cfg) {
  const REGEX_MAPA = /^\d{5,20}-\d{1,4}$/;
  const REGEX_VOLUME = /^(\d{8}|\d{10})$/;
  const CHAVE_LOCAL = "appgm_pendentes_" + cfg.tipo;
  const P = cfg.id;                       // prefixo dos ids desta tela
  const el = (s) => document.getElementById(P + s);

  // ---------- Estado (fica na memória mesmo trocando de página) ----------
  let carga = null;          // { id, codigo }
  let abrindoCarga = null;   // promessa enquanto o banco gera o ID
  let bipes = [];            // { id, cod, mapaRef, valido, statusBD: FILA|GRAVANDO|OK|ERRO, msg, bipado_em, tempoEnvio, hora }
  let fila = [];             // ids aguardando envio
  let mapas = {};            // { "0010969189-6": { meta: 6, lidos: 0 } }
  let ordemMapas = [];       // ordem em que os mapas entraram
  let mapaFoco = null;       // Saída GM: mapa que recebe os bipes
  let cabecalho = { operador: "", galpao: "", onda: cfg.ondaFixa || "" };
  let config = null;         // ondas e galpões
  let timerLote = null, pingTrava = null, watchdog = null;
  let mapaParaExcluir = null;

  // ---------- Tela ----------
  function abrir(conteudo) {
    conteudo.innerHTML = `
      <div class="topo">
        <div><h1>${cfg.icone} ${esc(cfg.titulo)}</h1><p>${esc(cfg.sub)}</p></div>
        <div class="fichas">
          <button class="botao pequeno dourado oculto" id="${P}Ressinc" type="button">🔄 REPROCESSAR ERROS</button>
          <button class="botao pequeno claro btn-lider" id="${P}Lider" type="button">🔒 DIGITAR (LÍDER)</button>
          <button class="botao pequeno perigo" id="${P}Limpar" type="button">🧹 LIMPAR TELA</button>
        </div>
      </div>
      <div class="cartao bip-cartao" style="border-left:6px solid ${cfg.corTema}">
        <div class="bip-cab ${cfg.ondaFixa ? "dois" : ""}">
          <div class="campo"><label for="${P}Operador">Conferente</label><input class="entrada" id="${P}Operador" autocomplete="off"></div>
          <div class="campo"><label for="${P}Galpao">Galpão</label><select class="entrada" id="${P}Galpao"><option value="">Carregando...</option></select></div>
          ${cfg.ondaFixa ? "" : `<div class="campo"><label for="${P}Onda">Onda (cor)</label><select class="entrada" id="${P}Onda" style="font-weight:700"><option value="">Carregando...</option></select></div>`}
        </div>
        <div class="bip-totais oculto" id="${P}Totais">
          <div>🗺️ MAPAS <b id="${P}TotMapas">0</b></div>
          <div>📦 VOLUMES <b id="${P}TotLidos" style="color:var(--ok)">0</b> <span>/ <span id="${P}TotMeta">0</span></span></div>
          <div class="bip-carga" id="${P}Carga"></div>
        </div>
        <div class="bip-mapas oculto" id="${P}Mapas"></div>
        <div class="bip-area">
          <input class="entrada bip-input" id="${P}Input" placeholder="${esc(cfg.placeholder)}" style="border-color:${cfg.corTema}">
          <button class="botao bip-finalizar" id="${P}Finalizar" type="button">🏁 CONFERIR E FINALIZAR CARREGAMENTO</button>
        </div>
      </div>
      <div class="barra-tabela" style="margin:18px 0 8px">
        <input class="entrada" id="${P}Filtro" placeholder="🔍 Buscar código, mapa ou status..." style="height:38px;width:320px;max-width:100%">
        <button class="botao pequeno claro" id="${P}Excel" type="button">⬇ Excel</button>
      </div>
      <div class="tabela-caixa"><table class="tabela bip-tabela"><thead><tr><th>Hora</th><th>Código</th><th>${cfg.cascata ? "Mapa (auto-alocado)" : "Mapa vinculado"}</th><th>Status</th><th style="text-align:center">Ação</th></tr></thead>
        <tbody id="${P}Tbody"></tbody></table></div>

      <div class="bip-alerta oculto" id="${P}Alerta">
        <div class="bip-alerta-caixa">
          <div style="font-size:48px">🛑</div>
          <h2 id="${P}AlertaTitulo">Atenção!</h2>
          <p id="${P}AlertaTexto"></p>
          <input class="entrada bip-input bip-input-alerta" id="${P}AlertaInput" placeholder="BIPE AQUI PARA CONTINUAR...">
          <button class="botao largo" id="${P}AlertaOk" type="button" style="background:var(--erro);height:54px;font-size:17px">ENTENDI (ou aperte Enter)</button>
        </div>
      </div>`;

    // Eventos
    const inp = el("Input");
    ligarTravaDigitacao(inp);
    inp.addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); const v = inp.value; inp.value = ""; tratarBipe(v); } });
    const inpA = el("AlertaInput");
    ligarTravaDigitacao(inpA);
    inpA.addEventListener("keydown", (e) => {
      if (!ehTeclaEnter(e)) return;
      e.preventDefault();
      const v = inpA.value.trim(); inpA.value = "";
      fecharAlerta();
      if (v) tratarBipe(v);       // bipou com o alerta aberto: fecha e já processa
    });
    el("AlertaOk").addEventListener("click", fecharAlerta);
    el("Operador").addEventListener("input", (e) => { e.target.value = limparNomeConferente(e.target.value); cabecalho.operador = e.target.value.trim(); });
    el("Galpao").addEventListener("change", (e) => (cabecalho.galpao = e.target.value));
    if (!cfg.ondaFixa) el("Onda").addEventListener("change", (e) => { cabecalho.onda = e.target.value; pintarOnda(); });
    el("Finalizar").addEventListener("click", finalizar);
    el("Limpar").addEventListener("click", abrirLimpar);
    el("Ressinc").addEventListener("click", ressincronizar);
    el("Lider").addEventListener("click", () => alternarDigitacaoLider(P + "Input"));
    el("Filtro").addEventListener("input", filtrarTabela);
    el("Excel").addEventListener("click", exportar);
    el("Mapas").addEventListener("click", (ev) => {
      const x = ev.target.closest("[data-excluir]");
      if (x) { ev.stopPropagation(); prepararExclusaoMapa(ordemMapas[Number(x.dataset.excluir)]); return; }
      const c = ev.target.closest("[data-mapa]");
      if (c && !cfg.cascata) forcarFoco(ordemMapas[Number(c.dataset.mapa)]);
    });
    el("Tbody").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-remover]");
      if (b) removerBipe(b.dataset.remover);
    });
    atualizarBotoesLider();

    if (!cabecalho.operador && perfilAtual) cabecalho.operador = limparNomeConferente(perfilAtual.nome).trim();
    carregarConfig().then(() => { redesenharTudo(); if (!carga) procurarCargasAbertas(); });
    clearInterval(watchdog);
    watchdog = setInterval(caoDeGuarda, 5000);
    window.addEventListener("beforeunload", avisoSaida);
    setTimeout(() => inp.focus(), 50);
  }

  function sair() {
    // A carga continua na memória (e travada) ao trocar de página, igual ao app atual.
    window.removeEventListener("beforeunload", avisoSaida);
  }
  function avisoSaida(e) {
    if (bipes.some((b) => b.valido && b.statusBD !== "OK")) { e.preventDefault(); e.returnValue = ""; }
  }

  async function carregarConfig() {
    if (!config) {
      try { config = await rpc("bip_configuracoes"); }
      catch (e) { toast(mensagemErro(e), true); config = { ondas: [], galpoes: [] }; }
    }
    if (!document.body.contains(el("Galpao"))) return;
    el("Galpao").innerHTML = `<option value="">Selecione o galpão...</option>` + config.galpoes.map((g) => `<option>${esc(g)}</option>`).join("");
    if (!cfg.ondaFixa) el("Onda").innerHTML = `<option value="">Selecione a onda...</option>` +
      config.ondas.map((o) => `<option>${esc(o.nome)}</option>`).join("");
  }

  function corDaOnda(nome) { const o = config && config.ondas.find((x) => x.nome === nome); return o ? o.cor : "#1b2433"; }
  function pintarOnda() { if (!cfg.ondaFixa && el("Onda")) el("Onda").style.color = cabecalho.onda ? corDaOnda(cabecalho.onda) : ""; }

  // Redesenha a tela inteira a partir do estado (ao abrir a página ou depois de recuperar)
  function redesenharTudo() {
    if (!el("Operador")) return;
    el("Operador").value = cabecalho.operador;
    el("Galpao").value = cabecalho.galpao;
    if (!cfg.ondaFixa) el("Onda").value = cabecalho.onda;
    pintarOnda();
    travarCabecalho(ordemMapas.length > 0);
    el("Tbody").innerHTML = bipes.slice().reverse().map(linhaHTML).join("");
    destacarDuplicados();
    renderizarCards();
    verificarBotaoRessinc();
  }

  function travarCabecalho(sim) {
    ["Operador", "Galpao", "Onda"].forEach((s) => { if (el(s)) el(s).disabled = sim; });
  }

  // ---------- Alerta travante (som + janela que captura o próximo bipe) ----------
  function mostrarAlerta(titulo, texto) {
    emitirBeepErro();
    if (!el("Alerta")) { toast(`${titulo}: ${texto}`, true); return; }
    el("AlertaTitulo").textContent = titulo;
    el("AlertaTexto").textContent = texto;
    el("Alerta").classList.remove("oculto");
    el("AlertaInput").value = "";
    setTimeout(() => { el("AlertaInput").focus(); el("AlertaInput").blur(); el("AlertaInput").focus(); }, 100);
  }
  function fecharAlerta() {
    if (!el("Alerta")) return;
    el("Alerta").classList.add("oculto");
    el("Input").focus();
  }

  // ---------- Bipe ----------
  function tratarBipe(valor) {
    const cod = String(valor || "").trim().toUpperCase();
    if (!cod) return;
    if (!cabecalho.operador || !cabecalho.galpao || !cabecalho.onda) {
      mostrarAlerta("Campos obrigatórios", cfg.ondaFixa ? "Preencha o Conferente e o Galpão antes de iniciar!" : "Preencha o Conferente, Galpão e a Onda (Cor) antes de começar a bipar!");
      return;
    }
    if (cod.includes("-")) {
      if (REGEX_MAPA.test(cod)) processarMapa(cod);
      else mostrarAlerta("MAPA INVÁLIDO!", `O código "${cod}" contém um traço, mas não é um formato de Mapa válido.\n\nUse o padrão correto (Ex: 000000000-00).`);
      return;
    }
    if (!REGEX_VOLUME.test(cod)) {
      mostrarAlerta("CÓDIGO INVÁLIDO!", `O código lido "${cod}" está fora do padrão.\nEle deve conter exatamente 8 ou 10 NÚMEROS e nenhum caractere especial.`);
      return;
    }
    processarVolume(cod);
  }

  function processarMapa(mapaRaw) {
    const meta = parseInt(mapaRaw.split("-")[1], 10);
    if (!(meta > 0)) { mostrarAlerta("Mapa inválido", "O código bipado não possui uma quantidade válida no final."); return; }
    travarCabecalho(true);

    // mesmo mapa já na tela com outro formato (com/sem zeros): usa o card que já existe
    const jaNaTela = ordemMapas.find((k) => normalizarCodigo(k) === normalizarCodigo(mapaRaw));
    if (jaNaTela) mapaRaw = jaNaTela;
    let novo = false;
    if (!mapas[mapaRaw]) { mapas[mapaRaw] = { meta, lidos: 0 }; ordemMapas.push(mapaRaw); novo = true; }
    mapaFoco = mapaRaw;

    garantirCarga();
    renderizarCards();

    // aviso imediato: mapa já é de outra carga?
    if (novo) {
      const conferido = mapaRaw;
      const checar = async () => {
        await abrindoCarga;
        const r = await rpc("bip_verificar_mapa", { p_mapa: conferido, p_carga_id: carga ? carga.id : null });
        if (!r || !r.duplicado) return;
        if (mapas[conferido] && mapas[conferido].lidos === 0 && !bipes.some((b) => b.mapaRef === conferido)) {
          removerMapaDaTela(conferido);
        }
        mostrarAlerta("MAPA JÁ UTILIZADO!", `O mapa ${conferido} já foi bipado na carga ${r.idCarga} (${r.status}).\n\nUm mapa não pode estar em duas cargas.`);
      };
      checar().catch(() => {});
    }
  }

  // Abre a carga no banco no primeiro mapa (gera o ID GM-xxxx e já trava para este operador)
  function garantirCarga() {
    if (carga || abrindoCarga) return abrindoCarga;
    abrindoCarga = rpc("bip_abrir_carga", { p_tipo: cfg.tipo, p_operador: cabecalho.operador, p_token: tokenSessao() })
      .then((c) => {
        carga = c;
        moverPendentesLocais("TEMP", c.codigo);
        iniciarPing();
        mostrarCodigoCarga();
        if (fila.length) agendarLote(200);
      })
      .catch((e) => { mostrarAlerta("Sem conexão", "Não foi possível abrir a carga no servidor: " + mensagemErro(e) + "\nOs bipes ficam guardados; bipe de novo quando a conexão voltar."); })
      .finally(() => { abrindoCarga = null; });
    return abrindoCarga;
  }
  function iniciarPing() {
    clearInterval(pingTrava);
    pingTrava = setInterval(() => { if (carga) rpc("bip_trava", { p_carga_id: carga.id, p_operador: cabecalho.operador, p_token: tokenSessao() }).catch(() => {}); }, 120000);
  }
  function mostrarCodigoCarga() { if (el("Carga")) el("Carga").innerHTML = carga ? `Carga <b>${esc(carga.codigo)}</b>` : ""; }

  // Mapa que vai receber o próximo volume
  function mapaAlvo() {
    if (cfg.cascata) return ordemOrdenadaCascata().find((m) => mapas[m].lidos < mapas[m].meta) || null;
    return mapaFoco;
  }
  function ordemOrdenadaCascata() {
    return ordemMapas.slice().sort((a, b) => {
      const ia = mapas[a].lidos < mapas[a].meta ? 0 : 1, ib = mapas[b].lidos < mapas[b].meta ? 0 : 1;
      return ia !== ib ? ia - ib : a.localeCompare(b);
    });
  }

  function processarVolume(cod) {
    if (!ordemMapas.length || (!cfg.cascata && !mapaFoco)) {
      mostrarAlerta("FALTA O MAPA!", cfg.cascata ? "Bipe pelo menos um Mapa antes de iniciar os volumes." : "Você precisa bipar um MAPA DE CARREGAMENTO antes de bipar os volumes.");
      return;
    }
    if (bipes.some((b) => normalizarCodigo(b.cod) === normalizarCodigo(cod))) {
      mostrarAlerta("DUPLICIDADE", `O volume ${cod} já foi bipado!`);
      return;
    }
    const alvo = mapaAlvo();
    if (!alvo) { mostrarAlerta("MAPAS LOTADOS!", "Todos os mapas atuais já estão cheios.\n\nBIPE UM NOVO MAPA para continuar."); return; }
    if (!cfg.cascata && mapas[alvo].lidos >= mapas[alvo].meta) {
      mostrarAlerta("MAPA COMPLETO!", `O mapa ${alvo} já atingiu ${mapas[alvo].meta} volumes.\n\nBIPE O PRÓXIMO MAPA para continuar.`);
      return;
    }

    const agora = new Date();
    const b = { id: "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), cod, mapaRef: alvo, valido: true,
      statusBD: "FILA", bipado_em: agora.toISOString(), hora: agora.toLocaleTimeString("pt-BR") };
    bipes.push(b);
    mapas[alvo].lidos++;
    guardarLocal(b);
    fila.push(b.id);
    if (el("Tbody")) el("Tbody").insertAdjacentHTML("afterbegin", linhaHTML(b));
    renderizarCards();

    // reenvia junto os que falharam antes (auto-ressincronização)
    bipes.filter((x) => x.valido && x.statusBD === "ERRO").forEach((x) => { x.statusBD = "FILA"; x.msg = "⏳ Retentando..."; fila.push(x.id); atualizarLinha(x); });
    verificarBotaoRessinc();
    agendarLote(1500);
  }

  // ---------- Envio em lote ----------
  function agendarLote(ms) { clearTimeout(timerLote); timerLote = setTimeout(enviarLote, ms); }

  async function enviarLote() {
    if (!fila.length) return;
    if (!carga) { garantirCarga(); agendarLote(1000); return; }
    const ids = [...new Set(fila)]; fila = [];
    const lote = ids.map((id) => bipes.find((b) => b.id === id)).filter((b) => b && b.valido);
    if (!lote.length) return;
    lote.forEach((b) => { b.statusBD = "GRAVANDO"; b.tempoEnvio = Date.now(); b.msg = null; atualizarLinha(b); });
    const itens = lote.map((b) => ({ cod: b.cod, mapa: b.mapaRef, bipado_em: b.bipado_em, operador: cabecalho.operador,
      onda: cabecalho.onda, galpao: cabecalho.galpao }));
    let res;
    try { res = await rpc("bip_salvar_lote", { p_carga_id: carga.id, p_itens: itens }); }
    catch (e) {
      const msg = /finalizada/.test(e.message || "") ? "❌ CARGA JÁ FINALIZADA" : "❌ FALHA DE REDE";
      lote.forEach((b) => { if (b.statusBD === "GRAVANDO") { b.statusBD = "ERRO"; b.msg = msg; atualizarLinha(b); } });
      verificarBotaoRessinc();
      return;
    }
    const mapasRecusados = new Set(), volumesRecusados = [];
    lote.forEach((b) => {
      if (!bipes.includes(b)) return;                    // foi removido enquanto gravava
      const md = res.mapasDuplicados.find((m) => m.cod === b.cod);
      const dp = res.duplicados.find((d) => d.cod === b.cod);
      if (md) {
        recusar(b, `❌ MAPA JÁ USADO NA ${md.idCarga}`);
        mapasRecusados.add(`${md.mapa} (carga ${md.idCarga})`);
      } else if (dp) {
        recusar(b, dp.idCarga ? `❌ DUPLICADO NA BASE (${dp.idCarga})` : "❌ DUPLICADO NA BASE");
        volumesRecusados.push(dp.idCarga ? `${b.cod} (carga ${dp.idCarga})` : b.cod);
      } else {
        b.statusBD = "OK"; b.msg = null; atualizarLinha(b); tirarLocal(b.id);
      }
    });
    renderizarCards();
    verificarBotaoRessinc();
    if (mapasRecusados.size) mostrarAlerta("MAPA JÁ UTILIZADO!", `Estes mapas já pertencem a outra carga e os volumes NÃO foram salvos:\n${[...mapasRecusados].join("\n")}\n\nExclua o mapa da tela (botão ✖ no card).`);
    else if (volumesRecusados.length) mostrarAlerta("VOLUME JÁ EXISTE NA BASE!", `Estes volumes já foram bipados (em outra carga ou em outro dia) e NÃO foram salvos:\n${volumesRecusados.join("\n")}`);
  }

  function recusar(b, msg) {
    b.statusBD = "ERRO"; b.valido = false; b.msg = msg;
    if (mapas[b.mapaRef] && mapas[b.mapaRef].lidos > 0) mapas[b.mapaRef].lidos--;
    tirarLocal(b.id);
    atualizarLinha(b);
  }

  function caoDeGuarda() {
    let achou = false;
    bipes.forEach((b) => {
      if (b.statusBD === "GRAVANDO" && Date.now() - b.tempoEnvio > 20000) { b.statusBD = "ERRO"; b.msg = "❌ TEMPO ESGOTADO"; atualizarLinha(b); achou = true; }
    });
    if (achou) verificarBotaoRessinc();
  }
  function verificarBotaoRessinc() { if (el("Ressinc")) el("Ressinc").classList.toggle("oculto", !bipes.some((b) => b.valido && b.statusBD === "ERRO")); }
  function ressincronizar() {
    bipes.filter((b) => b.valido && b.statusBD === "ERRO").forEach((b) => { b.statusBD = "FILA"; b.msg = null; fila.push(b.id); atualizarLinha(b); });
    verificarBotaoRessinc();
    enviarLote();
  }

  // ---------- Tabela ----------
  function textoStatus(b) {
    if (b.msg) return b.msg;
    return { FILA: "⏳ Na fila...", GRAVANDO: "⏳ Gravando...", OK: b.recuperado ? "✔ Recuperado" : "✅ Salvo", ERRO: "❌ ERRO" }[b.statusBD];
  }
  function classeStatus(b) { return b.statusBD === "OK" ? "ok" : b.statusBD === "ERRO" ? "erro" : "alerta"; }
  function linhaHTML(b) {
    return `<tr id="${P}_${b.id}" class="${b.valido ? "" : "recusado"}"><td>${esc(b.hora)}</td><td><b>${esc(b.cod)}</b></td><td>${esc(b.mapaRef)}</td>
      <td class="st"><span class="selo ${classeStatus(b)}">${esc(textoStatus(b))}</span></td>
      <td style="text-align:center"><button class="botao pequeno perigo" data-remover="${b.id}" type="button">Excluir</button></td></tr>`;
  }
  function atualizarLinha(b) {
    const tr = document.getElementById(`${P}_${b.id}`);
    if (!tr) return;
    tr.classList.toggle("recusado", !b.valido);
    tr.querySelector(".st").innerHTML = `<span class="selo ${classeStatus(b)}">${esc(textoStatus(b))}</span>`;
  }
  function destacarDuplicados() {
    const vistos = new Set();
    bipes.forEach((b) => {
      const tr = document.getElementById(`${P}_${b.id}`);
      if (!tr) return;
      const n = normalizarCodigo(b.cod);
      if (vistos.has(n)) { tr.classList.add("recusado"); tr.querySelector(".st").innerHTML = `<span class="selo erro">⚠️ DUPLICADO</span>`; }
      else vistos.add(n);
    });
  }
  function filtrarTabela() {
    const f = el("Filtro").value.trim().toUpperCase();
    el("Tbody").querySelectorAll("tr").forEach((tr) => (tr.style.display = !f || tr.textContent.toUpperCase().includes(f) ? "" : "none"));
  }
  function exportar() {
    if (!bipes.length) { toast("Não há bipes para exportar."); return; }
    const f = el("Filtro").value.trim().toUpperCase();
    const linhas = bipes.filter((b) => !f || `${b.hora} ${b.cod} ${b.mapaRef} ${textoStatus(b)}`.toUpperCase().includes(f));
    baixarXLSX(`${cfg.arquivo}_${carga ? carga.codigo : "sessao"}.xlsx`, cfg.titulo, [
      { titulo: "Hora", campo: "hora" }, { titulo: "Código", campo: "cod" }, { titulo: "Mapa", campo: "mapaRef" },
      { titulo: "Status", texto: textoStatus }], linhas).catch((e) => toast(mensagemErro(e), true));
  }

  // ---------- Cards dos mapas ----------
  function renderizarCards() {
    if (!el("Mapas")) return;
    const box = el("Mapas");
    box.classList.toggle("oculto", ordemMapas.length === 0);
    let ordem;
    const alvo = mapaAlvo();
    if (cfg.cascata) ordem = ordemOrdenadaCascata();
    else {
      // prioridade: incompleto em foco > incompletos > completo em foco > completos
      const peso = (m) => { const inc = mapas[m].lidos < mapas[m].meta, foco = m === mapaFoco; return inc && foco ? 1 : inc ? 2 : foco ? 3 : 4; };
      ordem = ordemMapas.slice().sort((a, b) => peso(a) - peso(b) || a.localeCompare(b));
    }
    box.innerHTML = ordem.map((m) => {
      const d = mapas[m], i = ordemMapas.indexOf(m);
      const completo = d.lidos >= d.meta, foco = m === alvo;
      return `<div class="bip-mapa ${completo ? "completo" : foco ? "foco" : ""} ${d.lidos > d.meta ? "excesso" : ""}" data-mapa="${i}" title="${cfg.cascata ? "" : "Clique para bipar neste mapa"}">
        <button class="bip-mapa-x" data-excluir="${i}" type="button" title="Excluir mapa">✖</button>
        ${foco && !completo ? `<span class="bip-tag">${cfg.cascata ? "ALOCANDO AQUI" : "RECEBENDO"}</span>` : ""}
        <div class="bip-mapa-cod">${esc(m)}</div><div class="bip-mapa-num">${d.lidos} / ${d.meta}</div></div>`;
    }).join("");
    const tot = ordemMapas.reduce((a, m) => ({ l: a.l + mapas[m].lidos, t: a.t + mapas[m].meta }), { l: 0, t: 0 });
    el("Totais").classList.toggle("oculto", ordemMapas.length === 0);
    el("TotMapas").textContent = ordemMapas.length;
    el("TotLidos").textContent = tot.l;
    el("TotMeta").textContent = tot.t;
    mostrarCodigoCarga();
  }
  function forcarFoco(m) {
    if (!m) return;
    if (mapas[m].lidos >= mapas[m].meta) { toast("Este mapa já está completo!"); return; }
    mapaFoco = m; renderizarCards(); el("Input").focus();
  }
  function removerMapaDaTela(m) {
    delete mapas[m];
    ordemMapas = ordemMapas.filter((x) => x !== m);
    if (mapaFoco === m) mapaFoco = ordemMapas.length ? ordemMapas[ordemMapas.length - 1] : null;
    renderizarCards();
  }

  // ---------- Exclusões ----------
  function removerBipe(id) {
    const b = bipes.find((x) => x.id === id);
    if (!b) return;
    if (b.statusBD === "GRAVANDO") { toast("Aguarde este volume terminar de gravar para excluir."); return; }
    const tr = document.getElementById(`${P}_${id}`); if (tr) tr.remove();
    bipes = bipes.filter((x) => x.id !== id);
    fila = fila.filter((x) => x !== id);
    if (b.valido && mapas[b.mapaRef] && mapas[b.mapaRef].lidos > 0) mapas[b.mapaRef].lidos--;
    tirarLocal(id);
    if (!cfg.cascata && mapas[b.mapaRef]) mapaFoco = b.mapaRef;
    renderizarCards();
    // só apaga no banco o que foi salvo (e só dentro desta carga)
    if (b.valido && b.statusBD === "OK" && carga) {
      rpc("bip_excluir_volume", { p_carga_id: carga.id, p_cod: b.cod }).catch((e) => toast("Não apagou no servidor: " + mensagemErro(e), true));
    }
    destacarDuplicados();
    el("Input").focus();
  }

  function prepararExclusaoMapa(m) {
    if (!m) return;
    mapaParaExcluir = m;
    const modal = abrirModal("Excluir mapa?", `
      <p>Excluir o mapa <b>${esc(m)}</b>?</p>
      <div class="aviso" style="margin-bottom:14px">⚠️ TODOS os volumes bipados neste mapa serão apagados da tela e da base!</div>
      <div class="modal-botoes"><button class="botao claro" type="button" id="exmNao">Cancelar</button>
        <button class="botao" style="background:var(--erro)" type="button" id="exmSim">Sim, excluir</button></div>`, 440);
    modal.querySelector("#exmNao").addEventListener("click", fecharModal);
    modal.querySelector("#exmSim").addEventListener("click", confirmarExclusaoMapa);
  }
  async function confirmarExclusaoMapa() {
    const m = mapaParaExcluir;
    $("exmSim").disabled = true; $("exmSim").textContent = "Excluindo...";
    try {
      await abrindoCarga;
      if (carga) {
        const r = await rpc("bip_excluir_mapa", { p_carga_id: carga.id, p_mapa: m });
        if (!r.sucesso) throw new Error(r.msg || "não excluiu");
      }
    } catch (e) { fecharModal(); mostrarAlerta("FALHA AO EXCLUIR", mensagemErro(e)); return; }
    fecharModal();
    bipes.filter((b) => b.mapaRef === m).forEach((b) => { const tr = document.getElementById(`${P}_${b.id}`); if (tr) tr.remove(); tirarLocal(b.id); });
    const ids = new Set(bipes.filter((b) => b.mapaRef === m).map((b) => b.id));
    bipes = bipes.filter((b) => b.mapaRef !== m);
    fila = fila.filter((id) => !ids.has(id));
    removerMapaDaTela(m);
    verificarBotaoRessinc();
    el("Input").focus();
  }

  // ---------- Finalizar ----------
  async function finalizar() {
    if (!ordemMapas.length) { mostrarAlerta("SEM MAPAS", "Não há mapas ativos!"); return; }
    const faltam = ordemMapas.filter((m) => mapas[m].lidos < mapas[m].meta);
    const sobram = ordemMapas.filter((m) => mapas[m].lidos > mapas[m].meta);
    if (faltam.length || sobram.length) {
      let msg = "";
      if (faltam.length) msg += `FALTA BIPAR NESTES MAPAS:\n${faltam.join(", ")}\n\n`;
      if (sobram.length) msg += `EXCESSO DE CAIXAS NESTES MAPAS:\n${sobram.join(", ")}\n(Exclua os volumes a mais na tabela abaixo antes de finalizar)`;
      mostrarAlerta("CARGA COM DIVERGÊNCIA!", msg);
      return;
    }
    if (bipes.some((b) => !b.valido || b.statusBD !== "OK")) { mostrarAlerta("AGUARDE", "Aguarde o salvamento de todas as caixas ou exclua os erros em vermelho!"); return; }
    const btn = el("Finalizar");
    btn.disabled = true; btn.textContent = "⏳ FINALIZANDO...";
    try {
      const r = await rpc("bip_finalizar", { p_carga_id: carga.id });
      limparLocal(carga.codigo);
      clearInterval(pingTrava);
      const cod = r.codigo;
      carga = null;
      resetar(false);
      const modal = abrirModal("Carga finalizada", `<div style="text-align:center;padding:10px 0">
        <div style="font-size:52px">✅</div><p style="font-size:18px">Carga <b>${esc(cod)}</b> finalizada com sucesso!</p>
        <button class="botao dourado" type="button" id="okFinal" style="min-width:160px">OK</button></div>`, 420);
      modal.querySelector("#okFinal").addEventListener("click", () => { fecharModal(); el("Input") && el("Input").focus(); });
    } catch (e) {
      mostrarAlerta("NÃO FINALIZOU", mensagemErro(e));
    } finally {
      if (el("Finalizar")) { el("Finalizar").disabled = false; el("Finalizar").textContent = "🏁 CONFERIR E FINALIZAR CARREGAMENTO"; }
    }
  }

  // ---------- Limpar tela ----------
  function abrirLimpar() {
    const modal = abrirModal("Opções de limpeza de tela", `
      <button class="botao largo" type="button" id="limVisual" style="justify-content:flex-start;margin-bottom:10px">1. 🖥️ APENAS LIMPAR A TELA (VISUAL)</button>
      <button class="botao largo" type="button" id="limApagar" style="justify-content:flex-start;background:var(--erro);margin-bottom:10px">2. 🚨 LIMPAR TELA E APAGAR CARGA DA BASE</button>
      <button class="botao claro largo" type="button" id="limVoltar">Voltar</button>`, 480);
    modal.querySelector("#limVoltar").addEventListener("click", fecharModal);
    modal.querySelector("#limVisual").addEventListener("click", () => {
      if (bipes.some((b) => b.valido && b.statusBD !== "OK") && !confirm("Há volumes ainda não salvos. Limpar mesmo assim? (ficam guardados no navegador para o CONTINUAR)")) return;
      fecharModal(); resetar(true);
    });
    modal.querySelector("#limApagar").addEventListener("click", async () => {
      await abrindoCarga;
      if (!carga) { fecharModal(); toast("Não há uma carga ativa para apagar."); return; }
      if (!confirm(`🚨 PERIGO: confirmar exclusão da carga ${carga.codigo}?`)) return;
      try {
        const r = await rpc("bip_excluir_carga", { p_carga_id: carga.id });
        fecharModal();
        toast(r.msg, !r.sucesso);
        if (r.sucesso) { limparLocal(carga.codigo); carga = null; clearInterval(pingTrava); resetar(true); }
      } catch (e) { toast(mensagemErro(e), true); }
    });
  }

  function resetar(liberarTrava) {
    if (liberarTrava && carga) rpc("bip_liberar", { p_carga_id: carga.id, p_token: tokenSessao() }).catch(() => {});
    clearInterval(pingTrava); clearTimeout(timerLote);
    carga = null; bipes = []; fila = []; mapas = {}; ordemMapas = []; mapaFoco = null;
    cabecalho = { operador: perfilAtual ? limparNomeConferente(perfilAtual.nome).trim() : "", galpao: "", onda: cfg.ondaFixa || "" };
    if (el("Filtro")) el("Filtro").value = "";
    redesenharTudo();
    if (el("Input")) el("Input").focus();
  }

  // ---------- Recuperação (Trabalho em andamento → CONTINUAR) ----------
  async function procurarCargasAbertas() {
    let lista;
    try { lista = await rpc("bip_cargas_abertas", { p_tipo: cfg.tipo }); } catch (e) { return; }
    if (!lista.length || paginaAtual !== cfg.id || carga) return;
    const modal = abrirModal("⚠️ Trabalho em andamento", `
      <p style="margin-top:0">Encontramos cargas que não foram finalizadas. Deseja continuar?</p>
      <div class="tabela-caixa" style="max-height:340px">${lista.map((c, i) => `
        <div class="bip-recup">
          <div><b>${esc(c.idCarregamento)}</b> <small>${esc(c.galpao || "")} · <span style="color:${esc(corDaOnda(c.cor))};font-weight:700">${esc(c.cor || "")}</span> · ${esc(c.operador || "")}</small>
            ${c.travada_por ? `<div class="selo alerta" style="margin-top:4px">em uso por ${esc(c.travada_por)}</div>` : ""}
            <div class="bip-chips">${Object.keys(c.mapasLidos).map((m) => `<span>${esc(m)}</span>`).join("")}</div></div>
          <button class="botao pequeno" style="background:var(--ok)" type="button" data-continuar="${i}">CONTINUAR</button>
        </div>`).join("")}</div>
      <div class="modal-botoes"><button class="botao claro" type="button" id="recIgnorar">Ignorar e iniciar nova</button></div>`, 620);
    modal.querySelector("#recIgnorar").addEventListener("click", fecharModal);
    modal.querySelectorAll("[data-continuar]").forEach((b) => b.addEventListener("click", () => pedirNomeEContinuar(lista[Number(b.dataset.continuar)])));
  }

  function pedirNomeEContinuar(c) {
    const modal = abrirModal(`Continuar ${c.idCarregamento}`, `
      <form id="formRec"><div class="campo"><label for="recNome">Por segurança, confirme seu nome de CONFERENTE</label>
        <input class="entrada" id="recNome" autocomplete="off" value="${esc(cabecalho.operador)}"></div>
        <div class="msg-erro" id="recErro"></div>
        <div class="modal-botoes"><button class="botao claro" type="button" id="recVoltar">Cancelar</button>
          <button class="botao dourado" type="submit" id="recOk">Continuar</button></div></form>`, 440);
    $("recNome").addEventListener("input", (e) => (e.target.value = limparNomeConferente(e.target.value)));
    modal.querySelector("#recVoltar").addEventListener("click", fecharModal);
    modal.querySelector("#formRec").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const nome = limparNomeConferente($("recNome").value).trim();
      if (!nome) { $("recErro").textContent = "Nome do conferente inválido. Use apenas letras."; return; }
      $("recOk").disabled = true; $("recOk").textContent = "Restaurando...";
      try { await recuperarCarga(c, nome); fecharModal(); }
      catch (e) { $("recErro").textContent = e.message; $("recOk").disabled = false; $("recOk").textContent = "Continuar"; }
    });
  }

  async function recuperarCarga(c, nome) {
    const trava = await rpc("bip_trava", { p_carga_id: c.id, p_operador: nome, p_token: tokenSessao() });
    if (!trava.livre) throw new Error(trava.msg);
    const itens = await rpc("bip_itens_carga", { p_carga_id: c.id });
    carga = { id: c.id, codigo: c.idCarregamento };
    cabecalho = { operador: nome, galpao: c.galpao || "", onda: cfg.ondaFixa || c.cor || "" };
    bipes = []; fila = []; mapas = {}; ordemMapas = []; mapaFoco = null;
    itens.mapas.forEach((m) => { mapas[m.mapa] = { meta: m.qtd || parseInt(m.mapa.split("-")[1], 10) || 0, lidos: 0 }; ordemMapas.push(m.mapa); });
    itens.volumes.forEach((v) => {
      if (!mapas[v.mapa]) { mapas[v.mapa] = { meta: parseInt(v.mapa.split("-")[1], 10) || 0, lidos: 0 }; ordemMapas.push(v.mapa); }
      mapas[v.mapa].lidos++;
      bipes.push({ id: "r" + Math.random().toString(36).slice(2, 10), cod: v.codigo, mapaRef: v.mapa, valido: true, statusBD: "OK", recuperado: true,
        bipado_em: v.bipado_em, hora: new Date(v.bipado_em).toLocaleTimeString("pt-BR", { timeZone: FUSO }) });
    });
    mapaFoco = ordemMapas.find((m) => mapas[m].lidos < mapas[m].meta) || ordemMapas[ordemMapas.length - 1] || null;
    iniciarPing();

    // devolve o que ficou só no navegador (queda de internet / página fechada)
    const pend = lerLocal()[carga.codigo] || [];
    let voltaram = 0;
    pend.forEach((p) => {
      if (bipes.some((b) => normalizarCodigo(b.cod) === normalizarCodigo(p.cod))) { tirarLocal(p.id); return; }
      if (!mapas[p.mapaRef]) { mapas[p.mapaRef] = { meta: parseInt(p.mapaRef.split("-")[1], 10) || 0, lidos: 0 }; ordemMapas.push(p.mapaRef); }
      mapas[p.mapaRef].lidos++;
      bipes.push({ ...p, valido: true, statusBD: "ERRO", msg: "⚠️ OFF-LINE RECUPERADO" });
      voltaram++;
    });
    redesenharTudo();
    if (voltaram) mostrarAlerta("SISTEMA ANTI-FALHAS ATIVADO!", `Foram devolvidas ${voltaram} caixas não salvas. Clique em "REPROCESSAR ERROS"!`);
    el("Input").focus();
  }

  // ---------- Cópia local (localStorage) ----------
  function lerLocal() { try { return JSON.parse(localStorage.getItem(CHAVE_LOCAL) || "{}"); } catch { return {}; } }
  function gravarLocal(bk) { try { localStorage.setItem(CHAVE_LOCAL, JSON.stringify(bk)); } catch {} }
  function guardarLocal(b) {
    const bk = lerLocal(); const k = carga ? carga.codigo : "TEMP";
    (bk[k] = bk[k] || []).push({ id: b.id, cod: b.cod, mapaRef: b.mapaRef, bipado_em: b.bipado_em, hora: b.hora });
    gravarLocal(bk);
  }
  function tirarLocal(id) {
    const bk = lerLocal();
    Object.keys(bk).forEach((k) => { bk[k] = bk[k].filter((x) => x.id !== id); if (!bk[k].length) delete bk[k]; });
    gravarLocal(bk);
  }
  function moverPendentesLocais(de, para) {
    const bk = lerLocal();
    if (bk[de]) { bk[para] = (bk[para] || []).concat(bk[de]); delete bk[de]; gravarLocal(bk); }
  }
  function limparLocal(k) { const bk = lerLocal(); delete bk[k]; gravarLocal(bk); }

  return { abrir, sair };
}

PAGINAS.saida = criarTelaBipagem({
  id: "saida", tipo: "SAIDA_GM", titulo: "Bipagem Saída GM", icone: "📦", corTema: "var(--azul)", arquivo: "Saida_GM",
  sub: "Bipe o mapa e depois os volumes dele.", placeholder: "BIPE AQUI O MAPA OU O VOLUME...", cascata: false, ondaFixa: null
});

PAGINAS.preta = criarTelaBipagem({
  id: "preta", tipo: "ROTA_PRETA", titulo: "Bipagem Rota Preta (cascata)", icone: "⚫", corTema: "#111", arquivo: "Rota_Preta",
  sub: "Bipe os mapas; os volumes vão sozinhos para o primeiro mapa incompleto.", placeholder: "BIPE O MAPA OU O VOLUME CONTINUAMENTE...",
  cascata: true, ondaFixa: "PRETA"
});
