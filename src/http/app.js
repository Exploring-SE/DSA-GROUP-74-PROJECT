import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createRouter } from './router.js';

const DEFAULT_PUBLIC_DIRECTORY = fileURLToPath(new URL('../../public/', import.meta.url));
const CONTENT_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(response, statusCode, body) {
  const payload = JSON.stringify(body);
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
  });
  response.end(payload);
}

function sendError(response, statusCode, code, message) {
  sendJson(response, statusCode, { error: { code, message } });
}

async function readJsonBody(request) {
  const contentType = request.headers['content-type'] ?? '';
  if (!contentType.toLowerCase().includes('application/json')) return undefined;

  let rawBody = '';
  for await (const chunk of request) rawBody += chunk;
  if (rawBody.trim() === '') return undefined;

  try {
    return JSON.parse(rawBody);
  } catch {
    const error = new Error('Request body must contain valid JSON.');
    error.code = 'INVALID_JSON';
    throw error;
  }
}

function isInsideDirectory(directory, candidate) {
  return candidate === directory || candidate.startsWith(directory + path.sep);
}

async function serveStaticFile(response, publicDirectory, requestPath) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(requestPath);
  } catch {
    sendError(response, 400, 'INVALID_PATH', 'The requested path is invalid.');
    return;
  }

  let publicRoot;
  try {
    publicRoot = await fs.realpath(publicDirectory);
  } catch {
    sendError(response, 404, 'NOT_FOUND', 'The requested resource was not found.');
    return;
  }

  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.slice(1);
  const candidatePath = path.resolve(publicRoot, relativePath);
  if (!isInsideDirectory(publicRoot, candidatePath)) {
    sendError(response, 404, 'NOT_FOUND', 'The requested resource was not found.');
    return;
  }

  let actualPath;
  try {
    actualPath = await fs.realpath(candidatePath);
    const fileStats = await fs.stat(actualPath);
    if (!fileStats.isFile() || !isInsideDirectory(publicRoot, actualPath)) throw new Error('Not a public file.');

    const content = await fs.readFile(actualPath);
    response.writeHead(200, {
      'Content-Type': CONTENT_TYPES[path.extname(actualPath).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': content.byteLength,
    });
    response.end(content);
  } catch {
    sendError(response, 404, 'NOT_FOUND', 'The requested resource was not found.');
  }
}

export function createApp({ publicDirectory = DEFAULT_PUBLIC_DIRECTORY } = {}) {
  const router = createRouter();
  router.register('GET', '/health', () => ({ statusCode: 200, body: { status: 'ok' } }));

  return createServer(async (request, response) => {
    try {
      const requestUrl = new URL(request.url ?? '/', 'http://localhost');
      const body = await readJsonBody(request);
      const routeResponse = router.dispatch(request.method ?? '', requestUrl.pathname, {
        request,
        body,
      });

      if (routeResponse !== null) {
        sendJson(response, routeResponse.statusCode ?? 200, routeResponse.body ?? {});
        return;
      }

      if (requestUrl.pathname.startsWith('/api')) {
        sendError(response, 404, 'NOT_FOUND', 'The requested API route was not found.');
        return;
      }

      await serveStaticFile(response, path.resolve(publicDirectory), requestUrl.pathname);
    } catch (error) {
      if (error?.code === 'INVALID_JSON') {
        sendError(response, 400, error.code, error.message);
        return;
      }

      sendError(response, 500, 'INTERNAL_ERROR', 'An internal server error occurred.');
    }
  });
}
