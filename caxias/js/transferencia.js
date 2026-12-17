// =====================================================================
// TRANSFERÊNCIA (Transferencia.html): volumes avulsos, NF completa ou pallet completo.
// 🔒 Carga já fechada (CXS/VLS/PFZ) na origem ou no destino = senha do líder (o banco confere).
// =====================================================================
PAGINAS.transferencia = (() => {
  let modo = null;          // VOLUMES / NF / PALLET
  let vols = [];            // volumes avulsos bipados
  let origemOk = "";        // origem confirmada (volumes avulsos)
  let destinoOk = false;

  const TXT_RESTRITA = "Você está tentando alterar (extrair ou inserir) volumes em uma carga <b>já finalizada</b>. Isso pode afetar CT-es já emitidos.";
  const up = (id) => $(id).value.trim().toUpperCase();

  function abrir(el) {
    el.innerHTML = `<div class="topo"><div><h1>🔄 Transferência</h1><p>O que você deseja mover entre as cargas?</p></div>
        <a class="botao claro" href="#/inicio">⬅️ VOLTAR AO INÍCIO</a></div>
      <div id="trConteudo"></div>`;
    modo = null; escolher();
  }

  function escolher() {
    $("trConteudo").innerHTML = `<div class="cartao" style="max-width:520px;margin:0 auto;text-align:center">
      <h2 style="color:var(--azul)">🔄 TIPO DE TRANSFERÊNCIA</h2>
      <div class="cx-escolha">
        <button class="botao" type="button" data-modo="VOLUMES">📦 TRANSFERIR VOLUMES AVULSOS</button>
        <button class="botao roxo" type="button" data-modo="NF">📄 TRANSFERIR NOTA FISCAL (NF)</button>
        <button class="botao dourado" type="button" data-modo="PALLET">🧱 TRANSFERIR PALLET COMPLETO</button>
      </div></div>`;
    $("trConteudo").querySelectorAll("[data-modo]").forEach((b) => b.addEventListener("click", () => {
      modo = b.dataset.modo;
      if (modo === "VOLUMES") telaVolumes(); else if (modo === "NF") telaNf(); else telaPallet();
    }));
  }

  // Executa direto ou pede a senha do líder (carga fechada)
  function comSenhaSeFechada(origem, destino, acao) {
    if (ehCargaFechada(origem) || ehCargaFechada(destino)) pedirSenhaLider({ titulo: "AÇÃO RESTRITA", texto: TXT_RESTRITA, botao: "🔓 LIBERAR",
      aoCancelar: () => toast("⚠️ Transferência abortada por segurança.", true) }, acao);
    else acao(null);
  }

  // ==========================================
  // PALLET COMPLETO
  // ==========================================
  function telaPallet() {
    $("trConteudo").innerHTML = `<div class="cartao"><h2 style="color:var(--dourado-escuro)">🧱 TRANSFERÊNCIA DE PALLET COMPLETO</h2>
      <div class="form-grade">
        <div class="campo"><label for="tpOrigem">Carregamento de origem</label><input class="entrada" id="tpOrigem" placeholder="Ex: CXS19031430R ou MANHA_RODOVIARIO_1"></div>
        <div class="campo"><label for="tpDestino">Carregamento de destino</label><input class="entrada" id="tpDestino" placeholder="Ex: CXS20031000R"></div>
        <div class="campo"><label for="tpPallet">Número do pallet (origem)</label>
          <div style="display:flex;gap:8px"><input class="entrada" id="tpPallet" type="number" placeholder="Ex: 01" style="flex:1"><button class="botao" id="tpBuscar" type="button">🔍 BUSCAR</button></div></div>
      </div></div>
      <div class="espaco"></div><div id="tpResumo"></div>`;
    $("tpBuscar").addEventListener("click", async () => {
      const o = up("tpOrigem"), d = up("tpDestino"), p = $("tpPallet").value.trim();
      if (!o || !d || !p) { toast("Preencha Origem, Destino e Pallet!", true); return; }
      mostrarProgresso("Buscando Pallet...", 50);
      let res;
      try { res = await rpc("contar_volumes_pallet", { p_origem: o, p_pallet: p }); } catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); return; }
      esconderProgresso();
      if (res.erro) { $("tpResumo").innerHTML = ""; toast("❌ " + res.erro, true); return; }
      $("tpResumo").innerHTML = `<div class="cartao" style="text-align:center;border:2px solid var(--dourado)">
        <h2 style="color:var(--azul)">📦 PALLET ENCONTRADO!</h2>
        <p style="font-size:18px">O Pallet <b>${esc(String(p).padStart(2, "0"))}</b> da carga <b>${esc(o)}</b> contém <b style="color:var(--erro)">${fmtNum(res.qtd)}</b> caixas/NFs.</p>
        <p style="color:var(--texto-2)">Deseja mover todos eles agora para a carga <b>${esc(d)}</b>?</p>
        <button class="botao verde" id="tpOk" type="button" style="height:52px;font-size:16px">✅ SIM, TRANSFERIR PALLET COMPLETO</button></div>`;
      $("tpOk").addEventListener("click", () => comSenhaSeFechada(o, d, async (senha) => {
        mostrarProgresso("Transferindo Pallet Completo...", 80);
        try {
          const r = await rpc("transferir_pallet", { p_origem: o, p_destino: d, p_pallet: p, p_senha: senha });
          esconderProgresso(); alert(r.msg); if (r.status === "OK") location.hash = "#/inicio";
        } catch (e) { esconderProgresso(); alert("❌ " + mensagemErro(e)); }
      }));
    });
  }

  // ==========================================
  // NOTA FISCAL COMPLETA
  // ==========================================
  function telaNf() {
    $("trConteudo").innerHTML = `<div class="cartao"><h2 style="color:#8e44ad">📄 TRANSFERÊNCIA DE NOTA FISCAL (NF)</h2>
      <div class="form-grade">
        <div class="campo"><label for="tnOrigem">Carregamento de origem</label><input class="entrada" id="tnOrigem" placeholder="Ex: CXS19031430R ou MANHA_RODOVIARIO_1"></div>
        <div class="campo"><label for="tnDestino">Carregamento de destino</label><input class="entrada" id="tnDestino" placeholder="Ex: CXS20031000R"></div>
        <div class="campo"><label for="tnNf">Número da nota fiscal</label>
          <div style="display:flex;gap:8px"><input class="entrada" id="tnNf" type="number" placeholder="Ex: 123456" style="flex:1"><button class="botao roxo" id="tnBuscar" type="button">🔍 BUSCAR NF</button></div></div>
      </div></div>
      <div class="espaco"></div><div id="tnResumo"></div>`;
    $("tnBuscar").addEventListener("click", async () => {
      const o = up("tnOrigem"), d = up("tnDestino"), nf = $("tnNf").value.trim();
      if (!o || !d || !nf) { toast("Preencha Origem, Destino e a Nota Fiscal!", true); return; }
      mostrarProgresso("Buscando NF na Base...", 50);
      let res;
      try { res = await rpc("contar_volumes_nf", { p_origem: o, p_nf: nf }); } catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); return; }
      esconderProgresso();
      if (res.erro) { $("tnResumo").innerHTML = ""; toast("❌ " + res.erro, true); return; }
      const fechada = ehCargaFechada(d);
      $("tnResumo").innerHTML = `<div class="cartao" style="text-align:center;border:2px solid #8e44ad">
        <h2 style="color:#8e44ad">📄 NOTA FISCAL ENCONTRADA!</h2>
        <p style="font-size:18px">A NF <b>${esc(nf)}</b> da carga <b>${esc(o)}</b> possui <b style="color:var(--erro)">${fmtNum(res.qtd)}</b> volume(s) bipado(s).</p>
        ${fechada ? "" : `<div class="campo" style="max-width:300px;margin:16px auto"><label for="tnPlt" style="color:var(--dourado-escuro)">🎯 Em qual pallet de destino ela vai?</label>
          <input class="entrada" id="tnPlt" type="number" placeholder="EX: 01" style="border:2px solid var(--dourado);text-align:center"></div>`}
        <p style="color:var(--texto-2)">Deseja transferir todos os volumes desta NF para a carga <b>${esc(d)}</b>?</p>
        <button class="botao verde" id="tnOk" type="button" style="height:52px;font-size:16px">✅ SIM, TRANSFERIR NF COMPLETA</button></div>`;
      $("tnOk").addEventListener("click", () => {
        const plt = fechada ? "" : $("tnPlt").value.trim();
        if (!fechada && !plt) { toast("⚠️ Digite o Pallet de destino para o Rascunho!", true); $("tnPlt").focus(); return; }
        comSenhaSeFechada(o, d, async (senha) => {
          mostrarProgresso("Transferindo NF Completa...", 80);
          try {
            const r = await rpc("transferir_nf", { p_origem: o, p_destino: d, p_nf: nf, p_pallet_dest: plt, p_senha: senha });
            esconderProgresso(); alert(r.msg); if (r.status === "OK") location.hash = "#/inicio";
          } catch (e) { esconderProgresso(); alert("❌ " + mensagemErro(e)); }
        });
      });
    });
  }

  // ==========================================
  // VOLUMES AVULSOS
  // ==========================================
  function telaVolumes() {
    vols = []; origemOk = "";
    $("trConteudo").innerHTML = `<div class="cartao"><h2 style="color:var(--azul)">📦 TRANSFERÊNCIA DE VOLUMES AVULSOS</h2>
      <div class="form-grade">
        <div class="campo"><label for="tvOrigem">Carregamento de origem</label>
          <div style="display:flex;gap:8px"><input class="entrada" id="tvOrigem" placeholder="DE ONDE VÃO SAIR AS CAIXAS?" style="flex:1"><button class="botao" id="tvBuscar" type="button">🔍 BUSCAR</button></div>
          <div id="tvResumo" class="aviso info oculto" style="margin-top:8px"></div></div>
        <div class="campo"><label for="tvBipe">Bipe o volume a ser transferido</label>
          <input class="entrada grande" id="tvBipe" placeholder="BIPE O VOLUME..." disabled autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></div>
      </div></div>
      <div class="espaco"></div>
      <div class="cartao" style="padding:0">
        <div style="padding:14px;text-align:right"><button class="botao verde oculto" id="tvDestino" type="button">🔄 ESCOLHER DESTINO</button></div>
        <div class="tabela-caixa" style="border:0;border-top:1px solid var(--borda);border-radius:0"><table class="tabela"><thead><tr><th>Volumes selecionados para transferir</th><th style="text-align:center">Ação</th></tr></thead>
          <tbody id="tvCorpo"></tbody></table></div></div>`;
    $("tvBuscar").addEventListener("click", buscarOrigem);
    $("tvOrigem").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) buscarOrigem(); });
    $("tvBipe").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); bipar(); } });
    $("tvCorpo").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-tirar]"); if (!b) return;
      vols.splice(Number(b.dataset.tirar), 1); desenhar();
    });
    $("tvDestino").addEventListener("click", modalDestino);
    window.focarCampoAtivo = () => { const e = $("tvBipe"); if (e && !e.disabled && !document.querySelector(".modal-fundo")) e.focus(); };
  }

  async function buscarOrigem() {
    const o = up("tvOrigem"); if (!o || origemOk) return;
    mostrarProgresso("Buscando Origem...", 50);
    let res;
    try { res = await rpc("resumo_carga", { p_carga: o }); } catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); return; }
    esconderProgresso();
    if (res.erro || res.isNovo) { toast("❌ Carregamento de Origem não encontrado na base!", true); return; }
    origemOk = o;
    $("tvResumo").innerHTML = `<b>TIPO:</b> ${esc(res.tipo)} | <b>NFs:</b> ${fmtNum(res.nfs)} | <b>VOLS:</b> ${fmtNum(res.vols)}`;
    $("tvResumo").classList.remove("oculto");
    $("tvOrigem").disabled = true; $("tvBuscar").disabled = true; $("tvBipe").disabled = false; $("tvBipe").focus();
  }

  function bipar() {
    const inp = $("tvBipe"); const bruto = inp.value; inp.value = "";
    if (!bruto.trim()) return;
    const r = lerCodigoVolume(bruto);
    if (r.erro) { toast(r.erro, true); return; }
    if (vols.includes(r.codigo)) { toast("🔔 Já bipado na lista!", true); return; }
    vols.unshift(r.codigo); desenhar();
  }
  function desenhar() {
    $("tvCorpo").innerHTML = vols.map((v, i) => `<tr><td class="mono">${esc(v)}</td><td style="text-align:center"><button class="botao perigo pequeno" data-tirar="${i}" type="button">Excluir</button></td></tr>`).join("");
    $("tvDestino").classList.toggle("oculto", vols.length === 0);
  }

  function modalDestino() {
    if (!vols.length) return;
    destinoOk = false;
    const modal = abrirModal("🔄 Selecionar Destino", `
      <p style="margin-top:0">Você está transferindo <b>${vols.length}</b> volume(s) da carga <b>${esc(origemOk)}</b>.</p>
      <div class="campo"><label for="tdDestino">Carregamento de destino</label>
        <div style="display:flex;gap:8px"><input class="entrada" id="tdDestino" placeholder="CXS... OU MANHA_RODOVIARIO_1" style="flex:1"><button class="botao" id="tdVerificar" type="button">🔍 VERIFICAR</button></div></div>
      <div class="campo oculto" id="tdPltCampo"><label for="tdPlt" style="color:var(--dourado-escuro)">🎯 Qual o número do pallet de destino?</label>
        <input class="entrada" id="tdPlt" type="number" placeholder="EX: 01" style="border:2px solid var(--dourado)"></div>
      <div class="aviso info oculto" id="tdResumo"></div>
      <button class="botao verde largo oculto" id="tdEfetivar" type="button" style="margin-top:14px">🚀 EFETIVAR TRANSFERÊNCIA</button>`, 520);
    const verificar = async () => {
      const d = up("tdDestino"); if (!d) return;
      $("tdPltCampo").classList.toggle("oculto", ehCargaFechada(d));
      mostrarProgresso("Consultando...", 50);
      let res;
      try { res = await rpc("resumo_carga", { p_carga: d }); } catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); return; }
      esconderProgresso();
      let tipo = res.tipo, nfs = res.nfs, vl = res.vols;
      if (res.isNovo) {
        if (!confirm(`🏗️ CARGA NÃO ENCONTRADA\n\nO carregamento ${d} ainda não existe no sistema.\nSe você continuar, o sistema irá criar este carregamento do zero e mover os volumes para ele.\n\nO nome está digitado corretamente?`)) {
          $("tdDestino").value = ""; $("tdDestino").focus(); $("tdPltCampo").classList.add("oculto");
          $("tdResumo").classList.add("oculto"); $("tdEfetivar").classList.add("oculto"); return;
        }
        let novo = "RODOVIÁRIO";
        if (d.includes("AEREO") || d.endsWith("A")) novo = "AÉREO";
        else if (d.includes("GARANTIA") || d.endsWith("G")) novo = "GARANTIA";
        else if (d.includes("ROTA_DIRETA") || d.endsWith("D")) novo = "ROTA_DIRETA_MBB";
        tipo = novo + " (NOVA CRIADA)"; nfs = 0; vl = 0;
        toast("✨ Carga Nova liberada! Digite o Pallet e confirme.");
      }
      $("tdResumo").innerHTML = `<b>DESTINO VÁLIDO!</b> Tipo: ${esc(tipo)} | NFs: ${fmtNum(nfs)} | Vols: ${fmtNum(vl)}`;
      $("tdResumo").classList.remove("oculto"); $("tdEfetivar").classList.remove("oculto");
      destinoOk = true;
    };
    modal.querySelector("#tdVerificar").addEventListener("click", verificar);
    modal.querySelector("#tdDestino").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) verificar(); });
    modal.querySelector("#tdEfetivar").addEventListener("click", () => {
      const d = up("tdDestino"); if (!destinoOk || !d || d === origemOk) return;
      const fechada = ehCargaFechada(d);
      const plt = fechada ? "" : $("tdPlt").value.trim();
      if (!fechada && !plt) { toast("⚠️ Digite o Número do Pallet de destino!", true); $("tdPlt").focus(); return; }
      fecharModal();
      const lista = vols.slice();
      comSenhaSeFechada(origemOk, d, async (senha) => {
        mostrarProgresso("Transferindo...", 80);
        try {
          const r = await rpc("transferir_volumes", { p_origem: origemOk, p_destino: d, p_volumes: lista, p_pallet_dest: plt, p_senha: senha });
          esconderProgresso(); alert(r.msg);
          if (r.status === "OK") telaVolumes();
        } catch (e) { esconderProgresso(); alert("❌ " + mensagemErro(e)); }
      });
    });
  }

  return { abrir };
})();
