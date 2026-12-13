import { NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';

/**
 * M20 — Reporting endpoint for the client portal.
 * Auth: Bearer site-secret.
 * Returns: lead counts by status, conversion rate, pipeline value, source breakdown,
 *          appointment counts, messages sent/received, plus 30-day lead trend.
 *
 * GET /api/reporting
 */
export async function GET(req: Request) {
  const auth   = req.headers.get('authorization') ?? '';
  const secret = auth.startsWith('Bearer ') ? auth.slice(7).trim() : null;

  if (!secret) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const payload = await getPayload({ config });

  // Resolve tenant from site secret
  const sites = await payload.find({
    collection: 'sites',
    where: { secret: { equals: secret } },
    limit: 1,
    overrideAccess: true,
  });
  if (!sites.docs.length) return NextResponse.json({ error: 'Invalid secret' }, { status: 401 });

  const site = sites.docs[0]!;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tenantId: string = typeof site.tenant === 'object' ? ((site.tenant as any)?.id as string) : (site.tenant as unknown as string);

  // ── Lead counts by status ─────────────────────────────────────────────
  const statuses = ['new', 'qualified', 'contacted', 'won', 'lost', 'spam'];
  const statusCounts: Record<string, number> = {};

  for (const status of statuses) {
    const r = await payload.count({
      collection: 'leads',
      where: { and: [{ tenant: { equals: tenantId } }, { status: { equals: status } }] },
      overrideAccess: true,
    });
    statusCounts[status] = r.totalDocs;
  }

  const totalLeads = Object.values(statusCounts).reduce((a, b) => a + b, 0);
  const wonLeads   = statusCounts['won'] ?? 0;
  const conversionRate = totalLeads > 0 ? Math.round((wonLeads / totalLeads) * 100) : 0;

  // ── Pipeline value (sum of dealValue for open leads) ─────────────────
  const openLeads = await payload.find({
    collection: 'leads',
    where: {
      and: [
        { tenant: { equals: tenantId } },
        { status: { in: ['new', 'qualified', 'contacted'] } },
        { dealValue: { greater_than: 0 } },
      ],
    },
    limit: 500,
    depth: 0,
    overrideAccess: true,
  });
  const pipelineValue = openLeads.docs.reduce((sum, l) => sum + ((l as { dealValue?: number }).dealValue ?? 0), 0);
  const wonRevenue    = await payload.find({
    collection: 'leads',
    where: { and: [{ tenant: { equals: tenantId } }, { status: { equals: 'won' } }, { dealValue: { greater_than: 0 } }] },
    limit: 500,
    depth: 0,
    overrideAccess: true,
  });
  const totalRevenue = wonRevenue.docs.reduce((sum, l) => sum + ((l as { dealValue?: number }).dealValue ?? 0), 0);

  // ── Source breakdown ──────────────────────────────────────────────────
  const sources = ['website', 'phone', 'referral', 'calendly', 'other'];
  const sourceCounts: Record<string, number> = {};
  for (const source of sources) {
    const r = await payload.count({
      collection: 'leads',
      where: { and: [{ tenant: { equals: tenantId } }, { source: { equals: source } }] },
      overrideAccess: true,
    });
    sourceCounts[source] = r.totalDocs;
  }

  // ── Appointments ──────────────────────────────────────────────────────
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const apptTotal = await (payload.count as any)({
    collection: 'appointments',
    where: { tenant: { equals: tenantId } },
    overrideAccess: true,
  }).catch(() => ({ totalDocs: 0 }));

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const apptUpcoming = await (payload.count as any)({
    collection: 'appointments',
    where: { and: [{ tenant: { equals: tenantId } }, { status: { equals: 'scheduled' } }, { startTime: { greater_than: new Date().toISOString() } }] },
    overrideAccess: true,
  }).catch(() => ({ totalDocs: 0 }));

  // ── 30-day lead trend (leads per day for last 30 days) ────────────────
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const recentLeads = await payload.find({
    collection: 'leads',
    where: { and: [{ tenant: { equals: tenantId } }, { createdAt: { greater_than: thirtyDaysAgo } }] },
    limit: 1000,
    depth: 0,
    overrideAccess: true,
  });

  const trend: Record<string, number> = {};
  for (const lead of recentLeads.docs) {
    const day = new Date((lead as { createdAt: string }).createdAt).toISOString().slice(0, 10);
    trend[day] = (trend[day] ?? 0) + 1;
  }

  return NextResponse.json({
    leads:          { total: totalLeads, byStatus: statusCounts, bySource: sourceCounts },
    conversion:     { rate: conversionRate, won: wonLeads },
    revenue:        { pipeline: pipelineValue, total: totalRevenue },
    appointments:   { total: apptTotal.totalDocs, upcoming: apptUpcoming.totalDocs },
    trend,
    generatedAt:    new Date().toISOString(),
  });
}
