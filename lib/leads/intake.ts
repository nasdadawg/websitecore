/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Payload } from 'payload';
import { LeadIntakeSchema } from './schema';
import { resolveTenantFromSecret, type ResolvedTenant } from './resolve-tenant';
import { initiateLeadCall } from '@/lib/vapi';
import { scheduleFollowUpSequence } from '@/lib/followup/schedule';
import { captureException } from '@sentry/node';

export type IntakeInput = {
  secret: string | null;
  idempotencyKey: string | null;
  body: unknown;
};

export type IntakeResult =
  | { status: 202; success: true; lead: any; resolved: ResolvedTenant; deduplicated: boolean }
  | { status: 400 | 401; error: string; issues?: unknown };

/**
 * Core lead intake, exactly per API-CONTRACT.md:
 *   1. Validate payload (Zod) → 400
 *   2. Resolve tenant from bearer secret → 401
 *   3. Idempotency (X-Idempotency-Key) → duplicate returns original 202
 *   4. Write the lead (saved before any optional action)
 *
 * The owner notification runs AFTER the 202 response (see the route handler).
 */
export async function intakeLead(payload: Payload, input: IntakeInput): Promise<IntakeResult> {
  // 1. Validate payload → 400
  const parsed = LeadIntakeSchema.safeParse(input.body);
  if (!parsed.success) {
    return {
      status: 400,
      error: 'Invalid lead payload',
      issues: parsed.error.flatten().fieldErrors,
    };
  }

  // 2. Resolve tenant from secret → 401
  const resolved = await resolveTenantFromSecret(payload, input.secret);
  if (!resolved) {
    return { status: 401, error: 'Invalid or missing site secret' };
  }

  // 3. Idempotency → duplicate returns the original 202
  if (input.idempotencyKey) {
    const { docs } = await payload.find({
      collection: 'leads',
      where: { idempotencyKey: { equals: input.idempotencyKey } },
      overrideAccess: true,
      limit: 1,
    });
    if (docs.length > 0) {
      return { status: 202, success: true, lead: docs[0], resolved, deduplicated: true };
    }
  }

  // 4. Write the lead
  const lead = await payload.create({
    collection: 'leads',
    data: {
      tenant: resolved.tenant.id,
      site: resolved.site.id,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email,
      message: parsed.data.message,
      idempotencyKey: input.idempotencyKey,
      status: 'new',
    },
    overrideAccess: true,
  });

  // M15 — VAPI voice follow-up (fire-and-forget, all niches)
  void triggerVoiceFollowupIfApplicable(payload, String(lead.id), resolved, parsed.data);

  // M16 — Schedule SMS follow-up sequence via QStash (fire-and-forget)
  void scheduleFollowUpSequence({
    leadId: String(lead.id),
    tenantId: String(resolved.tenant.id),
    niche: (resolved.tenant as any).niche ?? 'contractor',
    context: {
      customerName: parsed.data.name,
      businessName: String(resolved.tenant.name),
      serviceType: undefined, // future: extract from message via AI
      niche: (resolved.tenant as any).niche ?? 'contractor',
    },
  }).catch((err) => {
    captureException(err, { tags: { followup_error: 'schedule_sequence', leadId: String(lead.id) } });
  });

  return { status: 202, success: true, lead, resolved, deduplicated: false };
}

// ---------------------------------------------------------------------------
// M15 — Voice follow-up helper (non-blocking, never throws to caller)
// ---------------------------------------------------------------------------

async function triggerVoiceFollowupIfApplicable(
  payload: Payload,
  leadId: string,
  resolved: ResolvedTenant,
  leadData: { name?: string | null; phone?: string | null },
): Promise<void> {
  try {
    const tenant = await payload.findByID({
      collection: 'tenants',
      id: resolved.tenant.id,
      overrideAccess: true,
    });

    const niche = (tenant as any).niche as string | null;
    const enabledTools = ((tenant as any).enabledTools as string[] | null) ?? [];

    // voice-followup works for all niches — speed-to-lead matters for
    // roofers, auto shops, and real estate agents equally
    if (!enabledTools.includes('voice-followup')) return;
    if (!leadData.phone) return;

    const result = await initiateLeadCall({
      customerPhone: leadData.phone,
      customerName: leadData.name ?? 'there',
      agentName: tenant.name as string,
      niche: niche ?? 'contractor',
    });

    if (result.ok) {
      // Log VAPI call ID back onto the lead
      await payload.update({
        collection: 'leads',
        id: leadId,
        data: { vapiCallId: result.callId } as never,
        overrideAccess: true,
      });
    } else {
      captureException(new Error(`VAPI follow-up failed: ${result.error}`), {
        tags: { vapi_error: 'intake_trigger', leadId },
      });
    }
  } catch (err) {
    captureException(err, { tags: { vapi_error: 'intake_trigger', leadId } });
  }
}
