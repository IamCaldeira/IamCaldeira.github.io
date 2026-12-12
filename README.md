# IamCaldeira.github.io

Portfólio de Gabriel Caldeira — estudante de Ciência da Computação.
Publicado em https://iamcaldeira.github.io/

## Projetos e simuladores

Cada projeto tem um simulador: o sistema de verdade rodando no navegador, com dados fictícios.

| Projeto | Simulador | Repositório |
|---|---|---|
| Argos | `public/simulador-argos/` — app Android + site | [IamCaldeira/Argos](https://github.com/IamCaldeira/Argos) |
| Pharos | `public/simulador-pharos/` — servidor + painel + app | [IamCaldeira/Pharos](https://github.com/IamCaldeira/Pharos) |
| MyAcademy | `public/simulador-myacademy/` — programa local | [IamCaldeira/MyAcademy](https://github.com/IamCaldeira/MyAcademy) |

Os simuladores precisam de um servidor (http); não funcionam abrindo o arquivo direto.

## Rodar localmente

```bash
npm install
npm run dev
```

## Estrutura

- `src/data/conteudo.ts` — todo o texto do site (perfil, projetos, conhecimentos e porcentagens).
- `src/App.tsx` — as seções da página.
- `src/index.css` — o visual.
- `public/` — favicon e simuladores, copiados como estão para o site.

## Publicação

O workflow `.github/workflows/deploy.yml` faz o build e publica no GitHub Pages a cada push na `main`.
Em **Settings → Pages**, a origem precisa estar como **GitHub Actions**.

Feito com React, TypeScript e Vite.
