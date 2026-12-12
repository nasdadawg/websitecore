/**
 * M13 — GBP OAuth connect.
 * GET /api/gbp/connect?secret=<site-secret>
 *
 * Validates site secret → resolves tenant → redirects to Google OAuth consent.
 * State param carries the tenantId so the callback can save tokens to the right tenant.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { buildOAuthUrl } from '@/lib/gbp';
import { env } from '@/lib/env';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const secret = req.nextUrl.searchParams.get('secret') ?? '';

  if (!secret) {
    return NextResponse.json({ error: 'Missing site secret' }, { status: 401 });
  }

  if (!env.GBP_CLIENT_ID) {
    return NextResponse.json({ error: 'GBP OAuth not configured' }, { status: 503 });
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
    return NextResponse.json({ error: 'Invalid site secret' }, { status: 401 });
  }

  const site = sites.docs[0];
  const tenantRef = site.tenant as string | { id: string } | null;
  const tenantId =
    tenantRef && typeof tenantRef === 'object' ? tenantRef.id : (tenantRef ?? '');

  if (!tenantId) {
    return NextResponse.json({ error: 'Site has no tenant' }, { status: 401 });
  }

  const redirectUri = `${env.APP_URL}/api/gbp/callback`;
  const oauthUrl = buildOAuthUrl(tenantId, redirectUri);

  return NextResponse.redirect(oauthUrl);
}
