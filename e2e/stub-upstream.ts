/**
 * A deterministic stand-in for the Bupa upstream API, used by the end-to-end tests.
 * Run directly with Node 26 (native type stripping): `node stub-upstream.ts`.
 *
 * Failure modes are chosen per request through `x-request-id`, which the browser sets and the
 * BFF forwards to the upstream, so error paths are exercised through the whole real stack:
 *
 *   e2e-upstream-500-*      always HTTP 500
 *   e2e-upstream-empty-*    always 200 with an empty body (observed on the live API)
 *   e2e-upstream-partial-*  always 200 with a partial, malformed payload (observed live)
 *   e2e-upstream-flaky-*    an empty body the first time for each ID, then valid data
 *   anything else           the valid payload captured from the live API
 */
import { readFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';

const PORT = Number(process.env.STUB_PORT ?? 4010);
const validPayload = readFileSync(new URL('./fixtures/book-owners.json', import.meta.url), 'utf8');
const partialPayload =
  '[{"NAME":"Charles","AGE":17,"BOOKS":[{"name":"Little Red Riding Hood","type":"Hardcover"}]}]';
const seenFlakyIds = new Set<string>();

function send(response: ServerResponse, status: number, body: string, type = 'application/json') {
  response.writeHead(status, { 'content-type': `${type}; charset=utf-8` });
  response.end(body);
}

const server = createServer((request, response) => {
  if (request.url === '/health') return send(response, 200, '{"status":"ok"}');
  if (request.method !== 'GET' || request.url !== '/api/v1/bookowners') {
    return send(response, 404, '{"error":"not found"}');
  }

  const id = String(request.headers['x-request-id'] ?? '');
  if (id.startsWith('e2e-upstream-500-')) return send(response, 500, '{"error":"boom"}');
  if (id.startsWith('e2e-upstream-empty-')) return send(response, 200, '', 'text/plain');
  if (id.startsWith('e2e-upstream-partial-')) return send(response, 200, partialPayload);
  if (id.startsWith('e2e-upstream-flaky-') && !seenFlakyIds.has(id)) {
    seenFlakyIds.add(id);
    return send(response, 200, '', 'text/plain');
  }
  return send(response, 200, validPayload);
});

server.listen(PORT, '127.0.0.1', () => {
  process.stdout.write(`Stub upstream listening on http://127.0.0.1:${PORT}\n`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
