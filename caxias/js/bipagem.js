// =====================================================================
// BIPAGEM (PALLET / CARGA) – mesmo fluxo do Index.html do app atual:
// 1) carga + pallet + tipo + impressão → INICIAR (avisa se o pallet já tem caixas)
// 2) volume → embalagem (C + 5 números) → etiqueta (AUTO imprime na hora)
// 3) CONFERIR PALLET (Cliente Retira + matemática 1..total de cada NF)
// 4) chaves das NFs (mãe / filha / fora da base) → CONCLUIR PALLET → próximo pallet
// 5) MODO LÍDER: puxa os pallets do veículo e gera o carregamento final (CXS + ddMMHHmm + letra)
// O estado fica na memória do módulo: trocar de página e voltar não perde a tela.
// =====================================================================
PAGINAS.bipagem = (() => {
  const NOMES_PADRAO = ["MANHA_AEREO_1", "MANHA_AEREO_2", "MANHA_RODOVIARIO_1", "MANHA_RODOVIARIO_2", "MANHA_GARANTIA_1", "MANHA_GARANTIA_2",
    "MANHA_ROTA_DIRETA_MBB_1", "MANHA_ROTA_DIRETA_MBB_2", "TARDE_AEREO_1", "TARDE_AEREO_2", "TARDE_RODOVIARIO_1", "TARDE_RODOVIARIO_2",
    "TARDE_GARANTIA_1", "TARDE_GARANTIA_2", "TARDE_ROTA_DIRETA_MBB_1", "TARDE_ROTA_DIRETA_MBB_2"];
  // Situação de cada linha da tabela: texto e cor (iguais ao app atual)
  const ST = {
    sinc: ["Sincronizando...", "cx-st-sinc"], ok: ["✅ Salvo", "cx-st-ok"], rec: ["✅ Recuperado", "cx-st-ok"],
    erro: ["❌ ERRO", "cx-st-erro"], dup: ["⚠️ DUPLICADO NA BASE", "cx-st-erro"],
    mae: ["📦 NF MÃE", "cx-st-azul"], mae_fora: ["📦 MÃE (FORA DA BASE)", "cx-st-azul"], filha: ["🌟 NF FILHA", "cx-st-filha"],
    filha_forcada: ["🌟 NF FILHA (FORÇADA)", "cx-st-filha"], fora: ["⚠️ FORA DA BASE (SEM CAIXA)", "cx-st-erro"],
    pendente: ["⚠️ PENDENTE DE CAIXA", "cx-st-erro"]
  };
  let nomesCarga = null;
  let s = novoEstado();

  function novoEstado() {
    return { iniciado: false, lider: false, veiculo: "", pallet: "", tipo: "AEREO", modo: "AUTO", fase: "volumes",
      linhas: [], seq: 0, etiquetas: {}, filhas: [], rotas: {}, retira: [], liberadas: [], volTemp: "", divergencias: null };
  }

  // ---------- consultas à memória da tela ----------
  const vols = () => s.linhas.filter((l) => l.t === "vol");
  const validos = () => vols().filter((l) => l.st !== "erro" && l.st !== "dup");      // = bipesCaxias do app atual
  const chaves = () => s.linhas.filter((l) => l.t === "nf");
  const nfsFisicas = () => [...new Set(validos().map((l) => partesDoCodigo(l.codigo).nf))];
  const tagRascunho = () => `[RASCUNHO] ${s.veiculo} | PLT ${String(s.pallet).padStart(2, "0")}`;
  window.temPendenciasBipagem = () => vols().some((l) => l.st === "sinc");

  // ---------- tela ----------
  function abrir(el) {
    el.innerHTML = `
      <div class="hpe-acoes" style="justify-content:space-between">
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="botao" id="bxSinc" type="button">🔄 ATUALIZAR TELA (LÍDER)</button>
          <button class="botao dourado" id="bxConferir" type="button">✅ CONFERIR PALLET</button>
          <button class="botao roxo" id="bxRessinc" type="button">⚡ RESSINCRONIZAR</button>
          <button class="botao" id="bxDiverg" type="button" style="background:var(--erro)">⚠️ VER DIVERGÊNCIAS</button>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <button class="botao" id="bxLote" type="button">🖨️ IMPRIMIR LOTE</button>
          <button class="botao cinza" id="bxLimpar" type="button">🧹 LIMPAR / CANCELAR</button>
        </div>
      </div>
      <div class="cartao">
        <div class="cx-cab">
          <div class="campo"><label for="bxVeiculo">Carregamento / rascunho</label>
            <select class="entrada" id="bxVeiculo" style="border:2px solid var(--azul);font-weight:700"></select></div>
          <div class="campo"><label for="bxPallet">Pallet atual</label><select class="entrada" id="bxPallet" style="font-weight:700"></select></div>
          <div class="campo"><label for="bxTipo">Tipo de carga</label>
            <select class="entrada" id="bxTipo"><option value="AEREO">AÉREO</option><option value="RODOVIARIO">RODOVIÁRIO</option>
              <option value="GARANTIA">GARANTIA</option><option value="ROTA_DIRETA_MBB">ROTA DIRETA MBB</option></select></div>
          <div class="campo"><label for="bxModo">Impressão</label>
            <div style="display:flex;gap:8px"><select class="entrada" id="bxModo" style="flex:1"><option value="AUTO">AUTO (BiP)</option><option value="MANUAL">MANUAL</option></select>
              <button class="botao" id="bxIniciar" type="button">🔒 INICIAR</button></div></div>
        </div>
        <div id="bxAreaVol" class="cx-area cx-duas">
          <div class="campo"><label for="bxVolume">1. Bipe o código do volume</label>
            <input class="entrada grande" id="bxVolume" placeholder="BIPE O VOLUME..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></div>
          <div class="campo"><label for="bxEmb">2. Bipe a embalagem</label>
            <input class="entrada grande" id="bxEmb" placeholder="BIPE A EMBALAGEM (EX: C00015)..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" style="background:#fff3cd"></div>
        </div>
        <div id="bxAreaNf" class="cx-area nfs">
          <h3>✅ PALLET CONFERIDO! BIPE AS NFs CONTIDAS NELE:</h3>
          <div class="cx-duas" style="align-items:end">
            <div class="campo" style="margin:0"><label for="bxChave">Chave de acesso da NF (44 dígitos)</label>
              <input class="entrada grande" id="bxChave" placeholder="BIPE A CHAVE DA NOTA..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></div>
            <div style="display:flex;gap:10px;flex-wrap:wrap">
              <button class="botao claro" id="bxEsqueci" type="button" style="height:58px;border:2px solid var(--azul)">⬅️ ESQUECI UMA CAIXA</button>
              <button class="botao" id="bxConcluir" type="button" style="height:58px;flex:1;font-size:15px">📦 CONCLUIR PALLET E IR PRO PRÓXIMO</button>
            </div>
          </div>
        </div>
      </div>
      <div class="espaco"></div>
      <div class="tabela-caixa"><table class="tabela"><thead><tr><th>NF / Chave</th><th>Vol</th><th>Total</th><th>CNPJ</th><th>Embalagem</th>
        <th>Cubagem</th><th>Status</th><th style="text-align:center">Ação</th></tr></thead><tbody id="bxCorpo"></tbody></table></div>`;

    montarListas();
    $("bxVeiculo").addEventListener("change", ajustarTipoCarga);
    $("bxIniciar").addEventListener("click", iniciar);
    $("bxLimpar").addEventListener("click", () => limpar(false));
    $("bxConferir").addEventListener("click", conferirPallet);
    $("bxRessinc").addEventListener("click", ressincronizar);
    $("bxDiverg").addEventListener("click", modalDivergencias);
    $("bxSinc").addEventListener("click", sincronizarEquipe);
    $("bxLote").addEventListener("click", imprimirLote);
    $("bxEsqueci").addEventListener("click", voltarParaVolumes);
    $("bxConcluir").addEventListener("click", concluirPallet);
    $("bxVolume").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); volumeEnter(); } });
    $("bxEmb").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); embalagemEnter(); } });
    $("bxChave").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); chaveEnter(); } });
    $("bxCorpo").addEventListener("click", cliqueTabela);
    window.focarCampoAtivo = focarCampo;
    atualizarTela();
    focarCampo();
  }

  async function montarListas() {
    const sel = $("bxVeiculo");
    const desenhar = () => {
      sel.innerHTML = `<option value="" disabled>SELECIONE A CARGA...</option>` +
        (nomesCarga || NOMES_PADRAO).map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join("") +
        `<option value="CORRECAO" style="background:var(--erro);color:#fff">⚠️ CORREÇÃO (USO DO LÍDER)</option>`;
      sel.value = s.veiculo || "";
    };
    desenhar();
    let p = `<option value="" disabled>Nº PLT...</option><option value="LIDER" style="background:var(--azul);color:#fff;font-weight:700">👑 MODO LÍDER (SINCRONIZAR EQUIPE)</option>`;
    for (let i = 1; i <= 200; i++) { const n = String(i).padStart(2, "0"); p += `<option value="${n}">PLT ${n}</option>`; }
    $("bxPallet").innerHTML = p;
    garantirOpcaoPallet();
    $("bxTipo").value = s.tipo; $("bxModo").value = s.modo;
    // Nomes de carga cadastrados no banco (Banco de Dados → Nomes de carga)
    if (!nomesCarga) {
      const { data } = await sb.from("nomes_carga").select("nome").order("ordem").order("nome");
      if (data && data.length && paginaAtual === "bipagem") { nomesCarga = data.map((x) => x.nome); desenhar(); }
    }
  }
  function garantirOpcaoPallet() {
    const sel = $("bxPallet"); if (!sel) return;
    if (s.pallet && ![...sel.options].some((o) => o.value === s.pallet)) sel.insertAdjacentHTML("beforeend", `<option value="${esc(s.pallet)}">PLT ${esc(s.pallet)}</option>`);
    sel.value = s.pallet || "";
  }

  // === AUTOMAÇÃO DO TIPO DE CARGA (pela palavra do rascunho) ===
  function ajustarTipoCarga() {
    const r = $("bxVeiculo").value; if (!r) return;
    const t = $("bxTipo");
    if (r.includes("AEREO")) t.value = "AEREO";
    else if (r.includes("ROTA_DIRETA")) t.value = "ROTA_DIRETA_MBB";
    else if (r.includes("RODOVIARIO")) t.value = "RODOVIARIO";
    else if (r.includes("GARANTIA")) t.value = "GARANTIA";
    else if (r.includes("CORRECAO")) t.value = "RODOVIARIO";
  }

  function mostrar(id, sim) { const e = $(id); if (e) e.classList.toggle("oculto", !sim); }
  function atualizarTela() {
    if (paginaAtual !== "bipagem" || !$("bxCorpo")) return;
    const trabalhando = s.iniciado && !s.lider;
    ["bxVeiculo", "bxPallet", "bxTipo", "bxModo", "bxIniciar"].forEach((id) => ($(id).disabled = s.iniciado));
    mostrar("bxSinc", s.iniciado && s.lider);
    mostrar("bxConferir", trabalhando && s.fase === "volumes");
    mostrar("bxRessinc", s.iniciado);
    mostrar("bxDiverg", !!s.divergencias);
    mostrar("bxLote", s.iniciado);
    mostrar("bxAreaVol", trabalhando && s.fase === "volumes");
    mostrar("bxAreaNf", trabalhando && s.fase === "nfs");
    $("bxVolume").disabled = !trabalhando || !!s.volTemp;
    $("bxEmb").disabled = !trabalhando || !s.volTemp;
    desenharTabela();
  }

  function desenharTabela() {
    const corpo = $("bxCorpo"); if (!corpo || paginaAtual !== "bipagem") return;
    corpo.innerHTML = s.linhas.map((l) => {
      const [txt, cls] = ST[l.st] || [l.st, ""];
      const msg = l.msg || txt;
      if (l.t === "nf") {
        const forcar = l.st === "fora" || l.st === "pendente"
          ? `<button class="botao dourado pequeno" data-acao="forcar" data-id="${l.id}" type="button">🌟 Forçar Filha</button> ` : "";
        return `<tr><td style="font-weight:700;font-size:16px">🔑 NF ${esc(l.nf)}</td><td colspan="5" class="mono" style="font-size:12px">CHAVE: ${esc(l.chave)}</td>
          <td class="${cls}">${esc(msg)}</td><td style="text-align:center;white-space:nowrap">${forcar}<button class="botao perigo pequeno" data-acao="excluirNf" data-id="${l.id}" type="button">Excluir</button></td></tr>`;
      }
      return `<tr><td style="font-weight:700">${esc(l.nfTela)}</td><td>${esc(l.vol)}</td><td>${esc(l.total)}</td><td style="font-size:11px">${esc(l.cnpj)}</td>
        <td class="mono" style="color:var(--azul)"><b>${esc(l.emb)}</b></td><td style="color:var(--dourado-escuro);font-weight:700">${esc(String(l.cubTela))} m³</td>
        <td class="${cls}">${esc(msg)}${l.onde ? `<br><small style="color:var(--texto-3);font-weight:500">${esc(l.onde)}</small>` : ""}</td>
        <td style="text-align:center;white-space:nowrap"><button class="botao pequeno" data-acao="reimprimir" data-id="${l.id}" type="button" title="Reimprimir">🖨️</button>
          <button class="botao perigo pequeno" data-acao="excluirVol" data-id="${l.id}" type="button">Excluir</button></td></tr>`;
    }).join("");
  }

  function focarCampo() {
    if (paginaAtual !== "bipagem" || document.querySelector(".modal-fundo")) return;
    const id = !s.iniciado ? "bxVeiculo" : s.lider ? null : s.fase === "nfs" ? "bxChave" : s.volTemp ? "bxEmb" : "bxVolume";
    const e = id && $(id); if (e && !e.disabled) e.focus();
  }

  function cliqueTabela(ev) {
    const b = ev.target.closest("[data-acao]"); if (!b) return;
    const l = s.linhas.find((x) => x.id === Number(b.dataset.id)); if (!l) return;
    if (b.dataset.acao === "excluirVol") removerVolume(l);
    else if (b.dataset.acao === "reimprimir") reimprimir(l);
    else if (b.dataset.acao === "forcar") forcarFilha(l);
    else if (b.dataset.acao === "excluirNf") removerChave(l);
  }

  // ==========================================
  // INICIAR / RETOMAR PALLET
  // ==========================================
  async function iniciar() {
    const veiculo = $("bxVeiculo").value, pallet = $("bxPallet").value;
    if (!veiculo) { toast("⚠️ Selecione o Carregamento!", true); return; }
    if (!pallet) { toast("⚠️ Selecione o Pallet!", true); return; }
    Object.assign(s, { iniciado: true, veiculo: veiculo.trim().toUpperCase(), pallet: pallet.trim().toUpperCase(), tipo: $("bxTipo").value, modo: $("bxModo").value });

    // 👑 MODO LÍDER: não abre a bipagem; o líder puxa os pallets da equipe
    if (s.pallet === "LIDER") {
      s.lider = true; atualizarTela();
      toast("👑 Modo LÍDER Ativado: Clique em 'ATUALIZAR TELA (LÍDER)' para puxar a carga!");
      return;
    }
    atualizarTela();
    mostrarProgresso("Checando segurança no banco de dados...", 40);
    let res;
    try { res = await rpc("recuperar_rascunho", { p_veiculo: s.veiculo, p_pallet: s.pallet }); }
    catch (e) { esconderProgresso(); alert("❌ " + mensagemErro(e)); limpezaVisual(); return; }
    esconderProgresso();
    if (res.bipes.length > 0) {
      // 🚨 Já tem caixa neste pallet: pergunta se é para retomar ou escolher outro
      const modal = abrirModal("PALLET JÁ EM USO!", `
        <div style="text-align:center"><div style="font-size:56px;line-height:1">⚠️</div>
          <p style="font-size:17px">O <b>PLT ${esc(String(s.pallet).padStart(2, "0"))}</b> do carregamento <b>${esc(s.veiculo)}</b> já possui
            <br><b style="color:var(--azul);font-size:24px">${res.bipes.length} caixas</b> salvas no banco de dados.</p>
          <p class="ajuda" style="margin:0 0 18px">Você escolheu o pallet correto e deseja <b>continuar/recuperar</b> o trabalho, ou alguém já está usando ele e você precisa <b>escolher outro</b>?</p>
          <div class="modal-botoes" style="justify-content:center"><button class="botao perigo" type="button" id="rtOutro">❌ ESCOLHER OUTRO</button>
            <button class="botao verde" type="button" id="rtSim">✅ SIM, RETOMAR PALLET</button></div></div>`, 540);
      modal.querySelector("#rtOutro").addEventListener("click", () => { fecharModal(); limpezaVisual(); toast("🛑 Pallet abortado. Escolha um pallet vazio.", true); });
      modal.querySelector("#rtSim").addEventListener("click", () => { fecharModal(); baixarRotasELiberar(res); });
      modal.closest(".modal-fundo").querySelector(".modal-x").addEventListener("click", () => limpezaVisual());
    } else baixarRotasELiberar(null);
  }

  // O motor que liga a tela (baixa a Base de Rotas e, se for retomada, redesenha o pallet)
  async function baixarRotasELiberar(rec) {
    mostrarProgresso("Baixando Malha de Rotas...", 70);
    try { const m = await carregarMapaRotas(); s.rotas = m.rotas; s.retira = m.retira; }
    catch (e) { esconderProgresso(); alert("❌ Erro ao baixar a Base de Rotas:\n" + mensagemErro(e)); limpezaVisual(); return; }
    esconderProgresso();
    s.fase = "volumes";
    if (rec && rec.bipes.length) {
      rec.bipes.forEach((b) => s.linhas.unshift(linhaVolume(b.codigoCru, b.embalagem, "rec", b.nf)));
      const ch = (rec.nfsRascunho && rec.nfsRascunho.chaves) || [];
      s.filhas = ((rec.nfsRascunho && rec.nfsRascunho.filhas) || []).map(String);
      ch.forEach((c) => { const nf = nfDaChave(c); s.linhas.push({ id: ++s.seq, t: "nf", chave: c, nf, st: s.filhas.includes(nf) ? "filha" : "mae" }); });
      toast(`✅ Recuperado! ${rec.bipes.length} caixas do PLT ${s.pallet} na tela.`);
    } else toast("✨ Pallet Limpo! Pode começar os bipes.");
    atualizarTela(); focarCampo();
  }

  function linhaVolume(codigo, emb, st, nfTela) {
    const p = partesDoCodigo(codigo);
    const cub = (parseInt(String(emb).replace(/\D/g, "")) || 0) / 1000;
    return { id: ++s.seq, t: "vol", codigo, emb, nfTela: nfTela || p.nf, nf: p.nf, vol: p.vol, total: p.total, cnpj: p.cnpj,
      cub, cubTela: cub.toFixed(3).replace(".", ","), st, idBipe: crypto.randomUUID() };
  }

  // ==========================================
  // BIPES: VOLUME → EMBALAGEM
  // ==========================================
  function volumeEnter() {
    const inp = $("bxVolume"); const bruto = inp.value; inp.value = "";
    if (!bruto.trim()) return;
    const r = lerCodigoVolume(bruto);
    if (r.erro) { toast(r.erro, true); return; }
    if (validos().some((l) => l.codigo === r.codigo)) { toast("🔔 Já bipado!", true); return; }
    s.volTemp = r.codigo;
    atualizarTela(); $("bxEmb").focus();
  }

  function embalagemEnter() {
    const inp = $("bxEmb"); const emb = inp.value.trim().toUpperCase(); inp.value = "";
    if (!emb) return;
    // 🔥 TRAVA CONTRA FRETE MILIONÁRIO: 6 caracteres começando com 'C'
    if (emb.length !== 6 || !emb.startsWith("C")) { toast("🚫 Embalagem inválida! Padrão correto: C + 5 números (Ex: C00015)", true); return; }
    const l = linhaVolume(s.volTemp, emb, "sinc");
    s.linhas.unshift(l); s.volTemp = "";
    atualizarTela(); $("bxVolume").focus();

    // Etiqueta na hora (AUTO imprime antes do servidor responder, como hoje)
    const etq = dadosEtiqueta(s.rotas, l.nf, l.vol, l.total);
    etq.codigoBarras = gerarCodigoBarras(prefixoPlanta(), l.nf, l.vol, l.total, etq.uf);
    s.etiquetas[l.codigo] = etq;
    if (s.modo === "AUTO") enfileirarImpressao({ ...etq });
    enviarBipe(l, { veiculo: s.veiculo, pallet: s.pallet, tipo: s.tipo });
  }

  // Grava no banco. O id_bipe faz o reenvio ser seguro (nunca grava a mesma caixa duas vezes).
  async function enviarBipe(l, ctx) {
    try {
      const res = await rpc("salvar_bipe", { p_codigo: l.codigo, p_embalagem: l.emb, p_tipo: ctx.tipo, p_veiculo: ctx.veiculo, p_pallet: ctx.pallet, p_id_bipe: l.idBipe });
      l.msg = res.msg; l.onde = res.onde ? "Já está em: " + res.onde : "";
      l.st = res.status === "OK" ? "ok" : res.status === "DUPLICADO" ? "dup" : "erro";
    } catch (e) {
      l.st = "erro"; l.msg = ehFalhaDeRede(e) ? "❌ ERRO REDE" : "❌ " + mensagemErro(e);
    }
    desenharTabela();
  }

  // Excluir volume: com erro/duplicado sai sem senha; salvo exige a senha do líder
  function removerVolume(l) {
    if (l.st === "erro" || l.st === "dup") {
      s.linhas = s.linhas.filter((x) => x !== l); desenharTabela();
      toast("🗑️ Caixa descartada da tela (Não estava salva).");
      return;
    }
    if (ehCargaFechada(s.veiculo)) {
      alert(`⛔ AÇÃO BLOQUEADA!\n\nEsta carga (${s.veiculo}) já foi fechada.\nPara remover volumes, utilize a tela de TRANSFERÊNCIA com a senha do Líder.`);
      return;
    }
    pedirSenhaLider({ texto: "Para manter a integridade física do Pallet, a exclusão de volumes ou notas exige autorização.", botao: "🗑️ LIBERAR EXCLUSÃO",
      aoCancelar: () => toast("⚠️ Exclusão cancelada.") }, async (senha) => {
      mostrarProgresso("Excluindo...", 50);
      try {
        await rpc("excluir_bipe", { p_codigo: l.codigo, p_senha: senha });
        esconderProgresso();
        s.linhas = s.linhas.filter((x) => x !== l); delete s.etiquetas[l.codigo];
        desenharTabela(); toast("🗑️ Excluído!");
      } catch (e) {
        esconderProgresso();
        if (/CARGA FECHADA/i.test(e.message || "")) alert("⛔ AÇÃO BLOQUEADA:\n\n" + e.message);
        else toast("❌ Não foi possível excluir: " + mensagemErro(e), true);
      }
    });
  }

  async function reimprimir(l) {
    const etq = s.etiquetas[l.codigo];
    if (etq) { enfileirarImpressao({ ...etq }); toast("🖨️ Reimpressão enviada!"); return; }
    mostrarProgresso("Buscando dados...", 50);
    try {
      const res = await rpc("etiqueta_manual", { p_codigo: l.codigo });
      esconderProgresso();
      if (res.erro) { toast("❌ " + res.erro, true); return; }
      const d = res.etiqueta; d.codigoBarras = gerarCodigoBarras(prefixoPlanta(), d.nf, d.vol, d.total, d.uf);
      s.etiquetas[l.codigo] = d;
      enfileirarImpressao({ ...d }); toast("🖨️ Reimpressão enviada!");
    } catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); }
  }

  // === RESSINCRONIZAR: atualiza as rotas e confere no banco as caixas travadas ===
  async function ressincronizar() {
    mostrarProgresso("Atualizando Base de Rotas...", 20);
    try {
      const m = await carregarMapaRotas();
      if (Object.keys(m.rotas).length) s.rotas = m.rotas;
      s.retira = m.retira;
    } catch (e) { esconderProgresso(); toast("❌ Erro ao baixar a Base de Rotas.", true); return; }
    const travados = vols().filter((l) => l.st === "sinc" || l.st === "erro");
    if (!travados.length) { esconderProgresso(); toast("✅ Rotas atualizadas! Nenhum volume travado na tela."); return; }
    mostrarProgresso("Checando no Banco de Dados...", 50);
    let noBanco;
    try { noBanco = (await rpc("recuperar_rascunho", { p_veiculo: s.veiculo, p_pallet: s.pallet })).bipes.map((b) => b.codigoCru); }
    catch (e) { esconderProgresso(); toast("❌ Erro ao conectar com o servidor. Verifique a internet.", true); return; }
    const reenviar = [];
    travados.forEach((l) => { if (noBanco.includes(l.codigo)) { l.st = "rec"; l.msg = ""; } else reenviar.push(l); });
    if (!reenviar.length) { esconderProgresso(); desenharTabela(); toast("⚡ Rotas atualizadas e bipes sincronizados!"); return; }
    mostrarProgresso(`Reenviando ${reenviar.length} caixas perdidas...`, 80);
    const ctx = { veiculo: s.veiculo, pallet: s.pallet, tipo: s.tipo };
    await Promise.all(reenviar.map((l) => { l.st = "sinc"; l.msg = ""; return enviarBipe(l, ctx); }));
    esconderProgresso();
    toast(reenviar.some((l) => l.st === "erro") ? "⚠️ A rede falhou novamente." : "⚡ Reenvio concluído com sucesso!", reenviar.some((l) => l.st === "erro"));
  }

  // ==========================================
  // CONFERIR PALLET (Cliente Retira + matemática)
  // ==========================================
  function conferirPallet() {
    if (!validos().length) return;
    if (vols().some((l) => l.st === "sinc")) { toast("⏳ Aguarde o salvamento de todas as caixas!", true); return; }
    if (vols().some((l) => l.st === "erro")) { toast("⚠️ RESOLVA AS CAIXAS COM ERRO!", true); return; }

    // 🏢 CLIENTE RETIRA: uma linha por NF ainda não liberada
    const pend = [];
    validos().forEach((l) => {
      let cnpj = "";
      if (!ehInterno(l.codigo)) cnpj = l.codigo.substring(0, 14);
      else {   // etiqueta interna não tem CNPJ: usa o do destinatário na Base de Rotas
        const info = s.rotas[l.nf];
        const m = info && info.destinatario ? String(info.destinatario).match(/CNPJ:\s*([^)]*)\)/) : null;
        cnpj = m ? m[1].replace(/\D/g, "") : "";
      }
      if (cnpj) cnpj = cnpj.padStart(14, "0");
      if (cnpj && l.nf && s.retira.includes(cnpj) && !s.liberadas.includes(l.nf) && !pend.some((p) => p.nf === l.nf)) {
        pend.push({ nf: l.nf, cnpj, cliente: (s.rotas[l.nf] || {}).destinatario || "CLIENTE DESCONHECIDO (FORA DA BASE)" });
      }
    });
    if (pend.length) { modalRetira(pend); return; }

    s.divergencias = null;
    const r = conferirVolumes(validos().map((l) => l.codigo));
    if (r.status === "OK") {
      toast(r.msg);
      s.fase = "nfs"; atualizarTela(); $("bxChave").focus();
    } else {
      toast("⚠️ Faltam caixas nesse pallet.", true);
      s.divergencias = r.dados; atualizarTela(); modalDivergencias();
    }
  }

  // Mesma conta do conferirVolumesCaxias: cada NF (CNPJ + NF) precisa dos volumes 1..total
  function conferirVolumes(codigos) {
    const nfs = {};
    codigos.forEach((c) => {
      const p = partesDoCodigo(c);
      const k = (ehInterno(c) ? "INTERNO" : p.cnpj) + "_" + p.nf;
      if (!nfs[k]) nfs[k] = { nf: p.nf, total: p.total, bip: new Set() };
      else if (p.total > nfs[k].total) nfs[k].total = p.total;
      nfs[k].bip.add(p.vol);
    });
    const dados = [];
    Object.values(nfs).forEach((n) => {
      const falt = []; for (let v = 1; v <= n.total; v++) if (!n.bip.has(v)) falt.push(v);
      if (falt.length) dados.push({ nf: n.nf, esperado: n.total, lidos: n.bip.size, faltantes: falt.join(", ") });
    });
    return dados.length ? { status: "DIVERGENCIA", dados } : { status: "OK", msg: "✅ Todos os volumes do Pallet conferidos!" };
  }

  function modalDivergencias() {
    if (!s.divergencias) return;
    abrirModal("⚠️ Divergências no Pallet/Carga", `<p style="margin-top:0">Faltam caixas para fechar as NFs abaixo:</p>
      <div class="tabela-caixa"><table class="tabela"><thead><tr><th>NF</th><th>Qtd esperada</th><th>Qtd lida</th><th style="color:var(--erro)">Volumes faltantes</th></tr></thead><tbody>
      ${s.divergencias.map((d) => `<tr><td><b>${esc(d.nf)}</b></td><td>${esc(d.esperado)}</td><td>${esc(d.lidos)}</td><td class="cx-st-erro">Vol(s): ${esc(d.faltantes)}</td></tr>`).join("")}
      </tbody></table></div>`, 700);
  }

  function modalRetira(pend) {
    const modal = abrirModal("🏢 BLOQUEIO: CLIENTES RETIRA", `
      <p style="margin-top:0">Os volumes abaixo pertencem a clientes que <b>retiram no CD</b> e não devem ser embarcados sem autorização.</p>
      <div class="tabela-caixa" style="max-height:300px"><table class="tabela"><thead><tr><th>NF</th><th>Cliente / CNPJ</th><th style="text-align:center">Ação</th></tr></thead><tbody>
      ${pend.map((p, i) => `<tr><td><b>${esc(p.nf)}</b></td><td style="color:var(--texto-2)">${esc(p.cliente)}</td>
        <td style="text-align:center"><button class="botao roxo pequeno" type="button" data-liberar="${i}">🔓 LIBERAR</button></td></tr>`).join("")}
      </tbody></table></div>
      <div class="modal-botoes" style="justify-content:center"><button class="botao perigo" type="button" id="rtVoltar">❌ VOLTAR E EXCLUIR CAIXAS DA TELA</button></div>`, 650);
    modal.querySelector("#rtVoltar").addEventListener("click", () => {
      fecharModal(); toast("⚠️ Conferência pausada. Exclua os volumes de Cliente Retira da tabela com o botão vermelho.", true);
    });
    modal.querySelectorAll("[data-liberar]").forEach((b) => b.addEventListener("click", () => {
      const p = pend[Number(b.dataset.liberar)];
      pedirSenhaLider({ titulo: "LIBERAR CLIENTE RETIRA", texto: `Liberar a NF <b>${esc(p.nf)}</b> (cliente retira) para embarque.` }, async (senha) => {
        try {
          const r = await rpc("liberar_retira", { p_senha: senha, p_nf: p.nf, p_cnpj: p.cnpj, p_veiculo: s.veiculo, p_pallet: s.pallet });
          if (!r.ok) { toast("🚫 SENHA INCORRETA!", true); return; }
          if (!s.liberadas.includes(p.nf)) s.liberadas.push(p.nf);
          toast(`✅ NF ${p.nf} liberada! Reavaliando pallet...`);
          setTimeout(conferirPallet, 300);   // se houver outra NF pendente, o bloqueio volta
        } catch (e) { toast("❌ " + mensagemErro(e), true); }
      });
    }));
  }

  // ==========================================
  // CHAVES DAS NFs DO PALLET
  // ==========================================
  function salvarProgressoNf() {
    if (!s.veiculo || !s.pallet) return;
    rpc("salvar_progresso_nf", { p_veiculo: s.veiculo, p_pallet: s.pallet, p_chaves: chaves().map((l) => l.chave), p_filhas: s.filhas })
      .catch((e) => toast("⚠️ As NFs deste pallet não foram salvas no servidor: " + mensagemErro(e), true));
  }
  function salvarFilha(chave, nf) {
    rpc("salvar_filha", { p_chave: chave, p_nf: nf, p_veiculo: s.veiculo, p_pallet: s.pallet, p_tipo: s.tipo })
      .catch((e) => toast("⚠️ NF filha " + nf + " não foi salva: " + mensagemErro(e) + ". Ela será gravada ao concluir o pallet.", true));
  }

  function chaveEnter() {
    const inp = $("bxChave"); const val = inp.value.trim().replace(/\D/g, ""); inp.value = "";
    if (val.length !== 44) { toast("⚠️ Chave deve ter 44 números!", true); return; }
    if (chaves().some((l) => l.chave === val)) { toast("🔔 Já bipada neste Pallet!", true); return; }
    const nf = nfDaChave(val);
    const temCaixa = nfsFisicas().includes(nf);
    const rota = s.rotas[nf];
    let st;
    if (!rota) st = temCaixa ? "mae_fora" : "fora";
    else if (parseInt(rota.qtdVol) === 0) {
      st = "filha";
      if (!s.filhas.includes(nf)) s.filhas.push(nf);
      salvarFilha(val, nf);        // 🔥 a filha vai para o banco na mesma hora
    } else st = temCaixa ? "mae" : "pendente";
    s.linhas.unshift({ id: ++s.seq, t: "nf", chave: val, nf, st });
    desenharTabela();
    salvarProgressoNf();
    rpc("registrar_chave_nf", { p_chave: val, p_veiculo: s.veiculo, p_pallet: s.pallet }).catch(() => {});
  }

  function forcarFilha(l) {
    if (!s.filhas.includes(l.nf)) s.filhas.push(l.nf);
    l.st = "filha_forcada"; desenharTabela();
    salvarFilha(l.chave, l.nf);
    salvarProgressoNf();
    toast(`✅ NF ${l.nf} forçada como Filha e salva na base!`);
  }

  // Fora da base / pendente sai sem senha; as outras exigem o líder (a filha sai do banco)
  function removerChave(l) {
    if (l.st === "fora" || l.st === "pendente") {
      s.linhas = s.linhas.filter((x) => x !== l); s.filhas = s.filhas.filter((n) => n !== l.nf);
      desenharTabela(); salvarProgressoNf();
      toast("🗑️ Chave descartada da tela (Livre).");
      return;
    }
    pedirSenhaLider({ texto: "Para manter a integridade física do Pallet, a exclusão de volumes ou notas exige autorização.", botao: "🗑️ LIBERAR EXCLUSÃO",
      aoCancelar: () => toast("⚠️ Exclusão cancelada.") }, async (senha) => {
      try { await rpc("excluir_chave_nf", { p_chave: l.chave, p_veiculo: s.veiculo, p_pallet: s.pallet, p_senha: senha }); }
      catch (e) { toast("❌ " + mensagemErro(e), true); return; }
      s.linhas = s.linhas.filter((x) => x !== l); s.filhas = s.filhas.filter((n) => n !== l.nf);
      desenharTabela(); salvarProgressoNf();
      toast("🗑️ Chave NF Excluída!");
    });
  }

  function voltarParaVolumes() {
    s.fase = "volumes"; atualizarTela(); $("bxVolume").focus();
    toast("⬅️ Pode bipar a caixa esquecida! Suas NFs estão seguras na memória.");
  }

  // === FECHAR O PALLET E IR PRO PRÓXIMO ===
  function concluirPallet() {
    if (!chaves().length) { toast("⚠️ Bipe as chaves das NFs deste pallet primeiro!", true); return; }
    const fis = nfsFisicas();
    const lidas = chaves().map((l) => l.nf);
    const faltam = fis.filter((n) => !lidas.includes(n));                                   // tem caixa, mas não bipou a chave
    const sobram = lidas.filter((n) => !s.filhas.includes(n)).filter((n) => !fis.includes(n)); // bipou a chave (mãe) sem caixa
    if (faltam.length || sobram.length) { modalDivergenciaNf(faltam, sobram); return; }
    efetivarConclusao();
  }

  function modalDivergenciaNf(faltam, sobram) {
    let html = "";
    if (sobram.length) html += `<h3 style="color:var(--azul);margin-top:0">📦 NFs COM VOLUMES PENDENTES (OU FORA DA BASE)</h3>
      <p class="ajuda" style="margin:0 0 8px">Você bipou a chave destas NFs, mas <b>não há caixas físicas</b> para elas neste pallet.<br><b>💡 DICA:</b> Se você esqueceu de bipar a caixa física,
        feche esta janela e clique em "ESQUECI UMA CAIXA". Se for uma NF Filha que a base não reconheceu, force a marcação abaixo.</p>
      <table class="tabela"><tbody>${sobram.map((n, i) => `<tr><td style="color:var(--azul);font-weight:700">NF ${esc(n)}</td>
        <td style="text-align:right"><label style="cursor:pointer;display:inline-flex;align-items:center;gap:8px"><input type="checkbox" data-filha="${i}" style="transform:scale(1.5)"> <b>É FILHA? (Forçar)</b></label></td></tr>`).join("")}</tbody></table>`;
    if (faltam.length) html += `<h3 style="color:var(--erro);margin-top:18px">🚨 FALTAM LER (NFs OBRIGATÓRIAS)</h3>
      <p class="ajuda" style="margin:0 0 8px">Existem caixas destas NFs no pallet, você PRECISA bipar as chaves delas.</p>
      <table class="tabela"><tbody>${faltam.map((n) => `<tr><td class="cx-st-erro">NF ${esc(n)}</td></tr>`).join("")}</tbody></table>`;
    const modal = abrirModal("⚠️ Divergências de NFs no Pallet", html +
      `<button class="botao verde largo" type="button" id="dnConfirmar" style="margin-top:18px;height:52px">✅ CONFIRMAR E TENTAR CONCLUIR</button>`, 700);
    modal.querySelector("#dnConfirmar").addEventListener("click", () => {
      modal.querySelectorAll("[data-filha]:checked").forEach((c) => {
        const n = sobram[Number(c.dataset.filha)];
        if (!s.filhas.includes(n)) {
          s.filhas.push(n);
          chaves().filter((l) => l.nf === n).forEach((l) => (l.st = "filha"));
        }
      });
      desenharTabela();
      const resto = sobram.filter((n) => !s.filhas.includes(n));
      if (faltam.length) { fecharModal(); toast("⚠️ Você ainda precisa bipar chaves que estão faltando!", true); $("bxChave").focus(); return; }
      if (resto.length) { fecharModal(); toast("⚠️ Há NFs extras! Marque-as como filha ou exclua da tabela.", true); return; }
      fecharModal(); salvarProgressoNf(); efetivarConclusao();
    });
  }

  async function efetivarConclusao() {
    if (!confirm("Auditoria OK! Concluir este Pallet e arquivar NFs?")) return;
    mostrarProgresso("Salvando Pallet...", 85);
    try {
      const msg = await rpc("vincular_nfs", { p_veiculo: s.veiculo, p_pallet: s.pallet, p_chaves: chaves().map((l) => l.chave), p_filhas: s.filhas, p_tipo: s.tipo });
      esconderProgresso();
      alert(msg);
      // PREPARA PARA O PRÓXIMO PALLET (soma 1 no número)
      s.linhas = []; s.filhas = []; s.etiquetas = {}; s.divergencias = null; s.fase = "volumes";
      const n = parseInt(s.pallet);
      if (!isNaN(n)) s.pallet = String(n + 1).padStart(2, "0");
      garantirOpcaoPallet(); atualizarTela(); $("bxVolume").focus();
    } catch (e) { esconderProgresso(); alert("❌ FALHA AO SALVAR PALLET:\n" + mensagemErro(e)); }
  }

  // ==========================================
  // 👑 MODO LÍDER: SINCRONIZAR E FECHAR CARGA
  // ==========================================
  async function sincronizarEquipe() {
    if (!s.veiculo) return;
    mostrarProgresso("Mapeando Pallets da Doca...", 60);
    let pallets;
    try { pallets = await rpc("pallets_do_rascunho", { p_veiculo: s.veiculo }); }
    catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); return; }
    esconderProgresso();
    if (!pallets.length) { toast("⚠️ Nenhum pallet encontrado no banco para este Veículo.", true); return; }
    const modal = abrirModal("👑 FECHAMENTO DE CARGA", `
      <p style="margin-top:0;font-size:16px">Selecione quais pallets do veículo <b style="background:#eee;padding:2px 8px;border-radius:6px">${esc(s.veiculo)}</b> farão parte deste carregamento final:</p>
      <div class="tabela-caixa" style="max-height:420px"><table class="tabela"><thead><tr>
        <th style="width:50px;text-align:center"><input type="checkbox" id="lpTodos" style="transform:scale(1.6)"></th><th>Pallet</th>
        <th style="text-align:center">Volumes</th><th style="text-align:center">Status NFs</th></tr></thead><tbody>
      ${pallets.map((p, i) => `<tr><td style="text-align:center"><input type="checkbox" data-plt="${i}" style="transform:scale(1.5)"></td>
        <td style="font-weight:700;font-size:16px">PLT ${esc(p.plt)}</td><td style="text-align:center;font-weight:700;color:var(--azul)">${fmtNum(p.vols)}</td>
        <td style="text-align:center">${p.pendentes > 0 ? `<span class="cx-st-erro">⚠️ ${esc(p.pendentes)} NFs s/ Chave</span>` : `<span class="cx-st-ok">✅ OK</span>`}
          ${p.retira && p.retira.length ? `<br><span style="color:#8e44ad;font-weight:700">🏢 CLIENTE RETIRA: NF ${esc(p.retira.join(", "))}</span>` : ""}</td></tr>`).join("")}
      </tbody></table></div>
      <div class="modal-botoes"><button class="botao claro" type="button" id="lpCancelar">❌ CANCELAR</button>
        <button class="botao verde" type="button" id="lpFechar" style="font-size:16px">🚀 AUDITAR E FECHAR CARGA</button></div>`, 900);
    modal.querySelector("#lpTodos").addEventListener("change", (ev) => modal.querySelectorAll("[data-plt]").forEach((c) => (c.checked = ev.target.checked)));
    modal.querySelector("#lpCancelar").addEventListener("click", fecharModal);
    modal.querySelector("#lpFechar").addEventListener("click", () => {
      const sel = [...modal.querySelectorAll("[data-plt]:checked")].map((c) => pallets[Number(c.dataset.plt)].plt);
      fecharCarga(sel);
    });
  }

  async function fecharCarga(sel) {
    if (!sel.length) { toast("⚠️ Selecione pelo menos um Pallet para fechar a carga!", true); return; }
    if (!confirm(`Auditar e Gerar Carregamento DEFINITIVO para os pallets selecionados?\n\nPallets: ${sel.join(", ")}`)) return;
    fecharModal();
    mostrarProgresso("Auditoria de Segurança e Fechamento...", 90);
    try {
      const res = await rpc("gerar_carregamento", { p_tipo: s.tipo, p_planta: CONFIG_APP.PLANTA, p_veiculo: s.veiculo, p_pallets: sel });
      esconderProgresso();
      if (res.status === "OK") {
        alert(`✅ SUCESSO ABSOLUTO!\n\nCarga validada com segurança e fechada.\nFoi gerado o ID: ${res.id}\nTotal de Caixas Consolidadas: ${res.qtd}`);
        limpar(true);
      } else if (res.status === "ERRO_FALTA_CHAVE") {
        abrirModal("🛑 OPERAÇÃO BLOQUEADA!", `<p style="margin-top:0">Existem NFs que ainda não foram auditadas (falta bipar a Chave da NF).</p>
          <div class="tabela-caixa" style="max-height:260px"><table class="tabela"><thead><tr><th>Nota fiscal</th><th>Localização</th></tr></thead><tbody>
          ${res.dados.map((d) => `<tr><td style="font-weight:700;font-size:17px">NF ${esc(d.nf)}</td><td style="color:var(--dourado-escuro);font-weight:700">PALLET ${esc(d.plt)}</td></tr>`).join("")}
          </tbody></table></div>
          <button class="botao largo" type="button" style="margin-top:18px;background:var(--erro)" onclick="fecharModal()">FECHAR E AVISAR EQUIPE</button>`, 560);
      } else alert(res.msg);
    } catch (e) { esconderProgresso(); alert("❌ ERRO: " + mensagemErro(e)); }
  }

  // ==========================================
  // LOTE DE ETIQUETAS
  // ==========================================
  async function imprimirLote() {
    const lista = validos().slice().reverse();     // na ordem dos bipes
    if (!lista.length) { toast("⚠️ Nenhuma caixa na tela para imprimir!", true); return; }
    const faltam = lista.filter((l) => !s.etiquetas[l.codigo]);
    if (faltam.length) {
      if (!confirm(`Existem ${faltam.length} caixas recuperadas. O sistema vai baixar os dados delas. Continuar?`)) return;
      for (let i = 0; i < faltam.length; i++) {
        mostrarProgresso(`Preparando lote... (${i + 1}/${faltam.length})`, (i / faltam.length) * 100);
        try {
          const res = await rpc("etiqueta_manual", { p_codigo: faltam[i].codigo });
          if (!res.erro) { const d = res.etiqueta; d.codigoBarras = gerarCodigoBarras(prefixoPlanta(), d.nf, d.vol, d.total, d.uf); s.etiquetas[faltam[i].codigo] = d; }
        } catch (e) { /* segue com as outras */ }
      }
      esconderProgresso();
    }
    const fila = lista.map((l) => s.etiquetas[l.codigo]).filter(Boolean);
    if (!fila.length) { toast("⚠️ Erro ao montar lote.", true); return; }
    if (!confirm(`Imprimir um lote de ${fila.length} etiquetas agora?`)) return;
    fila.forEach((d) => enfileirarImpressao({ ...d }));
    toast("✅ Lote enviado para a impressora!");
  }

  // ==========================================
  // LIMPAR / CANCELAR
  // ==========================================
  function limpar(forcar) {
    if (!forcar && validos().length > 0) {
      if (confirm("Deseja APENAS LIMPAR A TELA?\n\nIsso manterá todos os dados seguros no banco para a equipe continuar trabalhando.\n\n[OK] = Limpar Tela\n[Cancelar] = Ver opções de exclusão do banco")) {
        limpezaVisual(); return;
      }
      if (!confirm("⚠️ ALERTA VERMELHO: Você deseja EXCLUIR ESTE PALLET DO BANCO?\n\nIsso vai apagar todo o trabalho de rascunho deste pallet!\n\n[OK] = APAGAR TUDO\n[Cancelar] = Abortar e voltar pra tela")) return;
      const veiculo = s.veiculo, pallet = s.pallet;
      pedirSenhaLider({ texto: `Apagar do banco TODO o rascunho do <b>PLT ${esc(pallet)}</b> de <b>${esc(veiculo)}</b>.`, botao: "🗑️ APAGAR RASCUNHO",
        aoCancelar: () => toast("⚠️ Exclusão cancelada.") }, async (senha) => {
        mostrarProgresso("Cancelando rascunho no banco...", 60);
        try {
          await rpc("apagar_rascunho_pallet", { p_veiculo: veiculo, p_pallet: pallet, p_senha: senha });
          esconderProgresso(); limpezaVisual();
          toast("🧹 Operação autorizada. O rascunho DESTE pallet foi apagado!");
        } catch (e) { esconderProgresso(); alert("❌ " + mensagemErro(e)); }
      });
      return;
    }
    limpezaVisual();
  }

  function limpezaVisual() {
    const rotas = s.rotas, retira = s.retira;
    s = novoEstado(); s.rotas = rotas; s.retira = retira;
    if (paginaAtual === "bipagem" && $("bxVeiculo")) {
      $("bxVeiculo").value = ""; $("bxPallet").value = "";
      atualizarTela(); $("bxVeiculo").focus();
    }
  }

  return { abrir };
})();
