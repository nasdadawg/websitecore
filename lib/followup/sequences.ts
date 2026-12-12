/**
 * M16 — Follow-up sequence definitions.
 *
 * Each niche has a sequence of touches. Every touch has:
 *   - delaySeconds: how long after the PREVIOUS touch to wait
 *   - channel: 'sms' | 'email' (email needs Resend configured)
 *   - buildMessage: fn that returns the message body given context
 *
 * The sequence stops automatically when the lead reaches a terminal
 * status: won | lost | spam.
 *
 * Stopping manually: PATCH /api/leads/[id] with status=won/lost/spam.
 */

export type FollowUpChannel = 'sms' | 'email';

export interface FollowUpContext {
  customerName: string;
  businessName: string;
  serviceType?: string;      // what they inquired about
  niche: string;
}

export interface FollowUpStep {
  stepNumber: number;
  delaySeconds: number;      // delay AFTER previous step (or after lead creation for step 1)
  channel: FollowUpChannel;
  buildMessage: (ctx: FollowUpContext) => string;
  buildSubject?: (ctx: FollowUpContext) => string; // email only
}

// ---------------------------------------------------------------------------
// Contractor sequences
// ---------------------------------------------------------------------------

const CONTRACTOR_SEQUENCE: FollowUpStep[] = [
  {
    stepNumber: 1,
    delaySeconds: 60 * 60 * 24,       // Day 1
    channel: 'sms',
    buildMessage: ({ customerName, businessName, serviceType }) =>
      `Hi ${customerName}, this is ${businessName}. Just checking in on your${serviceType ? ` ${serviceType}` : ''} request. Still need help? Reply YES and we'll get you a free estimate.`,
  },
  {
    stepNumber: 2,
    delaySeconds: 60 * 60 * 24 * 2,   // Day 3 (2 days after step 1)
    channel: 'sms',
    buildMessage: ({ customerName, businessName }) =>
      `Hey ${customerName} — ${businessName} here. We have some openings this week if you're ready to get started. Just reply back and we'll make it happen.`,
  },
  {
    stepNumber: 3,
    delaySeconds: 60 * 60 * 24 * 4,   // Day 7 (4 days after step 2)
    channel: 'sms',
    buildMessage: ({ customerName, businessName }) =>
      `${customerName}, one last check-in from ${businessName}. We're here when you're ready — no pressure. Just reply anytime.`,
  },
];

// ---------------------------------------------------------------------------
// Auto sequences
// ---------------------------------------------------------------------------

const AUTO_SEQUENCE: FollowUpStep[] = [
  {
    stepNumber: 1,
    delaySeconds: 60 * 60 * 24,       // Day 1
    channel: 'sms',
    buildMessage: ({ customerName, businessName, serviceType }) =>
      `Hey ${customerName}, ${businessName} here. Following up on your${serviceType ? ` ${serviceType}` : ' service'} request. Still interested? We can usually get you in this week.`,
  },
  {
    stepNumber: 2,
    delaySeconds: 60 * 60 * 24 * 2,   // Day 3
    channel: 'sms',
    buildMessage: ({ customerName, businessName }) =>
      `Hi ${customerName} — ${businessName}. We've got availability if you want to drop by. Reply back or just show up — we'll take care of you.`,
  },
  {
    stepNumber: 3,
    delaySeconds: 60 * 60 * 24 * 4,   // Day 7
    channel: 'sms',
    buildMessage: ({ customerName, businessName }) =>
      `Last one from ${businessName}, ${customerName}. We're here when your ride needs some love. Hit us up anytime. 🤙`,
  },
];

// ---------------------------------------------------------------------------
// Real estate sequences
// ---------------------------------------------------------------------------

const REAL_ESTATE_SEQUENCE: FollowUpStep[] = [
  {
    stepNumber: 1,
    delaySeconds: 60 * 60 * 24,       // Day 1
    channel: 'sms',
    buildMessage: ({ customerName, businessName, serviceType }) =>
      `Hi ${customerName}, this is ${businessName}. Just following up on your inquiry${serviceType ? ` about ${serviceType}` : ''}. Any questions I can answer? Happy to set up a quick showing.`,
  },
  {
    stepNumber: 2,
    delaySeconds: 60 * 60 * 24 * 2,   // Day 3
    channel: 'sms',
    buildMessage: ({ customerName, businessName }) =>
      `Hey ${customerName} — ${businessName} here. Market moves fast. Want me to send you a few options in your range? Takes 2 minutes.`,
  },
  {
    stepNumber: 3,
    delaySeconds: 60 * 60 * 24 * 4,   // Day 7
    channel: 'sms',
    buildMessage: ({ customerName, businessName }) =>
      `Hi ${customerName}, one more from ${businessName}. No rush — just wanted you to know I'm here when the timing's right. Feel free to reach out anytime.`,
  },
  {
    stepNumber: 4,
    delaySeconds: 60 * 60 * 24 * 7,   // Day 14
    channel: 'sms',
    buildMessage: ({ customerName, businessName }) =>
      `${customerName}, last message from ${businessName}. If you're ever ready to explore your options, I'm one text away. Take care!`,
  },
];

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

export const SEQUENCES: Record<string, FollowUpStep[]> = {
  contractor: CONTRACTOR_SEQUENCE,
  auto: AUTO_SEQUENCE,
  real_estate: REAL_ESTATE_SEQUENCE,
};

export function getSequence(niche: string): FollowUpStep[] {
  return SEQUENCES[niche] ?? CONTRACTOR_SEQUENCE;
}

/** Terminal statuses — stop all further follow-ups */
export const TERMINAL_STATUSES = new Set(['won', 'lost', 'spam']);
