import { NextResponse } from 'next/server';

// Each button in the app sends a "mode". The prompt for it lives here on the server.
const PROMPTS = {
  describe:
    'Describe this scene for a blind person in 2 to 3 short sentences. Mention the most important things first, roughly where they are (left, right, ahead), and anything that could be a hazard.',
  text:
    'Read out all the readable text in this image exactly as written, in natural reading order. If it is a document or sign, say what it is first. If there is no readable text, say "I cannot find any text. Try moving closer or improving the light."',
  currency:
    'Identify any currency notes or coins in this image. Say the currency and the denomination for each, for example "one 500 rupee note". If you are not sure, say so and ask the user to hold the note flat and closer to the camera. Do not guess.',
  objects:
    'List the main everyday objects you can see, with their rough position (left, right, centre, near, far). Keep it under 5 items and one short sentence.',
  people:
    'Say whether there are any people in the image. If there are, say how many, roughly where they are, and how close they seem. Do not identify anyone by name and do not describe sensitive characteristics.',
};

const SYSTEM =
  'You are the voice of an assistive app for a blind or visually impaired user. Your reply will be read aloud. ' +
  'Use plain spoken English, short sentences, no markdown, no bullet points, no emojis. ' +
  'Never guess. If the image is dark, blurry, or unclear, say so and suggest how to retake it. ' +
  'You are not a safety device, so never tell the user it is safe to cross a road or walk somewhere.';

export async function POST(req) {
  try {
    const { image, mode } = await req.json();
    const prompt = PROMPTS[mode];
    if (!image || !prompt) {
      return NextResponse.json({ error: 'Missing image or unknown mode.' }, { status: 400 });
    }

    const base64 = image.replace(/^data:image\/\w+;base64,/, '');
    const provider = (process.env.PROVIDER || 'anthropic').toLowerCase();
    let text = '';

    if (provider === 'gemini') {
      const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': process.env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: SYSTEM }] },
            contents: [
              {
                parts: [
                  { inline_data: { mime_type: 'image/jpeg', data: base64 } },
                  { text: prompt },
                ],
              },
            ],
            generationConfig: { maxOutputTokens: 1000 },
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || 'Gemini request failed');
      text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join(' ');
    } else if (provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          max_tokens: 300,
          messages: [
            { role: 'system', content: SYSTEM },
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${base64}` } },
              ],
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || 'OpenAI request failed');
      text = data.choices?.[0]?.message?.content || '';
    } else {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': process.env.ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5',
          max_tokens: 300,
          system: SYSTEM,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: base64 } },
                { type: 'text', text: prompt },
              ],
            },
          ],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || 'Anthropic request failed');
      text = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join(' ');
    }

    return NextResponse.json({ text: text.trim() || 'I could not get a result. Please try again.' });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}