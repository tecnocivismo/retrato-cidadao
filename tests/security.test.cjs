const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function clientHarness(fetchImpl = async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } })) {
  const elements = new Map();
  const classes = new Set(['no-js']);
  function element(id) {
    if (!elements.has(id)) elements.set(id, { innerHTML: '', textContent: '', className: '', setAttribute() {}, addEventListener() {} });
    return elements.get(id);
  }
  const document = {
    getElementById: element,
    documentElement: { classList: { add(name) { classes.add(name); }, remove(name) { classes.delete(name); } } },
    body: { insertAdjacentHTML(_where, html) { element('body').innerHTML += html; } },
  };
  const script = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const withoutBootstrap = script.replace(/\nloadData\(\);\s*$/, '\n');
  const context = vm.createContext({ document, fetch: fetchImpl, console: { error() {} }, URL, Response });
  vm.runInContext(withoutBootstrap, context, { filename: 'retrato-cidadao.inline.js' });
  return { context, elements, classes };
}

function functionHarness(fetchImpl = async () => new Response('{"indicadores":{}}', { status: 200, headers: { 'content-type': 'application/json' } })) {
  let source = fs.readFileSync(path.join(root, 'functions/api/[[path]].js'), 'utf8');
  source = source.replace('export async function onRequest', 'async function onRequest');
  source += '\nglobalThis.__onRequest = onRequest;\n';
  const context = vm.createContext({ URL, Response, TextEncoder, TextDecoder, ReadableStream, fetch: fetchImpl, AbortSignal });
  vm.runInContext(source, context, { filename: 'pages-function.js' });
  return context.__onRequest;
}

