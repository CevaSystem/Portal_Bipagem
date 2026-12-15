// =====================================================================
// INVENTÁRIO (volumes no chão) – mesmo fluxo do Inventario.html
//  * Dashboard: o que ainda está no chão, aging, justificativas, exportar
//  * Bipar: "metralhadora" – bipa vários volumes e grava tudo de uma vez
// Diferença do app atual: a linha não é apagada quando o volume sai;
// ela ganha a data de saída (saiu_em) e some do dashboard, mas fica no histórico.
// =====================================================================
PAGINAS.inventario = (() => {
  let aba = "dash";
  let fila = [];            // { id, vol, status: PENDENTE|ERRO_REDE|BLOQUEADO|SALVO, msg, aging }
  let conferente = "", onda = "";
  let ondas = null;
  let dados = null;         // resposta do inv_dashboard
  let grafico = null;
  let pedido = 0;

  function abrir(el) {
    el.innerHTML = `
      <div class="topo">
        <div><h1>📋 Inventário</h1><p>Volumes no chão: aging, justificativas e leitura em lote.</p></div>
        <div class="fichas">
          <button class="ficha" data-aba="dash" type="button">📊 Dashboard</button>
          <button class="ficha" data-aba="bipar" type="button">📷 Bipar volumes</button>
        </div>
      </div>
      <div id="invConteudo"></div>`;
    el.querySelectorAll("[data-aba]").forEach((b) => b.addEventListener("click", () => trocarAba(b.dataset.aba)));
    if (!conferente && perfilAtual) conferente = limparNomeConferente(perfilAtual.nome).trim();
    trocarAba(aba);
  }

  function trocarAba(nova) {
    aba = nova;
    document.querySelectorAll("[data-aba]").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === aba));
    destruirGrafico();
    if (aba === "dash") montarDash(); else montarBipar();
  }

  // ------------------------------------------------------------------ DASHBOARD
  function montarDash() {
    $("invConteudo").innerHTML = `
      <div class="grade g-4">
        <div class="cartao kpi"><div class="rot">Volumes no chão</div><div class="val num" id="invTot">—</div><div class="sub">ainda não saíram</div></div>
        <div class="cartao kpi"><div class="rot">Críticos (aging ≥ 2)</div><div class="val num" id="invCrit" style="color:var(--erro)">—</div><div class="sub">precisam de justificativa</div></div>
        <div class="cartao kpi"><div class="rot">Sem justificativa</div><div class="val num" id="invSemJust">—</div><div class="sub">entre os críticos</div></div>
        <div class="cartao" style="display:flex;flex-direction:column;gap:8px;justify-content:center">
          <button class="botao largo" id="invExcel" type="button" style="background:var(--ok)">📥 Exportar Excel</button>
          <button class="botao claro largo" id="invAtualizar" type="button">🔄 Atualizar</button>
        </div>
      </div>
      <div class="espaco"></div>
      <div class="grade g-3-1" style="grid-template-columns:minmax(0,1fr) minmax(0,2fr)">
        <div class="cartao"><h2>Por onda</h2><div class="grafico alto" id="invGrafCaixa"><canvas id="invGraf"></canvas></div></div>
        <div class="cartao">
          <h2>Volumes no chão <small id="invQtdLista"></small></h2>
          <input class="entrada" id="invBusca" placeholder="🔍 Buscar volume, onda ou conferente..." autocomplete="off" style="margin-bottom:10px">
          <div class="tabela-caixa" style="max-height:440px"><table class="tabela"><thead><tr>
            <th>Volume</th><th>Onda</th><th style="text-align:center">Aging</th><th>Justificativa</th><th>Conferente</th><th>Última leitura</th></tr></thead>
            <tbody id="invTbody"><tr><td colspan="6" class="carregando">⏳ Sincronizando volumes no chão com a base...</td></tr></tbody></table></div>
        </div>
      </div>`;
    $("invExcel").addEventListener("click", exportar);
    $("invAtualizar").addEventListener("click", carregarDash);
    $("invBusca").addEventListener("input", desenharLista);
    carregarDash();
  }

  async function carregarDash() {
    const meu = ++pedido;
    if ($("invTbody")) $("invTbody").innerHTML = `<tr><td colspan="6" class="carregando">⏳ Sincronizando volumes no chão com a base...</td></tr>`;
    let r;
    try {
      [r] = await Promise.all([rpc("inv_dashboard"), carregarOndas()]);
    } catch (e) {
      if (meu === pedido && $("invTbody")) $("invTbody").innerHTML = `<tr><td colspan="6" class="vazio">⚠️ Não foi possível carregar: ${esc(mensagemErro(e))}</td></tr>`;
      return;
    }
    if (meu !== pedido || paginaAtual !== "inventario" || aba !== "dash") return;
    dados = r;
    $("invTot").textContent = fmtNum(r.totais);
    $("invCrit").textContent = fmtNum(r.criticos);
    $("invSemJust").textContent = fmtNum(r.lista.filter((x) => x.aging >= 2 && !x.justificativa).length);
    desenharLista();
    desenharGrafico(r.chartData);
    verificarAlertas(true);   // igual ao app atual: depois de carregar, cobra as justificativas
  }

  function desenharLista() {
    if (!dados || !$("invTbody")) return;
    const f = ($("invBusca").value || "").trim().toUpperCase();
    const lista = f ? dados.lista.filter((x) => (x.volume + " " + (x.onda || "") + " " + (x.conferente || "")).toUpperCase().includes(f)) : dados.lista;
    $("invQtdLista").textContent = f ? `${fmtNum(lista.length)} de ${fmtNum(dados.lista.length)}` : "";
    $("invTbody").innerHTML = lista.map((x) => `<tr class="${x.aging >= 2 ? "critico" : ""}">
        <td><b>${esc(x.volume)}</b></td><td>${esc(x.onda || "")}</td>
        <td style="text-align:center"><span class="selo ${x.aging >= 2 ? "erro" : "ok"}">${x.aging >= 2 ? "🔴" : "🟢"} ${x.aging}</span></td>
        <td>${x.justificativa ? esc(x.justificativa) : `<span style="color:var(--texto-3)">—</span>`}</td>
        <td>${esc(x.conferente || "")}</td><td>${fmtDataHora(x.data)}</td></tr>`).join("")
      || `<tr><td colspan="6" class="vazio">${f ? "Nenhum volume encontrado" : "Nenhum volume no chão 🎉"}</td></tr>`;
  }

  // Cor da onda: nome exato; senão a primeira palavra (ex.: "ROSA BJ" usa a cor da ROSA)
  function corDaOnda(nome) {
    if (!ondas) return "#9aa5b4";
    const n = String(nome || "").toUpperCase();
    const o = ondas.find((x) => x.nome === n) || ondas.find((x) => x.nome === n.split(" ")[0]);
    return o ? o.cor : "#9aa5b4";
  }

  async function desenharGrafico(chartData) {
    await esperarChart();
    if (paginaAtual !== "inventario" || aba !== "dash" || !$("invGraf")) return;
    destruirGrafico();
    const itens = Object.entries(chartData).sort((a, b) => b[1] - a[1]);
    if (!itens.length) { $("invGrafCaixa").innerHTML = `<div class="carregando">Nada no chão.</div>`; return; }
    $("invGrafCaixa").style.height = Math.max(220, itens.length * 30 + 40) + "px";
    grafico = new Chart($("invGraf"), {
      type: "bar",
      data: { labels: itens.map((i) => i[0]), datasets: [{ data: itens.map((i) => i[1]),
        backgroundColor: itens.map((i) => corDaOnda(i[0])), borderColor: "#ffffff", borderWidth: 1, borderRadius: 4, maxBarThickness: 22 }] },
      options: {
        indexAxis: "y", maintainAspectRatio: false, animation: { duration: 250 },
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${fmtNum(c.parsed.x)} volumes` } } },
        scales: {
          y: { grid: { display: false }, border: { display: false }, ticks: { color: "#1b2433", font: { size: 12 } } },
          x: { beginAtZero: true, grid: { color: "#eef1f6" }, border: { display: false }, ticks: { color: "#5b6576", font: { size: 11 }, precision: 0 } }
        }
      }
    });
  }

  function destruirGrafico() { if (grafico) { grafico.destroy(); grafico = null; } }

  function exportar() {
    if (!dados || !dados.lista.length) { toast("Não há dados para exportar.", true); return; }
    baixarXLSX(`Inventario_GM_${hojeISO()}.xlsx`, "Inventario_Chao", [
      { titulo: "Volume", campo: "volume" }, { titulo: "Onda", campo: "onda" }, { titulo: "Aging", campo: "aging" },
      { titulo: "Justificativa", campo: "justificativa" }, { titulo: "Conferente", campo: "conferente" },
      { titulo: "Última leitura", texto: (x) => fmtDataHora(x.data) }, { titulo: "Primeira leitura", texto: (x) => fmtDataHora(x.primeira_leitura) }
    ], dados.lista).catch((e) => toast(mensagemErro(e), true));
  }

  // ------------------------------------------------------------------ BIPAR (METRALHADORA)
  function montarBipar() {
    $("invConteudo").innerHTML = `
      <div class="cartao bip-cartao" style="border-left:6px solid #d35400">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px">
          <b style="color:#d35400">LEITURA EM LOTE (CHÃO)</b>
          <div class="fichas">
            <button class="botao pequeno dourado oculto" id="invRessinc" type="button">🔄 REPROCESSAR ERROS DE REDE</button>
            <button class="botao pequeno claro btn-lider" id="invLider" type="button">🔒 DIGITAR (LÍDER)</button>
            <button class="botao pequeno perigo" id="invLimpar" type="button">🧹 LIMPAR TELA</button>
          </div>
        </div>
        <div class="bip-cab dois">
          <div class="campo"><label for="invConf">Conferente</label><input class="entrada" id="invConf" autocomplete="off"></div>
          <div class="campo"><label for="invOnda">Onda (cor)</label><select class="entrada" id="invOnda" style="font-weight:700"><option value="">Carregando...</option></select></div>
        </div>
        <div class="bip-area">
          <input class="entrada bip-input" id="invInput" placeholder="BIPE O VOLUME AQUI..." style="border-color:#d35400">
          <button class="botao bip-finalizar" id="invGravar" type="button" style="background:#d35400">🏁 FINALIZAR E GRAVAR NA BASE</button>
        </div>
        <div id="invMsg" class="oculto" style="margin-top:12px;font-weight:700;text-align:center"></div>
      </div>
      <div class="bip-totais" style="margin:16px 0 8px">
        <div>📦 NA TELA <b id="invQtd">0</b></div>
        <div>⏳ A ENVIAR <b id="invPend" style="color:var(--alerta)">0</b></div>
      </div>
      <div class="tabela-caixa"><table class="tabela"><thead><tr><th>Volume</th><th>Status</th><th style="text-align:center">Ação</th></tr></thead>
        <tbody id="invTbodyBip"></tbody></table></div>`;

    const inp = $("invInput");
    ligarTravaDigitacao(inp);
    inp.addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); const v = inp.value; inp.value = ""; bipar(v); } });
    $("invConf").value = conferente;
    $("invConf").addEventListener("input", (e) => { e.target.value = limparNomeConferente(e.target.value); conferente = e.target.value.trim(); });
    $("invOnda").addEventListener("change", (e) => { onda = e.target.value; pintarOnda(); });
    $("invGravar").addEventListener("click", gravar);
    $("invRessinc").addEventListener("click", gravar);
    $("invLimpar").addEventListener("click", () => {
      if (!fila.some((b) => b.status === "PENDENTE" || b.status === "ERRO_REDE") || confirm("Limpar a tela? Os volumes ainda não gravados serão descartados.")) resetar();
    });
    $("invLider").addEventListener("click", () => alternarDigitacaoLider("invInput"));
    $("invTbodyBip").addEventListener("click", (ev) => { const b = ev.target.closest("[data-remover]"); if (b) remover(b.dataset.remover); });
    atualizarBotoesLider();
    carregarOndas().then(preencherOndas);
    desenharFila();
    setTimeout(() => (conferente ? inp : $("invConf")).focus(), 50);
  }

  async function carregarOndas() {
    if (!ondas) { try { ondas = (await rpc("bip_configuracoes")).ondas; } catch (e) { ondas = null; toast(mensagemErro(e), true); } }
  }
  function preencherOndas() {
    if (!$("invOnda")) return;
    $("invOnda").innerHTML = `<option value="">Selecione a onda...</option>` + (ondas || []).map((o) => `<option>${esc(o.nome)}</option>`).join("");
    $("invOnda").value = onda;
    pintarOnda();
  }
  function pintarOnda() { if ($("invOnda")) $("invOnda").style.color = onda ? corDaOnda(onda) : ""; }

  function mensagem(texto, cor) {
    const d = $("invMsg"); if (!d) return;
    d.classList.toggle("oculto", !texto);
    d.textContent = texto || "";
    d.style.color = cor || "";
  }

  function bipar(valor) {
    const vol = String(valor || "").trim().toUpperCase();
    if (!vol) return;
    // Proteção contra duplicação na própria tela (mesma regra do app atual: texto exato)
    if (fila.some((b) => b.vol === vol)) { emitirBeepErro(); mensagem(`⚠️ O volume ${vol} já foi bipado nesta remessa.`, "var(--alerta)"); return; }
    fila.push({ id: "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), vol, status: "PENDENTE" });
    mensagem("");
    desenharFila();
  }

  function remover(id) { fila = fila.filter((b) => b.id !== id); desenharFila(); if ($("invInput")) $("invInput").focus(); }

  function desenharFila() {
    if (!$("invTbodyBip")) return;
    const st = (b) => {
      if (b.status === "PENDENTE") return `<span class="selo alerta">⏳ Na fila...</span>`;
      if (b.status === "ENVIANDO") return `<span class="selo alerta">⏳ Gravando...</span>`;
      if (b.status === "ERRO_REDE") return `<span class="selo erro">❌ ERRO DE REDE</span>`;
      if (b.status === "BLOQUEADO") return `<span class="selo erro">❌ ${esc(b.msg)}</span>`;
      return `<span class="selo ${b.aging >= 2 ? "erro" : "ok"}">✅ ${esc(b.msg)} (Aging: ${b.aging})</span>`;
    };
    $("invTbodyBip").innerHTML = fila.slice().reverse().map((b) => `<tr class="${b.status === "BLOQUEADO" || b.status === "ERRO_REDE" ? "recusado" : b.status === "SALVO" ? "salvo" : ""}">
        <td style="font-size:16px"><b>${esc(b.vol)}</b></td><td>${st(b)}</td>
        <td style="text-align:center"><button class="botao pequeno perigo" data-remover="${b.id}" type="button">X</button></td></tr>`).join("")
      || `<tr><td colspan="3" class="vazio">Nenhum volume bipado</td></tr>`;
    $("invQtd").textContent = fila.length;
    $("invPend").textContent = fila.filter((b) => b.status === "PENDENTE" || b.status === "ERRO_REDE").length;
    $("invRessinc").classList.toggle("oculto", !fila.some((b) => b.status === "ERRO_REDE"));
  }

  async function gravar() {
    if (!conferente || !onda) { mensagem("⚠️ Preencha o Conferente e a Cor antes de finalizar!", "var(--erro)"); return; }
    const pendentes = fila.filter((b) => b.status === "PENDENTE" || b.status === "ERRO_REDE");
    if (!pendentes.length) { mensagem("Nenhum volume novo na fila para enviar.", "var(--texto-2)"); return; }
    const btn = $("invGravar");
    btn.disabled = true; btn.textContent = "⏳ GRAVANDO...";
    pendentes.forEach((b) => (b.status = "ENVIANDO"));
    desenharFila();
    try {
      const r = await rpc("inv_salvar_lote", { p_vols: pendentes.map((b) => b.vol), p_conferente: conferente, p_onda: onda });
      if (!r.sucesso) {
        pendentes.forEach((b) => (b.status = "PENDENTE"));
        mensagem("❌ " + r.msg, "var(--erro)");
      } else {
        let bloqueados = false;
        r.resultados.forEach((res) => {
          const b = pendentes.find((x) => x.vol === res.vol && x.status === "ENVIANDO");
          if (!b) return;
          b.msg = res.msg;
          if (res.status === "ERRO") { b.status = "BLOQUEADO"; bloqueados = true; }
          else { b.status = "SALVO"; b.aging = res.aging; }
        });
        // Linha vazia ou algo que o servidor não devolveu: volta para a fila
        pendentes.forEach((b) => { if (b.status === "ENVIANDO") b.status = "PENDENTE"; });
        if (bloqueados) {
          emitirBeepErro();
          mensagem("Alguns itens foram bloqueados por regras do sistema (Base ou Horário). Exclua os itens vermelhos e continue.", "var(--erro)");
        } else {
          mensagem("✅ Todos os volumes foram gravados com sucesso!", "var(--ok)");
          setTimeout(() => {
            if (paginaAtual !== "inventario" || aba !== "bipar") return;
            if (fila.every((b) => b.status === "SALVO")) resetar();
            verificarAlertas(true);   // algum volume pode ter estourado o aging
          }, 2000);
        }
      }
    } catch (e) {
      pendentes.forEach((b) => (b.status = "ERRO_REDE"));
      mensagem("A conexão falhou. Clique no botão REPROCESSAR ERROS DE REDE. " + mensagemErro(e), "var(--erro)");
    } finally {
      if ($("invGravar")) { $("invGravar").disabled = false; $("invGravar").textContent = "🏁 FINALIZAR E GRAVAR NA BASE"; }
      desenharFila();
      if ($("invInput")) $("invInput").focus();
    }
  }

  function resetar() { fila = []; mensagem(""); desenharFila(); }

  function sair() { pedido++; destruirGrafico(); }

  return { abrir, sair, recarregar: () => { if (aba === "dash") carregarDash(); } };
})();
