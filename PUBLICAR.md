# Como publicar o Portal de Bipagem (GitHub Pages)

A pasta `Portal Bipagem` é **o espelho do repositório** do GitHub (`Bipagem_GM`):

```
Portal Bipagem\
  index.html      → página inicial (um cartão por sistema)
  .nojekyll
  img\            → logos da página inicial (CEVA, GM, HPE)
  gm\             → App GM (antes ficava na raiz do repositório)
  hpe\            → App HPE (Supabase "Apps CEVA", schema hpe)
  xd\             → XD Diadema (Supabase próprio "XD Diadema", outra conta)
  caxias\         → Eaton – Caxias (Supabase "Apps CEVA", schema caxias)
```

> `img\HPE.png` (o primeiro logo enviado, que não era o certo) não é usado. Pode apagar da pasta; ele não precisa ir para o GitHub.

Este arquivo `PUBLICAR.md` **não** vai para o GitHub. Os planos, o SQL e os scripts de importação ficam nas pastas `App GM Supabase`, `HPE Supabase`, `XD Supabase` e `Caxias Supabase`.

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

## 4. Publicar o HPE (16/12/2026)
Suba para o GitHub, nos mesmos caminhos:
- a pasta `hpe\` inteira (`index.html`, `css\`, `js\`, `img\`);
- `index.html` da raiz (cartões com logo; o do HPE agora abre);
- `img\logo-gm.png` e `img\logo-hpe.png`.

Endereço direto: `https://cevasystem.github.io/Bipagem_GM/hpe/`.

## 5. Publicar o XD Diadema (16/12/2026)
Suba para o GitHub, nos mesmos caminhos:
- a pasta `xd\` inteira (`index.html`, `css\estilo.css`, `img\logo-ceva.png` e os 9 arquivos de `js\`);
- `index.html` da raiz (cartão novo do XD, com o caminhão 🚚).

Endereço direto: `https://cevasystem.github.io/Bipagem_GM/xd/`. O Site URL do Supabase do XD já está configurado com esse endereço.

## 6. Publicar o Eaton – Caxias (17/12/2026)
Suba para o GitHub, nos mesmos caminhos:
- a pasta `caxias\` inteira (`index.html`, `css\estilo.css`, `img\logo-ceva.png`, `img\logo-eaton.png` e os 11 arquivos de `js\`);
- `index.html` da raiz (cartão novo do Eaton – Caxias);
- `img\logo-eaton.png`.

Endereço direto: `https://cevasystem.github.io/Bipagem_GM/caxias/`. Fica no mesmo Supabase do HPE ("Apps CEVA", schema `caxias`).

## 7. Usuários
Cada sistema tem o seu login. Os usuários são criados dentro de cada sistema: **Administração → + Novo usuário**.
No projeto "Apps CEVA" (HPE e Caxias) o login é o mesmo nos dois, com a mesma senha; o que muda é o perfil de cada sistema.
