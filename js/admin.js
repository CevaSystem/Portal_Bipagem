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
      <div class="grade g-2">
        <div class="cartao"><h2>Espaço por tabela</h2><div id="cTabelas" class="tabela-caixa" style="max-height:420px"></div></div>
        <div class="cartao"><h2>Usuários</h2><div id="cUsuarios"><div class="carregando">Carregando...</div></div>
          <div class="aviso info" style="margin-top:14px">
            <b>Para criar um usuário:</b> no painel do Supabase, abra <b>Authentication → Users → Add user → Create new user</b>.
            Em e-mail use <b>nome@${esc(CONFIG_APP.DOMINIO_LOGIN)}</b> (no site a pessoa digita só <b>nome</b>), defina a senha
            e marque <b>Auto Confirm User</b>. Ele aparece aqui como OPERADOR; mude para LÍDER se precisar.
          </div>
        </div>
      </div>`;
    carregarUso();
    carregarUsuarios();
  }

  async function carregarUso() {
    let info, mes;
    try {
      [info, mes] = await Promise.all([
        rpc("info_banco"),
        rpc("resumo_periodo", { p_inicio: hojeISO(-29), p_fim: hojeISO() })
      ]);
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
      <p style="font-size:12px;color:var(--texto-3);margin:14px 0 0">Inclui ~11 MB que o próprio Supabase usa. Medido agora, direto no banco.</p>`;

    // Previsão: volumes dos últimos 30 dias × espaço médio de cada volume
    const tVol = info.tabelas.find((t) => t.tabela === "volumes");
    const porVolume = tVol && tVol.linhas ? tVol.tamanho / tVol.linhas : 160;
    const porMes = mes.volumes * porVolume * 1.08;   // +8% para as outras tabelas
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
        <td>${u.papel === "LIDER" ? '<span class="selo alerta">LÍDER</span>' : '<span class="selo">OPERADOR</span>'}
            ${u.ativo ? "" : '<span class="selo erro">bloqueado</span>'}</td>
        <td>${u.ultimo_acesso ? fmtDataHora(u.ultimo_acesso) : "nunca"}</td>
        <td>${u.eu ? "" : `<button class="botao claro pequeno" data-papel="${i}">${u.papel === "LIDER" ? "Tornar operador" : "Tornar líder"}</button>
              <button class="botao claro pequeno" data-ativo="${i}">${u.ativo ? "Bloquear" : "Desbloquear"}</button>`}</td>
      </tr>`).join("") || `<tr><td colspan="5" class="vazio">Nenhum usuário</td></tr>`}
      </tbody></table></div>`;
    $("cUsuarios").querySelectorAll("[data-papel]").forEach((b) => b.addEventListener("click", () => {
      const u = usuarios[Number(b.dataset.papel)];
      alterar(u, { papel: u.papel === "LIDER" ? "OPERADOR" : "LIDER" });
    }));
    $("cUsuarios").querySelectorAll("[data-ativo]").forEach((b) => b.addEventListener("click", () => {
      const u = usuarios[Number(b.dataset.ativo)];
      if (u.ativo && !confirm(`Bloquear ${u.nome}? Essa pessoa não vai conseguir entrar no app.`)) return;
      alterar(u, { ativo: !u.ativo });
    }));
  }

  async function alterar(u, mudanca) {
    const { error } = await sb.from("perfis").update(mudanca).eq("user_id", u.user_id);
    if (error) return toast(mensagemErro(error), true);
    toast("Usuário atualizado.");
    carregarUsuarios();
  }

  return { abrir, soLider: true };
})();
