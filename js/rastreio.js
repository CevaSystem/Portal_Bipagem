// =====================================================================
// RASTREIO – bipa ou digita um volume, mapa ou carga e mostra tudo
// =====================================================================
PAGINAS.rastreio = (() => {
  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Rastreio</h1><p>Bipe ou digite um <b>volume</b>, um <b>mapa</b> ou uma <b>carga</b> (ex.: GM-11299).</p></div></div>
      <div class="cartao">
        <form class="busca-grande" id="formRastreio">
          <input class="entrada grande" id="campoRastreio" placeholder="Código..." autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">
          <button class="botao dourado" style="height:58px;padding:0 26px">Buscar</button>
        </form>
      </div>
      <div class="resultado" id="resRastreio"></div>`;
    $("formRastreio").addEventListener("submit", (ev) => { ev.preventDefault(); buscar($("campoRastreio").value); });
    const p = new URLSearchParams(location.hash.split("?")[1] || "");
    const inicial = p.get("c");
    if (inicial) { $("campoRastreio").value = inicial; buscar(inicial); }
    else $("campoRastreio").focus();
  }

  async function buscar(codigo) {
    codigo = codigo.trim();
    const res = $("resRastreio");
    if (codigo.length < 3) { res.innerHTML = `<div class="aviso">Digite pelo menos 3 caracteres.</div>`; return; }
    res.innerHTML = `<div class="carregando">Procurando...</div>`;
    let r;
    try { r = await rpc("rastrear", { p_codigo: codigo }); }
    catch (e) { res.innerHTML = `<div class="aviso">${esc(mensagemErro(e))}</div>`; return; }
    if (paginaAtual !== "rastreio") return;
    $("campoRastreio").select();

    const blocos = [];
    r.volumes.forEach((v) => blocos.push(cartaoVolume(v)));
    r.mapas.forEach((m) => blocos.push(cartaoMapa(m)));
    r.cargas.forEach((c) => blocos.push(cartaoCarga(c)));
    if (r.repetidos.length) blocos.push(cartaoTabela("Bipagens repetidas na planilha antiga", "Ficaram registradas, mas o volume conta uma vez só.",
      ["Data", "Volume", "Mapa", "Carga", "Operador", "Onda", "Aba de origem"],
      r.repetidos.map((x) => [fmtDataHora(x.bipado_em), x.codigo, x.mapa, x.carga_codigo, x.operador, x.onda, x.aba_origem])));
    if (r.inventario.length) blocos.push(cartaoTabela("Inventário", "Leituras deste volume no inventário do chão.",
      ["Data", "Conferente", "Onda", "Aging", "Justificativa"],
      r.inventario.map((x) => [fmtDataHora(x.bipado_em), x.conferente, x.onda, x.aging, x.justificativa])));

    res.innerHTML = blocos.length ? blocos.join("")
      : `<div class="cartao"><div class="cab-resultado"><span class="titulo">Nada encontrado</span></div>
         Nenhum volume, mapa ou carga com o código <b>${esc(codigo)}</b> (procurado também sem os zeros à esquerda: <b>${esc(normalizarCodigo(codigo))}</b>).</div>`;
  }

  function linkCarga(cod) { return `<a href="#/rastreio?c=${encodeURIComponent(cod)}">${esc(cod)}</a>`; }

  function cartaoVolume(v) {
    return `<div class="cartao">
      <div class="cab-resultado"><span class="selo">VOLUME</span><span class="titulo">${esc(v.cod_lido)}</span>${seloStatus(v.status)}</div>
      <div class="dados">
        <div><span>Bipado em</span><b>${fmtDataHora(v.data)}</b></div>
        <div><span>Operador</span><b>${esc(v.operador)}</b></div>
        <div><span>Mapa</span><b>${esc(v.mapa)}</b></div>
        <div><span>Carga</span><b>${linkCarga(v.id)}</b></div>
        <div><span>Onda</span><b>${esc(v.onda_cor)}</b></div>
        <div><span>Galpão</span><b>${esc(v.galpao)}</b></div>
        <div><span>Fornecedor</span><b>${esc(v.fornecedor)}</b></div>
        <div><span>Item</span><b>${esc(v.item)}</b></div>
      </div></div>`;
  }

  function barraProgresso(bip, esp) {
    if (!esp) return `${fmtNum(bip)} bipados`;
    const pct = Math.min(100, Math.round((bip / esp) * 100));
    const cor = bip === esp ? "var(--ok)" : bip > esp ? "var(--erro)" : "var(--alerta)";
    return `<div style="display:flex;align-items:center;gap:10px"><div class="progresso" style="flex:1"><div style="width:${pct}%;background:${cor}"></div></div>
            <b class="num">${fmtNum(bip)} / ${fmtNum(esp)}</b></div>`;
  }

  function cartaoMapa(m) {
    return `<div class="cartao">
      <div class="cab-resultado"><span class="selo">MAPA</span><span class="titulo">${esc(m.mapa)}</span>${seloStatus(m.status)}
        ${m.repetido_historico ? `<span class="selo erro">esteve em 2 cargas na planilha antiga</span>` : ""}</div>
      <div class="dados" style="margin-bottom:14px">
        <div><span>Carga</span><b>${linkCarga(m.carga)}</b></div>
        <div><span>Tipo</span><b>${esc(m.tipo.replace("_", " "))}</b></div>
        <div><span>Primeiro bipe</span><b>${fmtDataHora(m.criado_em)}</b></div>
        <div style="grid-column:span 2"><span>Volumes bipados / esperados</span>${barraProgresso(m.bipados, m.qtd_esperada)}</div>
      </div>
      <div class="tabela-caixa" style="max-height:300px"><table class="tabela"><thead><tr><th>#</th><th>Volume</th><th>Bipado em</th><th>Operador</th></tr></thead><tbody>
        ${m.volumes.map((x, i) => `<tr><td class="num">${i + 1}</td><td><b>${esc(x.volume)}</b></td><td>${fmtDataHora(x.bipado_em)}</td><td>${esc(x.operador)}</td></tr>`).join("")
          || `<tr><td colspan="4" class="vazio">Sem volumes</td></tr>`}
      </tbody></table></div></div>`;
  }

  function cartaoCarga(c) {
    const reg = c.registro[c.registro.length - 1];
    return `<div class="cartao">
      <div class="cab-resultado"><span class="selo">CARGA</span><span class="titulo">${esc(c.codigo)}</span>${seloStatus(c.status)}
        ${c.codigo_original && c.codigo_original !== c.codigo ? `<span class="selo alerta">na planilha: ${esc(c.codigo_original)} (ID reaproveitado)</span>` : ""}</div>
      <div class="dados" style="margin-bottom:14px">
        <div><span>Tipo</span><b>${esc(c.tipo.replace("_", " "))}</b></div>
        <div><span>Aberta em</span><b>${fmtDataHora(c.criada_em)}</b></div>
        <div><span>Mapas</span><b class="num">${fmtNum(c.mapas)}</b></div>
        <div><span>Volumes</span><b class="num">${fmtNum(c.volumes)}</b></div>
        <div><span>Ondas</span><b>${esc(c.ondas.join(", "))}</b></div>
        <div><span>Galpões</span><b>${esc(c.galpoes.join(", "))}</b></div>
      </div>
      ${reg ? `<h2>Veículo</h2><div class="dados" style="margin-bottom:14px">
        <div><span>Registrado em</span><b>${fmtDataHora(reg.registrado_em)}</b></div>
        <div><span>Transportadora</span><b>${esc(reg.transportadora)}</b></div>
        <div><span>Motorista</span><b>${esc(reg.motorista)}</b></div>
        <div><span>Placa</span><b>${esc(reg.placa)}</b></div>
        <div><span>Cavalo</span><b>${esc(reg.cavalo)}</b></div>
        <div><span>Lacres</span><b>${esc(reg.lacres)}</b></div>
        <div><span>Conferente</span><b>${esc(reg.conferente)}</b></div>
        <div><span>Início / fim</span><b>${esc((reg.hora_inicio || "").slice(0, 5))} – ${esc((reg.hora_fim || "").slice(0, 5))}</b></div>
        ${reg.observacoes ? `<div style="grid-column:1/-1"><span>Observações</span><b>${esc(reg.observacoes)}</b></div>` : ""}
      </div>` : ""}
      ${c.conferencias.length ? `<h2>Conferências CT-e</h2><div class="tabela-caixa" style="max-height:200px;margin-bottom:14px"><table class="tabela">
        <thead><tr><th>Data</th><th>Plano</th><th>Resultado</th></tr></thead><tbody>
        ${c.conferencias.map((x) => `<tr><td>${fmtDataHora(x.conferido_em)}</td><td>${esc(x.plano_carga)}</td><td>${esc(x.status_resumo)}</td></tr>`).join("")}
        </tbody></table></div>` : ""}
      <h2>Mapas da carga</h2>
      <div class="tabela-caixa" style="max-height:320px"><table class="tabela"><thead><tr><th>Mapa</th><th style="width:50%">Bipados / esperados</th></tr></thead><tbody>
        ${c.lista_mapas.map((m) => `<tr><td><a href="#/rastreio?c=${encodeURIComponent(m.mapa)}"><b>${esc(m.mapa)}</b></a></td><td>${barraProgresso(m.bipados, m.qtd_esperada)}</td></tr>`).join("")}
      </tbody></table></div></div>`;
  }

  function cartaoTabela(titulo, sub, cab, linhas) {
    return `<div class="cartao"><h2>${esc(titulo)} <small>${esc(sub)}</small></h2>
      <div class="tabela-caixa" style="max-height:260px"><table class="tabela"><thead><tr>${cab.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead>
      <tbody>${linhas.map((l) => `<tr>${l.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`;
  }

  return { abrir };
})();
