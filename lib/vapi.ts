/**
 * M15 — VAPI voice follow-up for real estate leads.
 *
 * initiateLeadCall():
 *   POST https://api.vapi.ai/call/phone
 *   Fires an AI voice call within seconds of a new lead coming in.
 *   Script: introduce agent, confirm interest, offer to book showing.
 *
 * getCallStatus():
 *   GET https://api.vapi.ai/call/:id
 *   Returns current call status for status polling / LeadEvents log.
 *
 * Only triggers when:
 *   - tenant.niche === 'real_estate'
 *   - 'voice-followup' in tenant.enabledTools
 *   - lead.phone is a valid E.164 number
 */
import { captureException } from '@sentry/node';
import { env } from '@/lib/env';

const VAPI_BASE = 'https://api.vapi.ai';

export interface VapiCallInput {
  customerPhone: string;  // E.164
  customerName: string;
  agentName: string;      // Business name / agent name
  niche?: string;         // 'contractor' | 'auto' | 'real_estate' — tailors the script
  propertyAddress?: string;
}

export type VapiCallResult =
  | { ok: true; callId: string }
  | { ok: false; error: string };

export type VapiCallStatus =
  | 'queued'
  | 'ringing'
  | 'in-progress'
  | 'forwarding'
  | 'ended'
  | 'failed';

export type VapiStatusResult =
  | { ok: true; status: VapiCallStatus; duration?: number }
  | { ok: false; error: string };

/**
 * Initiate an AI voice follow-up call.
 * Returns the VAPI call ID immediately — call may still be connecting.
 */
export async function initiateLeadCall(input: VapiCallInput): Promise<VapiCallResult> {
  if (!env.VAPI_API_KEY) {
    return { ok: false, error: 'VAPI_API_KEY not configured' };
  }

  // Validate E.164 — don't attempt call on bad numbers
  if (!input.customerPhone.match(/^\+[1-9]\d{7,14}$/)) {
    return { ok: false, error: `Invalid phone number format: ${input.customerPhone}` };
  }

  const script = buildScript(input);

  try {
    const res = await fetch(`${VAPI_BASE}/call/phone`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.VAPI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        phoneNumberId: null, // uses VAPI default outbound number; swap for custom number ID
        customer: {
          number: input.customerPhone,
          name: input.customerName,
        },
        assistant: {
          firstMessage: buildFirstMessage(input),
          model: {
            provider: 'openai',
            model: 'gpt-4o-mini',
            systemPrompt: script,
          },
          voice: {
            provider: 'openai',
            voiceId: 'alloy',
          },
          recordingEnabled: false,
          endCallMessage: 'Thanks for your time! Someone from our team will follow up with you soon. Have a great day.',
          endCallFunctionEnabled: true,
          maxDurationSeconds: 300, // 5 min cap
        },
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      captureException(new Error(`VAPI ${res.status}: ${err}`), {
        tags: { vapi_error: 'initiate_call' },
      });
      return { ok: false, error: `VAPI ${res.status}: ${err}` };
    }

    const data = (await res.json()) as { id: string };
    return { ok: true, callId: data.id };
  } catch (err) {
    captureException(err, { tags: { vapi_error: 'initiate_call' } });
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// ---------------------------------------------------------------------------
// Script builder — niche-aware
// ---------------------------------------------------------------------------

function buildScript(input: VapiCallInput): string {
  const name = input.agentName;
  const customer = input.customerName;

  switch (input.niche) {
    case 'contractor':
      return (
        `You are a friendly scheduling assistant calling on behalf of ${name}, a local home service contractor. ` +
        `${customer} just submitted a job inquiry. ` +
        `Your goals: (1) confirm what type of work they need, (2) get a rough sense of urgency and timeline, ` +
        `(3) offer to schedule a free estimate or callback with the owner. ` +
        `Keep it under 3 minutes. Be professional, not pushy. ` +
        `If they ask for a price, say the owner will give an exact quote at the estimate. ` +
        `Do not make up details about the company's availability or pricing.`
      );

    case 'auto':
      return (
        `You are a friendly scheduling assistant calling on behalf of ${name}, a local auto service business. ` +
        `${customer} just submitted a service inquiry. ` +
        `Your goals: (1) confirm what service they need (detail, repair, tint, wrap, etc.), ` +
        `(2) get their vehicle type, (3) offer to schedule a drop-off or get them a quote. ` +
        `Keep it under 3 minutes. Be casual and helpful. ` +
        `If they ask for pricing, say you can get them an exact number once you know the vehicle. ` +
        `Do not make up turnaround times or specific prices.`
      );

    case 'real_estate':
    default:
      return (
        `You are a helpful real estate assistant calling on behalf of ${name}. ` +
        `${customer} recently submitted a property inquiry` +
        (input.propertyAddress ? ` regarding ${input.propertyAddress}` : '') + `. ` +
        `Your goals: (1) confirm their interest and timeline, (2) answer basic questions, ` +
        `(3) offer to schedule a showing or a callback with the agent. ` +
        `Be friendly, professional, and brief. Do not make up property details you don't know.`
      );
  }
}

function buildFirstMessage(input: VapiCallInput): string {
  const name = input.agentName;
  const customer = input.customerName;

  switch (input.niche) {
    case 'contractor':
      return `Hi ${customer}, this is an assistant calling from ${name}. You just reached out about a home project — is now a good time for a quick 2-minute chat?`;
    case 'auto':
      return `Hi ${customer}, this is an assistant from ${name}. You just submitted a service request — got about 2 minutes to confirm the details?`;
    case 'real_estate':
    default:
      return `Hi ${customer}, this is an assistant calling from ${name}. You just submitted a property inquiry — is now a good time for a quick 2-minute chat?`;
  }
}

/** Poll a VAPI call status */
export async function getCallStatus(callId: string): Promise<VapiStatusResult> {
  if (!env.VAPI_API_KEY) {
    return { ok: false, error: 'VAPI_API_KEY not configured' };
  }

  try {
    const res = await fetch(`${VAPI_BASE}/call/${callId}`, {
      headers: { Authorization: `Bearer ${env.VAPI_API_KEY}` },
    });

    if (!res.ok) {
      return { ok: false, error: `VAPI status ${res.status}` };
    }

    const data = (await res.json()) as { status: VapiCallStatus; endedAt?: string; startedAt?: string };
    let duration: number | undefined;

    if (data.startedAt && data.endedAt) {
      duration = Math.round(
        (new Date(data.endedAt).getTime() - new Date(data.startedAt).getTime()) / 1000,
      );
    }

    return { ok: true, status: data.status, duration };
  } catch (err) {
    captureException(err, { tags: { vapi_error: 'get_status' } });
    return { ok: false, error: String(err) };
  }
}
