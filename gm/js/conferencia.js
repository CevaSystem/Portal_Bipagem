// =====================================================================
// CONFERÊNCIA CT-E (EDI 75) – mesmo fluxo do Conferencia.html
//  * Conferir: lê o arquivo EDI (separado por "^", ISO-8859-1) e cruza
//    com os volumes bipados na carga. Cada tentativa fica no histórico.
//  * Conferências de hoje (ficava no Dashboard do app atual) e Histórico
// =====================================================================
PAGINAS.conferencia = (() => {
  let aba = "conferir";
  let ultimoResultado = null;
  let campos = { id: "GM-", plano: "" };
  let termoHist = "";
  let gavetas = [];          // detalhes das linhas (o botão passa só o índice)

  function abrir(el) {
    el.innerHTML = `
      <div class="topo">
        <div><h1>🧾 Conferência CT-e</h1><p>Cruza os volumes bipados na carga com o arquivo EDI 75 do plano de carga.</p></div>
        <div class="fichas">
          <button class="ficha" data-aba="conferir" type="button">🚀 Conferir</button>
          <button class="ficha" data-aba="historico" type="button">🕒 Histórico</button>
        </div>
      </div>
      <div id="cteConteudo"></div>`;
    el.querySelectorAll("[data-aba]").forEach((b) => b.addEventListener("click", () => trocarAba(b.dataset.aba)));
    trocarAba(aba);
  }

  function trocarAba(nova) {
    aba = nova;
    document.querySelectorAll("[data-aba]").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === aba));
    if (aba === "conferir") montarConferir(); else montarHistorico();
  }

  // ------------------------------------------------------------------ CONFERIR
  function montarConferir() {
    $("cteConteudo").innerHTML = `
      <div class="cartao" style="border-left:6px solid #8e44ad">
        <div class="form-grade cte-form">
          <div class="campo"><label for="cteId">ID da carga (GM-XX)</label><input class="entrada" id="cteId" autocomplete="off" spellcheck="false" style="font-weight:700"></div>
          <div class="campo"><label for="ctePlano">Nº plano de carga</label><input class="entrada" id="ctePlano" placeholder="Ex: 5853536" autocomplete="off" style="font-weight:700"></div>
          <div class="campo"><label for="cteArquivo">Arquivo EDI (.txt / .csv)</label><input class="entrada" type="file" id="cteArquivo" accept=".txt,.csv" style="padding:8px;border-style:dashed;border-color:#8e44ad"></div>
        </div>
        <button class="botao largo" id="cteProcessar" type="button" style="background:#8e44ad;height:54px;font-size:16px">🚀 REALIZAR CONFERÊNCIA</button>
        <div id="cteProg" class="oculto" style="margin-top:14px;text-align:center">
          <b id="cteProgTxt" style="color:var(--azul)">Iniciando...</b>
          <div class="cte-progresso"><div id="cteProgBarra">0%</div></div>
        </div>
      </div>
      <div class="espaco"></div>
      <div id="cteResultado"></div>
      <div class="cartao">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <h2 style="margin:0">📑 Conferências de hoje <small id="cteQtdHoje"></small></h2>
          <button class="botao claro pequeno" id="cteAtualizarHoje" type="button">🔄 Atualizar</button>
        </div>
        <div class="tabela-caixa" style="margin-top:12px;max-height:480px" id="cteHoje"><div class="carregando">Carregando...</div></div>
      </div>`;
    $("cteId").value = campos.id;
    $("ctePlano").value = campos.plano;
    $("cteId").addEventListener("input", (e) => (campos.id = e.target.value));
    $("ctePlano").addEventListener("input", (e) => (campos.plano = e.target.value));
    $("cteProcessar").addEventListener("click", processar);
    $("cteAtualizarHoje").addEventListener("click", carregarHoje);
    $("cteHoje").addEventListener("click", (ev) => { const b = ev.target.closest("[data-gaveta]"); if (b) alternarGaveta(b); });
    $("cteResultado").addEventListener("click", (ev) => { const c = ev.target.closest("[data-ctrc]"); if (c) alternarCtrc(c); });
    if (ultimoResultado) desenharResultado(ultimoResultado);
    carregarHoje();
  }

  function progresso(pct, txt) {
    if (!$("cteProg")) return;
    $("cteProg").classList.toggle("oculto", pct === null);
    if (pct === null) return;
    $("cteProgTxt").textContent = txt;
    $("cteProgBarra").style.width = pct + "%";
    $("cteProgBarra").textContent = pct + "%";
  }

  function lerArquivo(arquivo) {
    return new Promise((ok, falha) => {
      const r = new FileReader();
      r.onload = (e) => ok(e.target.result);
      r.onerror = () => falha(new Error("Não foi possível ler o arquivo."));
      r.readAsText(arquivo, "ISO-8859-1");
    });
  }

  function erroTela(msg) { emitirBeepErro(); progresso(null); aviso("⛔ Atenção", msg); }

  async function processar() {
    const id = $("cteId").value.trim().toUpperCase();
    const plano = $("ctePlano").value.trim().toUpperCase();
    const arq = $("cteArquivo").files && $("cteArquivo").files[0];
    if (!id || id === "GM-" || !plano) { erroTela("Preencha o ID da Carga e o Plano de Carga!"); return; }
    if (!arq) { erroTela("Anexe o arquivo TXT do EDI 75!"); return; }
    const btn = $("cteProcessar");
    btn.disabled = true;
    ultimoResultado = null;
    $("cteResultado").innerHTML = "";
    let simulador = null;
    try {
      progresso(10, "Lendo arquivo EDI (TXT)...");
      const texto = await lerArquivo(arq);
      progresso(30, "Extraindo informações...");
      const linhas = texto.split("\n").map((l) => l.trim()).filter(Boolean);
      if (linhas.length < 2) { erroTela("O arquivo TXT parece estar vazio ou não possui o formato EDI 75 correto."); return; }
      progresso(50, "Formatando colunas...");
      const cab = linhas[0].split("^").map((c) => c.trim().toUpperCase());
      const iVol = cab.indexOf("CD_VOLUME"), iCte = cab.indexOf("NR_CTRC"), iPlano = cab.indexOf("NR_PLANO_CARGA");
      if (iVol < 0 || iCte < 0 || iPlano < 0) { erroTela("O arquivo não possui as colunas necessárias (CD_VOLUME, NR_CTRC, NR_PLANO_CARGA). Verifique o formato do EDI 75."); return; }
      const vols = [], ctrcs = [], planos = [];
      const maior = Math.max(iVol, iCte, iPlano);
      for (let i = 1; i < linhas.length; i++) {
        const c = linhas[i].split("^");
        if (c.length <= maior) continue;
        const v = String(c[iVol]).trim();
        if (!v) continue;
        vols.push(v); ctrcs.push(String(c[iCte]).trim()); planos.push(String(c[iPlano]).trim());
      }
      if (!vols.length) { erroTela("Não encontramos dados válidos na coluna 'CD_VOLUME' do arquivo TXT."); return; }

      progresso(60, "Cruzando dados com a base...");
      let p = 60;
      simulador = setInterval(() => { if (p < 95) { p += 5; progresso(p, "Processando auditoria na base de dados..."); } }, 600);
      const r = await rpc("cte_conferir", { p_carga: id, p_plano: plano, p_vols: vols, p_ctrcs: ctrcs, p_planos: planos });
      clearInterval(simulador);
      if (!r.sucesso) { erroTela(r.erro); return; }
      progresso(100, "Concluído!");
      setTimeout(() => {
        progresso(null);
        ultimoResultado = r;
        if (paginaAtual === "conferencia" && aba === "conferir") { desenharResultado(r); carregarHoje(); }
      }, 400);
    } catch (e) {
      erroTela("Falha de conexão com o servidor: " + mensagemErro(e));
    } finally {
      clearInterval(simulador);
      if ($("cteProcessar")) $("cteProcessar").disabled = false;
    }
  }

  // As 3 caixas de divergência (usadas no resultado e no histórico)
  // sem: [vol], outro: [{vol, plano}], falt: [{ctrc, volumes:[]}]
  function caixas(sem, outro, falt) {
    const totFalt = falt.reduce((a, c) => a + c.volumes.length, 0);
    const nada = `<div style="color:var(--texto-3);font-family:inherit">Nenhuma divergência.</div>`;
    return `<div class="cte-grade">
      <div class="cte-caixa ${sem.length ? "" : "vazia"}" style="border-top-color:#e74c3c">
        <div class="cab" style="background:#fdeeee"><h4 style="color:#c0392b">🔴 VOLUMES SEM CT-E</h4><small>Não constam no arquivo EDI</small></div>
        <div class="qtd" style="color:#e74c3c">${fmtNum(sem.length)}</div>
        <div class="lista">${sem.map((v) => `<div style="border:1px solid #f1a9a0;background:#fff5f5">${esc(v)}</div>`).join("") || nada}</div></div>
      <div class="cte-caixa ${outro.length ? "" : "vazia"}" style="border-top-color:#f39c12">
        <div class="cab" style="background:#fdf4e3"><h4 style="color:#d35400">🟠 VOLUMES EM OUTRO PLANO</h4><small>Têm CT-e, mas não são desta carga</small></div>
        <div class="qtd" style="color:#f39c12">${fmtNum(outro.length)}</div>
        <div class="lista">${outro.map((o) => `<div style="border:1px solid #f5c26b;background:#fcf4e3"><b>${esc(o.vol)}</b> <span style="color:var(--texto-2)">(Plano: ${esc(o.plano)})</span></div>`).join("") || nada}</div></div>
      <div class="cte-caixa ${totFalt ? "" : "vazia"}" style="border-top-color:#3498db">
        <div class="cab" style="background:#eaf3fa"><h4 style="color:#1d6fa5">🔵 VOLUMES FALTANTES NO PLANO</h4><small>Caixas não bipadas (agrupadas por CT-e)</small></div>
        <div class="qtd" style="color:#3498db">${fmtNum(totFalt)}</div>
        <div class="lista">${falt.map((c) => `<div class="cte-ctrc" data-ctrc>CT-E: <b>${esc(c.ctrc)}</b> <small>(${c.volumes.length} vols) ➕</small></div>
          <div class="cte-ctrc-vols oculto">${c.volumes.map(esc).join("<br>")}</div>`).join("") || nada}</div></div>
    </div>`;
  }

  function alternarCtrc(el) {
    const lista = el.nextElementSibling;
    if (!lista) return;
    const abrir = lista.classList.contains("oculto");
    lista.classList.toggle("oculto", !abrir);
    const s = el.querySelector("small");
    if (s) s.textContent = s.textContent.replace(abrir ? "➕" : "➖", abrir ? "➖" : "➕");
  }

  function desenharResultado(r) {
    const totFalt = r.ctesFaltantes.reduce((a, c) => a + c.volumes.length, 0);
    const ok = !r.semCte.length && !r.outroPlano.length && !totFalt;
    $("cteResultado").innerHTML = `
      <div class="cartao">
        <h2>📊 Resumo da auditoria</h2>
        <div class="grade g-2" style="margin-bottom:14px">
          <div class="cartao kpi"><div class="rot">Volumes bipados (ID)</div><div class="val num">${fmtNum(r.totBipados)}</div></div>
          <div class="cartao kpi"><div class="rot">Volumes no plano (EDI)</div><div class="val num">${fmtNum(r.totPlano)}</div></div>
        </div>
        ${ok ? `<div class="cte-ok"><h2>✅ CONFERÊNCIA PERFEITA!</h2><b>Todos os volumes bipados batem exatamente com os CT-es deste Plano de Carga.</b></div>` : ""}
        ${caixas(r.semCte, r.outroPlano, r.ctesFaltantes)}
      </div><div class="espaco"></div>`;
  }

  // Texto gravado no histórico -> listas (mesmo formato do app atual)
  function lerDetalhes(c) {
    const sem = (c.detalhe_sem_cte || "").split(",").map((s) => s.trim()).filter(Boolean);
    const outro = (c.detalhe_outro_plano || "").split(",").map((s) => s.trim()).filter(Boolean).map((s) => {
      const m = /^(.*?)\s*\(PLANO:\s*(.*)\)$/.exec(s);
      return m ? { vol: m[1], plano: m[2] } : { vol: s, plano: "?" };
    });
    const falt = (c.detalhe_ctes_sem_vol || "").split("|").map((s) => s.trim()).filter(Boolean).map((s) => {
      const i = s.indexOf(":");
      return { ctrc: s.slice(0, i).replace(/^CT-E\s*/i, "").trim(), volumes: s.slice(i + 1).replace(/[[\]]/g, "").split(",").map((x) => x.trim()).filter(Boolean) };
    }).filter((x) => x.ctrc);
    return { sem, outro, falt };
  }

  async function carregarHoje() {
    if (!$("cteHoje")) return;
    const { data, error } = await sb.from("conferencias_cte").select("*")
      .gte("conferido_em", inicioDiaISO(hojeISO())).lte("conferido_em", fimDiaISO(hojeISO()))
      .order("conferido_em", { ascending: false }).limit(500);
    if (!$("cteHoje")) return;
    if (error) { $("cteHoje").innerHTML = `<div class="aviso" style="margin:12px">${esc(mensagemErro(error))}</div>`; return; }
    // Só a última conferência de cada carga + plano (igual ao app atual)
    const vistos = new Set();
    const lista = data.filter((c) => { const k = c.carga_codigo + "|" + c.plano_carga; if (vistos.has(k)) return false; vistos.add(k); return true; });
    gavetas = lista;
    $("cteQtdHoje").textContent = lista.length ? `(${lista.length})` : "";
    $("cteHoje").innerHTML = `<table class="tabela"><thead><tr><th>Hora</th><th>ID carga</th><th>Plano</th><th>Status</th><th>Feita por</th><th style="text-align:center">Detalhes</th></tr></thead><tbody>
      ${lista.map((c, i) => {
        const ok = /TUDO OK/.test(c.status_resumo || "");
        return `<tr><td><b>${esc(fmtCurto(c.conferido_em, false))}</b></td><td><b style="color:var(--azul)">${esc(c.carga_codigo)}</b></td>
          <td><b style="color:#8e44ad">${esc(c.plano_carga || "")}</b></td><td><span class="selo ${ok ? "ok" : "erro"}">${esc(c.status_resumo || "")}</span></td>
          <td>${esc(c.usuario || "")}</td>
          <td style="text-align:center">${ok ? "" : `<button class="botao claro pequeno" type="button" data-gaveta="${i}">➕</button>`}</td></tr>
          <tr class="oculto" data-linha-gaveta="${i}"><td colspan="6" style="background:#fafbfd"></td></tr>`;
      }).join("") || `<tr><td colspan="6" class="vazio">Nenhuma conferência hoje</td></tr>`}</tbody></table>`;
  }

  function alternarGaveta(b) {
    const i = Number(b.dataset.gaveta);
    const tr = $("cteHoje").querySelector(`[data-linha-gaveta="${i}"]`);
    if (!tr) return;
    const abrir = tr.classList.contains("oculto");
    if (abrir && !tr.firstElementChild.innerHTML) { const d = lerDetalhes(gavetas[i]); tr.firstElementChild.innerHTML = caixas(d.sem, d.outro, d.falt); }
    tr.classList.toggle("oculto", !abrir);
    b.textContent = abrir ? "➖" : "➕";
  }

  // ------------------------------------------------------------------ HISTÓRICO
  function montarHistorico() {
    $("cteConteudo").innerHTML = `
      <div class="cartao" style="border-left:6px solid #8e44ad">
        <div class="busca-grande">
          <input class="entrada grande" id="histTermo" placeholder="BUSCAR POR ID (GM-123) OU PLANO DE CARGA..." autocomplete="off" spellcheck="false">
          <button class="botao" id="histBuscar" type="button" style="background:#8e44ad;height:58px;min-width:130px">BUSCAR</button>
        </div>
      </div>
      <div class="espaco"></div>
      <div id="histResultado"><div class="carregando">Digite um ID ou plano e clique em Buscar.</div></div>`;
    $("histTermo").value = termoHist;
    $("histBuscar").addEventListener("click", buscarHistorico);
    $("histTermo").addEventListener("keydown", (e) => { if (ehTeclaEnter(e)) { e.preventDefault(); buscarHistorico(); } });
    $("histResultado").addEventListener("click", (ev) => { const c = ev.target.closest("[data-ctrc]"); if (c) alternarCtrc(c); });
    setTimeout(() => $("histTermo").focus(), 50);
    if (termoHist) buscarHistorico();
  }

  async function buscarHistorico() {
    termoHist = $("histTermo").value.trim().toUpperCase();
    const b = $("histBuscar"); b.disabled = true; b.textContent = "⏳ BUSCANDO...";
    $("histResultado").innerHTML = `<div class="carregando">Consultando a base de dados...</div>`;
    let q = sb.from("conferencias_cte").select("*").order("conferido_em", { ascending: false }).limit(200);
    const t = termoHist.replace(/[%_,()*]/g, "");
    if (t) q = q.or(`carga_codigo.ilike.%${t}%,plano_carga.ilike.%${t}%`);
    const { data, error } = await q;
    if (!$("histResultado")) return;
    b.disabled = false; b.textContent = "BUSCAR";
    if (error) { $("histResultado").innerHTML = `<div class="aviso">${esc(mensagemErro(error))}</div>`; return; }
    if (!data.length) { $("histResultado").innerHTML = `<div class="aviso" style="text-align:center"><b>❌ Nenhum registro encontrado.</b></div>`; return; }
    // Número da tentativa por carga + plano (a mais antiga é a 1)
    const cont = {};
    data.slice().reverse().forEach((c) => { const k = c.carga_codigo + "|" + c.plano_carga; cont[k] = (cont[k] || 0) + 1; c._tent = cont[k]; });
    $("histResultado").innerHTML = (data.length === 200 ? `<div class="aviso info" style="margin-bottom:12px">Mostrando as 200 mais recentes. Refine a busca para ver outras.</div>` : "")
      + data.map((c) => {
        const ok = /TUDO OK/.test(c.status_resumo || "");
        const d = ok ? null : lerDetalhes(c);
        return `<div class="cartao" style="border-top:6px solid ${ok ? "var(--ok)" : "var(--erro)"};margin-bottom:16px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap">
            <div style="display:flex;gap:28px;flex-wrap:wrap">
              <div><small class="rot-mini">Data da conferência</small><br><b>📅 ${esc(fmtDataHora(c.conferido_em))}</b></div>
              <div><small class="rot-mini">ID carga</small><br><b style="font-size:18px;color:var(--azul)">${esc(c.carga_codigo)}</b></div>
              <div><small class="rot-mini">Plano de carga</small><br><b style="font-size:18px;color:#8e44ad">${esc(c.plano_carga || "")}</b></div>
              ${c.usuario ? `<div><small class="rot-mini">Feita por</small><br><b>${esc(c.usuario)}</b></div>` : ""}
            </div>
            <span class="selo ${ok ? "ok" : "erro"}" style="font-size:14px;padding:6px 14px">TENTATIVA ${c._tent} - ${esc(c.status_resumo || "")}</span>
          </div>
          <div style="margin-top:16px">${ok ? `<div style="text-align:center;color:var(--ok);font-size:18px;font-weight:700;padding:10px">✅ Nenhuma divergência encontrada nesta tentativa.</div>` : caixas(d.sem, d.outro, d.falt)}</div>
        </div>`;
      }).join("");
  }

  function aviso(titulo, texto) {
    const m = abrirModal(titulo, `<p style="white-space:pre-line;font-size:16px;font-weight:600">${esc(texto)}</p>
      <div class="modal-botoes"><button class="botao" type="button" id="cteAvisoOk">ENTENDI</button></div>`, 480);
    m.querySelector("#cteAvisoOk").addEventListener("click", fecharModal);
    setTimeout(() => m.querySelector("#cteAvisoOk").focus(), 50);
  }

  return { abrir };
})();
