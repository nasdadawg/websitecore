import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { z } from 'zod';

/**
 * POST /api/book
 * Public booking endpoint — no auth required.
 * Creates a Lead (or matches existing) + Appointment directly in Payload.
 *
 * Body: { tenantSlug, name, phone, email?, service?, date (YYYY-MM-DD), time (HH:MM), notes? }
 */

const schema = z.object({
  tenantSlug: z.string().min(1),
  name:       z.string().min(1).max(120),
  phone:      z.string().min(7).max(30),
  email:      z.string().email().optional().or(z.literal('')),
  service:    z.string().max(120).optional(),
  date:       z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time:       z.string().regex(/^\d{2}:\d{2}$/),
  notes:      z.string().max(500).optional(),
});

export async function POST(req: Request) {
  let body: unknown;
  try { body = await req.json(); } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { tenantSlug, name, phone, email, service, date, time, notes } = parsed.data;

  const payload = await getPayload({ config });

  // Resolve tenant by slug
  const tenantRes = await payload.find({
    collection: 'tenants',
    where: { slug: { equals: tenantSlug } },
    limit: 1,
    overrideAccess: true,
  });

  if (!tenantRes.docs.length) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
  }

  const tenant = tenantRes.docs[0]!;
  const tenantId = String(tenant.id);

  // Build start/end times
  const startTime = new Date(`${date}T${time}:00`);
  const endTime   = new Date(startTime.getTime() + 60 * 60 * 1000); // +1 hour

  // Check for slot conflict
  const conflict = await (payload.find as any)({
    collection: 'appointments',
    where: {
      and: [
        { tenant:    { equals: tenantId } },
        { startTime: { equals: startTime.toISOString() } },
        { status:    { not_equals: 'cancelled' } },
      ],
    },
    limit: 1,
    overrideAccess: true,
  });

  if (conflict.docs.length > 0) {
    return NextResponse.json({ error: 'That time slot is already booked. Please choose another.' }, { status: 409 });
  }

  // Find or create lead by phone
  const normalPhone = phone.replace(/\D/g, '').slice(-10);
  const existingLeads = await payload.find({
    collection: 'leads',
    where: {
      and: [
        { tenant: { equals: tenantId } },
        { phone:  { like: normalPhone } },
      ],
    },
    limit: 1,
    overrideAccess: true,
  });

  let leadId: string;

  if (existingLeads.docs.length > 0) {
    leadId = String(existingLeads.docs[0]!.id);
  } else {
    const newLead = await payload.create({
      collection: 'leads',
      data: {
        tenant:  tenantId,
        name,
        phone,
        email:   email || undefined,
        status:  'qualified',
        source:  'website',
        notes:   service ? `Booked: ${service}` : undefined,
      } as any,
      overrideAccess: true,
    });
    leadId = String(newLead.id);
  }

  // Create appointment
  await (payload.create as any)({
    collection: 'appointments',
    data: {
      tenant:        tenantId,
      lead:          leadId,
      startTime:     startTime.toISOString(),
      endTime:       endTime.toISOString(),
      inviteeName:   name,
      inviteeEmail:  email || undefined,
      inviteePhone:  phone,
      service:       service || undefined,
      notes:         notes || undefined,
      status:        'scheduled',
      source:        'website',
    },
    overrideAccess: true,
  });

  return NextResponse.json({ success: true, startTime: startTime.toISOString() });
}

/**
 * GET /api/book/slots?tenantSlug=xxx&date=YYYY-MM-DD
 * Returns available 1-hour slots for the given date (Mon–Fri, 9am–5pm).
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tenantSlug = searchParams.get('tenantSlug');
  const date       = searchParams.get('date');

  if (!tenantSlug || !date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: 'tenantSlug and date required' }, { status: 400 });
  }

  const payload = await getPayload({ config });

  const tenantRes = await payload.find({
    collection: 'tenants',
    where: { slug: { equals: tenantSlug } },
    limit: 1,
    overrideAccess: true,
  });

  if (!tenantRes.docs.length) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 404 });
  }

  const tenantId = String(tenantRes.docs[0]!.id);

  // Block weekends
  const dayOfWeek = new Date(date + 'T12:00:00').getDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    return NextResponse.json({ slots: [] });
  }

  // All possible slots 9am–5pm
  const allSlots = ['09:00','10:00','11:00','12:00','13:00','14:00','15:00','16:00','17:00'];

  // Fetch booked slots for this date
  const dayStart = new Date(`${date}T00:00:00`).toISOString();
  const dayEnd   = new Date(`${date}T23:59:59`).toISOString();

  const booked = await (payload.find as any)({
    collection: 'appointments',
    where: {
      and: [
        { tenant:    { equals: tenantId } },
        { startTime: { greater_than_equal: dayStart } },
        { startTime: { less_than_equal:    dayEnd   } },
        { status:    { not_equals: 'cancelled' } },
      ],
    },
    limit: 20,
    overrideAccess: true,
  });

  const bookedTimes = new Set(
    (booked.docs as any[]).map((a: any) =>
      new Date(a.startTime).toISOString().slice(11, 16)
    )
  );

  const available = allSlots.filter(s => !bookedTimes.has(s));

  return NextResponse.json({ slots: available, date });
}
