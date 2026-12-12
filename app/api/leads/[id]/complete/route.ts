/**
 * M13 — Mark lead complete + trigger review flywheel.
 * PATCH /api/leads/[id]/complete
 *
 * Body: { customerPhone: string, customerName: string }
 * Auth: Authorization: Bearer <site-secret>
 *
 * Flow:
 *   1. Validate auth (site secret → tenant)
 *   2. Load lead — verify it belongs to this tenant (isolation)
 *   3. Set lead.jobCompletedAt = now
 *   4. If tenant has 'review-flywheel' enabled → triggerReviewRequest()
 *   5. If tenant has 'voice-followup' + niche=real_estate → already fired at intake
 *      (no duplicate call here)
 */
import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { triggerReviewRequest } from '@/lib/review-request';
import { captureException } from '@sentry/node';

export const runtime = 'nodejs';

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: leadId } = await params;

  // 1. Auth via Bearer <site-secret>
  const authHeader = req.headers.get('authorization') ?? '';
  const secret = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!secret) {
    return NextResponse.json({ error: 'Missing Authorization header' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({})) as {
    customerPhone?: string;
    customerName?: string;
  };

  const payload = await getPayload({ config });

  // Resolve site → tenant
  const sites = await payload.find({
    collection: 'sites',
    where: { secret: { equals: secret } },
    limit: 1,
    overrideAccess: true,
  });

  if (!sites.docs.length) {
    return NextResponse.json({ error: 'Invalid site secret' }, { status: 401 });
  }

  const site = sites.docs[0];
  const tenantRef = site.tenant as string | { id: string } | null;
  const tenantId =
    tenantRef && typeof tenantRef === 'object' ? tenantRef.id : (tenantRef ?? '');

  // 2. Load lead and verify tenant isolation
  const lead = await payload.findByID({
    collection: 'leads',
    id: leadId,
    overrideAccess: true,
  });

  if (!lead) {
    return NextResponse.json({ error: 'Lead not found' }, { status: 404 });
  }

  const leadTenantRef = lead.tenant as string | { id: string } | null;
  const leadTenantId =
    leadTenantRef && typeof leadTenantRef === 'object'
      ? leadTenantRef.id
      : (leadTenantRef ?? '');

  if (leadTenantId !== tenantId) {
    return NextResponse.json({ error: 'Lead does not belong to this tenant' }, { status: 403 });
  }

  // 3. Set jobCompletedAt
  await payload.update({
    collection: 'leads',
    id: leadId,
    data: { jobCompletedAt: new Date().toISOString() } as never,
    overrideAccess: true,
  });

  // 4. Review flywheel — fire if enabled
  const tenant = await payload.findByID({
    collection: 'tenants',
    id: tenantId,
    overrideAccess: true,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const enabledTools = ((tenant as any).enabledTools as string[] | null) ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const googleReviewLink = (tenant as any).googleReviewLink as string | null ?? '';
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const notifyPhone = (tenant as any).notifyPhone as string | null ?? '';

  let reviewResult: { sent: boolean; skipped?: boolean; reason?: string } = { sent: false };

  if (enabledTools.includes('review-flywheel') && body.customerPhone) {
    try {
      const result = await triggerReviewRequest({
        tenantId,
        tenantName: tenant.name as string,
        googleReviewLink,
        customerPhone: body.customerPhone,
        customerName: body.customerName ?? 'Valued Customer',
        leadId,
      });

      reviewResult = result.ok && !result.skipped
        ? { sent: true }
        : { sent: false, skipped: true, reason: result.ok ? result.reason : result.error };
    } catch (err) {
      captureException(err, { tags: { review_flywheel_error: 'true' } });
      reviewResult = { sent: false };
    }
  }

  return NextResponse.json({
    ok: true,
    jobCompletedAt: new Date().toISOString(),
    reviewFlywheel: reviewResult,
    notifyPhone: notifyPhone ? '***set***' : 'not configured',
  });
}
