// =====================================================================
// ATUALIZAR BASES
//  - Base BI: arquivo TXT da extração de XML (separado por "|", ISO-8859-1, 1ª linha = cabeçalho).
//    MELHORIA COMBINADA: atualiza NF por NF (a NF que não veio no arquivo continua no banco).
//  - Base HPE: Excel do Protocolo do cliente (1ª aba, 1ª linha = cabeçalho). Atualiza por ID Batch.
// As regras de leitura das colunas ficam no banco (importar_bi / importar_protocolo).
// =====================================================================
PAGINAS.bases = (() => {
  const PARTE_BI = 1000;   // linhas por envio (arquivo grande vai em partes)

  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Atualizar bases</h1><p>Escolha qual base atualizar e selecione o arquivo no computador.</p></div></div>
      <div class="grade g-2">
        <div class="cartao hpe-base">
          <h2>📤 Atualizar Base BI</h2>
          <p class="ajuda">Arquivo <b>TXT</b> da extração de XML. Cada NF do arquivo é atualizada; as NFs que não vierem continuam no banco.</p>
          <button class="botao largo" id="basBI" type="button" style="height:52px">Selecionar TXT da BI</button>
          <input type="file" id="arqBI" accept=".txt" class="oculto">
          <div id="resBI"></div>
        </div>
        <div class="cartao hpe-base">
          <h2>📤 Atualizar Base HPE</h2>
          <p class="ajuda">Excel do <b>Protocolo</b> do cliente. Os batches do arquivo são substituídos; os outros continuam.</p>
          <button class="botao verde largo" id="basHPE" type="button" style="height:52px">Selecionar Excel do Protocolo</button>
          <input type="file" id="arqHPE" accept=".xlsx,.xls" class="oculto">
          <div id="resHPE"></div>
        </div>
      </div>
      <div class="espaco"></div>
      <div class="cartao"><h2>Situação das bases</h2><div id="basSituacao"><div class="carregando">Carregando...</div></div></div>`;
    $("basBI").addEventListener("click", () => $("arqBI").click());
    $("basHPE").addEventListener("click", () => $("arqHPE").click());
    $("arqBI").addEventListener("change", (ev) => processarTxt(ev.target));
    $("arqHPE").addEventListener("change", (ev) => processarProtocolo(ev.target));
    carregarSituacao();
  }

  async function carregarSituacao() {
    const contar = (t) => sb.from(t).select("*", { count: "exact", head: true });
    const ultima = (t) => sb.from(t).select("atualizado_em").order("atualizado_em", { ascending: false }).limit(1).maybeSingle();
    try {
      const [cBI, cHPE, uBI, uHPE] = await Promise.all([contar("base_bi"), contar("base_hpe"), ultima("base_bi"), ultima("base_hpe")]);
      if (paginaAtual !== "bases") return;
      $("basSituacao").innerHTML = `<div class="dados">
        <div><span>Base BI (NFs)</span><b class="num">${fmtNum(cBI.count)}</b></div>
        <div><span>Última atualização da BI</span><b>${uBI.data ? fmtDataHoraCurta(uBI.data.atualizado_em) : "—"}</b></div>
        <div><span>Base HPE (batches)</span><b class="num">${fmtNum(cHPE.count)}</b></div>
        <div><span>Última atualização da HPE</span><b>${uHPE.data ? fmtDataHoraCurta(uHPE.data.atualizado_em) : "—"}</b></div></div>`;
    } catch (e) { $("basSituacao").innerHTML = `<div class="aviso">${esc(mensagemErro(e))}</div>`; }
  }

  const lerArquivo = (arq, comoTexto) => new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = (e) => ok(e.target.result);
    r.onerror = () => falha(new Error("Não foi possível ler o arquivo."));
    if (comoTexto) r.readAsText(arq, "ISO-8859-1"); else r.readAsArrayBuffer(arq);
  });

  // ---------- Base BI (TXT) ----------
  async function processarTxt(input) {
    const arq = input.files[0]; if (!arq) return;
    input.value = "";
    mostrarProgresso("Lendo arquivo TXT...", 20);
    try {
      const texto = await lerArquivo(arq, true);
      const matriz = texto.split(/\r?\n/).filter((l) => l.trim() !== "").map((l) => l.split("|"));
      if (matriz.length < 2) throw new Error("Arquivo vazio.");
      const cab = matriz[0].map((x) => String(x).trim());
      // Coluna da NF (mesmos nomes do app atual; senão a 5ª coluna). NF repetida no arquivo: vale a 1ª.
      const h = cab.map((x) => x.toUpperCase());
      let iNF = ["NR_NF", "NF", "NOTA_FISCAL"].map((n) => h.indexOf(n)).find((i) => i > -1);
      if (iNF === undefined) iNF = 4;
      const vistas = new Set(); const linhas = [];
      for (const l of matriz.slice(1)) {
        const nf = limparNF(l[iNF]);
        if (!nf || vistas.has(nf)) continue;
        vistas.add(nf); linhas.push(l);
      }
      if (!linhas.length) throw new Error("Nenhuma linha com NF no arquivo.");
      for (let i = 0; i < linhas.length; i += PARTE_BI) {
        mostrarProgresso(`Enviando para a Base BI... ${fmtNum(Math.min(i + PARTE_BI, linhas.length))} de ${fmtNum(linhas.length)} NFs`, 30 + Math.round((60 * i) / linhas.length));
        await rpc("importar_bi", { p_cab: cab, p_linhas: linhas.slice(i, i + PARTE_BI), p_arquivo: arq.name,
                                   p_total: linhas.length, p_ultimo: i + PARTE_BI >= linhas.length });
      }
      esconderProgresso();
      const msg = `✅ TXT Processado! Base BI atualizada com ${fmtNum(linhas.length)} NFs (${fmtNum(matriz.length - 1)} linhas no arquivo).`;
      $("resBI").innerHTML = `<div class="aviso info" style="margin-top:12px">${esc(msg)}</div>`;
      alert(msg);
      carregarSituacao();
    } catch (e) { esconderProgresso(); alert("❌ ERRO AO SALVAR TXT:\n" + mensagemErro(e)); }
  }

  // ---------- Base HPE (Protocolo Excel) ----------
  async function processarProtocolo(input) {
    const arq = input.files[0]; if (!arq) return;
    input.value = "";
    mostrarProgresso("Lendo protocolo " + arq.name + "...", 30);
    try {
      await carregarXLSX();
      const buf = await lerArquivo(arq, false);
      const wb = XLSX.read(new Uint8Array(buf), { type: "array", cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      let linhas = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: "" }).filter((l) => l.some((c) => String(c).trim() !== ""));
      if (linhas.length < 2) { esconderProgresso(); alert("⚠️ O arquivo não tem linhas de dados."); return; }

      // Coluna "Criação" pode vir como data ou como número de série do Excel (ex.: 46307) – igual ao app atual
      const iCriacao = linhas[0].findIndex((h) => String(h).trim().toUpperCase().startsWith("CRIA"));
      const dois = (n) => String(n).padStart(2, "0");
      const dataBR = (d) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()}`;
      linhas = linhas.map((l, i) => l.map((c, j) => {
        if (c instanceof Date) return dataBR(c);
        if (i > 0 && j === iCriacao && typeof c === "number" && c > 30000 && c < 80000) {
          const d = new Date(Date.UTC(1899, 11, 30) + c * 86400000);
          return `${dois(d.getUTCDate())}/${dois(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
        }
        return typeof c === "number" ? c : String(c).trim();
      }));

      mostrarProgresso("Enviando " + fmtNum(linhas.length - 1) + " linhas para a Base HPE...", 70);
      const msg = await rpc("importar_protocolo", { p_cab: linhas[0].map((x) => String(x).trim()), p_linhas: linhas.slice(1), p_arquivo: arq.name });
      esconderProgresso();
      $("resHPE").innerHTML = `<div class="aviso info" style="margin-top:12px;white-space:pre-line">${esc(msg)}</div>`;
      alert(msg);
      carregarSituacao();
    } catch (e) { esconderProgresso(); alert("❌ ERRO AO ATUALIZAR BASE HPE:\n" + mensagemErro(e)); }
  }

  return { abrir };
})();
