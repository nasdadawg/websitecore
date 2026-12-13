import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import twilio from 'twilio';

/**
 * M20 — Twilio incoming SMS webhook.
 * Twilio POSTs here whenever someone replies to our number.
 * 1. Validate Twilio signature (security).
 * 2. Find the lead by matching phone number.
 * 3. Store the inbound message in Messages collection.
 * 4. Respond with TwiML (200 + empty response = no auto-reply).
 */
export async function POST(req: Request) {
  // Twilio posts as application/x-www-form-urlencoded
  const formData = await req.formData();
  const from    = formData.get('From')    as string;
  const to      = formData.get('To')      as string;
  const body    = formData.get('Body')    as string;
  const smsSid  = formData.get('SmsSid')  as string;

  // Validate Twilio request signature
  const authToken  = process.env.TWILIO_AUTH_TOKEN ?? '';
  const signature  = req.headers.get('x-twilio-signature') ?? '';
  const url        = `${process.env.NEXT_PUBLIC_BACKEND_URL}/api/sms/inbound`;

  const params: Record<string, string> = {};
  for (const [k, v] of formData.entries()) params[k] = v as string;

  const valid = twilio.validateRequest(authToken, signature, url, params);
  if (!valid && process.env.NODE_ENV === 'production') {
    return new Response('<Response/>', { status: 403, headers: { 'Content-Type': 'text/xml' } });
  }

  if (!from || !body) {
    return new Response('<Response/>', { status: 200, headers: { 'Content-Type': 'text/xml' } });
  }

  const payload = await getPayload({ config });

  // Normalize phone for matching (strip non-digits except leading +)
  const normalizePhone = (p: string) => p.replace(/[^\d+]/g, '');
  const fromNorm = normalizePhone(from);

  // Find the most recent lead matching this phone
  let leadId: string | undefined;
  try {
    const leads = await payload.find({
      collection: 'leads',
      where: { phone: { like: fromNorm.replace('+1', '') } },
      limit: 1,
      sort: '-createdAt',
      overrideAccess: true,
    });
    if (leads.docs.length > 0) {
      leadId = String(leads.docs[0]!.id);
      // Also get tenant from lead for multi-tenant scoping
      const tenantId = (leads.docs[0] as { tenant?: { id?: string } | string })?.tenant;
      const tid = typeof tenantId === 'object' ? tenantId?.id : tenantId;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (payload.create as any)({
        collection: 'messages',
        data: {
          lead: leadId,
          tenant: tid,
          direction: 'inbound',
          body,
          from,
          to,
          twilioSid: smsSid,
          status: 'received',
        },
        overrideAccess: true,
      });
    }
  } catch (err) {
    console.error('[sms/inbound] error:', err);
  }

  // Always return valid TwiML — no auto-reply
  return new Response('<Response/>', {
    status: 200,
    headers: { 'Content-Type': 'text/xml' },
  });
}
