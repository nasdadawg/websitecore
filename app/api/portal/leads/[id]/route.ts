import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { validatePortalToken, tokenFromCookieHeader } from '@/lib/portal/auth';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = tokenFromCookieHeader(req.headers.get('cookie'));
  const user = await validatePortalToken(token);
  if (!user || !user.tenantId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const payload = await getPayload({ config });

  const lead = await (payload as any).findByID({ collection: 'leads', id, overrideAccess: true });
  if (!lead) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  // Tenant isolation check
  const leadTenant = String((lead.tenant as any)?.id ?? lead.tenant ?? '');
  if (leadTenant !== user.tenantId && user.role !== 'agency-owner') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  // Fetch events for timeline
  const events = await (payload as any).find({
    collection: 'lead-events',
    where: { lead: { equals: id } },
    sort: '-createdAt',
    limit: 50,
    overrideAccess: true,
  });

  return NextResponse.json({ lead, events: events.docs ?? [] });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const token = tokenFromCookieHeader(req.headers.get('cookie'));
  const user = await validatePortalToken(token);
  if (!user || !user.tenantId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id } = await params;
  const body = await req.json() as { status?: string; notes?: string };
  const payload = await getPayload({ config });

  const lead = await (payload as any).findByID({ collection: 'leads', id, overrideAccess: true });
  if (!lead) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const leadTenant = String((lead.tenant as any)?.id ?? lead.tenant ?? '');
  if (leadTenant !== user.tenantId && user.role !== 'agency-owner') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const updateData: Record<string, unknown> = {};
  if (body.status) updateData.status = body.status;
  if (body.notes !== undefined) updateData.notes = body.notes;

  const updated = await (payload as any).update({
    collection: 'leads',
    id,
    data: updateData,
    overrideAccess: true,
  });

  return NextResponse.json({ lead: updated });
}
