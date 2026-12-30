const UPSTREAM = 'https://plataformamunicipal.com.br/api/v1/';
const ALLOWED_PATHS = new Set(['municipios/2108603']);
const MAX_BODY_BYTES = 2_000_000;

function jsonResponse(payload, status, cacheControl = 'no-store') {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cacheControl,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function readBoundedBody(response) {
  const declaredLength = Number(response.headers.get('Content-Length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) throw new Error('Resposta excede o limite');
  if (!response.body) throw new Error('Resposta sem corpo');

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_BODY_BYTES) {
      await reader.cancel();
      throw new Error('Resposta excede o limite');
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export async function onRequest({ request, params }) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        Allow: 'GET, OPTIONS',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  }

  if (request.method !== 'GET') {
    return jsonResponse({ error: 'Método não permitido' }, 405);
  }

  const path = Array.isArray(params?.path) ? params.path.join('/') : '';
  const url = new URL(request.url);
  if (url.search) return jsonResponse({ error: 'Parâmetros não permitidos' }, 400);
  if (!ALLOWED_PATHS.has(path)) return jsonResponse({ error: 'Rota não encontrada' }, 404);

  try {
    const response = await fetch(`${UPSTREAM}${path}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return jsonResponse({ error: 'Falha ao buscar dados' }, 502);

    const contentType = response.headers.get('Content-Type') || '';
    if (!/^application\/(?:json|[a-z0-9.+-]+\+json)(?:\s*;|$)/i.test(contentType)) {
      return jsonResponse({ error: 'Falha ao buscar dados' }, 502);
    }

    const body = await readBoundedBody(response);
    const payload = JSON.parse(body);
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)
      || !payload.indicadores || typeof payload.indicadores !== 'object' || Array.isArray(payload.indicadores)) {
      return jsonResponse({ error: 'Falha ao buscar dados' }, 502);
    }

    return jsonResponse(payload, 200, 'public, max-age=300');
  } catch {
    return jsonResponse({ error: 'Falha ao buscar dados' }, 502);
  }
}
