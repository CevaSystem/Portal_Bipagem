// =====================================================================
// BANCO DE DADOS (só líderes) – todas as tabelas, filtros e exportação
// =====================================================================
PAGINAS.banco = (() => {
  const POR_PAGINA = 100;
  const LOTE_EXPORT = 1000;          // máximo que o Supabase devolve por consulta
  const LIMITE_XLSX = 150000;        // acima disso, só CSV (o Excel no navegador fica pesado)

  const dh = (campo, titulo) => ({ campo, titulo, tipo: "dh" });
  const tx = (campo, titulo) => ({ campo, titulo });
  const nm = (campo, titulo) => ({ campo, titulo, tipo: "num" });
  const st = (campo, titulo) => ({ campo, titulo, tipo: "status" });

  // Cada tabela: o que mostrar, como ordenar e quais filtros
  const TABELAS = [
    { id: "base", rotulo: "Base GM (volumes)", tabela: "vw_base_gm", ordem: "data", desc: true,
      dica: "Mesmo formato da aba Base_GM da planilha. Abre com os últimos 7 dias; apague o campo De para ver tudo.",
      colunas: [dh("data", "Data/hora"), tx("operador", "Operador"), tx("onda_cor", "Onda"), tx("mapa", "Mapa"), tx("cod_lido", "Volume"),
        nm("fornecedor", "Fornecedor"), tx("item", "Item"), tx("rota", "Rota"), nm("parada", "Parada"), st("status", "Status"), tx("id", "ID carga"), tx("galpao", "Galpão")],
      filtros: [{ tipo: "data", campo: "data", padraoDias: 7 }, { rot: "Carga", campo: "id", tipo: "equp" }, { rot: "Mapa", campo: "mapa_norm", tipo: "eqnorm" },
        { rot: "Volume", campo: "cod_norm", tipo: "eqnorm" }, { rot: "Operador", campo: "operador", tipo: "ilike" },
        { rot: "Onda", campo: "onda_cor", tipo: "equp" }, { rot: "Galpão", campo: "galpao", tipo: "lista", opcoes: ["GALPÃO_2", "GALPÃO_3"] },
        { rot: "Status", campo: "status", tipo: "lista", opcoes: ["EM ANDAMENTO", "FINALIZADO", "AGUARDANDO SAIDA"] }] },
    { id: "cargas", rotulo: "Cargas", tabela: "cargas", ordem: "id", desc: true,
      colunas: [tx("codigo", "Carga"), tx("codigo_original", "ID na planilha"), tx("tipo", "Tipo"), st("status", "Status"),
        dh("criada_em", "Aberta em"), dh("finalizada_em", "Finalizada em"), tx("origem", "Origem")],
      filtros: [{ tipo: "data", campo: "criada_em" }, { rot: "Carga", campo: "codigo", tipo: "ilike" },
        { rot: "Status", campo: "status", tipo: "lista", opcoes: ["EM ANDAMENTO", "FINALIZADO", "AGUARDANDO SAIDA"] },
        { rot: "Tipo", campo: "tipo", tipo: "lista", opcoes: ["SAIDA_GM", "ROTA_PRETA", "G3"] }] },
    { id: "mapas", rotulo: "Mapas", tabela: "mapas", select: "id,codigo,qtd_esperada,criado_em,repetido_historico,cargas(codigo,status)", ordem: "id", desc: true,
      colunas: [tx("codigo", "Mapa"), nm("qtd_esperada", "Qtd. esperada"), { titulo: "Carga", texto: (l) => l.cargas?.codigo },
        { titulo: "Status", tipo: "status", texto: (l) => l.cargas?.status }, dh("criado_em", "Primeiro bipe"),
        { titulo: "Em 2 cargas (planilha antiga)", texto: (l) => (l.repetido_historico ? "SIM" : "") }],
      filtros: [{ tipo: "data", campo: "criado_em" }, { rot: "Mapa", campo: "codigo_norm", tipo: "eqnorm" }] },
    { id: "repetidos", rotulo: "Repetidos (histórico)", tabela: "volumes_repetidos_historico", ordem: "id", desc: false,
      dica: "Volumes que a planilha antiga deixou bipar duas vezes. Ficam guardados aqui; o volume conta uma vez só.",
      colunas: [dh("bipado_em", "Data/hora"), tx("codigo", "Volume"), tx("mapa", "Mapa"), tx("carga_codigo", "Carga"), tx("operador", "Operador"),
        tx("onda", "Onda"), tx("galpao", "Galpão"), st("status", "Status"), tx("aba_origem", "Aba de origem")],
      filtros: [{ tipo: "data", campo: "bipado_em" }, { rot: "Volume", campo: "codigo_norm", tipo: "eqnorm" }] },
    { id: "inventario", rotulo: "Inventário", tabela: "inventario", ordem: "id", desc: true,
      colunas: [dh("bipado_em", "Data/hora"), tx("conferente", "Conferente"), tx("onda", "Onda"), tx("volume", "Volume"), nm("aging", "Aging"), tx("justificativa", "Justificativa")],
      filtros: [{ tipo: "data", campo: "bipado_em" }, { rot: "Volume", campo: "volume_norm", tipo: "eqnorm" }, { rot: "Conferente", campo: "conferente", tipo: "ilike" }] },
    { id: "registro", rotulo: "Registro de cargas", tabela: "registro_cargas", ordem: "id", desc: true,
      colunas: [dh("registrado_em", "Data/hora"), tx("carga_codigo", "Carga(s)"), tx("rota_onda", "Rota/onda"), tx("transportadora", "Transportadora"),
        tx("motorista", "Motorista"), tx("fone", "Fone"), tx("placa", "Placa"), tx("cavalo", "Cavalo"), tx("mope", "MOPE"), tx("conferente", "Conferente"),
        tx("ap_logistics", "AP Logistics"), tx("lacres", "Lacres"), tx("hora_inicio", "Início"), tx("hora_fim", "Fim"), nm("tot_mapas", "Mapas"),
        nm("tot_vols", "Volumes"), tx("observacoes", "Observações")],
      filtros: [{ tipo: "data", campo: "registrado_em" }, { rot: "Carga", campo: "carga_codigo", tipo: "ilike" }, { rot: "Placa", campo: "placa", tipo: "ilike" },
        { rot: "Transportadora", campo: "transportadora", tipo: "ilike" }] },
    { id: "conferencias", rotulo: "Conferências CT-e", tabela: "conferencias_cte", ordem: "id", desc: true,
      colunas: [dh("conferido_em", "Data/hora"), tx("carga_codigo", "Carga"), tx("plano_carga", "Plano"), tx("status_resumo", "Resultado"),
        tx("detalhe_sem_cte", "Sem CT-e"), tx("detalhe_outro_plano", "Outro plano"), tx("detalhe_ctes_sem_vol", "CT-e sem volume")],
      filtros: [{ tipo: "data", campo: "conferido_em" }, { rot: "Carga", campo: "carga_codigo", tipo: "ilike" }] },
    { id: "operadores", rotulo: "Operadores", tabela: "operadores", ordem: "nome", colunas: [nm("id", "Nº"), tx("nome", "Nome")],
      filtros: [{ rot: "Nome", campo: "nome", tipo: "ilike" }] },
    { id: "ondas", rotulo: "Ondas", tabela: "ondas", ordem: "nome", colunas: [tx("nome", "Onda"), { campo: "cor_hex", titulo: "Cor", tipo: "cor" }] },
    { id: "rotas", rotulo: "Rotas", tabela: "rotas", select: "codigo,numero_onda,ondas(nome)", ordem: "codigo",
      colunas: [tx("codigo", "Rota"), nm("numero_onda", "Nº onda"), { titulo: "Onda", texto: (l) => l.ondas?.nome }] },
    { id: "galpoes", rotulo: "Galpões", tabela: "galpoes", ordem: "nome", colunas: [tx("nome", "Galpão")] },
    { id: "transportadoras", rotulo: "Transportadoras", tabela: "transportadoras", ordem: "nome", colunas: [tx("nome", "Transportadora")] },
    { id: "motivos", rotulo: "Motivos de justificativa", tabela: "motivos_justificativa", ordem: "texto",
      colunas: [tx("texto", "Motivo"), { titulo: "Ativo", texto: (l) => (l.ativo ? "SIM" : "NÃO") }] },
    { id: "alertas", rotulo: "Alertas de ondas", tabela: "alertas_ondas", ordem: "hora",
      colunas: [tx("onda", "Onda"), tx("hora", "Hora"), { titulo: "Ligado", texto: (l) => (l.ativo ? "SIM" : "NÃO") }] },
    { id: "config", rotulo: "Configurações", tabela: "configuracoes", ordem: "chave",
      colunas: [tx("chave", "Chave"), { titulo: "Valor", texto: (l) => JSON.stringify(l.valor) }] },
    { id: "importacoes", rotulo: "Importações", tabela: "importacoes", ordem: "id", desc: true,
      colunas: [dh("feita_em", "Data/hora"), tx("tipo", "Tipo"), tx("arquivo", "Arquivo"), tx("feita_por", "Feita por"),
        nm("linhas_lidas", "Lidas"), nm("linhas_aceitas", "Aceitas"), nm("linhas_recusadas", "Recusadas"), { titulo: "Detalhes", texto: (l) => (l.detalhes ? JSON.stringify(l.detalhes) : "") }] }
  ];

  let atual = TABELAS[0];
  let pagina = 0;
  let total = null;
  let pedido = 0;

  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Banco de Dados</h1><p>Tudo o que está guardado. Filtre e exporte para Excel ou CSV.</p></div></div>
      <div class="lista-tabelas" id="listaTabelas">
        ${TABELAS.map((t) => `<button class="ficha" data-tab="${t.id}">${esc(t.rotulo)}</button>`).join("")}
      </div>
      <div class="cartao">
        <div id="dicaTabela"></div>
        <form class="filtros" id="formFiltros"></form>
        <div class="tabela-caixa" id="caixaTabela"></div>
        <div class="barra-tabela">
          <span id="infoTabela"></span>
          <span style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="botao claro pequeno" id="pagAnt" type="button">‹ Anterior</button>
            <button class="botao claro pequeno" id="pagProx" type="button">Próxima ›</button>
            <button class="botao pequeno" id="expXlsx" type="button">⬇ Excel</button>
            <button class="botao pequeno" id="expCsv" type="button">⬇ CSV</button>
          </span>
        </div>
      </div>`;
    $("listaTabelas").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-tab]");
      if (!b) return;
      atual = TABELAS.find((t) => t.id === b.dataset.tab);
      montarFiltros(); pagina = 0; carregar();
    });
    $("formFiltros").addEventListener("submit", (ev) => { ev.preventDefault(); pagina = 0; carregar(); });
    $("pagAnt").addEventListener("click", () => { if (pagina > 0) { pagina--; carregar(); } });
    $("pagProx").addEventListener("click", () => { if (total === null || (pagina + 1) * POR_PAGINA < total) { pagina++; carregar(); } });
    $("expXlsx").addEventListener("click", () => exportar("xlsx"));
    $("expCsv").addEventListener("click", () => exportar("csv"));
    montarFiltros();
    carregar();
  }

  function montarFiltros() {
    document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("ativa", b.dataset.tab === atual.id));
    $("dicaTabela").innerHTML = atual.dica ? `<div class="aviso info" style="margin-bottom:14px">${esc(atual.dica)}</div>` : "";
    const f = atual.filtros || [];
    $("formFiltros").innerHTML = f.map((x, i) => {
      if (x.tipo === "data") return `
        <div class="campo"><label>De</label><input type="date" class="entrada" data-f="${i}" data-lado="de" value="${x.padraoDias ? hojeISO(1 - x.padraoDias) : ""}"></div>
        <div class="campo"><label>Até</label><input type="date" class="entrada" data-f="${i}" data-lado="ate"></div>`;
      if (x.tipo === "lista") return `<div class="campo"><label>${esc(x.rot)}</label><select class="entrada" data-f="${i}">
        <option value="">Todos</option>${x.opcoes.map((o) => `<option>${esc(o)}</option>`).join("")}</select></div>`;
      return `<div class="campo"><label>${esc(x.rot)}</label><input class="entrada" data-f="${i}" autocomplete="off" spellcheck="false"></div>`;
    }).join("") + `<button class="botao" type="submit" style="height:38px">Filtrar</button>
      ${f.length ? `<button class="botao claro" type="button" id="limparFiltros" style="height:38px">Limpar</button>` : ""}`;
    const limpar = $("limparFiltros");
    if (limpar) limpar.addEventListener("click", () => { $("formFiltros").reset(); pagina = 0; carregar(); });
  }

  // Monta a consulta com os filtros preenchidos
  function consulta(contar) {
    let q = sb.from(atual.tabela).select(atual.select || "*", contar ? { count: contar } : undefined);
    let temFiltro = false;
    document.querySelectorAll("#formFiltros [data-f]").forEach((el) => {
      const v = el.value.trim();
      if (!v) return;
      const f = atual.filtros[Number(el.dataset.f)];
      temFiltro = true;
      if (f.tipo === "data") q = el.dataset.lado === "de" ? q.gte(f.campo, inicioDiaISO(v)) : q.lte(f.campo, fimDiaISO(v));
      else if (f.tipo === "eqnorm") q = q.eq(f.campo, normalizarCodigo(v));
      else if (f.tipo === "equp" || f.tipo === "lista") q = q.eq(f.campo, v.toUpperCase());
      else if (f.tipo === "ilike") q = q.ilike(f.campo, `%${v.replace(/[%_,()]/g, "")}%`);
    });
    q = q.order(atual.ordem, { ascending: !atual.desc });
    return { q, temFiltro };
  }

  function valorCelula(c, l, paraArquivo) {
    const v = c.texto ? c.texto(l) : l[c.campo];
    if (v === null || v === undefined || v === "") return "";
    if (c.tipo === "dh") return fmtDataHora(v);
    if (paraArquivo) return v;
    if (c.tipo === "num") return `<span class="num">${esc(v)}</span>`;
    if (c.tipo === "status") return seloStatus(v);
    if (c.tipo === "cor") return /^#[0-9a-f]{3,8}$/i.test(v) ? `<span class="bolinha" style="background:${v}"></span> ${esc(v)}` : esc(v);
    return esc(v);
  }

  async function carregar() {
    const meu = ++pedido;
    const tab = atual;
    $("caixaTabela").innerHTML = `<div class="carregando">Carregando...</div>`;
    $("infoTabela").textContent = "";
    const temFiltroAgora = [...document.querySelectorAll("#formFiltros [data-f]")].some((el) => el.value.trim());
    // Sem filtro, a contagem exata da tabela grande é lenta: usa a estimativa do banco
    const { q } = consulta(temFiltroAgora || tab.tabela !== "vw_base_gm" ? "exact" : "estimated");
    const { data, error, count } = await q.range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);
    if (meu !== pedido || paginaAtual !== "banco") return;
    if (error) { $("caixaTabela").innerHTML = `<div class="aviso" style="margin:12px">${esc(mensagemErro(error))}</div>`; return; }
    total = count;
    $("caixaTabela").innerHTML = `<table class="tabela"><thead><tr>${tab.colunas.map((c) => `<th>${esc(c.titulo)}</th>`).join("")}</tr></thead><tbody>
      ${data.length ? data.map((l) => `<tr>${tab.colunas.map((c) => `<td>${valorCelula(c, l)}</td>`).join("")}</tr>`).join("")
        : `<tr><td class="vazio" colspan="${tab.colunas.length}">Nenhum registro com esses filtros</td></tr>`}</tbody></table>`;
    const de = data.length ? pagina * POR_PAGINA + 1 : 0;
    const ate = pagina * POR_PAGINA + data.length;
    const aprox = !temFiltroAgora && tab.tabela === "vw_base_gm" ? "cerca de " : "";
    $("infoTabela").textContent = `${fmtNum(de)}–${fmtNum(ate)} de ${aprox}${fmtNum(count)} registros`;
    $("pagAnt").disabled = pagina === 0;
    $("pagProx").disabled = count !== null && ate >= count;
  }

  async function exportar(formato) {
    const tab = atual;
    const botoes = [$("expXlsx"), $("expCsv")];
    const { q: qConta } = consulta("exact");
    botoes.forEach((b) => (b.disabled = true));
    try {
      const { count, error } = await qConta.range(0, 0);
      if (error) throw error;
      if (!count) { toast("Nada para exportar com esses filtros."); return; }
      if (formato === "xlsx" && count > LIMITE_XLSX) {
        if (!confirm(`São ${fmtNum(count)} linhas: grande demais para Excel no navegador.\nExportar em CSV (abre no Excel do mesmo jeito)?`)) return;
        formato = "csv";
      } else if (count > 20000 && !confirm(`Exportar ${fmtNum(count)} linhas? Pode levar alguns minutos.`)) return;

      // Busca em lotes de 1000, mostrando o andamento
      const linhas = [];
      for (let ini = 0; ini < count; ini += LOTE_EXPORT) {
        $("infoTabela").textContent = `Exportando... ${fmtNum(Math.min(ini + LOTE_EXPORT, count))} de ${fmtNum(count)}`;
        const { q } = consulta(null);
        const { data, error: e2 } = await q.range(ini, ini + LOTE_EXPORT - 1);
        if (e2) throw e2;
        linhas.push(...data);
        if (data.length < LOTE_EXPORT) break;
      }
      const colunas = tab.colunas.map((c) => ({ titulo: c.titulo, texto: (l) => valorCelula(c, l, true) }));
      const nome = `${tab.rotulo.replace(/[^\wÀ-ú]+/g, "_")}_${hojeISO()}`;
      if (formato === "xlsx") await baixarXLSX(nome + ".xlsx", tab.rotulo, colunas, linhas);
      else baixarCSV(nome + ".csv", colunas, linhas);
      toast(`Exportadas ${fmtNum(linhas.length)} linhas.`);
    } catch (e) {
      toast(mensagemErro(e), true);
    } finally {
      botoes.forEach((b) => (b.disabled = false));
      if (paginaAtual === "banco" && atual === tab) carregar();
    }
  }

  return { abrir, soLider: true };
})();
