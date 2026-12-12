/**
 * M12 — OpenRouter client for text generation.
 *
 * Used for:
 *   listing-copy    → google/gemini-flash-1.5   ($0.0001/1k tokens)
 *   review-replies  → google/gemini-flash-1.5   ($0.0001/1k tokens)
 *   gbp-posts       → anthropic/claude-haiku     ($0.00025/1k tokens)
 *   renovation-est  → openai/gpt-4o-mini         ($0.00015/1k tokens)
 */
import { captureException } from '@sentry/node';
import { env } from '@/lib/env';

const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

export interface OpenRouterRequest {
  model: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  temperature?: number;
}

export type OpenRouterResult =
  | { ok: true; text: string; inputTokens: number; outputTokens: number }
  | { ok: false; error: string };

/**
 * Single-turn chat completion via OpenRouter.
 * Never throws — errors returned as { ok: false }.
 */
export async function callOpenRouter(req: OpenRouterRequest): Promise<OpenRouterResult> {
  if (!env.OPENROUTER_API_KEY) {
    return { ok: false, error: 'OPENROUTER_API_KEY not configured' };
  }

  try {
    const res = await fetch(`${OPENROUTER_BASE}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': env.APP_URL || 'https://cantclone.net',
        'X-Title': 'CANTCLONE',
      },
      body: JSON.stringify({
        model: req.model,
        max_tokens: req.maxTokens ?? 1024,
        temperature: req.temperature ?? 0.7,
        messages: [
          { role: 'system', content: req.systemPrompt },
          { role: 'user', content: req.userPrompt },
        ],
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      return { ok: false, error: `OpenRouter ${res.status}: ${err}` };
    }

    const data = (await res.json()) as {
      choices: { message: { content: string } }[];
      usage: { prompt_tokens: number; completion_tokens: number };
    };

    const text = data.choices?.[0]?.message?.content ?? '';
    return {
      ok: true,
      text,
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
    };
  } catch (err) {
    captureException(err, { tags: { openrouter_error: 'true' } });
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}
