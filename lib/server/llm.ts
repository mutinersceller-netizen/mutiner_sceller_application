import 'server-only';
import { z } from 'zod';
import { env } from './env';

/**
 * Minimal LLM client. The model only returns JSON that is validated with zod by the caller;
 * it never signs, never sees keys and never chooses addresses.
 * Anthropic keys (sk-ant-…) use the Messages API; anything else uses an OpenAI-compatible API.
 */
export async function llmJson<T>(schema: z.ZodType<T>, system: string, user: string): Promise<T> {
  const key = env.llmKey;
  if (!key) throw new Error('LLM_API_KEY not set');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  try {
    let text: string;
    if (key.startsWith('sk-ant-')) {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: process.env.LLM_MODEL || 'claude-sonnet-5-5',
          max_tokens: 800,
          temperature: 0,
          system,
          messages: [{ role: 'user', content: user }],
        }),
      });
      if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
      const j = (await res.json()) as { content: { type: string; text?: string }[] };
      text = j.content.map((c) => c.text ?? '').join('');
    } else {
      const base = process.env.LLM_BASE_URL || 'https://api.openai.com/v1';
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: process.env.LLM_MODEL || 'gpt-4o-mini',
          temperature: 0,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
      const j = (await res.json()) as { choices: { message: { content: string } }[] };
      text = j.choices[0]?.message?.content ?? '';
    }
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) throw new Error('LLM returned no JSON');
    return schema.parse(JSON.parse(text.slice(start, end + 1)));
  } finally {
    clearTimeout(timer);
  }
}
