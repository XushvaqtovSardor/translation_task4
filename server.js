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

module.exports = { askBot };
