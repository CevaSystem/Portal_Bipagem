// =====================================================================
// IMPORTAR EDI (.txt separado por "^") – mesma detecção do app atual:
//  - CD_VOLUME preenchido (nas 30 primeiras linhas) -> EDI da GM (volume a volume)
//  - senão, cabeçalho com CD_CLIENTE_TNT + NR_NF  -> EDI "TNT" por NF (HPE...)
//  - senão -> GM
// O EDI do cliente é SOBRESCRITO. O arquivo sobe em pedaços e só troca no fim.
// =====================================================================
const LOTE_EDI = 5000;

function montarFormEDI(el, aoConcluir) {
  el.innerHTML = `
    <p style="font-size:13px;color:var(--texto-2);margin:0 0 12px">Selecione o arquivo <b>.txt</b> (GM, separado por "^", ou TNT/HPE).
      <b>O EDI atual será SOBRESCRITO</b> pelo conteúdo do arquivo. O CT-e/plano é preenchido nas caixas já bipadas.</p>
    <input type="file" id="ediArquivo" accept=".txt,text/plain" class="entrada" style="width:100%;padding:10px;height:auto;border:2px dashed #16a085">
    <div id="ediStatus" style="font-size:13px;color:var(--texto-2);margin:12px 0;min-height:18px"></div>
    <button class="botao teal largo" id="botaoEdiImportar" type="button">IMPORTAR</button>`;
  $("botaoEdiImportar").addEventListener("click", () => importarEDI(aoConcluir));
}

function abrirModalEDI(aoConcluir) {
  const modal = abrirModal("⬆ Importar EDI (.txt)", `<div id="formEdi"></div>`, 520);
  montarFormEDI(modal.querySelector("#formEdi"), (res) => { fecharModal(); if (aoConcluir) aoConcluir(res); });
}

PAGINAS.edi = {
  abrir(el) {
    el.innerHTML = `<div class="topo"><div><h1>⬆ Importar EDI</h1><p>Arquivo .txt da GM ou da TNT (HPE e outros clientes por NF).</p></div></div>
      <div class="cartao" style="max-width:620px" id="formEdi"></div>`;
    montarFormEDI($("formEdi"), () => { if ($("ediArquivo")) $("ediArquivo").value = ""; });
  }
};

function lerArquivoTexto(f) {
  return new Promise((ok, falha) => {
    const r = new FileReader();
    r.onload = (ev) => ok(ev.target.result);
    r.onerror = () => falha(new Error("Não foi possível ler o arquivo."));
    r.readAsText(f);
  });
}

async function importarEDI(aoConcluir) {
  const inp = $("ediArquivo");
  if (!inp.files || !inp.files[0]) { alert("Selecione um arquivo .txt primeiro."); return; }
  const f = inp.files[0];
  const btn = $("botaoEdiImportar"), st = $("ediStatus");
  btn.disabled = true; st.textContent = "Lendo arquivo...";
  try {
    const texto = await lerArquivoTexto(f);
    const linhas = texto.split(/\r?\n/);
    const hdr = (linhas[0] || "").split("^").map((h) => h.trim());
    // GM e HPE usam o MESMO cabeçalho: decide pelo CONTEÚDO de CD_VOLUME (igual ao app atual)
    const iCdVolume = hdr.indexOf("CD_VOLUME");
    let temVolumeReal = false;
    if (iCdVolume !== -1) {
      for (let i = 1; i < linhas.length && i <= 30; i++) {
        if (!linhas[i]) continue;
        const v = linhas[i].split("^")[iCdVolume];
        if (v && v.trim() !== "") { temVolumeReal = true; break; }
      }
    }
    let res;
    if (!temVolumeReal && hdr.includes("CD_CLIENTE_TNT") && hdr.includes("NR_NF")) res = await importarTnt(linhas, hdr, f.name, st);
    else res = await importarGM(linhas, hdr, f.name, st);
    if (!res) return;
    if (!res.sucesso) { alert(res.msg || "Falha na importação."); return; }
    st.textContent = "";
    if (res.cliente) {
      alert(`✅ EDI do cliente ${res.cliente} importado! (EDI do cliente SOBRESCRITO)\n` +
        `${fmtNum(res.novos)} NF carregada(s)${res.filhas ? " (" + fmtNum(res.filhas) + " filha(s))" : ""}.\n` +
        (res.corrigidas ? `${fmtNum(res.corrigidas)} NF tiveram a quantidade de volumes corrigida com a base externa (EDI trazia o total consolidado do CT-e).\n` : "") +
        `${fmtNum(res.atualizados)} caixa(s) da base preenchida(s) com CT-e/plano.` +
        (res.aviso ? `\n\n⚠ ${res.aviso}` : ""));
    } else {
      alert(`✅ EDI importado! (o EDI anterior foi SOBRESCRITO)\n${fmtNum(res.totalEdi)} volume(s) carregado(s).\n${fmtNum(res.atualizados)} caixa(s) da base preenchida(s) com CT-e/plano.`);
    }
    if (aoConcluir) aoConcluir(res);
  } catch (e) {
    esconderProgresso();
    alert("Erro ao importar: " + mensagemErro(e));
  } finally {
    const b = $("botaoEdiImportar"); if (b) b.disabled = false;
    const s = $("ediStatus"); if (s && s.textContent.startsWith("Enviando")) s.textContent = "";
  }
}

