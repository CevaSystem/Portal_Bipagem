// =====================================================================
// ADMINISTRAÇÃO (só líderes) – uso do banco, usuários e cadastros
// =====================================================================
PAGINAS.admin = (() => {
  let usuarios = [];   // lista em memória; os botões passam só o índice

  function abrir(el) {
    el.innerHTML = `
      <div class="topo"><div><h1>Administração</h1><p>Uso do banco de dados, usuários e configurações.</p></div></div>
      <div class="grade g-3-1">
        <div class="cartao" id="cUso"><h2>Uso do banco de dados</h2><div class="carregando">Carregando...</div></div>
        <div class="cartao" id="cPrev"><h2>Previsão</h2><div class="carregando">Calculando...</div></div>
      </div>
      <div class="espaco"></div>
      <div class="cartao">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px">
          <h2 style="margin:0">Usuários</h2>
          <button class="botao dourado pequeno" id="botaoNovoUsuario" type="button">+ Novo usuário</button>
        </div>
        <div id="cUsuarios"><div class="carregando">Carregando...</div></div>
      </div>
      <div class="espaco"></div>
      <div class="cartao"><h2>Espaço por tabela</h2><div id="cTabelas" class="tabela-caixa" style="max-height:420px"></div></div>`;
    $("botaoNovoUsuario").addEventListener("click", formNovoUsuario);
    carregarUso();
    carregarUsuarios();
  }

  // ---------- Criar usuário pelo site ----------
  function formNovoUsuario() {
    const papeis = ehAdmin() ? ["OPERADOR", "LIDER", "ADMIN"] : ["OPERADOR", "LIDER"];
    const modal = abrirModal("Novo usuário", `
      <form id="formNovoUsuario" autocomplete="off"><div class="form-grade">
        <div class="campo"><label for="nuNome">Nome *</label><input class="entrada" id="nuNome" required></div>
        <div class="campo"><label for="nuLogin">Login *</label><input class="entrada" id="nuLogin" required autocapitalize="off" spellcheck="false" placeholder="ex.: joao.silva"></div>
        <div class="campo"><label for="nuSenha">Senha * (mín. 8)</label><input class="entrada" id="nuSenha" type="text" required minlength="8" autocomplete="new-password"></div>
        <div class="campo"><label for="nuPapel">Papel</label><select class="entrada" id="nuPapel">${papeis.map((p) => `<option value="${p}">${NOME_PAPEL[p]}</option>`).join("")}</select></div>
      </div>
      <p class="ajuda" style="margin:0 0 6px">O login aceita letras, números, ponto e traço, sem espaço. A pessoa entra digitando o login e a senha.</p>
      <div class="msg-erro" id="nuErro"></div>
      <div class="modal-botoes"><button class="botao claro" type="button" id="nuCancelar">Cancelar</button>
        <button class="botao dourado" type="submit" id="nuSalvar">Criar usuário</button></div></form>`);
    // sugere o login a partir do nome
    $("nuNome").addEventListener("input", () => {
      if ($("nuLogin").dataset.mexeu) return;
      $("nuLogin").value = $("nuNome").value.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, ".").replace(/[^a-z0-9.-]/g, "");
    });
    $("nuLogin").addEventListener("input", () => ($("nuLogin").dataset.mexeu = "1"));
    modal.querySelector("#nuCancelar").addEventListener("click", fecharModal);
    modal.querySelector("#formNovoUsuario").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      $("nuSalvar").disabled = true; $("nuErro").textContent = "";
      try {
        const r = await rpc("criar_usuario", { p_login: $("nuLogin").value, p_senha: $("nuSenha").value, p_nome: $("nuNome").value, p_papel: $("nuPapel").value });
        fecharModal();
        // O projeto é dividido com outros apps: se o login já existia lá, só ganhou acesso ao HPE (a senha dele continua a mesma)
        toast(r && r.ja_existia ? "Esse login já existia em outro app: ganhou acesso ao HPE com a mesma senha de lá." : "Usuário criado. Já pode entrar no app.");
        carregarUsuarios();
      } catch (e) { $("nuErro").textContent = mensagemErro(e); $("nuSalvar").disabled = false; }
    });
  }

  function formTrocarSenha(u) {
    const modal = abrirModal(`Nova senha – ${u.nome}`, `
      <form id="formSenha" autocomplete="off">
        <div class="campo"><label for="tsSenha">Nova senha (mín. 8)</label><input class="entrada" id="tsSenha" type="text" required minlength="8" autocomplete="new-password"></div>
        <div class="msg-erro" id="tsErro"></div>
        <div class="modal-botoes"><button class="botao claro" type="button" id="tsCancelar">Cancelar</button>
          <button class="botao dourado" type="submit" id="tsSalvar">Trocar senha</button></div></form>`, 420);
    modal.querySelector("#tsCancelar").addEventListener("click", fecharModal);
    modal.querySelector("#formSenha").addEventListener("submit", async (ev) => {
      ev.preventDefault();
      $("tsSalvar").disabled = true; $("tsErro").textContent = "";
      try {
        await rpc("trocar_senha_usuario", { p_user_id: u.user_id, p_senha: $("tsSenha").value });
        fecharModal();
        toast(`Senha de ${u.nome} trocada.`);
      } catch (e) { $("tsErro").textContent = mensagemErro(e); $("tsSalvar").disabled = false; }
    });
  }

  async function carregarUso() {
    let info, mes;
    try {
      const [i, c] = await Promise.all([
        rpc("info_banco"),
        sb.from("volumes").select("*", { count: "exact", head: true }).eq("filha", false).gte("criado_em", inicioDiaISO(hojeISO(-29)))
      ]);
      if (c.error) throw c.error;
      info = i; mes = { volumes: c.count || 0 };
    } catch (e) { $("cUso").innerHTML = `<h2>Uso do banco de dados</h2><div class="aviso">${esc(mensagemErro(e))}</div>`; return; }
    if (paginaAtual !== "admin") return;

    const MB = 1024 * 1024;
    const usado = info.tamanho_banco;
    const limite = CONFIG_APP.LIMITE_BANCO_MB * MB;
    const pct = (usado / limite) * 100;
    const nivel = usado >= CONFIG_APP.AVISO_BANCO_MB * MB ? (pct >= 95 ? "erro" : "alerta") : "";

    $("cUso").innerHTML = `<h2>Uso do banco de dados <small>plano gratuito do Supabase</small></h2>
      <div class="uso-num"><b class="num">${fmtBytes(usado)}</b><span>de ${CONFIG_APP.LIMITE_BANCO_MB} MB · <b>${pct.toFixed(1).replace(".", ",")}%</b></span></div>
      <div class="medidor ${nivel}"><div style="width:${Math.min(100, pct).toFixed(1)}%"></div>
        <span class="marca-400" style="left:${(CONFIG_APP.AVISO_BANCO_MB / CONFIG_APP.LIMITE_BANCO_MB) * 100}%" title="Aviso em ${CONFIG_APP.AVISO_BANCO_MB} MB"></span></div>
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--texto-3);margin-top:6px">
        <span>0</span><span>aviso em ${CONFIG_APP.AVISO_BANCO_MB} MB</span><span>${CONFIG_APP.LIMITE_BANCO_MB} MB</span></div>
      ${nivel ? `<div class="aviso" style="margin-top:14px">O banco passou de ${CONFIG_APP.AVISO_BANCO_MB} MB. Hora de decidir: plano pago do Supabase (8 GB) ou arquivar dados antigos em Excel.</div>` : ""}
      <p style="font-size:12px;color:var(--texto-3);margin:14px 0 0">O projeto "Apps CEVA" é dividido com outros apps. Só o HPE: <b>${fmtBytes(info.tamanho_app)}</b>.
        Inclui ~11 MB que o próprio Supabase usa. Medido agora, direto no banco.</p>`;

    // Previsão: volumes dos últimos 30 dias × espaço médio de cada volume
    const tVol = info.tabelas.find((t) => t.tabela === "volumes");
    const porVolume = tVol && tVol.linhas ? tVol.tamanho / tVol.linhas : 160;
    const porMes = mes.volumes * porVolume * 1.9;    // logs crescem quase no mesmo ritmo dos volumes
    const meses = porMes > 0 ? (limite - usado) / porMes : null;
    let quando = "—";
    if (meses !== null && meses > 0) {
      const d = new Date(); d.setMonth(d.getMonth() + Math.floor(meses));
      quando = d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
    }
    $("cPrev").innerHTML = `<h2>Previsão</h2>
      <div class="dados" style="grid-template-columns:1fr">
        <div><span>Volumes nos últimos 30 dias</span><b class="num">${fmtNum(mes.volumes)}</b></div>
        <div><span>Crescimento estimado</span><b>~${fmtBytes(porMes)} por mês</b></div>
        <div><span>Espaço por volume</span><b>~${Math.round(porVolume)} bytes</b></div>
        <div><span>Os ${CONFIG_APP.LIMITE_BANCO_MB} MB acabam em</span><b>${meses !== null ? `~${Math.max(0, meses).toFixed(0)} meses (${esc(quando)})` : "—"}</b></div>
      </div>`;

    const maior = Math.max(...info.tabelas.map((t) => t.tamanho));
    $("cTabelas").innerHTML = `<table class="tabela"><thead><tr><th>Tabela</th><th>Linhas</th><th>Tamanho</th><th></th></tr></thead><tbody>
      ${info.tabelas.map((t) => `<tr><td><b>${esc(t.tabela)}</b></td><td class="num">${fmtNum(t.linhas)}</td><td class="num">${fmtBytes(t.tamanho)}</td>
        <td style="width:35%"><div class="barra-mini"><div style="width:${((t.tamanho / maior) * 100).toFixed(1)}%"></div></div></td></tr>`).join("")}
      </tbody></table>`;
  }

  async function carregarUsuarios() {
    try { usuarios = await rpc("lista_usuarios"); }
    catch (e) { $("cUsuarios").innerHTML = `<div class="aviso">${esc(mensagemErro(e))}</div>`; return; }
    if (paginaAtual !== "admin") return;
    $("cUsuarios").innerHTML = `<div class="tabela-caixa" style="max-height:340px"><table class="tabela">
      <thead><tr><th>Nome</th><th>Login</th><th>Papel</th><th>Último acesso</th><th></th></tr></thead><tbody>
      ${usuarios.map((u, i) => `<tr>
        <td><b>${esc(u.nome)}</b>${u.eu ? ' <span class="selo">você</span>' : ""}</td>
        <td>${esc((u.login || "").replace("@" + CONFIG_APP.DOMINIO_LOGIN, ""))}</td>
        <td>${u.papel === "ADMIN" ? '<span class="selo erro">ADMIN</span>' : u.papel === "LIDER" ? '<span class="selo alerta">LÍDER</span>' : '<span class="selo">OPERADOR</span>'}
            ${u.ativo ? "" : '<span class="selo erro">bloqueado</span>'}</td>
        <td>${u.ultimo_acesso ? fmtDataHora(u.ultimo_acesso) : "nunca"}</td>
        <td style="display:flex;gap:6px">${podeMexer(u) || u.eu ? `<button class="botao claro pequeno" data-senha="${i}">Trocar senha</button>` : ""}
          ${podeMexer(u) && !u.eu ? `<select class="entrada" data-papel="${i}" style="height:34px;width:auto;font-size:13px">
              ${papeisPermitidos().map((p) => `<option value="${p}" ${p === u.papel ? "selected" : ""}>${NOME_PAPEL[p]}</option>`).join("")}</select>
            <button class="botao claro pequeno" data-ativo="${i}">${u.ativo ? "Bloquear" : "Desbloquear"}</button>` : ""}</td>
      </tr>`).join("") || `<tr><td colspan="5" class="vazio">Nenhum usuário</td></tr>`}
      </tbody></table></div>`;
    $("cUsuarios").querySelectorAll("[data-papel]").forEach((s) => s.addEventListener("change", () => {
      const u = usuarios[Number(s.dataset.papel)];
      alterar(u, { papel: s.value });
    }));
    $("cUsuarios").querySelectorAll("[data-senha]").forEach((b) => b.addEventListener("click", () => formTrocarSenha(usuarios[Number(b.dataset.senha)])));
    $("cUsuarios").querySelectorAll("[data-ativo]").forEach((b) => b.addEventListener("click", () => {
      const u = usuarios[Number(b.dataset.ativo)];
      if (u.ativo && !confirm(`Bloquear ${u.nome}? Essa pessoa não vai conseguir entrar no app.`)) return;
      alterar(u, { ativo: !u.ativo });
    }));
  }

  // Líder mexe em operadores e líderes; só o ADMIN mexe em ADMIN
  const papeisPermitidos = () => (ehAdmin() ? ["OPERADOR", "LIDER", "ADMIN"] : ["OPERADOR", "LIDER"]);
  const podeMexer = (u) => u.papel !== "ADMIN" || ehAdmin();

  async function alterar(u, mudanca) {
    const { data, error } = await sb.from("perfis").update(mudanca).eq("user_id", u.user_id).select();
    if (error || !data || !data.length) { toast(error ? mensagemErro(error) : "O banco não aceitou a alteração.", true); carregarUsuarios(); return; }
    toast("Usuário atualizado.");
    carregarUsuarios();
  }

  return { abrir, soLider: true };
})();
