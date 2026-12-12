/**
 * M16 — Follow-up message sender.
 *
 * Receives a job payload from the QStash webhook and fires the right channel.
 * Currently implements SMS via Twilio. Email via Resend is scaffolded but
 * no-ops until RESEND_API_KEY is wired.
 */
import { captureException } from '@sentry/node';
import { env } from '@/lib/env';
import { getSequence } from './sequences';
import type { FollowUpJobPayload } from './schedule';

interface SendSmsInput {
  job: FollowUpJobPayload;
  customerPhone: string; // E.164 raw phone from lead record
}

export async function sendFollowUpSms({ job, customerPhone }: SendSmsInput): Promise<void> {
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) {
    captureException(
      new Error('Twilio not configured — follow-up SMS not sent'),
      { tags: { followup_error: 'twilio_not_configured', leadId: job.leadId } },
    );
    return;
  }

  // Find the right step template
  const steps = getSequence(job.niche);
  const step = steps.find((s) => s.stepNumber === job.stepNumber);
  if (!step) {
    captureException(
      new Error(`No step ${job.stepNumber} found for niche ${job.niche}`),
      { tags: { followup_error: 'step_not_found', leadId: job.leadId } },
    );
    return;
  }

  const messageBody = step.buildMessage(job.context);

  const url = `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`;
  const params = new URLSearchParams({
    To: customerPhone,
    From: env.TWILIO_FROM_NUMBER,
    Body: messageBody,
  });

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Twilio follow-up SMS failed (step ${job.stepNumber}): ${res.status} ${err}`);
    }
  } catch (err) {
    captureException(err, {
      tags: { followup_error: 'twilio_send', leadId: job.leadId, step: String(job.stepNumber) },
    });
    // Re-throw so QStash gets a 500 and retries
    throw err;
  }
}
