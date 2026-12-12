/**
 * M12 — AI tools proxy route.
 * POST /api/tools/[tool]
 *
 * Flow:
 *   1. Auth: Authorization: Bearer <site-secret>
 *   2. resolveTool → validates tenant, tool enabled, looks up endpoint
 *   3. Routes to Fal.ai (image) or OpenRouter (text) based on tool type
 *   4. Logs usage to tool-usage collection (fire-and-forget)
 *   5. Returns { imageUrl } or { text } or error
 *
 * Never exposes FAL_KEY or OPENROUTER_API_KEY to the client.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import { captureException } from '@sentry/node';
import config from '@/payload.config';
import { resolveTool } from '@/lib/tools/resolve-tool';
import { runFalModel } from '@/lib/fal';
import { callOpenRouter } from '@/lib/openrouter';

export const runtime = 'nodejs';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ tool: string }> },
) {
  const { tool: toolSlug } = await params;

  // 1. Auth via Bearer <site-secret>
  const authHeader = req.headers.get('authorization') ?? '';
  const secret = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!secret) {
    return NextResponse.json({ error: 'Missing Authorization header' }, { status: 401 });
  }

  // 2. Resolve tool (validates tenant + enabled + registry)
  const resolved = await resolveTool(secret, toolSlug);
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
  }

  // 3. Parse request body
  const body = await req.json().catch(() => ({})) as Record<string, unknown>;

  let resultImageUrl: string | null = null;
  let resultText: string | null = null;
  let success = false;
  let errorMessage: string | undefined;
  let falRequestId: string | undefined;

  if (resolved.toolType === 'image') {
    // Image: route to Fal.ai
    const falResult = await runFalModel({
      endpoint: resolved.falEndpoint,
      input: { ...body },
    });

    if (falResult.ok) {
      resultImageUrl = falResult.imageUrl;
      falRequestId = falResult.requestId;
      success = true;
    } else {
      errorMessage = falResult.error;
      falRequestId = falResult.requestId;
    }
  } else if (resolved.toolType === 'text') {
    // Text: route to OpenRouter
    const userPrompt = typeof body.prompt === 'string'
      ? body.prompt
      : JSON.stringify(body);

    const orResult = await callOpenRouter({
      model: resolved.openrouterModel || 'google/gemini-flash-1.5',
      systemPrompt: resolved.defaultPrompt || 'You are a helpful assistant.',
      userPrompt,
    });

    if (orResult.ok) {
      resultText = orResult.text;
      success = true;
    } else {
      errorMessage = orResult.error;
    }
  } else {
    return NextResponse.json(
      { error: `Tool type '${resolved.toolType}' not handled by this route` },
      { status: 400 },
    );
  }

  // 4. Log usage (fire-and-forget — never blocks the response)
  logUsage({
    tenantId: resolved.tenantId,
    toolSlug,
    costCents: success ? Math.round(resolved.estCostHundredthsCent / 100) : 0,
    success,
    errorMessage,
    falRequestId,
    inputSummary: summarizeInput(body),
  }).catch((err) => captureException(err, { tags: { usage_log_error: 'true' } }));

  // 5. Return result or error
  if (!success) {
    return NextResponse.json({ error: errorMessage ?? 'Tool call failed' }, { status: 502 });
  }

  if (resultImageUrl) {
    return NextResponse.json({ imageUrl: resultImageUrl });
  }
  return NextResponse.json({ text: resultText });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

interface UsageLog {
  tenantId: string;
  toolSlug: string;
  costCents: number;
  success: boolean;
  errorMessage?: string;
  falRequestId?: string;
  inputSummary?: string;
}

async function logUsage(data: UsageLog): Promise<void> {
  try {
    const payload = await getPayload({ config });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (payload as any).create({
      collection: 'tool-usage',
      data: {
        tenant: data.tenantId,
        toolSlug: data.toolSlug,
        costCents: data.costCents,
        success: data.success,
        errorMessage: data.errorMessage,
        falRequestId: data.falRequestId,
        inputSummary: data.inputSummary,
        createdAt: new Date().toISOString(),
      },
      overrideAccess: true,
    });
  } catch {
    // Non-critical — don't throw
  }
}

/** No PII — summarize file type and rough size only */
function summarizeInput(body: Record<string, unknown>): string {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(body)) {
    if (typeof v === 'string' && v.startsWith('data:')) {
      const mime = v.slice(5, v.indexOf(';'));
      const sizeKb = Math.round(v.length * 0.75 / 1024);
      parts.push(`${k}=${mime}(${sizeKb}kb)`);
    } else if (typeof v === 'string' && (v.startsWith('http://') || v.startsWith('https://'))) {
      parts.push(`${k}=url`);
    } else if (typeof v === 'string') {
      parts.push(`${k}=${v.slice(0, 30)}`);
    }
  }
  return parts.join(' ') || 'no-input';
}
