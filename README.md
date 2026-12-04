# Retrato Cidadão

Site estático do projeto **Retrato Cidadão**, parte do [Tecno Civismo](https://tecnocivismo.com.br).

Reúne índices e indicadores públicos de Pinheiro-MA (saúde, educação, saneamento, segurança) em um só lugar.

- **Site:** https://retrato-cidadao.tecnocivismo.com.br
- **Código:** https://github.com/tecnocivismo/retrato-cidadao

## Desenvolvimento

```sh
sh build.sh
npx wrangler pages dev public
```

Os dados vêm da API pública da Plataforma Municipal, acessada via Cloudflare Pages Function (`functions/api/[[path]].js`) para contornar CORS.