// Envia as linhas em pedaços (edi_receber) e devolve o id da importação
async function enviarPedacosEDI(dados, st) {
  const id = novoId();
  for (let i = 0; i < dados.length; i += LOTE_EDI) {
    const pct = Math.round((i / dados.length) * 85);
    st.textContent = `Enviando ${fmtNum(dados.length)} linha(s)... ${pct}%`;
    mostrarProgresso(`Enviando EDI... ${fmtNum(Math.min(i + LOTE_EDI, dados.length))} de ${fmtNum(dados.length)}`, pct);
    await rpc("edi_receber", { p_import: id, p_linhas: dados.slice(i, i + LOTE_EDI) });
  }
  mostrarProgresso("Gravando o EDI novo...", 92);
  return id;
}

// GM: colunas pelo NOME (NR_CTRC / CD_VOLUME / NR_PLANO_CARGA), sem repetir volume
async function importarGM(linhas, hdr, arquivo, st) {
  const iC = hdr.indexOf("NR_CTRC"), iV = hdr.indexOf("CD_VOLUME"), iP = hdr.indexOf("NR_PLANO_CARGA");
  if (iC < 0 || iV < 0 || iP < 0) { alert("Cabeçalho não tem NR_CTRC / CD_VOLUME / NR_PLANO_CARGA. Confira se é o arquivo certo."); return null; }
  const out = [], vistos = new Set();
  for (let i = 1; i < linhas.length; i++) {
    if (!linhas[i]) continue;
    const p = linhas[i].split("^");
    const vol = (p[iV] || "").trim();
    const chave = vol.replace(/^0+/, "");
    if (!chave || vistos.has(chave)) continue;
    vistos.add(chave);
    out.push([(p[iC] || "").trim(), vol, (p[iP] || "").trim()]);
  }
  if (!out.length) { alert("Nenhum volume válido encontrado no arquivo."); return null; }
  const id = await enviarPedacosEDI(out, st);
  const res = await rpc("edi_concluir_gm", { p_import: id, p_arquivo: arquivo });
  esconderProgresso();
  return res;
}

// TNT (por NF): [NR_CTRC, NR_NF, SERIE_NF, QTD_VOL, NR_PLANO_CARGA] + NOME_REMET (descobre o cliente)
async function importarTnt(linhas, hdr, arquivo, st) {
  const ix = {};
  ["NOME_REMET", "NR_CTRC", "NR_NF", "SERIE_NF", "QTD_VOL", "NR_PLANO_CARGA"].forEach((n) => (ix[n] = hdr.indexOf(n)));
  if (ix.NR_CTRC < 0 || ix.NR_NF < 0 || ix.QTD_VOL < 0) { alert("Cabeçalho não tem NR_CTRC / NR_NF / QTD_VOL. Confira se é o arquivo certo."); return null; }
  let remetente = "";
  const out = [];
  const col = (p, n) => (ix[n] >= 0 ? String(p[ix[n]] || "").trim() : "");
  for (let i = 1; i < linhas.length; i++) {
    if (!linhas[i]) continue;
    const p = linhas[i].split("^");
    if (!remetente && col(p, "NOME_REMET")) remetente = col(p, "NOME_REMET");
    if (!col(p, "NR_NF")) continue;
    out.push([col(p, "NR_CTRC"), col(p, "NR_NF"), col(p, "SERIE_NF"), col(p, "QTD_VOL") || "0", col(p, "NR_PLANO_CARGA")]);
  }
  if (!out.length) { alert("Arquivo vazio ou inválido."); return null; }
  const id = await enviarPedacosEDI(out, st);
  const res = await rpc("edi_concluir_tnt", { p_import: id, p_arquivo: arquivo, p_remetente: remetente });
  esconderProgresso();
  return res;
}
