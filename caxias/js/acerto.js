// =====================================================================
// 🚑 ACERTO DE CARGA (Acerto.html): aberto pelo botão vermelho do status.
// Bipa volume faltante → embalagem → chave da NF; exclui cópias duplicadas.
// =====================================================================
PAGINAS.acerto = (() => {
  let carr = "", tipo = "", faltantes = [], duplicados = [], lidos = [], volTemp = null, embTemp = "";

  function abrir(el) {
    carr = (parametroURL("c") || "").trim();
    if (!carr) { location.hash = "#/inicio"; return; }
    el.innerHTML = `
      <div class="topo"><div><h1 style="color:var(--erro)">🚑 ACERTO DE CARGA FECHADA</h1></div>
        <a class="botao claro" href="#/inicio">⬅️ VOLTAR AO INÍCIO</a></div>
      <div class="aviso" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;font-size:14px">
        <div><b style="font-size:17px">CARGA EM ACERTO: <span style="color:var(--azul)">${esc(carr)}</span></b><br>Bipe os volumes que faltam ou exclua as duplicatas para deixar a carga verde.</div>
        <button class="botao" id="acAtualizar" type="button">🔄 ATUALIZAR TELA</button></div>
      <div class="espaco"></div>
      <div id="acPerfeita" class="cx-perfeita oculto"><div style="font-size:50px">✅</div><h2>CARGA PERFEITA!</h2>
        <p>Não há mais volumes faltando e nem caixas duplicadas.</p><a class="botao claro" href="#/inicio" style="margin-top:12px">VOLTAR PARA O INÍCIO</a></div>
      <div id="acTrabalho" class="cx-duas">
        <div class="cartao">
          <div class="campo"><label for="acVol">1. Bipe o volume pendente</label><input class="entrada grande" id="acVol" placeholder="BIPE AQUI..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"></div>
          <div class="campo"><label for="acEmb">2. Bipe a embalagem</label><input class="entrada grande" id="acEmb" placeholder="AGUARDANDO VOLUME..." disabled autocomplete="off" spellcheck="false"></div>
          <div class="campo"><label for="acNf">3. Bipe a chave da NF</label><input class="entrada grande" id="acNf" placeholder="AGUARDANDO EMBALAGEM..." disabled autocomplete="off" spellcheck="false"></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:14px">
          <div id="acDupCaixa" class="cartao oculto" style="padding:0;border:2px solid var(--erro)">
            <h2 style="margin:0;padding:12px 16px;background:var(--erro);color:#fff;border-radius:12px 12px 0 0">⚠️ VOLUMES DUPLICADOS</h2>
            <div class="tabela-caixa" style="max-height:170px;border:0"><table class="tabela"><thead><tr><th>NF</th><th>Volume</th><th style="text-align:center">Ação</th></tr></thead><tbody id="acDup"></tbody></table></div></div>
          <div class="cartao" style="padding:0">
            <h2 style="margin:0;padding:12px 16px;background:var(--azul);color:#fff;border-radius:12px 12px 0 0">🔍 LISTA DE PROCURADOS (FALTAM)</h2>
            <div class="tabela-caixa" style="border:0;max-height:360px"><table class="tabela"><thead><tr><th>NF</th><th>Volume faltante</th><th>Status</th></tr></thead><tbody id="acFalt"></tbody></table></div>
            <div style="padding:14px;border-top:1px solid var(--borda)"><button class="botao verde largo oculto" id="acSalvar" type="button" style="height:52px;font-size:16px">✅ SALVAR BIPE E CONSERTAR CARGA</button></div>
          </div>
        </div>
      </div>`;
    $("acAtualizar").addEventListener("click", carregar);
    $("acVol").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); volEnter(); } });
    $("acEmb").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); embEnter(); } });
    $("acNf").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); nfEnter(); } });
    $("acDup").addEventListener("click", (ev) => { const b = ev.target.closest("[data-dup]"); if (b) excluirCopia(duplicados[Number(b.dataset.dup)]); });
    $("acSalvar").addEventListener("click", salvar);
    window.focarCampoAtivo = () => { for (const id of ["acVol", "acEmb", "acNf"]) { const e = $(id); if (e && !e.disabled) { e.focus(); return; } } };
    carregar();
  }

  async function carregar() {
    mostrarProgresso("Buscando Diagnóstico da Carga...", 50);
    let res;
    try { res = await rpc("pendencias_carga", { p_carr: carr }); } catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); return; }
    esconderProgresso();
    if (paginaAtual !== "acerto") return;
    tipo = res.tipo; faltantes = res.faltantes; duplicados = res.duplicados; lidos = []; volTemp = null; embTemp = "";
    $("acPerfeita").classList.add("oculto"); $("acTrabalho").classList.remove("oculto");
    $("acVol").disabled = faltantes.length === 0; $("acEmb").disabled = true; $("acNf").disabled = true;
    $("acSalvar").classList.add("oculto");
    desenhar();
    if (!$("acVol").disabled) $("acVol").focus();
  }

  function desenhar() {
    $("acDupCaixa").classList.toggle("oculto", duplicados.length === 0);
    $("acDup").innerHTML = duplicados.map((d, i) => `<tr><td><b>${esc(d.nf)}</b></td><td>Vol ${esc(d.vol)}</td>
      <td style="text-align:center"><button class="botao perigo pequeno" data-dup="${i}" type="button">🗑️ EXCLUIR CÓPIA</button></td></tr>`).join("");
    $("acFalt").innerHTML = faltantes.length ? faltantes.map((f) => {
      const ja = lidos.some((l) => l.nf === f.nf && l.vol === f.vol);
      return `<tr style="background:${ja ? "#e8f5e9" : "#fff"}"><td><b>${esc(f.nf)}</b></td><td>Vol ${esc(f.vol)} de ${esc(f.total)}</td>
        <td class="${ja ? "cx-st-ok" : "cx-st-erro"}">${ja ? "✅ PRONTO" : "❌ PENDENTE"}</td></tr>`;
    }).join("") : `<tr><td colspan="3" class="cx-st-ok" style="text-align:center">Nenhum volume faltando!</td></tr>`;
    if (!faltantes.length && !duplicados.length) {
      $("acTrabalho").classList.add("oculto"); $("acPerfeita").classList.remove("oculto");
    } else if (faltantes.length && lidos.length === faltantes.length) {
      $("acSalvar").classList.remove("oculto"); $("acVol").disabled = true;
    }
  }

  async function excluirCopia(d) {
    if (!confirm("Atenção! Isso vai deletar apenas UMA cópia deste volume no banco. Confirma?")) return;
    mostrarProgresso("Excluindo cópia...", 70);
    try { const msg = await rpc("excluir_copia", { p_carr: carr, p_vol: d.volCru }); esconderProgresso(); toast(msg); carregar(); }
    catch (e) { esconderProgresso(); toast("❌ " + mensagemErro(e), true); }
  }

  function volEnter() {
    const inp = $("acVol"); const bruto = inp.value; inp.value = "";
    if (!bruto.trim()) return;
    const r = lerCodigoVolume(bruto);
    if (r.erro) { toast(r.erro, true); return; }
    const p = partesDoCodigo(r.codigo);
    const alvo = faltantes.find((f) => String(f.nf) === p.nf && Number(f.vol) === p.vol);
    if (!alvo) { toast(`🚫 Volume rejeitado! A NF ${p.nf} Vol ${p.vol} não está faltando nesta carga.`, true); return; }
    if (lidos.some((l) => l.nf === p.nf && l.vol === p.vol)) { toast("🔔 Você já corrigiu esse volume agora!", true); return; }
    volTemp = { volCru: r.codigo, nf: p.nf, vol: p.vol, total: alvo.total, cnpj: alvo.cnpj };
    $("acVol").disabled = true; $("acEmb").disabled = false; $("acEmb").placeholder = "BIPE A EMBALAGEM..."; $("acEmb").focus();
  }

  function embEnter() {
    const inp = $("acEmb"); const emb = inp.value.trim().toUpperCase(); inp.value = "";
    if (!emb) return;
    if (emb.length !== 6 || !emb.startsWith("C")) { toast("🚫 Embalagem inválida! Padrão correto: C + 5 números (Ex: C00015)", true); return; }
    embTemp = emb;
    $("acEmb").disabled = true; $("acNf").disabled = false; $("acNf").placeholder = "BIPE A CHAVE DA NF..."; $("acNf").focus();
  }

  function nfEnter() {
    const inp = $("acNf"); const chave = inp.value.trim().replace(/\D/g, ""); inp.value = "";
    if (chave.length !== 44) { toast("⚠️ Chave inválida!", true); return; }
    const nfc = nfDaChave(chave);
    if (nfc !== volTemp.nf) { toast(`🚫 Erro! A chave pertence à NF ${nfc}, mas a caixa é da NF ${volTemp.nf}.`, true); return; }
    volTemp.embalagem = embTemp; volTemp.chave = chave; volTemp.cubagem = (parseInt(embTemp.replace(/\D/g, "")) || 0) / 1000;
    lidos.push(volTemp); volTemp = null; embTemp = "";
    $("acNf").disabled = true; $("acVol").disabled = false; $("acEmb").placeholder = "AGUARDANDO VOLUME..."; $("acNf").placeholder = "AGUARDANDO EMBALAGEM...";
    desenhar(); if (!$("acVol").disabled) $("acVol").focus();
    toast("✅ LIDO COM SUCESSO!");
  }

  async function salvar() {
    if (!confirm("Salvar e consertar os dados no banco?")) return;
    mostrarProgresso("Injetando Acertos...", 80);
    try { const msg = await rpc("salvar_acertos", { p_carr: carr, p_bipes: lidos, p_tipo: tipo }); esconderProgresso(); alert(msg); carregar(); }
    catch (e) { esconderProgresso(); alert("❌ ERRO: " + mensagemErro(e)); }
  }

  return { abrir };
})();
