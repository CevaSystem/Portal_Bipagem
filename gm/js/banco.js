// =====================================================================
// BANCO DE DADOS (líderes; edição só ADMIN) e HISTÓRICO (todos, só leitura)
// As duas páginas usam o mesmo código, com listas de tabelas diferentes.
// =====================================================================
const TABELAS_BANCO = (() => {
  const dh = (campo, titulo) => ({ campo, titulo, tipo: "dh" });
  const tx = (campo, titulo) => ({ campo, titulo });
  const nm = (campo, titulo) => ({ campo, titulo, tipo: "num" });
  const st = (campo, titulo) => ({ campo, titulo, tipo: "status" });
  const STATUS = ["EM ANDAMENTO", "FINALIZADO", "AGUARDANDO SAIDA"];

  // Campos de edição: tipo texto | numero | datahora | hora | bool | lista | ref | busca | json | textarea | cor
  const REF_OPER = { tabela: "operadores", valor: "id", rotulo: "nome" };
  const REF_ONDA = { tabela: "ondas", valor: "id", rotulo: "nome" };
  const REF_GALP = { tabela: "galpoes", valor: "id", rotulo: "nome" };

  return [
    { id: "base", rotulo: "Base GM (volumes)", tabela: "vw_base_gm", ordem: "data", desc: true,
      dica: "Mesmo formato da aba Base_GM da planilha. Abre com os últimos 7 dias; apague o campo De para ver tudo.",
      colunas: [dh("data", "Data/hora"), tx("operador", "Operador"), tx("onda_cor", "Onda"), tx("mapa", "Mapa"), tx("cod_lido", "Volume"),
        nm("fornecedor", "Fornecedor"), tx("item", "Item"), tx("rota", "Rota"), nm("parada", "Parada"), st("status", "Status"), tx("id", "ID carga"), tx("galpao", "Galpão")],
      filtros: [{ tipo: "data", campo: "data", padraoDias: 7 }, { rot: "Carga", campo: "id", tipo: "equp" }, { rot: "Mapa", campo: "mapa_norm", tipo: "eqnorm" },
        { rot: "Volume", campo: "cod_norm", tipo: "eqnorm" }, { rot: "Operador", campo: "operador", tipo: "ilike" },
        { rot: "Onda", campo: "onda_cor", tipo: "equp" }, { rot: "Galpão", campo: "galpao", tipo: "lista", opcoes: ["GALPÃO_2", "GALPÃO_3"] },
        { rot: "Status", campo: "status", tipo: "lista", opcoes: STATUS }],
      edicao: { tabela: "volumes", chave: "id", chaveLinha: "volume_id", nome: "volume", apagar: true,
        aviso: "Status e ID da carga se mudam na tabela Cargas. Para trocar o volume de mapa, informe o novo mapa.",
        campos: [{ campo: "codigo", rot: "Volume (como foi bipado)", tipo: "texto", obrig: true },
          { campo: "mapa_id", rot: "Mapa", tipo: "busca", busca: { tabela: "mapas", campo: "codigo_norm", mostrar: "codigo", normalizar: true }, obrig: true },
          { campo: "bipado_em", rot: "Data/hora", tipo: "datahora", obrig: true },
          { campo: "operador_id", rot: "Operador", tipo: "ref", ref: REF_OPER },
          { campo: "onda_id", rot: "Onda", tipo: "ref", ref: REF_ONDA },
          { campo: "galpao_id", rot: "Galpão", tipo: "ref", ref: REF_GALP },
          { campo: "fornecedor", rot: "Fornecedor", tipo: "numero" }] } },

    { id: "cargas", rotulo: "Cargas", tabela: "cargas", ordem: "id", desc: true,
      colunas: [tx("codigo", "Carga"), tx("codigo_original", "ID na planilha"), tx("tipo", "Tipo"), st("status", "Status"),
        dh("criada_em", "Aberta em"), dh("finalizada_em", "Finalizada em"), tx("origem", "Origem")],
      filtros: [{ tipo: "data", campo: "criada_em" }, { rot: "Carga", campo: "codigo", tipo: "ilike" },
        { rot: "Status", campo: "status", tipo: "lista", opcoes: STATUS }, { rot: "Tipo", campo: "tipo", tipo: "lista", opcoes: ["SAIDA_GM", "ROTA_PRETA", "G3"] }],
      edicao: { tabela: "cargas", chave: "id", nome: "carga", apagar: true,
        aviso: "Uma carga só pode ser apagada depois que todos os mapas dela forem apagados ou movidos.",
        campos: [{ campo: "codigo", rot: "Carga (ID)", tipo: "texto", obrig: true, maiusculo: true },
          { campo: "status", rot: "Status", tipo: "lista", opcoes: STATUS, obrig: true },
          { campo: "tipo", rot: "Tipo", tipo: "lista", opcoes: ["SAIDA_GM", "ROTA_PRETA", "G3"], obrig: true },
          { campo: "criada_em", rot: "Aberta em", tipo: "datahora", obrig: true },
          { campo: "finalizada_em", rot: "Finalizada em", tipo: "datahora" }] } },

    { id: "mapas", rotulo: "Mapas", tabela: "mapas", select: "id,codigo,qtd_esperada,criado_em,repetido_historico,cargas(codigo,status)", ordem: "id", desc: true,
      colunas: [tx("codigo", "Mapa"), nm("qtd_esperada", "Qtd. esperada"), { titulo: "Carga", texto: (l) => l.cargas?.codigo },
        { titulo: "Status", tipo: "status", texto: (l) => l.cargas?.status }, dh("criado_em", "Primeiro bipe"),
        { titulo: "Em 2 cargas (planilha antiga)", texto: (l) => (l.repetido_historico ? "SIM" : "") }],
      filtros: [{ tipo: "data", campo: "criado_em" }, { rot: "Mapa", campo: "codigo_norm", tipo: "eqnorm" }],
      edicao: { tabela: "mapas", chave: "id", nome: "mapa", apagar: true,
        avisoApagar: "ATENÇÃO: apagar o mapa apaga também TODOS os volumes dele.",
        campos: [{ campo: "codigo", rot: "Mapa (como foi bipado)", tipo: "texto", obrig: true },
          { campo: "qtd_esperada", rot: "Qtd. esperada", tipo: "numero" },
          { campo: "carga_id", rot: "Carga", tipo: "busca", busca: { tabela: "cargas", campo: "codigo", mostrar: "codigo", maiusculo: true }, obrig: true },
          { campo: "criado_em", rot: "Primeiro bipe", tipo: "datahora", obrig: true },
          { campo: "repetido_historico", rot: "Esteve em 2 cargas (planilha antiga)", tipo: "bool" }] } },

    { id: "repetidos", rotulo: "Repetidos (histórico)", tabela: "volumes_repetidos_historico", ordem: "id", desc: false, soLider: true,
      dica: "Volumes que a planilha antiga deixou bipar duas vezes. Ficam guardados aqui; o volume conta uma vez só.",
      colunas: [dh("bipado_em", "Data/hora"), tx("codigo", "Volume"), tx("mapa", "Mapa"), tx("carga_codigo", "Carga"), tx("operador", "Operador"),
        tx("onda", "Onda"), tx("galpao", "Galpão"), st("status", "Status"), tx("aba_origem", "Aba de origem")],
      filtros: [{ tipo: "data", campo: "bipado_em" }, { rot: "Volume", campo: "codigo_norm", tipo: "eqnorm" }],
      edicao: { tabela: "volumes_repetidos_historico", chave: "id", nome: "registro", apagar: true,
        campos: [{ campo: "codigo", rot: "Volume", tipo: "texto", obrig: true }, { campo: "mapa", rot: "Mapa", tipo: "texto" },
          { campo: "carga_codigo", rot: "Carga", tipo: "texto" }, { campo: "operador", rot: "Operador", tipo: "texto" },
          { campo: "onda", rot: "Onda", tipo: "texto" }, { campo: "galpao", rot: "Galpão", tipo: "texto" },
          { campo: "status", rot: "Status", tipo: "texto" }, { campo: "bipado_em", rot: "Data/hora", tipo: "datahora" }] } },

    { id: "inventario", rotulo: "Inventário", tabela: "inventario", ordem: "id", desc: true,
      colunas: [dh("bipado_em", "Data/hora"), tx("conferente", "Conferente"), tx("onda", "Onda"), tx("volume", "Volume"), nm("aging", "Aging"), tx("justificativa", "Justificativa")],
      filtros: [{ tipo: "data", campo: "bipado_em" }, { rot: "Volume", campo: "volume_norm", tipo: "eqnorm" }, { rot: "Conferente", campo: "conferente", tipo: "ilike" }],
      edicao: { tabela: "inventario", chave: "id", nome: "leitura", apagar: true, incluir: true,
        campos: [{ campo: "bipado_em", rot: "Data/hora", tipo: "datahora", obrig: true }, { campo: "volume", rot: "Volume", tipo: "texto", obrig: true },
          { campo: "conferente", rot: "Conferente", tipo: "texto", maiusculo: true }, { campo: "onda", rot: "Onda", tipo: "texto", maiusculo: true },
          { campo: "aging", rot: "Aging (dias)", tipo: "numero", obrig: true }, { campo: "justificativa", rot: "Justificativa", tipo: "texto" }] } },

    { id: "registro", rotulo: "Registro de cargas", tabela: "registro_cargas", ordem: "id", desc: true,
      colunas: [dh("registrado_em", "Data/hora"), tx("carga_codigo", "Carga(s)"), tx("rota_onda", "Rota/onda"), tx("transportadora", "Transportadora"),
        tx("motorista", "Motorista"), tx("fone", "Fone"), tx("placa", "Placa"), tx("cavalo", "Cavalo"), tx("mope", "MOPE"), tx("conferente", "Conferente"),
        tx("ap_logistics", "AP Logistics"), tx("lacres", "Lacres"), tx("hora_inicio", "Início"), tx("hora_fim", "Fim"), nm("tot_mapas", "Mapas"),
        nm("tot_vols", "Volumes"), tx("observacoes", "Observações")],
      filtros: [{ tipo: "data", campo: "registrado_em" }, { rot: "Carga", campo: "carga_codigo", tipo: "ilike" }, { rot: "Placa", campo: "placa", tipo: "ilike" },
        { rot: "Transportadora", campo: "transportadora", tipo: "ilike" }],
      edicao: { tabela: "registro_cargas", chave: "id", nome: "registro", apagar: true, incluir: true, largura: 760,
        campos: [{ campo: "registrado_em", rot: "Data/hora", tipo: "datahora", obrig: true }, { campo: "carga_codigo", rot: "Carga(s)", tipo: "texto", obrig: true, maiusculo: true },
          { campo: "rota_onda", rot: "Rota/onda", tipo: "texto" }, { campo: "transportadora", rot: "Transportadora", tipo: "texto" },
          { campo: "motorista", rot: "Motorista", tipo: "texto" }, { campo: "fone", rot: "Fone", tipo: "texto" },
          { campo: "placa", rot: "Placa", tipo: "texto", maiusculo: true }, { campo: "cavalo", rot: "Cavalo", tipo: "texto", maiusculo: true },
          { campo: "mope", rot: "MOPE", tipo: "texto" }, { campo: "conferente", rot: "Conferente", tipo: "texto" },
          { campo: "ap_logistics", rot: "AP Logistics", tipo: "texto" }, { campo: "lacres", rot: "Lacres", tipo: "texto" },
          { campo: "hora_inicio", rot: "Início", tipo: "hora" }, { campo: "hora_fim", rot: "Fim", tipo: "hora" },
          { campo: "tot_mapas", rot: "Total de mapas", tipo: "numero" }, { campo: "tot_vols", rot: "Total de volumes", tipo: "numero" },
          { campo: "observacoes", rot: "Observações", tipo: "textarea" }] } },

    { id: "conferencias", rotulo: "Conferências CT-e", tabela: "conferencias_cte", ordem: "id", desc: true,
      colunas: [dh("conferido_em", "Data/hora"), tx("carga_codigo", "Carga"), tx("plano_carga", "Plano"), tx("status_resumo", "Resultado"),
        tx("detalhe_sem_cte", "Sem CT-e"), tx("detalhe_outro_plano", "Outro plano"), tx("detalhe_ctes_sem_vol", "CT-e sem volume")],
      filtros: [{ tipo: "data", campo: "conferido_em" }, { rot: "Carga", campo: "carga_codigo", tipo: "ilike" }],
      edicao: { tabela: "conferencias_cte", chave: "id", nome: "conferência", apagar: true, incluir: true, largura: 700,
        campos: [{ campo: "conferido_em", rot: "Data/hora", tipo: "datahora", obrig: true }, { campo: "carga_codigo", rot: "Carga", tipo: "texto", obrig: true, maiusculo: true },
          { campo: "plano_carga", rot: "Plano", tipo: "texto" }, { campo: "status_resumo", rot: "Resultado", tipo: "texto" },
          { campo: "detalhe_sem_cte", rot: "Volumes sem CT-e", tipo: "textarea" }, { campo: "detalhe_outro_plano", rot: "Outro plano", tipo: "textarea" },
          { campo: "detalhe_ctes_sem_vol", rot: "CT-e sem volume", tipo: "textarea" }] } },

    { id: "operadores", rotulo: "Operadores", tabela: "operadores", ordem: "nome", soLider: true, colunas: [nm("id", "Nº"), tx("nome", "Nome")],
      filtros: [{ rot: "Nome", campo: "nome", tipo: "ilike" }],
      edicao: { tabela: "operadores", chave: "id", nome: "operador", apagar: true, incluir: true,
        campos: [{ campo: "nome", rot: "Nome", tipo: "texto", obrig: true, maiusculo: true }] } },
    { id: "ondas", rotulo: "Ondas", tabela: "ondas", ordem: "nome", soLider: true, colunas: [tx("nome", "Onda"), { campo: "cor_hex", titulo: "Cor", tipo: "cor" }],
      edicao: { tabela: "ondas", chave: "id", nome: "onda", apagar: true, incluir: true,
        campos: [{ campo: "nome", rot: "Onda", tipo: "texto", obrig: true, maiusculo: true }, { campo: "cor_hex", rot: "Cor", tipo: "cor", obrig: true }] } },
    { id: "rotas", rotulo: "Rotas", tabela: "rotas", select: "codigo,numero_onda,ondas(nome)", ordem: "codigo", soLider: true,
      colunas: [tx("codigo", "Rota"), nm("numero_onda", "Nº onda"), { titulo: "Onda", texto: (l) => l.ondas?.nome }],
      edicao: { tabela: "rotas", chave: "codigo", nome: "rota", apagar: true, incluir: true,
        campos: [{ campo: "codigo", rot: "Rota", tipo: "texto", obrig: true, maiusculo: true }, { campo: "numero_onda", rot: "Nº onda", tipo: "numero" },
          { campo: "onda_id", rot: "Onda", tipo: "ref", ref: REF_ONDA }] } },
    { id: "galpoes", rotulo: "Galpões", tabela: "galpoes", ordem: "nome", soLider: true, colunas: [tx("nome", "Galpão")],
      edicao: { tabela: "galpoes", chave: "id", nome: "galpão", apagar: true, incluir: true,
        campos: [{ campo: "nome", rot: "Galpão", tipo: "texto", obrig: true, maiusculo: true }] } },
    { id: "transportadoras", rotulo: "Transportadoras", tabela: "transportadoras", ordem: "nome", soLider: true, colunas: [tx("nome", "Transportadora")],
      edicao: { tabela: "transportadoras", chave: "id", nome: "transportadora", apagar: true, incluir: true,
        campos: [{ campo: "nome", rot: "Transportadora", tipo: "texto", obrig: true, maiusculo: true }] } },
    { id: "motivos", rotulo: "Motivos de justificativa", tabela: "motivos_justificativa", ordem: "texto", soLider: true,
      colunas: [tx("texto", "Motivo"), { titulo: "Ativo", texto: (l) => (l.ativo ? "SIM" : "NÃO") }],
      edicao: { tabela: "motivos_justificativa", chave: "id", nome: "motivo", apagar: true, incluir: true,
        campos: [{ campo: "texto", rot: "Motivo", tipo: "texto", obrig: true }, { campo: "ativo", rot: "Ativo", tipo: "bool", padrao: true }] } },
    { id: "alertas", rotulo: "Alertas de ondas", tabela: "alertas_ondas", ordem: "hora", soLider: true,
      colunas: [tx("onda", "Onda"), tx("hora", "Hora"), { titulo: "Ligado", texto: (l) => (l.ativo ? "SIM" : "NÃO") }],
      edicao: { tabela: "alertas_ondas", chave: "onda", nome: "alerta", apagar: true, incluir: true,
        campos: [{ campo: "onda", rot: "Onda", tipo: "texto", obrig: true, maiusculo: true }, { campo: "hora", rot: "Hora", tipo: "hora", obrig: true },
          { campo: "ativo", rot: "Ligado", tipo: "bool", padrao: true }] } },
    { id: "config", rotulo: "Configurações", tabela: "configuracoes", ordem: "chave", soLider: true,
      colunas: [tx("chave", "Chave"), { titulo: "Valor", texto: (l) => JSON.stringify(l.valor) }],
      edicao: { tabela: "configuracoes", chave: "chave", nome: "configuração", apagar: true, incluir: true,
        campos: [{ campo: "chave", rot: "Chave", tipo: "texto", obrig: true }, { campo: "valor", rot: "Valor (JSON)", tipo: "json", obrig: true }] } },
    { id: "importacoes", rotulo: "Importações", tabela: "importacoes", ordem: "id", desc: true, soLider: true,
      colunas: [dh("feita_em", "Data/hora"), tx("tipo", "Tipo"), tx("arquivo", "Arquivo"), tx("feita_por", "Feita por"),
        nm("linhas_lidas", "Lidas"), nm("linhas_aceitas", "Aceitas"), nm("linhas_recusadas", "Recusadas"), { titulo: "Detalhes", texto: (l) => (l.detalhes ? JSON.stringify(l.detalhes) : "") }] },
    { id: "auditoria", rotulo: "Auditoria (alterações)", tabela: "auditoria", ordem: "id", desc: true, soLider: true,
      dica: "Toda alteração ou exclusão feita no banco fica registrada aqui, com o antes e o depois.",
      colunas: [dh("feito_em", "Data/hora"), tx("feito_por", "Feito por"), tx("tabela", "Tabela"), tx("operacao", "Operação"),
        { titulo: "Antes", texto: (l) => (l.antes ? JSON.stringify(l.antes) : "") }, { titulo: "Depois", texto: (l) => (l.depois ? JSON.stringify(l.depois) : "") }],
      filtros: [{ tipo: "data", campo: "feito_em" }, { rot: "Tabela", campo: "tabela", tipo: "ilike" }, { rot: "Feito por", campo: "feito_por", tipo: "ilike" }] }
  ];
})();

