# Retrato Cidadão

Site do projeto **Retrato Cidadão**, parte do [Tecno Civismo](https://tecnocivismo.com.br). Reúne indicadores sociais e públicos de Pinheiro (MA), mantendo visível a fonte e a referência temporal quando fornecidas.

- **Site:** https://retrato-cidadao.tecnocivismo.com.br
- **Código:** https://github.com/tecnocivismo/retrato-cidadao
- **Município:** Pinheiro–MA, código IBGE `2108603`

## Desenvolvimento e validação

Requisitos: Node.js para os testes e Wrangler para executar Pages localmente.

```sh
node --test tests/security.test.cjs
sh build.sh
npx wrangler pages dev public
```

`build.sh` copia `index.html` e `app.js` para `public/`. A pasta `functions/` permanece na raiz para o Cloudflare Pages. Os testes usam respostas controladas e não consultam nem alteram dados de produção.

## Dados e proveniência

O cliente consulta `/api/municipios/2108603`. A Pages Function encaminha apenas `GET` para o endpoint fixo da Plataforma Municipal, sem query strings. `OPTIONS` responde ao preflight; rotas/métodos não autorizados, upstream não JSON e respostas malformadas são recusados com erros genéricos. Respostas válidas podem ficar em cache por cinco minutos.

O ano e o período apresentados vêm dos metadados de cada registro e não representam, por si só, a data de atualização da fonte. Para os indicadores IDSC, a interface identifica o ano indicado pela API como ano de extração; para os demais, mostra o ano informado pela fonte. O rodapé registra quando esta página consultou o endpoint, sem afirmar que a fonte original atualizou os dados nesse horário.

`cobertura_esf` é identificada pela API como **“Dado simulado para MVP”**. Por isso, a interface suprime o valor e não o classifica como dado oficial nem como meta atingida até que haja uma fonte real confirmada.

Consulte [dados, segurança e operação](docs/dados-e-seguranca.md) para o fluxo, as decisões de apresentação e os limites conhecidos.

## Acessibilidade e segurança

A página oferece link para pular ao conteúdo, landmark `main`, hierarquia de headings, navegação visível em telas estreitas, foco perceptível, regiões de status e tabelas com rolagem acessível. Sem JavaScript, informa que os indicadores não serão carregados.

Texto e metadados da API são escapados antes de entrar nos templates; links de proveniência aceitam somente HTTPS sem credenciais. Valores inválidos/ausentes são tratados como indisponíveis, larguras visuais ficam limitadas a 0–100%, e falhas de carregamento substituem spinners por mensagem acessível.
