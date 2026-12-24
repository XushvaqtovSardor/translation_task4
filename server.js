const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = __dirname;
const port = Number(process.env.PORT || 3000);

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (match && process.env[match[1]] === undefined) {
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  }
}

loadEnv(path.join(rootDir, '.env'));

const fileTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  if (req.body !== undefined) {
    if (typeof req.body === 'string') return JSON.parse(req.body);
    if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
    throw new SyntaxError('Invalid JSON body');
  }

  let body = '';
  for await (const chunk of req) body += chunk;
  if (body.length > 100_000) throw new Error('Request too large');
  return JSON.parse(body);
}

async function askBot(req, res) {
  const apiKey = process.env.API || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendJson(res, 500, { error: 'API key is not configured.' });
    return;
  }

  try {
    const { question, moves = [] } = await readJson(req);
    if (typeof question !== 'string' || !question.trim()) {
      sendJson(res, 400, { error: 'Question is required.' });
      return;
    }

    const prompt = [
      'You are a helpful assistant for a Rock-Paper-Scissors variant called Move Arena.',
      `Available moves in order: ${moves.join(', ') || 'Rock, Paper, Scissors'}.`,
      'Explain the game rules concisely. In this version, each move beats the next half of the list above it, wrapping around.',
      `User question: ${question.trim()}`,
    ].join('\n');

    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.7, maxOutputTokens: 300 },
      }),
    });

    const result = await response.json();
    if (!response.ok) {
      console.error('Gemini API error:', result.error?.message || response.statusText);
      sendJson(res, 502, { error: 'The AI service is unavailable.' });
      return;
    }

    let answer = '';
    const parts = result.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      answer += part.text || '';
    }
    answer = answer.trim();

    if (!answer) {
      sendJson(res, 502, { error: 'The AI service returned no answer.' });
      return;
    }
    sendJson(res, 200, { answer });
  } catch (error) {
    console.error('Chat request failed:', error.message);
    sendJson(res, error instanceof SyntaxError ? 400 : 500, {
      error: error instanceof SyntaxError ? 'Invalid JSON request.' : 'Could not process the request.',
    });
  }
}

function startServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (url.pathname === '/api/chat') {
      if (req.method !== 'POST') {
        res.setHeader('allow', 'POST');
        sendJson(res, 405, { error: 'Method not allowed.' });
        return;
      }
      await askBot(req, res);
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      sendJson(res, 405, { error: 'Method not allowed.' });
      return;
    }

    const requestedPath = url.pathname === '/' ? '/index.html' : url.pathname;
    const filePath = path.resolve(rootDir, '.' + requestedPath);
    if (filePath !== rootDir && !filePath.startsWith(rootDir + path.sep)) {
      sendJson(res, 403, { error: 'Forbidden.' });
      return;
    }

    fs.readFile(filePath, (error, content) => {
      if (error) {
        sendJson(res, error.code === 'ENOENT' ? 404 : 500, { error: 'Not found.' });
        return;
      }
      res.writeHead(200, { 'content-type': fileTypes[path.extname(filePath)] || 'application/octet-stream' });
      res.end(req.method === 'HEAD' ? undefined : content);
    });
  });
}

if (require.main === module) {
  startServer().listen(port, '127.0.0.1', () => {
    console.log(`Move Arena running at http://127.0.0.1:${port}`);
  });
}

module.exports = { askBot };
