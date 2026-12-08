import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { MAX_FORMULA_BYTES, renderFormula } from './render.mjs';

function send(response, status, body, type = 'text/plain; charset=utf-8') {
  response.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
  });
  response.end(body);
}

export function createFormulaServer() {
  let rendering = false;
  return createServer({ requestTimeout: 10_000, headersTimeout: 5_000 }, async (request, response) => {
    if (request.method === 'GET' && request.url === '/health') {
      send(response, 200, 'ok\n');
      return;
    }
    if (request.method !== 'POST' || request.url !== '/render') {
      send(response, 404, 'Use POST /render.\n');
      return;
    }
    if (Number(request.headers['content-length']) > MAX_FORMULA_BYTES) {
      request.resume();
      send(response, 413, 'Formula is too long.\n');
      return;
    }

    const parts = [];
    let length = 0;
    try {
      for await (const chunk of request) {
        length += chunk.length;
        if (length <= MAX_FORMULA_BYTES) parts.push(chunk);
      }
    } catch {
      return;
    }
    if (length > MAX_FORMULA_BYTES) {
      send(response, 413, 'Formula is too long.\n');
      return;
    }
    let latex;
    try {
      latex = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts)).trim();
    } catch {
      send(response, 400, 'Use UTF-8 text.\n');
      return;
    }
    if (!latex) {
      send(response, 400, 'Formula is empty.\n');
      return;
    }
    if (rendering) {
      send(response, 503, 'Renderer is busy.\n');
      return;
    }
    rendering = true;
    try {
      const packet = await renderFormula(latex);
      send(response, 200, packet, 'application/octet-stream');
    } catch {
      send(response, 422, 'Could not render this formula.\n');
    } finally {
      rendering = false;
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '0.0.0.0';
  createFormulaServer().listen(port, host, () => {
    console.log('AISoundDia formula service listening on %s:%d', host, port);
  });
}
