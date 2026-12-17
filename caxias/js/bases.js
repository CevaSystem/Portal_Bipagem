// =====================================================================
// ATUALIZAR BASES
//  - Base de Rotas: TXT da extração de XML (separado por "|", ISO-8859-1, 1ª linha = cabeçalho).
//    Substitui a base inteira, como hoje (salvarBaseRotasTxt). ROBUSTO: vai em partes e a base
//    só é trocada quando o arquivo inteiro chegou (se a internet cair no meio, a base antiga fica).
//  - Numero_Rotas: Excel com o mesmo cabeçalho da aba (CNPJ → COD_ROTA / AGENDAMENTO). Só líder.
// =====================================================================
PAGINAS.bases = (() => {
  const PARTE = 2000;   // linhas por envio

  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Atualizar bases</h1><p>Escolha qual base atualizar e selecione o arquivo no computador.</p></div></div>
      <div class="grade g-2">
        <div class="cartao hpe-base">
          <h2>📤 Atualizar Base XML (Base de Rotas)</h2>
          <p class="ajuda">Arquivo <b>TXT</b> da extração de XML. A Base de Rotas é <b>substituída inteira</b> pelo arquivo, e o código de rota e o agendamento vêm da Numero_Rotas.</p>
          <button class="botao verde largo" id="basTxt" type="button" style="height:52px">Selecionar TXT</button>
          <input type="file" id="arqTxt" accept=".txt" class="oculto">
          <div id="resTxt"></div>
        </div>
        <div class="cartao hpe-base ${ehLider() ? "" : "oculto"}">
          <h2>📤 Atualizar Numero_Rotas (líder)</h2>
          <p class="ajuda">Excel com as colunas da aba Numero_Rotas (CNPJ, …, COD_ROTA, AGENDAMENTO). Substitui a lista inteira.
            As rotas novas valem a partir do próximo upload do TXT.</p>
          <button class="botao largo" id="basNr" type="button" style="height:52px">Selecionar Excel da Numero_Rotas</button>
          <input type="file" id="arqNr" accept=".xlsx,.xls" class="oculto">
          <div id="resNr"></div>
        </div>
      </div>
      <div class="espaco"></div>
      <div class="cartao"><h2>Situação das bases</h2><div id="basSituacao"><div class="carregando">Carregando...</div></div></div>`;
    $("basTxt").addEventListener("click", () => $("arqTxt").click());
    $("arqTxt").addEventListener("change", (ev) => processarTxt(ev.target));
    $("basNr").addEventListener("click", () => $("arqNr").click());
    $("arqNr").addEventListener("change", (ev) => processarNumeroRotas(ev.target));
    carregarSituacao();
  }

  async function carregarSituacao() {
    const contar = (t, f) => { let q = sb.from(t).select("*", { count: "exact", head: true }); if (f) q = f(q); return q; };
    const ultima = (t) => sb.from(t).select("atualizado_em").order("atualizado_em", { ascending: false }).limit(1).maybeSingle();
    try {
      const [cR, cRota, cN, cRet, uR, uN] = await Promise.all([contar("base_rotas"), contar("base_rotas", (q) => q.neq("rota", "---")),
        contar("numero_rotas"), contar("cliente_retira"), ultima("base_rotas"), ultima("numero_rotas")]);
      if (paginaAtual !== "bases") return;
      $("basSituacao").innerHTML = `<div class="dados">
        <div><span>Base de Rotas (NFs)</span><b class="num">${fmtNum(cR.count)}</b></div>
        <div><span>NFs com código de rota</span><b class="num">${fmtNum(cRota.count)}</b></div>
        <div><span>Última atualização do TXT</span><b>${uR.data ? fmtDataHora(uR.data.atualizado_em) : "—"}</b></div>
        <div><span>Numero_Rotas (CNPJs)</span><b class="num">${fmtNum(cN.count)}</b></div>
        <div><span>Última atualização da Numero_Rotas</span><b>${uN.data ? fmtDataHora(uN.data.atualizado_em) : "—"}</b></div>
        <div><span>Cliente Retira (CNPJs)</span><b class="num">${fmtNum(cRet.count)}</b></div></div>
        <p class="ajuda" style="margin:12px 0 0">Cliente Retira e Numero_Rotas também podem ser editados um a um em Banco de Dados (ADMIN).</p>`;
    } catch (e) { $("basSituacao").innerHTML = `<div class="aviso">${esc(mensagemErro(e))}</div>`; }
  }

  const lerArquivo = (arq, comoTexto) => new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = (e) => ok(e.target.result);
    r.onerror = () => falha(new Error("Não foi possível ler o arquivo."));
    if (comoTexto) r.readAsText(arq, "ISO-8859-1"); else r.readAsArrayBuffer(arq);
  });

  // ---------- Base de Rotas (TXT) ----------
  async function processarTxt(input) {
    const arq = input.files[0]; if (!arq) return;
    input.value = "";
    mostrarProgresso("Lendo arquivo TXT...", 30);
    try {
      const texto = await lerArquivo(arq, true);
      const matriz = texto.split(/\r?\n/).filter((l) => l.trim() !== "").map((l) => l.split("|"));
      if (matriz.length < 2) throw new Error("Arquivo vazio.");
      const cab = matriz[0].map((x) => String(x).trim());
      const linhas = matriz.slice(1);
      const imp = crypto.randomUUID();
      for (let i = 0; i < linhas.length; i += PARTE) {
        mostrarProgresso(`Enviando ${fmtNum(linhas.length)} linhas para o banco... ${fmtNum(Math.min(i + PARTE, linhas.length))}`, 40 + Math.round((45 * i) / linhas.length));
        await rpc("rotas_receber", { p_import: imp, p_inicio: i, p_linhas: linhas.slice(i, i + PARTE) });
      }
      mostrarProgresso("Montando a Base de Rotas...", 90);
      const msg = await rpc("rotas_concluir", { p_import: imp, p_cab: cab, p_arquivo: arq.name, p_total: linhas.length });
      esconderProgresso();
      $("resTxt").innerHTML = `<div class="aviso info" style="margin-top:12px">${esc(msg)}</div>`;
      alert(msg);
      carregarSituacao();
    } catch (e) { esconderProgresso(); alert("❌ ERRO AO SALVAR TXT:\n" + mensagemErro(e)); }
  }

  // ---------- Numero_Rotas (Excel) ----------
  async function processarNumeroRotas(input) {
    const arq = input.files[0]; if (!arq) return;
    input.value = "";
    if (!confirm(`Substituir TODA a Numero_Rotas pelo arquivo ${arq.name}?`)) return;
    mostrarProgresso("Lendo " + arq.name + "...", 30);
    try {
      await carregarXLSX();
      const buf = await lerArquivo(arq, false);
      const wb = XLSX.read(new Uint8Array(buf), { type: "array" });
      const ws = wb.Sheets[wb.SheetNames.find((n) => /numero.?rotas/i.test(n)) || wb.SheetNames[0]];
      const linhas = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" }).filter((l) => l.some((c) => String(c).trim() !== ""));
      if (linhas.length < 2) { esconderProgresso(); alert("⚠️ O arquivo não tem linhas de dados."); return; }
      mostrarProgresso("Enviando " + fmtNum(linhas.length - 1) + " CNPJs...", 70);
      const msg = await rpc("importar_numero_rotas", { p_cab: linhas[0].map((x) => String(x).trim()), p_linhas: linhas.slice(1), p_arquivo: arq.name });
      esconderProgresso();
      $("resNr").innerHTML = `<div class="aviso info" style="margin-top:12px;white-space:pre-line">${esc(msg)}</div>`;
      alert(msg);
      carregarSituacao();
    } catch (e) { esconderProgresso(); alert("❌ ERRO AO ATUALIZAR NUMERO_ROTAS:\n" + mensagemErro(e)); }
  }

  return { abrir };
})();
