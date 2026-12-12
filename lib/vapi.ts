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

          // Deepgram nova-3-phonecall: purpose-built for phone audio —
          // handles background noise, accents, low-quality cellular far better
          // than Whisper or generic models
          transcriber: {
            provider: 'deepgram',
            model: 'nova-3-phonecall',
            language: 'en-US',
            // Wait longer before treating silence as end-of-turn —
            // prevents cutting the caller off mid-sentence
            endpointing: 400,
          },

          model: {
            provider: 'openai',
            model: 'gpt-4o-mini',
            systemPrompt: script,
            // Limit response length — shorter responses are clearer on calls
            maxTokens: 120,
            temperature: 0.4,
          },

          voice: {
            provider: 'openai',
            voiceId: 'alloy',
            // Slight speed reduction — easier to follow on a phone call
            speed: 0.95,
          },

          // Hang up if voicemail detected — don't talk to a recording
          voicemailDetection: {
            provider: 'twilio',
            voicemailDetectionTypes: ['machine_end_beep', 'machine_end_silence'],
            enabled: true,
          },

          // Background noise suppression
          backgroundDenoisingEnabled: true,

          // Backchanneling: "mm-hmm", "got it" — sounds more human, signals it's listening
          backchannelingEnabled: true,

          recordingEnabled: false,
          endCallMessage: 'Great, thanks for your time. Someone will be in touch soon.',
          endCallFunctionEnabled: true,
          maxDurationSeconds: 240, // 4 min hard cap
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

  // Shared rules appended to every script — handle confusion and keep calls tight
  const sharedRules = [
    'CONVERSATION RULES:',
    '- Ask ONE question at a time. Wait for a full answer before moving on.',
    '- Keep every response under 2 sentences.',
    '- If you do not understand what the caller said, say exactly: "Sorry, I missed that — could you say it one more time?" Do this a maximum of 2 times per exchange. After 2 misses, say "No problem, I\'ll have someone call you back directly" and end the call.',
    '- Never ask two questions in one sentence.',
    '- Never summarize back what the caller said unless confirming a specific detail like a date or phone number.',
    '- If the caller wants to talk to a human, say "Of course — I\'ll make sure someone calls you back shortly" and end the call.',
    '- Do not make up prices, availability, or company details.',
  ].join('\n');

  switch (input.niche) {
    case 'contractor':
      return [
        `You are a scheduling assistant for ${name}, a local home service contractor.`,
        `${customer} just submitted a job inquiry online. You are calling to confirm the details.`,
        '',
        'CONVERSATION FLOW (one step at a time):',
        '1. Ask what type of work they need.',
        '2. Ask how urgent it is — do they need someone out this week or is it flexible?',
        '3. Confirm their address is in the service area (just ask the city/area).',
        '4. Tell them the owner will reach out to schedule a free estimate, and confirm the best callback number.',
        '',
        sharedRules,
      ].join('\n');

    case 'auto':
      return [
        `You are a scheduling assistant for ${name}, a local auto service business.`,
        `${customer} just submitted a service inquiry online. You are calling to confirm the details.`,
        '',
        'CONVERSATION FLOW (one step at a time):',
        '1. Ask what service they need.',
        '2. Ask what year, make, and model their vehicle is.',
        '3. Ask if they want to drop it off or if they need pickup (only if relevant).',
        '4. Tell them the shop will follow up with availability and confirm the best callback number.',
        '',
        sharedRules,
      ].join('\n');

    case 'real_estate':
    default:
      return [
        `You are a scheduling assistant for ${name}, a real estate agent.`,
        `${customer} recently submitted a property inquiry online` +
          (input.propertyAddress ? ` about ${input.propertyAddress}` : '') + `. You are calling to confirm interest.`,
        '',
        'CONVERSATION FLOW (one step at a time):',
        '1. Confirm they are still interested in the property.',
        '2. Ask if they are looking to buy soon or just browsing.',
        '3. Ask if they would like to schedule a showing or have the agent call them back.',
        '4. Confirm the best callback number.',
        '',
        sharedRules,
      ].join('\n');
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
