# Dados, segurança e operação — Retrato Cidadão

## Fluxo e contrato de dados

1. `index.html` carrega `app.js`, que solicita `GET /api/municipios/2108603` ao mesmo host.
2. `functions/api/[[path]].js` aceita somente a rota `municipios/2108603`, usando como origem fixa `https://plataformamunicipal.com.br/api/v1/`.
3. Query strings são recusadas; `OPTIONS` responde ao preflight e métodos diferentes de GET são recusados.
4. A resposta upstream precisa ter `Content-Type` JSON, corpo de até 2 MB e JSON parseável. Respostas não-2xx, tipo/conteúdo inválido e exceções retornam erro JSON genérico; detalhes internos não são repassados.
5. Respostas válidas são normalizadas como JSON e recebem cache público de 300 segundos. O cabeçalho `X-Content-Type-Options: nosniff` é incluído. A chamada é same-origin; a Function não habilita leitura por origens arbitrárias via CORS.

A página espera um objeto JSON com `indicadores` como objeto. Cada indicador pode conter `value`, `unit`, `year`, `period`, `source`, `source_url` e outros metadados. Campos ausentes, não finitos ou em formato numérico ambíguo não são inventados nem usados para compor estilos. Números são aceitos como número JSON ou string decimal simples (ponto ou vírgula); valores com separadores de milhar precisam ser normalizados pela origem para evitar interpretação ambígua.

## Fontes, períodos e valores simulados

A Plataforma Municipal é a origem intermediária consultada pelo site. O cliente apresenta os metadados de proveniência presentes no registro; `source_url` só vira link quando é HTTPS, não contém usuário/senha e tem até 2.048 caracteres. Texto, rótulos de fonte e períodos são escapados antes de serem inseridos nos templates. As cores são valores internos fixos e larguras de barra são limitadas a 0–100%.

A auditoria registrada em `auditoria-tecnocivismo-ecossistema.md` observou `cobertura_esf` identificada na API como **“Dado simulado para MVP”**. O site mantém uma linha explicativa, mas suprime o número e não mostra meta/classificação para esse indicador. Ele não deve ser tratado como estatística oficial até que uma fonte real e sua série estejam confirmadas.

O campo `year` é descrito como **ano informado pela fonte**; para registros `idsc_*`, a interface o identifica como **ano de extração indicado pelo IDSC**, não como ano-base de todos os indicadores. `period`, quando presente, é mostrado separadamente. O horário no rodapé registra a consulta desta página ao endpoint, conforme o relógio local do navegador; não representa a data de atualização da fonte original. A resposta pode estar em cache por até cinco minutos.

As seções de renda e transferências não atribuem automaticamente todas as séries ao Censo 2022 ou ao CadÚnico. A interface mostra as referências temporais disponíveis por registro e preserva como indisponível o que a API omitir.

## Segurança e falhas

- A rota do proxy é allowlisted e o destino de rede não é construído com entrada livre.
- Texto da API passa por escape HTML; links externos rejeitam esquemas diferentes de HTTPS e credenciais.
- Valores não numéricos ou não finitos são exibidos como indisponíveis, em vez de zeros implícitos. Barras não extrapolam a escala.
- O proxy não repassa HTML, mensagens detalhadas do upstream, query strings ou caminhos arbitrários.
- Se a busca, o status HTTP ou o formato JSON falhar, os indicadores deixam o estado de carregamento e uma mensagem acessível informa como tentar novamente.

## Acessibilidade e indexação

A página tem descrição e canonical, metadados Open Graph, landmark `main`, um `h1` e headings de seção `h2`, skip-link, navegação principal acessível também em telas estreitas, foco visível e anúncios de loading/erro. Tabelas possuem caption, headings de coluna associados e regiões focalizáveis com rolagem horizontal. O movimento do scroll e do spinner respeita `prefers-reduced-motion`.

Os dados são carregados no navegador; sem JavaScript a página informa essa limitação, mas não apresenta os valores dinâmicos. Metadados SEO não tornam o conteúdo estatístico renderizado no servidor.

## Desenvolvimento e verificações

Na raiz do repositório:

```sh
node --test tests/security.test.cjs
sh build.sh
npx wrangler pages dev public
```

`build.sh` copia `index.html` e `app.js` para `public/`; `functions/` continua na raiz para o Pages Functions. A suíte usa respostas controladas e testes locais da Function; não faz chamadas ao provedor nem grava em armazenamento de produção.

Nesta revisão, uma tentativa de leitura da API pública a partir do ambiente de remediação retornou HTTP 403 (30/12/2026). Isso não determina a disponibilidade para o site publicado nem permite reconfirmar agora o payload live; a integração real deve ser observada separadamente, em leitura, antes da publicação. Esta etapa não publica, não altera D1/R2 e não executa alterações remotas.
