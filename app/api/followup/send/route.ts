/**
 * POST /api/followup/send
 *
 * QStash webhook — fires when a scheduled follow-up step is due.
 *
 * Security: QStash signs every delivery with HMAC-SHA256.
 * We verify the signature using the QSTASH_CURRENT_SIGNING_KEY and
 * QSTASH_NEXT_SIGNING_KEY (Upstash rotates keys; both are valid).
 *
 * On verification failure → 401.
 * On terminal lead status → 200 (no-op, confirms delivery so QStash won't retry).
 * On send success → 200.
 * On send failure → 500 (QStash will retry up to 3 times).
 */
import { NextRequest, NextResponse } from 'next/server';
import { createHmac } from 'crypto';
import { captureException } from '@sentry/node';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { env } from '@/lib/env';
import { sendFollowUpSms } from '@/lib/followup/sender';
import { TERMINAL_STATUSES } from '@/lib/followup/sequences';
import type { FollowUpJobPayload } from '@/lib/followup/schedule';

// ---------------------------------------------------------------------------
// QStash signature verification
// ---------------------------------------------------------------------------

function verifyQStashSignature(req: NextRequest, rawBody: string): boolean {
  const signature = req.headers.get('upstash-signature');
  if (!signature) return false;

  const keys = [env.QSTASH_CURRENT_SIGNING_KEY, env.QSTASH_NEXT_SIGNING_KEY].filter(Boolean);
  if (keys.length === 0) {
    // No signing keys configured — only allow in dev/test
    return process.env.NODE_ENV !== 'production';
  }

  for (const key of keys) {
    const hmac = createHmac('sha256', key).update(rawBody).digest('base64url');
    // QStash signature format: "v1:<base64url>"
    if (signature === `v1:${hmac}`) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function POST(req: NextRequest) {
  const rawBody = await req.text();

  if (!verifyQStashSignature(req, rawBody)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let job: FollowUpJobPayload;
  try {
    job = JSON.parse(rawBody) as FollowUpJobPayload;
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const payload = await getPayload({ config });

  // Check lead still active — don't message won/lost/spam leads
  let lead: Record<string, unknown>;
  try {
    lead = (await (payload as any).findByID({
      collection: 'leads',
      id: job.leadId,
      overrideAccess: true,
    })) as Record<string, unknown>;
  } catch (err) {
    captureException(err, { tags: { followup_error: 'lead_lookup', leadId: job.leadId } });
    return NextResponse.json({ error: 'Lead not found' }, { status: 200 }); // 200 — don't retry
  }

  const status = lead?.status as string | undefined;
  if (status && TERMINAL_STATUSES.has(status)) {
    // Lead is closed — confirm delivery so QStash doesn't retry
    return NextResponse.json({ skipped: true, reason: `lead status is ${status}` });
  }

  // Confirm tenant isolation — lead must belong to the expected tenant
  const leadTenantId = String((lead?.tenant as { id?: unknown } | null)?.id ?? lead?.tenant ?? '');
  if (leadTenantId !== job.tenantId) {
    captureException(new Error('Follow-up tenant mismatch'), {
      tags: { followup_error: 'tenant_mismatch', leadId: job.leadId },
    });
    return NextResponse.json({ error: 'Tenant mismatch' }, { status: 200 }); // 200 — don't retry
  }

  // Send the message
  if (job.channel === 'sms') {
    const phone = lead?.phone as string | undefined;
    if (!phone) {
      return NextResponse.json({ skipped: true, reason: 'no phone on lead' });
    }
    await sendFollowUpSms({ job, customerPhone: phone });
  }
  // email channel: wired when Resend is configured — skip silently for now

  return NextResponse.json({ ok: true, step: job.stepNumber });
}
