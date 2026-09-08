import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { discoverRuntimes, nativeLanguages, projectRoot, publicRuntimes } from './runtime-config.js';
import { NativeRun } from './native-runner.js';
import { formatGo } from './go-format.js';

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.zip': 'application/zip', '.py': 'text/plain; charset=utf-8' };
const json = (res, status, value) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(value)); };
const reject = (status, message) => Object.assign(new Error(message), { status });
async function readJSON(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw reject(415, 'Envie JSON.');
  let bytes = 0; const chunks = [];
  for await (const chunk of req) {
    bytes += chunk.length;
    if (bytes > 140000) throw reject(413, 'O código deve ter até 20.000 caracteres.');
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
    return data;
  } catch { throw reject(400, 'Pedido inválido.'); }
}

// Local development runner. This deliberately never listens on a LAN interface.
export async function createGameServer({ runtimes, distRoot = join(projectRoot, 'public'), runOptions = {} } = {}) {
  runtimes ??= await discoverRuntimes();
  const root = await realpath(distRoot), token = randomBytes(32).toString('hex');
  const runs = new Map(), formats = new Set();
  const server = createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    try {
      const port = server.address()?.port;
      const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]);
      if (!allowedHosts.has(req.headers.host)) throw reject(403, 'Acesse pelo endereço local do jogo.');
      const origin = `http://${req.headers.host}`;
      if ((req.headers.origin && req.headers.origin !== origin) || req.headers['sec-fetch-site'] === 'cross-site') throw reject(403, 'Origem não permitida.');
      const url = new URL(req.url, origin);
      if (url.pathname === '/api/runtimes' && req.method === 'GET') {
        return json(res, 200, { runtimes: publicRuntimes(runtimes), token });
      }
      if (url.pathname.startsWith('/api/')) {
        if (req.headers.authorization !== `Bearer ${token}` || req.headers.origin !== origin) throw reject(403, 'Sessão local inválida. Reabra o jogo.');
        if (url.pathname === '/api/format' && req.method === 'POST') {
          const { code, language } = await readJSON(req);
          if (language !== 'go' || !runtimes.go?.available) throw reject(400, 'Organizador indisponível.');
          if (typeof code !== 'string' || code.length > 20000) throw reject(400, 'O código deve ter até 20.000 caracteres.');
          if (formats.size >= 4) throw reject(429, 'Aguarde a organização em andamento.');
          const controller = new AbortController(); formats.add(controller);
          res.on('close', () => controller.abort());
          try { return json(res, 200, await formatGo(code, runtimes.go, controller.signal)); }
          finally { formats.delete(controller); }
        }
        const match = url.pathname.match(/^\/api\/runs\/([a-zA-Z0-9-]{16,80})(\/result)?$/);
        if (!match) throw reject(404, 'Operação inexistente.');
        const [, id, resultRoute] = match;
        if (req.method === 'POST' && !resultRoute) {
          const { code, language, runId } = await readJSON(req);
          if (!nativeLanguages.includes(language) || !runtimes[language]?.available) throw reject(400, 'Linguagem indisponível nesta instalação.');
          if (typeof code !== 'string' || code.length > 20000 || !Number.isSafeInteger(runId) || runId < 1) throw reject(400, 'Programa inválido ou maior que 20.000 caracteres.');
          if (runs.has(id)) throw reject(409, 'Esta tentativa já existe.');
          if (runs.size >= 4) throw reject(429, 'Há muitas tentativas abertas. Interrompa uma delas e tente novamente.');
          res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' });
          res.flushHeaders();
          const run = new NativeRun({ ...runOptions, language, code, runId, runtime: runtimes[language], onEvent: event => {
            if (!res.destroyed && !res.writableEnded) {
              res.write(JSON.stringify(event) + '\n');
              if (res.writableLength > 256000) res.destroy();
            }
          } });
          runs.set(id, run);
          res.on('close', () => run.cancel());
          try { await run.done; } finally { runs.delete(id); res.end(); }
          return;
        }
        const run = runs.get(id);
        if (req.method === 'DELETE' && !resultRoute) {
          run?.cancel();
          return json(res, 200, { ok: true });
        }
        if (req.method === 'POST' && resultRoute) {
          const data = await readJSON(req);
          if (!run?.reply(data)) throw reject(409, 'Esta ação não pertence à tentativa atual.');
          return json(res, 200, { ok: true });
        }
        throw reject(405, 'Método não permitido.');
      }
      if (!['GET', 'HEAD'].includes(req.method)) throw reject(405, 'Método não permitido.');
      let pathname;
      try { pathname = decodeURIComponent(url.pathname); } catch { throw reject(400, 'Endereço inválido.'); }
      if (pathname.includes('\0') || pathname.split(/[\\/]/).some(part => part.startsWith('.'))) throw reject(404, 'Arquivo não encontrado.');
      let file;
      try { file = await realpath(join(root, pathname === '/' ? 'index.html' : pathname)); }
      catch { throw reject(404, 'Arquivo não encontrado.'); }
      const path = relative(root, file);
      if (path.startsWith('..') || isAbsolute(path)) throw reject(404, 'Arquivo não encontrado.');
      const info = await stat(file);
      if (!info.isFile()) throw reject(404, 'Arquivo não encontrado.');
      res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Content-Length': info.size });
      if (req.method === 'HEAD') return res.end();
      const stream = createReadStream(file);
      stream.on('error', () => res.destroy()); res.on('close', () => stream.destroy()); stream.pipe(res);
    } catch (error) {
      if (!res.headersSent && !res.destroyed) json(res, error.status || 500, { message: error.status ? error.message : 'Não foi possível atender o pedido.' });
      else res.end();
    }
  });
  const listen = (port = 8000) => new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => { server.off('error', reject); resolve(`http://localhost:${server.address().port}`); });
  });
  const close = async () => {
    for (const run of runs.values()) run.cancel();
    for (const controller of formats) controller.abort();
    const pending = [...runs.values()].map(run => run.done);
    await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    await Promise.allSettled(pending);
  };
  return { server, runtimes, listen, close };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const port = Number(process.env.PORT || 8000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT deve ser uma porta entre 1 e 65535.');
  const app = await createGameServer();
  try {
    console.log(`Cidade Reiniciada: ${await app.listen(port)}`);
    for (const [name, runtime] of Object.entries(app.runtimes)) console.log(`${name}: ${runtime.available ? runtime.version : runtime.message}`);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void app.close(); });
  } catch (error) { console.error(error.code === 'EADDRINUSE' ? `A porta ${port} já está em uso. Escolha outra com PORT.` : error.message); process.exitCode = 1; }
}
