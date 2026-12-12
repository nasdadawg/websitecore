import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { validatePortalToken, tokenFromCookieHeader } from '@/lib/portal/auth';

export async function GET(req: NextRequest) {
  const token = tokenFromCookieHeader(req.headers.get('cookie'));
  const user = await validatePortalToken(token);
  if (!user || !user.tenantId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const payload = await getPayload({ config });
  const tenantId = user.tenantId;

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [allLeads, monthLeads, wonLeads, activeFollowUps] = await Promise.all([
    (payload as any).count({ collection: 'leads', where: { tenant: { equals: tenantId } }, overrideAccess: true }),
    (payload as any).count({ collection: 'leads', where: { tenant: { equals: tenantId }, createdAt: { greater_than: startOfMonth } }, overrideAccess: true }),
    (payload as any).count({ collection: 'leads', where: { tenant: { equals: tenantId }, status: { equals: 'won' } }, overrideAccess: true }),
    (payload as any).count({ collection: 'leads', where: { tenant: { equals: tenantId }, status: { in: ['new', 'contacted', 'qualified'] }, createdAt: { greater_than: thirtyDaysAgo } }, overrideAccess: true }),
  ]);

  // Status breakdown
  const statuses = ['new', 'contacted', 'qualified', 'won', 'lost', 'spam'];
  const breakdown: Record<string, number> = {};
  await Promise.all(
    statuses.map(async (s) => {
      const r = await (payload as any).count({ collection: 'leads', where: { tenant: { equals: tenantId }, status: { equals: s } }, overrideAccess: true });
      breakdown[s] = r.totalDocs ?? 0;
    })
  );

  return NextResponse.json({
    total: allLeads.totalDocs ?? 0,
    thisMonth: monthLeads.totalDocs ?? 0,
    won: wonLeads.totalDocs ?? 0,
    activeFollowUps: activeFollowUps.totalDocs ?? 0,
    breakdown,
    tenantName: user.tenantName,
  });
}
