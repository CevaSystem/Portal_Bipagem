# Como publicar o Portal de Bipagem (GitHub Pages)

A pasta `Portal Bipagem` é **o espelho do repositório** do GitHub (`Bipagem_GM`):

```
Portal Bipagem\
  index.html      → página inicial (um cartão por sistema)
  .nojekyll
  img\            → logo da página inicial
  gm\             → App GM (antes ficava na raiz do repositório)
  hpe\            → App HPE (quando ficar pronto)
```

Este arquivo `PUBLICAR.md` **não** vai para o GitHub. Os planos, o SQL e os scripts de importação ficam nas pastas `App GM Supabase` e `HPE Supabase`.

## 1. Mudança de estrutura (uma vez só, 16/12/2026)
Antes, o GM ficava na raiz do repositório. Agora a raiz é a página inicial e o GM foi para `gm/`.

1. No GitHub, apague da raiz do repositório as pastas `css`, `js` e `img` antigas, que eram do GM.
   - Pelo site do GitHub: abra cada arquivo → menu "…" → **Delete file**. É trabalhoso, porque são vários arquivos.
   - Mais fácil: use o **GitHub Desktop**. Clone o repositório, apague as pastas, copie o conteúdo de `Portal Bipagem` para dentro, depois **Commit** e **Push**.
2. Suba o conteúdo da pasta `Portal Bipagem`: `index.html`, `.nojekyll` e as pastas `img` e `gm`.
   O `index.html` novo substitui o antigo.
3. Endereços:
   - Página inicial: `https://cevasystem.github.io/Bipagem_GM/`. Quem tinha o link antigo do GM salvo cai aqui e clica em **App GM**.
   - GM direto: `https://cevasystem.github.io/Bipagem_GM/gm/`.
4. No Supabase do GM (**Authentication → URL Configuration → Site URL**), troque para o endereço do GM com `/gm/`.

## 2. Atualizar um sistema depois
Suba de novo só os arquivos alterados, **no mesmo caminho** (por exemplo `gm/js/comum.js`). O site atualiza em 1 a 2 minutos. Cada sistema tem o seu `?v=` no `index.html` para o navegador baixar a versão nova.

## 3. Incluir um sistema novo
1. Crie a pasta do sistema (ex.: `hpe/`) com o `index.html` dele.
2. No `index.html` da raiz, copie um cartão `<a class="sistema">` e troque o link, o ícone e os textos (ou tire a classe `breve` do cartão que já existe).

## 4. Usuários
Cada sistema tem o seu login. Os usuários são criados dentro de cada sistema: **Administração → + Novo usuário**.
