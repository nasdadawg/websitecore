import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import twilio from 'twilio';
import { z } from 'zod';

const schema = z.object({
  leadId: z.string(),
  message: z.string().min(1).max(1600),
});

/**
 * M20 — Send outbound SMS from the client portal.
 * Auth: Bearer site-secret (same as leads intake).
 * Body: { leadId, message }
 * Sends via Twilio, stores in Messages collection.
 */
export async function POST(req: Request) {
  const auth   = req.headers.get('authorization') ?? '';
  const secret = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;

  if (!secret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Resolve tenant from site secret
  const payload = await getPayload({ config });
  const sites = await payload.find({
    collection: 'sites',
    where: { secret: { equals: secret } },
    limit: 1,
    overrideAccess: true,
  });

  if (!sites.docs.length) {
    return NextResponse.json({ error: 'Invalid secret' }, { status: 401 });
  }

  const site = sites.docs[0]!;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tenantId: string = typeof site.tenant === 'object' ? ((site.tenant as any)?.id as string) : (site.tenant as unknown as string);

  // Parse body
  let body: unknown;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 }); }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { leadId, message } = parsed.data;

  // Load lead + verify tenant ownership
  const lead = await payload.findByID({
    collection: 'leads',
    id: leadId,
    overrideAccess: true,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const leadTenantId: string = typeof lead.tenant === 'object' ? ((lead.tenant as any)?.id as string) : (lead.tenant as unknown as string);
  if (leadTenantId !== tenantId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  if (!lead.phone) {
    return NextResponse.json({ error: 'Lead has no phone number' }, { status: 400 });
  }

  // Send SMS via Twilio
  const client = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
  let twilioSid: string;
  try {
    // Prefer MessagingServiceSid (handles delivery routing); fall back to From number
    const msgParams: Parameters<typeof client.messages.create>[0] = {
      body: message,
      to: lead.phone,
      ...(process.env.TWILIO_MESSAGING_SERVICE_SID
        ? { messagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID }
        : { from: process.env.TWILIO_FROM_NUMBER! }),
    };
    const msg = await client.messages.create(msgParams);
    twilioSid = msg.sid;
  } catch (err) {
    console.error('[sms/send] Twilio error:', err);
    return NextResponse.json({ error: 'SMS send failed' }, { status: 502 });
  }

  const fromVal = process.env.TWILIO_MESSAGING_SERVICE_SID
    ? `mgSvc:${process.env.TWILIO_MESSAGING_SERVICE_SID}`
    : (process.env.TWILIO_FROM_NUMBER ?? 'unknown');

  // Store in Messages (cast needed until payload generate:types runs with M20 collections)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await (payload.create as any)({
    collection: 'messages',
    data: {
      lead: leadId,
      tenant: tenantId,
      direction: 'outbound',
      body: message,
      from: fromVal,
      to: lead.phone,
      twilioSid,
      status: 'sent',
    },
    overrideAccess: true,
  });

  return NextResponse.json({ success: true, sid: twilioSid });
}
