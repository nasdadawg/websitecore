/**
 * M12 — Fal.ai client wrapper.
 *
 * All image generation goes through here. One key (FAL_KEY), one SDK.
 * Models used:
 *   headshots        → fal-ai/image-apps-v2/headshot-photo        ~$0.04/img
 *   before-after     → fal-ai/image-apps-v2/photo-restoration      ~$0.03/img
 *   room-redesign    → fal-ai/flux-2-lora-gallery/apartment-staging ~$0.05/img
 *   renovation-viz   → fal-ai/flux-2-lora-gallery/apartment-staging ~$0.05/img
 *   car-bg-removal   → fal-ai/birefnet/v2                          ~$0.01/img
 *   car-composite    → fal-ai/flux-pro/v1.1-ultra                  ~$0.06/img
 *   virtual-staging  → fal-ai/flux-2-lora-gallery/apartment-staging ~$0.05/img
 *   upscale          → fal-ai/sima-upscaler                        ~$0.02/img
 */
import { fal } from '@fal-ai/client';
import { captureException } from '@sentry/node';
import { env } from '@/lib/env';

// Configure once at import time
fal.config({ credentials: env.FAL_KEY });

export interface FalRequest {
  endpoint: string;
  input: Record<string, unknown>;
}

export type FalResult =
  | { ok: true; imageUrl: string; requestId: string; costCents: number }
  | { ok: false; error: string; requestId?: string };

/**
 * Run a Fal.ai image model and return the first output image URL.
 * Never throws — errors are returned as { ok: false }.
 */
export async function runFalModel(req: FalRequest): Promise<FalResult> {
  if (!env.FAL_KEY) {
    return { ok: false, error: 'FAL_KEY not configured' };
  }

  let requestId: string | undefined;

  try {
    const result = await fal.subscribe(req.endpoint, {
      input: req.input,
      logs: false,
    });

    requestId = result.requestId;

    // Fal.ai returns different output shapes by model — normalize to first image URL
    const data = result.data as Record<string, unknown>;

    const imageUrl =
      (data?.image as { url?: string } | null)?.url ??
      (data?.images as { url: string }[] | null)?.[0]?.url ??
      (data?.output as string | null) ??
      '';

    if (!imageUrl) {
      return {
        ok: false,
        error: 'No image URL in Fal.ai response',
        requestId,
      };
    }

    // Fal.ai doesn't expose per-call cost in the SDK response —
    // we use static estimates from the Tools registry (estCostHundredthsCent).
    // This field is set by the caller after looking up the tool.
    return { ok: true, imageUrl, requestId: requestId ?? '', costCents: 0 };
  } catch (err) {
    captureException(err, {
      tags: { fal_endpoint: req.endpoint, fal_error: 'true' },
      extra: { requestId },
    });
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      requestId,
    };
  }
}
