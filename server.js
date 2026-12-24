import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import chat from './api/chat.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || 10000);

const fileTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;

  for await (const chunk of req) {
    size += chunk.length;
    if (size > 100_000) {
      const error = new Error('Request is too large.');
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  return Buffer.concat(chunks).toString('utf8');
}

async function handleChat(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('allow', 'POST');
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const body = await readBody(req);
  const request = new Request(`http://localhost/api/chat`, {
    method: 'POST',
    headers: { 'content-type': req.headers['content-type'] || 'application/json' },
    body,
  });
  const response = await chat(request);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(await response.text());
}

async function serveFile(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  const fileName = pathname === '/' ? '/index.html' : decodeURIComponent(pathname);
  const filePath = path.resolve(root, `.${fileName}`);
  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    sendJson(res, 403, { error: 'Forbidden.' });
    return;
  }

  let file;
  try {
    file = await readFile(filePath);
  } catch (error) {
    if (error.code === 'ENOENT') {
      sendJson(res, 404, { error: 'Not found.' });
      return;
    }
    throw error;
  }

  res.writeHead(200, {
    'content-type': fileTypes[path.extname(filePath)] || 'application/octet-stream',
  });
  res.end(req.method === 'HEAD' ? undefined : file);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/chat') {
      await handleChat(req, res);
      return;
    }
    await serveFile(req, res, url.pathname);
  } catch (error) {
    console.error('Request failed:', error.message);
    if (!res.headersSent) {
      sendJson(res, error.statusCode || 500, { error: 'Could not process the request.' });
    } else {
      res.destroy();
    }
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Move Arena is running on port ${port}`);
});
