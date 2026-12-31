<div align="center">

<img src="favicon.svg" alt="Retrato Cidadão" width="96" height="96">

# Retrato Cidadão

**Indicadores sociais e públicos de Pinheiro (MA), com a fonte e o período à vista.**

[**Ver o site**](https://retrato-cidadao.tecnocivismo.com.br)

</div>

---

Parte do [Tecno Civismo](https://tecnocivismo.com.br). Município: Pinheiro–MA, IBGE `2108603`.

O cliente consulta `/api/municipios/2108603`; a Pages Function só encaminha GET para o endpoint fixo da Plataforma Municipal, sem query strings, com cache de cinco minutos. `cobertura_esf` vem marcada como "Dado simulado para MVP" e por isso o valor é omitido. Fluxo, decisões de apresentação e limites: [docs/dados-e-seguranca.md](docs/dados-e-seguranca.md).

## Rodar e testar

```sh
node --test tests/security.test.cjs
sh build.sh
npx wrangler pages dev public
```

`build.sh` gera `public/` com `index.html` e `app.js`; `functions/` fica na raiz para o Cloudflare Pages. Projeto do Pages: `retrato-cidadao`.
