// =====================================================================
// BANCO DE DADOS (líderes; edição só ADMIN)
// Mesmo código do App GM/HPE; só a lista de tabelas é a do XD.
// =====================================================================
const TABELAS_BANCO = (() => {
  const dh = (campo, titulo) => ({ campo, titulo, tipo: "dh" });
  const tx = (campo, titulo) => ({ campo, titulo });
  const nm = (campo, titulo) => ({ campo, titulo, tipo: "num" });
  const st = (campo, titulo) => ({ campo, titulo, tipo: "status" });
  const sn = (campo, titulo) => ({ titulo, texto: (l) => (l[campo] ? "SIM" : "") });
  const STATUS_VOL = ["EM ENTRADA", "AGUARDANDO SAIDA", "EM SAIDA", "EXPEDIDO"];

  return [
    { id: "volumes", rotulo: "Volumes (Base_XD)", tabela: "volumes", ordem: "id", desc: true,
      dica: "Mesmo conteúdo da Base_XD + Base Geral da planilha. Abre com os últimos 7 dias de entrada; apague o campo De para ver tudo. \"Repetido\" = volume que entrou mais de uma vez na planilha antiga (fica valendo a entrada mais recente).",
      colunas: [dh("entrada_em", "Data entrada"), tx("conferente_entrada", "Conferente entrada"), tx("cliente", "Cliente"), tx("codigo", "Código de barras"),
        st("status", "Status"), dh("saida_em", "Data saída"), tx("conferente_saida", "Conferente saída"), tx("registro", "Registro carregamento"),
        tx("id_entrada", "ID entrada"), tx("id_saida", "ID saída"), tx("cte", "NR_CTRC"), tx("plano", "Plano de carga"), tx("placa_entrada", "Placa entrada"),
        tx("placa_saida", "Placa saída"), tx("id_carga", "ID carga"), tx("soro_placa", "Placa Sorocaba"), tx("soro_ids", "IDs Sorocaba"), tx("soro_data", "Data Sorocaba"),
        tx("obs", "Obs carregamento"), tx("justificativa", "Justificativa contingência"), tx("origem", "Origem"), sn("repetido_historico", "Repetido")],
      filtros: [{ tipo: "data", campo: "entrada_em", padraoDias: 7 }, { rot: "Código", campo: "codigo_norm", tipo: "eqnorm" }, { rot: "CT-e", campo: "cte_norm", tipo: "eqnorm" },
        { rot: "Status", campo: "status", tipo: "lista", opcoes: STATUS_VOL }, { rot: "Registro", campo: "registro", tipo: "equp" },
        { rot: "ID entrada", campo: "id_entrada", tipo: "equp" }, { rot: "ID saída", campo: "id_saida", tipo: "equp" }, { rot: "Conferente", campo: "conferente_entrada", tipo: "ilike" }],
      edicao: { tabela: "volumes", chave: "id", nome: "volume", apagar: true, largura: 760,
        aviso: "Cuidado: o mesmo volume não pode entrar duas vezes. Para tirar uma caixa de uma entrada em andamento, prefira o EXCLUIR da tela de Entrada.",
        campos: [{ campo: "codigo", rot: "Código de barras", tipo: "texto", obrig: true, maiusculo: true },
          { campo: "cliente", rot: "Cliente", tipo: "texto", obrig: true, maiusculo: true },
          { campo: "status", rot: "Status", tipo: "lista", opcoes: STATUS_VOL, obrig: true },
          { campo: "conferente_entrada", rot: "Conferente entrada", tipo: "texto", maiusculo: true },
          { campo: "entrada_em", rot: "Data entrada", tipo: "datahora", obrig: true },
          { campo: "saida_em", rot: "Data saída", tipo: "datahora" },
          { campo: "conferente_saida", rot: "Conferente saída", tipo: "texto", maiusculo: true },
          { campo: "registro", rot: "Registro carregamento", tipo: "texto", maiusculo: true },
          { campo: "id_entrada", rot: "ID entrada", tipo: "texto" }, { campo: "id_saida", rot: "ID saída", tipo: "texto" },
          { campo: "cte", rot: "NR_CTRC", tipo: "texto" }, { campo: "plano", rot: "Plano de carga", tipo: "texto" },
          { campo: "placa_entrada", rot: "Placa entrada", tipo: "texto", maiusculo: true }, { campo: "placa_saida", rot: "Placa saída", tipo: "texto", maiusculo: true },
          { campo: "obs", rot: "Obs carregamento", tipo: "textarea" }, { campo: "justificativa", rot: "Justificativa contingência", tipo: "textarea" }] } },

    { id: "saidas", rotulo: "Carregamentos (saídas)", tabela: "saidas", ordem: "id", desc: true,
      dica: "Cada carregamento da tela de Saída. ABERTA = em andamento (pode ser recuperado); SALVA = deu baixa; ENCERRADA = apagado pelo botão ENCERRAR.",
      colunas: [tx("id", "Nº"), dh("criada_em", "Início"), tx("cliente", "Cliente"), tx("conferente", "Conferente"), tx("registro", "Registro"), tx("placa", "Placa"),
        tx("fase", "Fase"), st("status", "Status"), tx("id_carregamento", "ID carregamento"), dh("fechada_em", "Fechada em"), tx("usuario", "Usuário")],
      filtros: [{ tipo: "data", campo: "criada_em" }, { rot: "Registro", campo: "registro", tipo: "equp" }, { rot: "ID carregamento", campo: "id_carregamento", tipo: "equp" },
        { rot: "Status", campo: "status", tipo: "lista", opcoes: ["ABERTA", "SALVA", "ENCERRADA"] }] },

    { id: "edi", rotulo: "EDI (GM)", tabela: "edi_volume", ordem: "volume_norm",
      dica: "EDI da GM em uso (1 linha por volume). É trocado inteiro a cada importação.",
      colunas: [tx("volume", "CD_VOLUME"), tx("cte", "NR_CTRC"), tx("plano", "NR_PLANO_CARGA")],
      filtros: [{ rot: "Volume", campo: "volume_norm", tipo: "eqnorm" }, { rot: "CT-e", campo: "cte_norm", tipo: "eqnorm" }, { rot: "Plano", campo: "plano", tipo: "equp" }] },

    { id: "edi_nf", rotulo: "EDI por NF (HPE)", tabela: "edi_nf", ordem: "nf_norm",
      dica: "EDI dos clientes por NF (antigas abas EDI_<cliente>). Filha = NF sem volume próprio. QTD_VOL já vem corrigida pelo HPE novo.",
      colunas: [tx("cliente", "Cliente"), tx("nf", "NR_NF"), tx("cte", "NR_CTRC"), tx("serie", "Série"), nm("qtd_vol", "QTD_VOL"), tx("qtd_vol_edi", "QTD_VOL no arquivo"),
        tx("plano", "NR_PLANO_CARGA"), sn("filha", "Filha")],
      filtros: [{ rot: "NF", campo: "nf_norm", tipo: "eqnorm" }, { rot: "CT-e", campo: "cte_norm", tipo: "eqnorm" }, { rot: "Cliente", campo: "cliente", tipo: "equp" }] },

    { id: "sorocaba", rotulo: "Sorocaba", tabela: "sorocaba", ordem: "data_saida", desc: true,
      dica: "Volumes que saíram de Sorocaba (ondas AZUL/VERMELHA). Origem GM = lido do App GM novo (últimos 45 dias); PLANILHA = carga inicial da aba CARREGAMENTOS_SOROCABA.",
      colunas: [dh("data_saida", "Data saída"), tx("placa", "Placa"), tx("ids", "IDs"), tx("motorista", "Motorista"), tx("transportadora", "Transportadora"),
        tx("conferente", "Conferente"), tx("volume", "Volume"), tx("mapa", "Mapa"), tx("origem", "Origem")],
      filtros: [{ tipo: "data", campo: "data_saida" }, { rot: "Placa", campo: "placa", tipo: "equp" }, { rot: "Volume", campo: "volume_norm", tipo: "eqnorm" },
        { rot: "Origem", campo: "origem", tipo: "lista", opcoes: ["GM", "PLANILHA"] }] },

    { id: "clientes", rotulo: "Clientes (cadastro)", tabela: "clientes", ordem: "ordem", soLider: true,
      dica: "Modelo VOLUME = bipa o código do volume (GM). NF = bipa a etiqueta TNT de 32 caracteres (HPE). Texto do remetente: parte do NOME_REMET do EDI TNT que identifica o cliente. Fonte filhas HPE: NF filha e total de volumes vêm do HPE novo.",
      colunas: [tx("nome", "Cliente"), tx("modelo", "Modelo"), tx("texto_remetente", "Texto do remetente (EDI)"), tx("fonte_filhas", "Fonte filhas"), nm("ordem", "Ordem")],
      edicao: { tabela: "clientes", chave: "nome", nome: "cliente", apagar: true, incluir: true,
        campos: [{ campo: "nome", rot: "Cliente", tipo: "texto", obrig: true, maiusculo: true }, { campo: "modelo", rot: "Modelo", tipo: "lista", opcoes: ["VOLUME", "NF"], obrig: true },
          { campo: "texto_remetente", rot: "Texto do remetente (EDI)", tipo: "texto" }, { campo: "fonte_filhas", rot: "Fonte filhas", tipo: "lista", opcoes: ["HPE"] },
          { campo: "ordem", rot: "Ordem", tipo: "numero" }] } },

    { id: "importacoes", rotulo: "Importações", tabela: "importacoes", ordem: "id", desc: true, soLider: true,
      colunas: [dh("feito_em", "Data/hora"), tx("tipo", "Tipo"), tx("arquivo", "Arquivo"), nm("linhas", "Linhas"), tx("obs", "Detalhes"), tx("usuario", "Feita por")] },
    { id: "sincronizacoes", rotulo: "Leituras do GM", tabela: "sincronizacoes", ordem: "nome", soLider: true,
      dica: "Última leitura do App GM novo para o painel Sorocaba.",
      colunas: [tx("nome", "Ligação"), dh("feito_em", "Última leitura"), nm("linhas", "Linhas"), { titulo: "OK", texto: (l) => (l.ok ? "SIM" : "NÃO") }, tx("obs", "Erro")] },
    { id: "auditoria", rotulo: "Auditoria (alterações)", tabela: "auditoria", ordem: "id", desc: true, soLider: true,
      dica: "Toda alteração ou exclusão feita pelo Banco de Dados (e exclusão de caixa na Entrada) fica registrada aqui, com o antes e o depois.",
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
    const estimar = false;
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
