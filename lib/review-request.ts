/**
 * M13 — Review flywheel: SMS review requests via Twilio.
 *
 * triggerReviewRequest():
 *   1. Hash customer phone → check ReviewRequests for sends within 90 days
 *   2. If not sent recently: send Twilio SMS with Google review link
 *   3. Log to ReviewRequests collection
 *
 * Phone numbers are stored as SHA-256 hashes — never raw in the DB.
 * The dedup check uses the hash so it still works without storing PII.
 */
import { createHash } from 'crypto';
import { getPayload } from 'payload';
import { captureException } from '@sentry/node';
import config from '@/payload.config';
import { env } from '@/lib/env';

const TWILIO_BASE = 'https://api.twilio.com/2010-04-01';
const DEDUP_DAYS = 90;

export interface ReviewRequestInput {
  tenantId: string;
  tenantName: string;
  googleReviewLink: string;
  customerPhone: string; // E.164 raw — hashed before storage
  customerName: string;
  leadId?: string;
}

export type ReviewRequestResult =
  | { ok: true; twilioSid: string; skipped: false }
  | { ok: true; skipped: true; reason: string }
  | { ok: false; error: string };

export async function triggerReviewRequest(
  input: ReviewRequestInput,
): Promise<ReviewRequestResult> {
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) {
    return { ok: false, error: 'Twilio not configured — set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER' };
  }

  if (!input.googleReviewLink) {
    return { ok: true, skipped: true, reason: 'No Google review link configured for tenant' };
  }

  const phoneHash = hashPhone(input.customerPhone);
  const payload = await getPayload({ config });

  // 1. Dedup: check if we sent to this phone in the last 90 days
  const cutoff = new Date(Date.now() - DEDUP_DAYS * 24 * 60 * 60 * 1000).toISOString();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const existing = await (payload as any).find({
    collection: 'review-requests',
    where: {
      and: [
        { tenant: { equals: input.tenantId } },
        { customerPhone: { equals: phoneHash } },
        { createdAt: { greater_than: cutoff } },
      ],
    },
    limit: 1,
    overrideAccess: true,
  });

  if (existing.docs?.length > 0) {
    return { ok: true, skipped: true, reason: `Already sent review request within ${DEDUP_DAYS} days` };
  }

  // 2. Send Twilio SMS
  const messageBody =
    `Hi ${input.customerName}, thanks for choosing ${input.tenantName}! ` +
    `We'd love your feedback — it only takes 30 seconds: ${input.googleReviewLink}`;

  const authHeader = Buffer.from(
    `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`,
  ).toString('base64');

  let twilioSid = '';
  let smsStatus: 'sent' | 'failed' = 'sent';

  try {
    const res = await fetch(
      `${TWILIO_BASE}/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          To: input.customerPhone,
          From: env.TWILIO_FROM_NUMBER,
          Body: messageBody,
        }),
      },
    );

    const data = (await res.json()) as { sid?: string; status?: string; message?: string };

    if (!res.ok) {
      smsStatus = 'failed';
      captureException(new Error(`Twilio ${res.status}: ${data.message}`), {
        tags: { twilio_error: 'true' },
      });
    } else {
      twilioSid = data.sid ?? '';
    }
  } catch (err) {
    smsStatus = 'failed';
    captureException(err, { tags: { twilio_error: 'true' } });
  }

  // 3. Log regardless of success (track opted-out phones too)
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (payload as any).create({
      collection: 'review-requests',
      data: {
        tenant: input.tenantId,
        customerPhone: phoneHash,
        customerName: input.customerName,
        status: smsStatus,
        twilioSid,
        lead: input.leadId,
        createdAt: new Date().toISOString(),
      },
      overrideAccess: true,
    });
  } catch (err) {
    captureException(err, { tags: { review_log_error: 'true' } });
  }

  if (smsStatus === 'failed') {
    return { ok: false, error: 'Twilio SMS send failed — see Sentry' };
  }

  return { ok: true, twilioSid, skipped: false };
}

/** SHA-256 hash of E.164 phone — dedup without storing PII */
function hashPhone(phone: string): string {
  return createHash('sha256').update(phone.trim().replace(/\s/g, '')).digest('hex');
}
