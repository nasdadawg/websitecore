import { NextResponse } from 'next/server';
import { z } from 'zod';

const COPY_TYPES = ['headline', 'hero', 'service', 'review-request', 'follow-up-sms', 'email-subject', 'cta'] as const;

const schema = z.object({
  type: z.enum(COPY_TYPES),
  context: z.object({
    businessName: z.string(),
    niche:        z.string().optional(),
    city:         z.string().optional(),
    service:      z.string().optional(),
    tone:         z.enum(['professional', 'casual', 'urgent', 'friendly']).optional().default('professional'),
    keywords:     z.array(z.string()).optional(),
  }),
});

const PROMPTS: Record<typeof COPY_TYPES[number], (ctx: z.infer<typeof schema>['context']) => string> = {
  headline: (ctx) =>
    `Write 3 punchy homepage headlines (max 10 words each) for a ${ctx.niche ?? 'local service'} business called "${ctx.businessName}" in ${ctx.city ?? 'their city'}. No em dashes. No filler adjectives. Output as a JSON array of strings.`,

  hero: (ctx) =>
    `Write a homepage hero section for "${ctx.businessName}" — a ${ctx.niche ?? 'local service'} company in ${ctx.city ?? 'the area'}. Include: H1 (max 8 words), subheadline (max 20 words), primary CTA text. JSON: { h1, sub, cta }. No em dashes.`,

  service: (ctx) =>
    `Write a 60-word service description for "${ctx.service ?? 'this service'}" offered by "${ctx.businessName}". Focus on outcome, not process. No em dashes. No adjective filler. Plain text.`,

  'review-request': (ctx) =>
    `Write 3 SMS review request messages (max 160 chars each) for "${ctx.businessName}". Friendly, not pushy. No em dashes. Customer name placeholder = {name}. JSON array of strings.`,

  'follow-up-sms': (ctx) =>
    `Write Day 1, Day 3, and Day 7 follow-up SMS messages for a lead who filled out the contact form for "${ctx.businessName}" (${ctx.niche ?? 'local service'}, ${ctx.city ?? ''}). Keep each under 160 chars. No em dashes. JSON: { day1, day3, day7 }.`,

  'email-subject': (ctx) =>
    `Write 5 email subject lines for "${ctx.businessName}" — ${ctx.niche ?? 'local service'} in ${ctx.city ?? 'their city'}. Each under 50 chars. No clickbait. JSON array of strings.`,

  cta: (ctx) =>
    `Write 5 CTA button labels for a ${ctx.niche ?? 'local service'} website (${ctx.businessName}). Each max 4 words. Action-oriented, specific. JSON array of strings.`,
};

/**
 * M20 — OpenRouter text/copy generation endpoint.
 * Auth: Bearer site-secret.
 * Body: { type, context }
 * Returns: { result } — raw string or parsed JSON depending on type.
 */
export async function POST(req: Request) {
  const auth   = req.headers.get('authorization') ?? '';
  const secret = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;

  if (!secret || !process.env.OPENROUTER_API_KEY) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { type, context } = parsed.data;
  const prompt = PROMPTS[type](context);

  try {
    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.OPENROUTER_API_KEY}`,
        'HTTP-Referer': process.env.NEXT_PUBLIC_BACKEND_URL ?? 'https://cantclone.net',
        'X-Title': 'CANTCLONE copy engine',
      },
      body: JSON.stringify({
        model: 'anthropic/claude-sonnet-4-5',
        max_tokens: 512,
        messages: [
          {
            role: 'system',
            content: 'You are a direct response copywriter for local service businesses. Write exactly what is asked. Output only valid JSON when asked for JSON. Never add explanations or preamble.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error('[ai/copy] OpenRouter error:', err);
      return NextResponse.json({ error: 'Copy generation failed' }, { status: 502 });
    }

    const data = await response.json() as { choices: Array<{ message: { content: string } }> };
    const raw = data.choices?.[0]?.message?.content ?? '';

    // Try to parse as JSON for structured types; fall back to string
    let result: unknown = raw;
    try { result = JSON.parse(raw); } catch { /* plain text types */ }

    return NextResponse.json({ result });
  } catch (err) {
    console.error('[ai/copy] fetch error:', err);
    return NextResponse.json({ error: 'Copy generation failed' }, { status: 502 });
  }
}
