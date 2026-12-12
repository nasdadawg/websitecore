/**
 * M16 — Follow-up sequence scheduler.
 *
 * Uses QStash to schedule each follow-up step at the right delay.
 * QStash delivers a webhook to /api/followup/send at the right time.
 *
 * scheduleSequence() is called once after a new lead is created.
 * It enqueues all steps upfront — QStash holds them until their time.
 *
 * Each enqueued message carries enough context to:
 *   1. Look up the lead and check it's still active (not won/lost/spam)
 *   2. Load tenant details for the message
 *   3. Send the SMS via Twilio
 */
import { captureException } from '@sentry/node';
import { env } from '@/lib/env';
import { getSequence, type FollowUpContext } from './sequences';

export interface ScheduleInput {
  leadId: string;
  tenantId: string;
  niche: string;
  context: FollowUpContext;
}

export interface FollowUpJobPayload {
  leadId: string;
  tenantId: string;
  stepNumber: number;
  channel: 'sms' | 'email';
  niche: string;
  context: FollowUpContext;
  scheduledFor: string; // ISO timestamp for logging
}

const QSTASH_BASE = 'https://qstash.upstash.io/v2';

/**
 * Schedule the entire follow-up sequence for a lead.
 * Each step is enqueued independently to QStash with the correct delay.
 * Returns array of QStash message IDs (for logging/debugging).
 * Never throws — errors are captured to Sentry and logged.
 */
export async function scheduleFollowUpSequence(input: ScheduleInput): Promise<string[]> {
  if (!env.QSTASH_TOKEN) {
    captureException(new Error('QSTASH_TOKEN not configured — follow-up sequence not scheduled'), {
      tags: { followup_error: 'no_qstash_token', leadId: input.leadId },
    });
    return [];
  }

  const steps = getSequence(input.niche);
  const callbackUrl = `${env.APP_URL}/api/followup/send`;

  if (!callbackUrl.startsWith('http')) {
    captureException(new Error(`APP_URL not set — follow-up sequence not scheduled for lead ${input.leadId}`), {
      tags: { followup_error: 'no_app_url' },
    });
    return [];
  }

  const messageIds: string[] = [];
  let cumulativeDelay = 0;

  for (const step of steps) {
    cumulativeDelay += step.delaySeconds;

    const payload: FollowUpJobPayload = {
      leadId: input.leadId,
      tenantId: input.tenantId,
      stepNumber: step.stepNumber,
      channel: step.channel,
      niche: input.niche,
      context: input.context,
      scheduledFor: new Date(Date.now() + cumulativeDelay * 1000).toISOString(),
    };

    try {
      const res = await fetch(`${QSTASH_BASE}/publish/${encodeURIComponent(callbackUrl)}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.QSTASH_TOKEN}`,
          'Content-Type': 'application/json',
          'Upstash-Delay': `${cumulativeDelay}s`,
          // Idempotency: same lead+step never double-sends if re-enqueued
          'Upstash-Deduplication-Id': `followup-${input.leadId}-step${step.stepNumber}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.text();
        captureException(new Error(`QStash enqueue failed for step ${step.stepNumber}: ${err}`), {
          tags: { followup_error: 'qstash_enqueue', leadId: input.leadId, step: String(step.stepNumber) },
        });
        continue;
      }

      const data = (await res.json()) as { messageId?: string };
      if (data.messageId) messageIds.push(data.messageId);
    } catch (err) {
      captureException(err, {
        tags: { followup_error: 'qstash_enqueue', leadId: input.leadId, step: String(step.stepNumber) },
      });
    }
  }

  return messageIds;
}
