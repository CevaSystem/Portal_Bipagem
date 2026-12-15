// =====================================================================
// DASHBOARD – volumes por período, por dia, hora, onda, galpão, operador
// =====================================================================
PAGINAS.dashboard = (() => {
  let graficos = [];
  let periodo = { ini: hojeISO(), fim: hojeISO(), ficha: "hoje" };
  let pedido = 0;   // ignora respostas antigas se o usuário trocar o período rápido

  const FICHAS = [
    ["hoje", "Hoje", () => [hojeISO(), hojeISO()]],
    ["ontem", "Ontem", () => [hojeISO(-1), hojeISO(-1)]],
    ["7d", "7 dias", () => [hojeISO(-6), hojeISO()]],
    ["30d", "30 dias", () => [hojeISO(-29), hojeISO()]],
    ["mes", "Mês atual", () => [hojeISO().slice(0, 8) + "01", hojeISO()]]
  ];

  function abrir(el) {
    el.innerHTML = `
      <div class="topo">
        <div><h1>Dashboard</h1><p id="dashSub">Volumes bipados no período</p></div>
        <div class="fichas" id="dashFichas">
          ${FICHAS.map(([id, rot]) => `<button class="ficha" data-ficha="${id}">${rot}</button>`).join("")}
          <input type="date" class="entrada" id="dashIni"> <span>até</span> <input type="date" class="entrada" id="dashFim">
        </div>
      </div>
      <div class="grade g-4">
        <div class="cartao kpi"><div class="rot">Volumes</div><div class="val num" id="kVol">—</div><div class="sub" id="kVolSub"></div></div>
        <div class="cartao kpi"><div class="rot">Mapas</div><div class="val num" id="kMap">—</div><div class="sub" id="kMapSub"></div></div>
        <div class="cartao kpi"><div class="rot">Cargas</div><div class="val num" id="kCar">—</div><div class="sub" id="kCarSub"></div></div>
        <div class="cartao kpi"><div class="rot">Operadores</div><div class="val num" id="kOpe">—</div><div class="sub">bipando no período</div></div>
      </div>
      <div class="espaco"></div>
      <div class="grade g-3-1">
        <div class="cartao"><h2 id="tituloSerie">Volumes por dia</h2><div class="grafico alto"><canvas id="gDia"></canvas></div></div>
        <div class="cartao"><h2>Por onda</h2><div class="grafico alto"><canvas id="gOnda"></canvas></div></div>
      </div>
      <div class="espaco"></div>
      <div class="grade g-2">
        <div class="cartao"><h2>Top 10 operadores</h2><div class="grafico alto"><canvas id="gOpe"></canvas></div></div>
        <div class="cartao"><h2>Cargas em andamento <small id="qtdAndamento"></small></h2><div id="listaAndamento" class="tabela-caixa" style="max-height:320px"></div></div>
      </div>
      <div class="espaco"></div>
      <div class="aviso info" id="dashRodape">Carregando...</div>`;

    el.querySelectorAll("[data-ficha]").forEach((b) => b.addEventListener("click", () => {
      const [ini, fim] = FICHAS.find((f) => f[0] === b.dataset.ficha)[2]();
      periodo = { ini, fim, ficha: b.dataset.ficha };
      carregar();
    }));
    const mudouData = () => {
      const ini = $("dashIni").value, fim = $("dashFim").value;
      if (!ini || !fim) return;
      periodo = ini <= fim ? { ini, fim, ficha: null } : { ini: fim, fim: ini, ficha: null };
      carregar();
    };
    $("dashIni").addEventListener("change", mudouData);
    $("dashFim").addEventListener("change", mudouData);
    carregar();
  }

  async function carregar() {
    const meu = ++pedido;
    document.querySelectorAll("[data-ficha]").forEach((b) => b.classList.toggle("ativa", b.dataset.ficha === periodo.ficha));
    $("dashIni").value = periodo.ini; $("dashFim").value = periodo.fim;
    $("dashSub").textContent = periodo.ini === periodo.fim ? `Volumes bipados em ${fmtData(periodo.ini)}` : `De ${fmtData(periodo.ini)} a ${fmtData(periodo.fim)}`;
    ["kVol", "kMap", "kCar", "kOpe"].forEach((id) => ($(id).textContent = "…"));
    let r;
    try {
      r = await rpc("resumo_periodo", { p_inicio: periodo.ini, p_fim: periodo.fim });
    } catch (e) { if (meu === pedido) toast(mensagemErro(e), true); return; }
    if (meu !== pedido || paginaAtual !== "dashboard") return;
    mostrar(r);
  }

  function mostrar(r) {
    const dias = r.por_dia.length || 1;
    $("kVol").textContent = fmtNum(r.volumes);
    $("kVolSub").textContent = r.por_dia.length > 1 ? `média ${fmtNum(Math.round(r.volumes / dias))} por dia bipado` : "";
    $("kMap").textContent = fmtNum(r.mapas);
    $("kMapSub").textContent = r.mapas ? `~${(r.volumes / r.mapas).toFixed(1).replace(".", ",")} volumes por mapa` : "";
    $("kCar").textContent = fmtNum(r.cargas);
    $("kCarSub").textContent = r.cargas ? `~${fmtNum(Math.round(r.volumes / r.cargas))} volumes por carga` : "";
    $("kOpe").textContent = fmtNum(r.operadores);

    // Lista de cargas em andamento
    $("qtdAndamento").textContent = `(${r.em_andamento.length})`;
    $("listaAndamento").innerHTML = `<table class="tabela"><thead><tr><th>Carga</th><th>Tipo</th><th>Aberta em</th><th>Mapas</th></tr></thead><tbody>${
      r.em_andamento.length ? r.em_andamento.map((c) => `<tr>
        <td><a href="#/rastreio?c=${encodeURIComponent(c.codigo)}"><b>${esc(c.codigo)}</b></a></td>
        <td>${esc(c.tipo.replace("_", " "))}</td><td>${fmtDataHora(c.criada_em)}</td><td class="num">${fmtNum(c.mapas)}</td></tr>`).join("")
      : `<tr><td colspan="4" class="vazio">Nenhuma carga em andamento</td></tr>`}</tbody></table>`;

    $("dashRodape").textContent = `Histórico completo no banco: ${fmtNum(r.total_historico)} volumes desde ${fmtData(r.primeiro_bipe)}.`;
    desenharGraficos(r);
  }

  async function desenharGraficos(r) {
    await esperarChart();
    if (paginaAtual !== "dashboard") return;
    sair();
    const AZUL = "#0a3d7a";
    const eixo = { grid: { color: "#eef1f6" }, border: { display: false }, ticks: { color: "#5b6576", font: { size: 11 } } };
    const semGrade = { grid: { display: false }, border: { display: false }, ticks: { color: "#1b2433", font: { size: 12 } } };
    const base = {
      maintainAspectRatio: false, animation: { duration: 250 },
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${fmtNum(c.parsed[c.chart.options.indexAxis === "y" ? "x" : "y"])} volumes` } } }
    };

    // Um dia só: mostra por hora. Vários dias: mostra por dia.
    const umDia = periodo.ini === periodo.fim;
    $("tituloSerie").textContent = umDia ? "Volumes por hora" : "Volumes por dia";
    const serie = umDia
      ? { rot: r.por_hora.map((h) => String(h.hora).padStart(2, "0") + "h"), val: r.por_hora.map((h) => h.volumes) }
      : { rot: r.por_dia.map((d) => fmtData(d.dia).slice(0, 5)), val: r.por_dia.map((d) => d.volumes) };
    graficos.push(new Chart($("gDia"), {
      type: "bar",
      data: { labels: serie.rot, datasets: [{ data: serie.val, backgroundColor: AZUL, hoverBackgroundColor: "#f39c12", borderRadius: 4, maxBarThickness: 28 }] },
      options: { ...base, scales: { x: semGrade, y: { ...eixo, beginAtZero: true, ticks: { ...eixo.ticks, callback: (v) => fmtNum(v) } } } }
    }));

    // Ondas: cada barra com a cor da própria onda (o nome fica no eixo)
    graficos.push(new Chart($("gOnda"), {
      type: "bar",
      data: { labels: r.por_onda.map((o) => o.onda), datasets: [{ data: r.por_onda.map((o) => o.volumes),
        backgroundColor: r.por_onda.map((o) => o.cor), borderColor: "#ffffff", borderWidth: 1, borderRadius: 4, maxBarThickness: 22 }] },
      options: { ...base, indexAxis: "y", scales: { y: semGrade, x: { ...eixo, beginAtZero: true, ticks: { ...eixo.ticks, callback: (v) => fmtNum(v) } } } }
    }));

    graficos.push(new Chart($("gOpe"), {
      type: "bar",
      data: { labels: r.top_operadores.map((o) => o.operador), datasets: [{ data: r.top_operadores.map((o) => o.volumes),
        backgroundColor: AZUL, hoverBackgroundColor: "#f39c12", borderRadius: 4, maxBarThickness: 22 }] },
      options: { ...base, indexAxis: "y", scales: { y: semGrade, x: { ...eixo, beginAtZero: true, ticks: { ...eixo.ticks, callback: (v) => fmtNum(v) } } } }
    }));
  }

  function sair() { graficos.forEach((g) => g.destroy()); graficos = []; }

  return { abrir, sair };
})();
