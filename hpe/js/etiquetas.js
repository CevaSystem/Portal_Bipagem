// =====================================================================
// GERAR ETIQUETAS (avulsa): bipa o ID Batch e imprime as etiquetas de
// todos os volumes do pedido. "Finalizar" grava o log (Base_Etiquetas).
// Igual ao Etiquetas.html do app atual.
// =====================================================================
PAGINAS.etiquetas = (() => {
  let lotes = [];      // batches gerados nesta tela (vão para o log)
  let linhas = [];     // linhas da tabela, a mais nova primeiro

  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Gerar etiquetas</h1><p>Bipe o ID Batch: saem as etiquetas de todos os volumes do pedido.</p></div></div>
      <div class="hpe-acoes">
        <button class="botao verde ${lotes.length ? "" : "oculto"}" id="etqFinalizar" type="button">🚀 FINALIZAR E SALVAR LOG</button>
        <span style="flex:1"></span>
        <button class="botao cinza" id="etqLimpar" type="button">🧹 LIMPAR / CANCELAR</button>
      </div>
      <div class="cartao">
        <div class="campo" style="margin:0"><label for="etqBatch">Bipe a etiqueta HPE (ID Batch) – gera as etiquetas de todos os volumes do pedido</label>
          <input class="entrada bip-input" id="etqBatch" placeholder="BIPE OU DIGITE O ID BATCH..." autocomplete="off" spellcheck="false"></div>
      </div>
      <div class="cartao" style="padding:0;overflow:hidden"><div class="tabela-caixa" style="border:0;border-radius:0;max-height:none" id="etqTabela"></div></div>`;
    $("etqBatch").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); lerBatch(); } });
    $("etqFinalizar").addEventListener("click", finalizar);
    $("etqLimpar").addEventListener("click", () => limpar(false));
    $("etqTabela").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-del]"); if (!b) return;
      linhas = linhas.filter((l) => l.id !== b.dataset.del); render();
    });
    render();
    $("etqBatch").focus();
  }

  function render() {
    if (paginaAtual !== "etiquetas" || !$("etqTabela")) return;
    $("etqFinalizar").classList.toggle("oculto", !lotes.length);
    $("etqTabela").innerHTML = `<table class="tabela"><thead><tr><th>ID Batch</th><th>Cliente</th><th>UF / transportadora</th><th>NFs</th>
        <th>Qtd etiquetas</th><th>Status da impressão</th></tr></thead><tbody>
      ${linhas.length ? linhas.map((l) => l.erro
        ? `<tr class="linha-erro"><td style="font-size:16px">${esc(l.batch)}</td><td colspan="4">${esc(l.erro)}</td>
             <td style="text-align:center"><button class="botao perigo pequeno" type="button" data-del="${l.id}">Excluir</button></td></tr>`
        : `<tr><td><b style="font-size:16px">${esc(l.info.batch)}</b></td><td style="font-size:12px">${esc(l.info.cliente)}</td>
             <td><b>${esc(l.info.uf)}</b> / ${esc(l.info.transportadora)}</td>
             <td>${l.info.nfs.map((n) => n.qtdVol === 0 ? `<span class="chip filha">NF ${esc(n.nf)}: FILHA</span>` : `<span class="chip">NF ${esc(n.nf)}: ${n.qtdVol} vol</span>`).join("")}</td>
             <td><b style="font-size:16px">${l.qtd}</b></td>
             <td style="font-weight:700;color:${l.qtd === 0 ? "var(--dourado-escuro)" : l.restantes > 0 ? "var(--azul)" : "var(--ok)"}">${
               l.qtd === 0 ? "✅ SÓ NFs FILHAS (0 ETIQUETAS)" : l.restantes > 0 ? `⏳ GERANDO ${l.restantes} ETIQUETAS...` : "✅ ETIQUETAS IMPRESSAS"}</td></tr>`).join("")
        : `<tr><td class="vazio" colspan="6">Nenhum Batch bipado.</td></tr>`}</tbody></table>`;
  }

  // Erro de bipe vira linha vermelha na tabela (sem alert, para não travar quem está bipando)
  function linhaErro(batch, msg) {
    linhas.unshift({ id: "e" + Date.now() + Math.random(), batch, erro: msg });
    render(); toast(msg, true);
    if (window.focarCampoAtivo) window.focarCampoAtivo();
  }

  async function lerBatch() {
    const val = $("etqBatch").value.trim().toUpperCase(); $("etqBatch").value = "";
    if (!val) return;
    const batch = limparBatch(val);
    if (lotes.some((l) => l.batch === batch) && !confirm(`O Batch ${batch} já foi gerado nesta tela. Imprimir de novo?`)) return;
    mostrarProgresso("Buscando ID Batch nas bases...", 60);
    let res;
    try { res = await rpc("etiquetas_batch", { p_batch: batch }); }
    catch (e) { esconderProgresso(); linhaErro(batch, "❌ Erro no servidor: " + mensagemErro(e)); return; }
    esconderProgresso();
    if (!res || res.status !== "OK") { linhaErro(batch, (res && res.msg) || "❌ O servidor devolveu uma resposta vazia."); return; }

    const l = { id: "b" + Date.now(), info: res.info, qtd: res.etiquetas.length, restantes: res.etiquetas.length };
    linhas.unshift(l);
    lotes.push({ batch: res.info.batch, nfs: res.info.nfs.map((n) => n.nf).join(", "), volumes: l.qtd, cliente: res.info.cliente, uf: res.info.uf });
    render();
    res.etiquetas.forEach((et) => enfileirarImpressao(Object.assign({}, et, { origemAvulsa: true, aoImprimir: () => { l.restantes--; render(); } })));
  }

  async function finalizar() {
    if (!lotes.length) return;
    if (filaImpressao.length > 0 || imprimindo) { toast("⏳ Aguarde a impressora terminar a fila!", true); return; }
    if (!confirm("Salvar os batches gerados no Log de Etiquetas?")) return;
    mostrarProgresso("Salvando Log...", 80);
    try {
      const msg = await rpc("salvar_log_etiquetas", { p_lotes: lotes });
      esconderProgresso(); alert(msg); limpar(true);
    } catch (e) { esconderProgresso(); alert("❌ ERRO: " + mensagemErro(e)); }
  }

  function limpar(forcar) {
    if (!forcar && lotes.length > 0 && !confirm("Limpar a tela sem salvar o log?")) return;
    lotes = []; linhas = [];
    filaImpressao = filaImpressao.filter((d) => !d.origemAvulsa); // descarta só a fila desta tela
    render();
    $("etqBatch").focus();
  }

  return { abrir };
})();