function criarPaginaTabelas(opcoes) {
  const POR_PAGINA = 100;
  const LOTE_EXPORT = 1000;          // máximo que o Supabase devolve por consulta
  const LIMITE_XLSX = 150000;        // acima disso, só CSV (o Excel no navegador fica pesado)
  const cacheRef = {};               // listas de operadores/ondas/galpões para os campos de escolha

  let tabelas = [];
  let atual = null;
  let pagina = 0;
  let total = null;
  let pedido = 0;
  let linhasTela = [];               // linhas da página atual (o botão ✎ passa só o índice)

  const podeEditar = () => opcoes.editavel && ehAdmin() && !!atual.edicao;

  function abrir(el) {
    tabelas = TABELAS_BANCO.filter((t) => (!opcoes.ids || opcoes.ids.includes(t.id)) && (!t.soLider || opcoes.soLider));
    if (!atual || !tabelas.includes(atual)) atual = tabelas[0];
    el.innerHTML = `
      <div class="topo"><div><h1>${esc(opcoes.titulo)}</h1><p>${esc(opcoes.sub)}</p></div></div>
      <div class="lista-tabelas" id="listaTabelas">
        ${tabelas.map((t) => `<button class="ficha" data-tab="${t.id}">${esc(t.rotulo)}</button>`).join("")}
      </div>
      <div class="cartao">
        <div id="dicaTabela"></div>
        <form class="filtros" id="formFiltros"></form>
        <div class="barra-tabela" style="margin:0 0 10px">
          <span id="infoTabelaTopo"></span>
          <span style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="botao dourado pequeno oculto" id="botaoNovo" type="button">+ Novo</button>
            <button class="botao pequeno" id="expXlsx" type="button">⬇ Excel</button>
            <button class="botao pequeno" id="expCsv" type="button">⬇ CSV</button>
          </span>
        </div>
        <div class="tabela-caixa" id="caixaTabela"></div>
        <div class="barra-tabela">
          <span id="infoTabela"></span>
          <span style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="botao claro pequeno" id="pagAnt" type="button">‹ Anterior</button>
            <button class="botao claro pequeno" id="pagProx" type="button">Próxima ›</button>
          </span>
        </div>
      </div>`;
    $("listaTabelas").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-tab]");
      if (!b) return;
      atual = tabelas.find((t) => t.id === b.dataset.tab);
      montarFiltros(); pagina = 0; carregar();
    });
    $("formFiltros").addEventListener("submit", (ev) => { ev.preventDefault(); pagina = 0; carregar(); });
    $("pagAnt").addEventListener("click", () => { if (pagina > 0) { pagina--; carregar(); } });
    $("pagProx").addEventListener("click", () => { if (total === null || (pagina + 1) * POR_PAGINA < total) { pagina++; carregar(); } });
    $("expXlsx").addEventListener("click", () => exportar("xlsx"));
    $("expCsv").addEventListener("click", () => exportar("csv"));
    $("botaoNovo").addEventListener("click", () => abrirEdicao(null));
    $("caixaTabela").addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-editar]");
      if (b) abrirEdicao(linhasTela[Number(b.dataset.editar)]);
    });
    montarFiltros();
    carregar();
  }

  function montarFiltros() {
    document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("ativa", b.dataset.tab === atual.id));
    $("dicaTabela").innerHTML = atual.dica ? `<div class="aviso info" style="margin-bottom:14px">${esc(atual.dica)}</div>` : "";
    $("botaoNovo").classList.toggle("oculto", !(podeEditar() && atual.edicao.incluir));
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
    document.querySelectorAll("#formFiltros [data-f]").forEach((el) => {
      const v = el.value.trim();
      if (!v) return;
      const f = atual.filtros[Number(el.dataset.f)];
      if (f.tipo === "data") q = el.dataset.lado === "de" ? q.gte(f.campo, inicioDiaISO(v)) : q.lte(f.campo, fimDiaISO(v));
      else if (f.tipo === "eqnorm") q = q.eq(f.campo, normalizarCodigo(v));
      else if (f.tipo === "equp" || f.tipo === "lista") q = q.eq(f.campo, v.toUpperCase());
      else if (f.tipo === "ilike") q = q.ilike(f.campo, `%${v.replace(/[%_,()]/g, "")}%`);
    });
    return q.order(atual.ordem, { ascending: !atual.desc });
  }
  const temFiltro = () => [...document.querySelectorAll("#formFiltros [data-f]")].some((el) => el.value.trim());

  function valorCelula(c, l, paraArquivo) {
    const v = c.texto ? c.texto(l) : l[c.campo];
    if (v === null || v === undefined || v === "") return "";
    if (c.tipo === "dh") return fmtDataHora(v);
    if (paraArquivo) return v;
    if (c.tipo === "num") return `<span class="num">${esc(v)}</span>`;
    if (c.tipo === "status") return seloStatus(v);
    if (c.tipo === "cor") return /^#[0-9a-f]{3,8}$/i.test(v) ? `<span class="bolinha" style="background:${v}"></span> ${esc(v)}` : esc(v);
    const s = String(v);
    return s.length > 120 ? `<span title="${esc(s)}">${esc(s.slice(0, 120))}…</span>` : esc(s);
  }

  async function carregar() {
    const meu = ++pedido;
    const tab = atual;
    $("caixaTabela").innerHTML = `<div class="carregando">Carregando...</div>`;
    $("infoTabela").textContent = ""; $("infoTabelaTopo").textContent = "";
    const filtrado = temFiltro();
    // Sem filtro, a contagem exata da tabela grande é lenta: usa a estimativa do banco
    const estimar = !filtrado && tab.tabela === "vw_base_gm";
    const { data, error, count } = await consulta(estimar ? "estimated" : "exact").range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA - 1);
    if (meu !== pedido || paginaAtual !== opcoes.id) return;
    if (error) { $("caixaTabela").innerHTML = `<div class="aviso" style="margin:12px">${esc(mensagemErro(error))}</div>`; return; }
    total = count;
    linhasTela = data;
    const editar = podeEditar();
    $("caixaTabela").innerHTML = `<table class="tabela"><thead><tr>${editar ? "<th></th>" : ""}${tab.colunas.map((c) => `<th>${esc(c.titulo)}</th>`).join("")}</tr></thead><tbody>
      ${data.length ? data.map((l, i) => `<tr>${editar ? `<td><button class="botao-editar" data-editar="${i}" title="Editar">✎</button></td>` : ""}${tab.colunas.map((c) => `<td>${valorCelula(c, l)}</td>`).join("")}</tr>`).join("")
        : `<tr><td class="vazio" colspan="${tab.colunas.length + (editar ? 1 : 0)}">Nenhum registro com esses filtros</td></tr>`}</tbody></table>`;
    const de = data.length ? pagina * POR_PAGINA + 1 : 0;
    const ate = pagina * POR_PAGINA + data.length;
    $("infoTabela").textContent = `${fmtNum(de)}–${fmtNum(ate)} de ${estimar ? "cerca de " : ""}${fmtNum(count)} registros`;
    $("infoTabelaTopo").textContent = $("infoTabela").textContent;
    $("pagAnt").disabled = pagina === 0;
    $("pagProx").disabled = count !== null && ate >= count;
  }

  async function exportar(formato) {
    const tab = atual;
    const botoes = [$("expXlsx"), $("expCsv")];
    botoes.forEach((b) => (b.disabled = true));
    try {
      const { count, error } = await consulta("exact").range(0, 0);
      if (error) throw error;
      if (!count) { toast("Nada para exportar com esses filtros."); return; }
      if (formato === "xlsx" && count > LIMITE_XLSX) {
        if (!confirm(`São ${fmtNum(count)} linhas: grande demais para Excel no navegador.\nExportar em CSV (abre no Excel do mesmo jeito)?`)) return;
        formato = "csv";
      } else if (count > 20000 && !confirm(`Exportar ${fmtNum(count)} linhas? Pode levar alguns minutos.`)) return;

      // Busca em lotes de 1000, mostrando o andamento
      const linhas = [];
      for (let ini = 0; ini < count; ini += LOTE_EXPORT) {
        $("infoTabelaTopo").textContent = `Exportando... ${fmtNum(Math.min(ini + LOTE_EXPORT, count))} de ${fmtNum(count)}`;
        const { data, error: e2 } = await consulta(null).range(ini, ini + LOTE_EXPORT - 1);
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
      if (paginaAtual === opcoes.id && atual === tab) carregar();
    }
  }

  // ---------------- EDIÇÃO (só ADMIN) ----------------
  async function listaRef(ref) {
    if (!cacheRef[ref.tabela]) {
      const { data, error } = await sb.from(ref.tabela).select(`${ref.valor},${ref.rotulo}`).order(ref.rotulo).limit(1000);
      if (error) throw error;
      cacheRef[ref.tabela] = data;
    }
    return cacheRef[ref.tabela];
  }

  async function abrirEdicao(linhaTela) {
    const ed = atual.edicao;
    const novo = !linhaTela;
    let reg = {};
    try {
      if (!novo) {
        const chave = linhaTela[ed.chaveLinha || ed.chave];
        const { data, error } = await sb.from(ed.tabela).select("*").eq(ed.chave, chave).single();
        if (error) throw error;
        reg = data;
      }
      // Texto que aparece nos campos de busca (ex.: código do mapa / da carga)
      const mostrar = {};
      for (const c of ed.campos) {
        if (c.tipo === "ref") c._lista = await listaRef(c.ref);
        if (c.tipo === "busca" && reg[c.campo] != null) {
          const { data } = await sb.from(c.busca.tabela).select(c.busca.mostrar).eq("id", reg[c.campo]).maybeSingle();
          mostrar[c.campo] = data ? data[c.busca.mostrar] : "";
        }
      }
      montarFormulario(ed, reg, novo, mostrar);
    } catch (e) { toast(mensagemErro(e), true); }
  }

  function campoHTML(c, v, mostrar) {
    const id = `ed_${c.campo}`;
    const rot = `<label for="${id}">${esc(c.rot)}${c.obrig ? " *" : ""}</label>`;
    const inteiro = ["textarea", "json"].includes(c.tipo) ? " inteiro" : "";
    let inp;
    if (c.tipo === "lista") inp = `<select class="entrada" id="${id}">${c.obrig ? "" : '<option value=""></option>'}${c.opcoes.map((o) => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    else if (c.tipo === "ref") inp = `<select class="entrada" id="${id}"><option value=""></option>${c._lista.map((o) => `<option value="${esc(o[c.ref.valor])}" ${String(o[c.ref.valor]) === String(v) ? "selected" : ""}>${esc(o[c.ref.rotulo])}</option>`).join("")}</select>`;
    else if (c.tipo === "bool") inp = `<select class="entrada" id="${id}"><option value="true" ${v === true || (v == null && c.padrao) ? "selected" : ""}>SIM</option><option value="false" ${v === false || (v == null && !c.padrao) ? "selected" : ""}>NÃO</option></select>`;
    else if (c.tipo === "datahora") inp = `<input class="entrada" id="${id}" type="datetime-local" step="1" value="${esc(paraCampoDataHora(v))}">`;
    else if (c.tipo === "hora") inp = `<input class="entrada" id="${id}" type="time" step="1" value="${esc(v || "")}">`;
    else if (c.tipo === "numero") inp = `<input class="entrada" id="${id}" type="number" value="${esc(v ?? "")}">`;
    else if (c.tipo === "cor") inp = `<input class="entrada" id="${id}" type="color" value="${esc(v || "#002c5f")}" style="padding:4px">`;
    else if (c.tipo === "textarea") inp = `<textarea class="entrada" id="${id}">${esc(v ?? "")}</textarea>`;
    else if (c.tipo === "json") inp = `<textarea class="entrada" id="${id}" spellcheck="false">${esc(v != null ? JSON.stringify(v, null, 2) : "")}</textarea>`;
    else if (c.tipo === "busca") inp = `<input class="entrada" id="${id}" value="${esc(mostrar[c.campo] ?? "")}" autocomplete="off" spellcheck="false">`;
    else inp = `<input class="entrada" id="${id}" value="${esc(v ?? "")}" autocomplete="off" spellcheck="false">`;
    return `<div class="campo${inteiro}">${rot}${inp}</div>`;
  }

  function montarFormulario(ed, reg, novo, mostrar) {
    const modal = abrirModal(`${novo ? "Novo" : "Editar"} ${ed.nome}`, `
      ${ed.aviso ? `<p class="ajuda" style="margin:0 0 12px">${esc(ed.aviso)}</p>` : ""}
      <form id="formEdicao"><div class="form-grade">${ed.campos.map((c) => campoHTML(c, reg[c.campo], mostrar)).join("")}</div>
        <div class="msg-erro" id="erroEdicao"></div>
        <div class="modal-botoes">
          ${!novo && ed.apagar ? `<button class="botao perigo esquerda" type="button" id="botaoApagar">Apagar</button>` : ""}
          <button class="botao claro" type="button" id="botaoCancelar">Cancelar</button>
          <button class="botao dourado" type="submit" id="botaoSalvar">Salvar</button>
        </div></form>`, ed.largura);
    modal.querySelector("#botaoCancelar").addEventListener("click", fecharModal);
    modal.querySelector("#formEdicao").addEventListener("submit", (ev) => { ev.preventDefault(); salvar(ed, reg, novo); });
    const ap = modal.querySelector("#botaoApagar");
    if (ap) ap.addEventListener("click", () => apagar(ed, reg));
  }

  // Lê o formulário e converte cada campo para o tipo do banco
  async function lerFormulario(ed) {
    const dados = {};
    for (const c of ed.campos) {
      let v = $(`ed_${c.campo}`).value;
      if (typeof v === "string" && !["json", "textarea"].includes(c.tipo)) v = v.trim();
      if (c.maiusculo && v) v = v.toUpperCase();
      if (v === "" || v === undefined) {
        if (c.obrig) throw new Error(`Preencha: ${c.rot}`);
        dados[c.campo] = null; continue;
      }
      if (c.tipo === "numero") { if (isNaN(Number(v))) throw new Error(`${c.rot}: número inválido`); v = Number(v); }
      else if (c.tipo === "ref") v = isNaN(Number(v)) ? v : Number(v);
      else if (c.tipo === "bool") v = v === "true";
      else if (c.tipo === "datahora") v = doCampoDataHora(v);
      else if (c.tipo === "json") { try { v = JSON.parse(v); } catch { throw new Error(`${c.rot}: JSON inválido`); } }
      else if (c.tipo === "busca") {
        const termo = c.busca.normalizar ? normalizarCodigo(v) : c.busca.maiusculo ? v.toUpperCase() : v;
        const { data, error } = await sb.from(c.busca.tabela).select("id").eq(c.busca.campo, termo).limit(2);
        if (error) throw error;
        if (!data.length) throw new Error(`${c.rot} "${v}" não encontrado.`);
        v = data[0].id;
      }
      dados[c.campo] = v;
    }
    return dados;
  }

  function erroBanco(e) {
    const m = (e && e.message) || String(e);
    if (/duplicate key|unique/i.test(m)) return "Já existe um registro com esse código (não pode repetir).";
    if (/foreign key|violates.*constraint.*fkey/i.test(m)) return "Este registro está ligado a outros (ex.: carga com mapas). Ajuste os ligados antes.";
    return mensagemErro(e);
  }

  async function salvar(ed, reg, novo) {
    const botao = $("botaoSalvar");
    $("erroEdicao").textContent = "";
    botao.disabled = true;
    try {
      const dados = await lerFormulario(ed);
      const q = novo ? sb.from(ed.tabela).insert(dados) : sb.from(ed.tabela).update(dados).eq(ed.chave, reg[ed.chave]);
      const { data, error } = await q.select();
      if (error) throw error;
      if (!data || !data.length) throw new Error("O banco não aceitou a alteração (sem permissão?).");
      fecharModal();
      toast(novo ? "Registro incluído." : "Alteração salva.");
      delete cacheRef[ed.tabela];
      carregar();
    } catch (e) {
      $("erroEdicao").textContent = erroBanco(e);
      botao.disabled = false;
    }
  }

  async function apagar(ed, reg) {
    const aviso = ed.avisoApagar ? "\n\n" + ed.avisoApagar : "";
    if (!confirm(`Apagar este ${ed.nome}? Fica registrado na Auditoria, mas não volta sozinho.${aviso}`)) return;
    const { data, error } = await sb.from(ed.tabela).delete().eq(ed.chave, reg[ed.chave]).select();
    if (error) { $("erroEdicao").textContent = erroBanco(error); return; }
    if (!data || !data.length) { $("erroEdicao").textContent = "O banco não aceitou apagar (sem permissão?)."; return; }
    fecharModal();
    toast("Registro apagado.");
    delete cacheRef[ed.tabela];
    carregar();
  }

  return { abrir, sair: fecharModal, soLider: opcoes.soLider };
}

PAGINAS.banco = criarPaginaTabelas({ id: "banco", titulo: "Banco de Dados", soLider: true, editavel: true,
  sub: "Tudo o que está guardado. Filtre e exporte para Excel ou CSV." });

PAGINAS.historico = criarPaginaTabelas({ id: "historico", titulo: "Histórico", soLider: false, editavel: false,
  ids: ["base", "cargas", "mapas", "inventario", "registro", "conferencias"],
  sub: "Consulte e exporte o histórico da operação (somente leitura)." });
