export const config = {
  runtime: 'edge',
};

export default async function chat(request) {
  if (request.method !== 'POST') {
    return Response.json(
      { error: 'Method not allowed.' },
      { status: 405, headers: { allow: 'POST' } }
    );
  }

  const apiKey = process.env.API || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'API key is not configured.' }, { status: 500 });
  }

  try {
    const { question, moves = [] } = await request.json();
    if (typeof question !== 'string' || !question.trim()) {
      return Response.json({ error: 'Question is required.' }, { status: 400 });
    }
    if (!Array.isArray(moves) || moves.some((move) => typeof move !== 'string')) {
      return Response.json({ error: 'Moves must be a list of names.' }, { status: 400 });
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
      return Response.json({ error: 'The AI service is unavailable.' }, { status: 502 });
    }

    let answer = '';
    const parts = result.candidates?.[0]?.content?.parts || [];
    for (const part of parts) {
      answer += part.text || '';
    }

    if (!answer.trim()) {
      return Response.json({ error: 'The AI service returned no answer.' }, { status: 502 });
    }

    return Response.json({ answer: answer.trim() });
  } catch (error) {
    console.error('Chat request failed:', error.message);
    const status = error instanceof SyntaxError ? 400 : 500;
    const message = status === 400 ? 'Invalid JSON request.' : 'Could not process the request.';
    return Response.json({ error: message }, { status });
  }
}
