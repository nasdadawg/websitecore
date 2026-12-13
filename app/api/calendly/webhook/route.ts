import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { createHmac, timingSafeEqual } from 'crypto';

/**
 * M20 — Calendly webhook receiver.
 * Calendly sends events to this endpoint when someone books/cancels.
 *
 * Required env:
 *   CALENDLY_WEBHOOK_SIGNING_KEY — from Calendly developer portal
 *
 * Events handled:
 *   invitee.created  → create Appointment, find or create Lead
 *   invitee.canceled → update Appointment status to 'cancelled'
 */

function verifySignature(payload: string, signature: string, secret: string): boolean {
  try {
    const hmac = createHmac('sha256', secret);
    hmac.update(payload);
    const expected = hmac.digest('hex');
    return timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signingKey = process.env.CALENDLY_WEBHOOK_SIGNING_KEY;

  if (signingKey) {
    const sig = req.headers.get('calendly-webhook-signature') ?? '';
    // Calendly signature format: "t=<timestamp>,v1=<hmac>"
    const v1 = sig.split(',').find(s => s.startsWith('v1='))?.slice(3) ?? '';
    const t  = sig.split(',').find(s => s.startsWith('t='))?.slice(2) ?? '';
    const signedPayload = `${t}.${rawBody}`;

    if (!verifySignature(signedPayload, v1, signingKey)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 403 });
    }
  }

  let event: Record<string, unknown>;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const eventType = event['event'] as string;
  const payload_  = await getPayload({ config });

  if (eventType === 'invitee.created') {
    const payload = event['payload'] as Record<string, unknown>;
    const invitee = payload['invitee'] as Record<string, unknown>;
    const eventObj = payload['event'] as Record<string, unknown>;

    const name  = invitee['name'] as string;
    const email = invitee['email'] as string;
    const phone = (invitee['text_reminder_number'] as string | undefined) ?? '';
    const startTime = eventObj['start_time'] as string;
    const endTime   = eventObj['end_time'] as string;
    const eventUri   = eventObj['uri'] as string;
    const inviteeUri = invitee['uri'] as string;

    // Try to match an existing lead by email or phone
    let leadId: string | undefined;
    let tenantId: string | undefined;

    // Look up by site using Calendly event's URL (simplest: single-tenant fallback)
    // For multi-tenant: embed tenant slug in Calendly's custom question answers
    const questions = (invitee['questions_and_answers'] as Array<{ question: string; answer: string }>) ?? [];
    const tenantSlugAnswer = questions.find(q =>
      q.question.toLowerCase().includes('tenant') || q.question.toLowerCase().includes('site')
    )?.answer;

    if (tenantSlugAnswer) {
      const sites = await payload_.find({
        collection: 'sites',
        where: { slug: { equals: tenantSlugAnswer } },
        limit: 1,
        overrideAccess: true,
      });
      if (sites.docs.length) {
        const siteDoc = sites.docs[0]! as { tenant?: { id?: string } | string | null };
        tenantId = typeof siteDoc.tenant === 'object' ? (siteDoc.tenant as { id?: string })?.id : (siteDoc.tenant as string | undefined);
      }
    }

    // Find or create lead
    if (email || phone) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const existing = await (payload_.find as any)({
        collection: 'leads',
        where: email ? { email: { equals: email } } : { phone: { like: phone.replace(/\D/g, '').slice(-10) } },
        limit: 1,
        overrideAccess: true,
      });

      if (existing?.docs?.length) {
        leadId = String(existing.docs[0].id);
      } else if (tenantId) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const newLead = await (payload_.create as any)({
          collection: 'leads',
          data: { name, email, phone, source: 'calendly', status: 'qualified', tenant: tenantId, site: null },
          overrideAccess: true,
        });
        leadId = String(newLead.id);
      }
    }

    // Create appointment
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (payload_.create as any)({
      collection: 'appointments',
      data: {
        lead: leadId,
        tenant: tenantId,
        calendlyEventUri: eventUri,
        calendlyInviteeUri: inviteeUri,
        startTime,
        endTime,
        inviteeName: name,
        inviteeEmail: email,
        inviteePhone: phone,
        status: 'scheduled',
        source: 'calendly',
      },
      overrideAccess: true,
    });

  } else if (eventType === 'invitee.canceled') {
    const payload = event['payload'] as Record<string, unknown>;
    const eventObj = payload['event'] as Record<string, unknown>;
    const eventUri  = eventObj['uri'] as string;

    // Find the appointment by Calendly event URI and cancel it
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const existing = await (payload_.find as any)({
      collection: 'appointments',
      where: { calendlyEventUri: { equals: eventUri } },
      limit: 1,
      overrideAccess: true,
    });

    if (existing?.docs?.length) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (payload_.update as any)({
        collection: 'appointments',
        id: existing.docs[0].id,
        data: { status: 'cancelled' },
        overrideAccess: true,
      });
    }
  }

  return NextResponse.json({ received: true });
}