const request = (method = 'GET', suffix = '') => new Request(`https://retrato.test/api/municipios/2108603${suffix}`, { method });

 test('renderiza texto da API como texto e rejeita source_url com esquema ativo', () => {
  const { context, elements } = clientHarness();
  context.renderSaude({ indicadores: {
    mortalidade_infantil: {
      value: 4, unit: 'por mil', year: '2026"><svg onload=alert(1)>',
      source: '<img src=x onerror=alert(1)>', source_url: 'javascript:alert(1)',
    },
  } });
  const html = elements.get('saude-content').innerHTML;
  assert.doesNotMatch(html, /<img src=x onerror=alert\(1\)>/i);
  assert.doesNotMatch(html, /<svg onload=alert\(1\)>/i);
  assert.doesNotMatch(html, /href=["']javascript:/i);
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/i);
});

test('links de proveniência HTTPS incluem proteção para nova aba', () => {
  const { context, elements } = clientHarness();
  context.renderSaude({ indicadores: {
    mortalidade_infantil: { value: 4, unit: 'por mil', year: 2022, source: 'Fonte pública', source_url: 'https://dados.gov.br/indicador' },
  } });
  const html = elements.get('saude-content').innerHTML;
  assert.match(html, /href="https:\/\/dados\.gov\.br\/indicador"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test('cobertura ESF marcada como simulada nunca exibe o valor como estatística oficial', () => {
  const { context, elements } = clientHarness();
  context.renderSaude({ indicadores: {
    cobertura_esf: { value: 92.3, unit: '%', year: 2025, source: 'Dado simulado para MVP', source_url: 'https://example.org/simulacao' },
  } });
  const html = elements.get('saude-content').innerHTML;
  assert.match(html, /Dado simulado para MVP/i);
  assert.doesNotMatch(html, /92\.3/);
  assert.doesNotMatch(html, /Meta atingida/);
});

test('indicadores ausentes são apresentados como indisponíveis, não como zero', () => {
  const { context, elements } = clientHarness();
  context.renderHeroGauges({ indicadores: {} });
  const html = elements.get('hero-gauges').innerHTML;
  assert.match(html, /—/);
  assert.doesNotMatch(html, />0(?:\.0+)?</);
});

test('valores numéricos fora da escala não geram larguras CSS negativas ou superiores a 100%', () => {
  const { context, elements } = clientHarness();
  context.renderHeroGauges({ indicadores: {
    idhm: { value: 2 }, mortalidade_infantil: { value: -4 },
    ideb_anos_iniciais: { value: 15 }, ips_geral: { value: 150 },
  } });
  const html = elements.get('hero-gauges').innerHTML;
  const widths = [...html.matchAll(/width:\s*(-?\d+(?:\.\d+)?)%/g)].map((match) => Number(match[1]));
  assert.ok(widths.length >= 4, 'os cartões devem continuar apresentando barras');
  assert.ok(widths.every((width) => width >= 0 && width <= 100), `larguras encontradas: ${widths.join(', ')}`);
  assert.doesNotMatch(html, /NaN|Infinity/);
});

test('a página oferece landmarks, headings, navegação móvel, foco e alternativa sem JavaScript', () => {
  assert.match(page, /<a[^>]+class="skip-link"[^>]+href="#main-content"/i);
  assert.match(page, /<main\b[^>]*id="main-content"/i);
  assert.match(page, /<h2\b/i);
  assert.match(page, /<nav\b[^>]+aria-label=/i);
  assert.match(page, /<noscript>[\s\S]*JavaScript[\s\S]*<\/noscript>/i);
  assert.match(page, /<html\b[^>]*class="no-js"/i);
  assert.match(page, /\.no-js\s+\.loading\s*\{\s*display\s*:\s*none\s*;/i);
  assert.match(page, /\.no-js\s+#hero-gauges\s*\{\s*display\s*:\s*none\s*;/i);
  assert.match(page, /:focus-visible/);
  assert.doesNotMatch(page, /nav\s*\{\s*display\s*:\s*none\s*;/i);
});

test('cliente remove o estado no-js somente quando o JavaScript está ativo', () => {
  const { classes } = clientHarness();
  assert.equal(classes.has('no-js'), false);
  assert.equal(classes.has('js'), true);
});

test('falha ao carregar substitui os estados loading por mensagem acessível', async () => {
  const { context, elements } = clientHarness(async () => { throw new Error('offline'); });
  await context.loadData();
  for (const id of ['hero-gauges', 'idhm-content', 'ips-content', 'saude-content', 'edu-content', 'social-content', 'ods-content']) {
    assert.doesNotMatch(elements.get(id)?.innerHTML || '', /Carregando|spinner/i, `${id} não pode permanecer carregando`);
  }
  assert.match(elements.get('app-status')?.textContent || '', /não foi possível carregar/i);
});

test('proxy encaminha apenas GET para a rota municipal permitida e exige JSON', async () => {
  const calls = [];
  const onRequest = functionHarness(async (url, options) => {
    calls.push({ url: String(url), method: options.method });
    return new Response('{"indicadores":{}}', { status: 200, headers: { 'content-type': 'application/json' } });
  });
  const response = await onRequest({ request: request(), params: { path: ['municipios', '2108603'] } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { indicadores: {} });
  assert.deepEqual(calls, [{ url: 'https://plataformamunicipal.com.br/api/v1/municipios/2108603', method: 'GET' }]);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('proxy recusa métodos diferentes de GET sem chamar a origem', async () => {
  let calls = 0;
  const onRequest = functionHarness(async () => { calls += 1; return new Response('{}'); });
  const response = await onRequest({ request: request('POST'), params: { path: ['municipios', '2108603'] } });
  assert.equal(response.status, 405);
  assert.equal(calls, 0);
});

test('proxy recusa rotas não allowlisted e query strings', async () => {
  let calls = 0;
  const onRequest = functionHarness(async () => { calls += 1; return new Response('{}'); });
  const badRoute = await onRequest({ request: request(), params: { path: ['admin', 'config'] } });
  const query = await onRequest({ request: request('GET', '?debug=1'), params: { path: ['municipios', '2108603'] } });
  assert.equal(badRoute.status, 404);
  assert.equal(query.status, 400);
  assert.equal(calls, 0);
});

test('proxy recusa upstream que não retorna JSON válido', async () => {
  const onRequest = functionHarness(async () => new Response('<html>indisponível</html>', { status: 200, headers: { 'content-type': 'text/html' } }));
  const response = await onRequest({ request: request(), params: { path: ['municipios', '2108603'] } });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'Falha ao buscar dados' });
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
});

test('proxy recusa JSON sem o objeto indicadores esperado pelo cliente', async () => {
  const onRequest = functionHarness(async () => new Response('{"message":"formato diferente"}', { status: 200, headers: { 'content-type': 'application/json' } }));
  const response = await onRequest({ request: request(), params: { path: ['municipios', '2108603'] } });
  assert.equal(response.status, 502);
  assert.deepEqual(await response.json(), { error: 'Falha ao buscar dados' });
});

test('proxy interrompe o consumo do upstream quando o corpo excede o limite', async () => {
  let cancelled = false;
  let chunks = 0;
  const body = new ReadableStream({
    pull(controller) {
      if (chunks < 2) {
        chunks += 1;
        controller.enqueue(new Uint8Array(1_100_000));
      } else {
        controller.close();
      }
    },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });
  const onRequest = functionHarness(async () => new Response(body, { status: 200, headers: { 'content-type': 'application/json' } }));
  const response = await onRequest({ request: request(), params: { path: ['municipios', '2108603'] } });
  assert.equal(response.status, 502);
  assert.equal(cancelled, true);
});
