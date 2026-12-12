/**
 * M13 — GBP OAuth callback.
 * GET /api/gbp/callback?code=...&state=<tenantId>
 *
 * Google redirects here after the user grants GBP access.
 * Exchanges the code for access + refresh tokens, saves to GBPConnections.
 * Redirects to /admin on success.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { exchangeCodeForTokens } from '@/lib/gbp';
import { env } from '@/lib/env';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code') ?? '';
  const tenantId = req.nextUrl.searchParams.get('state') ?? '';
  const error = req.nextUrl.searchParams.get('error');

  if (error) {
    return NextResponse.redirect(`${env.APP_URL}/admin?gbp_error=${encodeURIComponent(error)}`);
  }

  if (!code || !tenantId) {
    return NextResponse.json({ error: 'Missing code or state' }, { status: 400 });
  }

  const redirectUri = `${env.APP_URL}/api/gbp/callback`;
  const tokens = await exchangeCodeForTokens(code, redirectUri);

  if (!tokens.ok) {
    return NextResponse.redirect(
      `${env.APP_URL}/admin?gbp_error=${encodeURIComponent(tokens.error)}`,
    );
  }

  const payload = await getPayload({ config });

  // Check if a GBPConnection already exists for this tenant
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const existing = await (payload as any).find({
    collection: 'gbp-connections',
    where: { tenant: { equals: tenantId } },
    limit: 1,
    overrideAccess: true,
  });

  const tokenData = {
    tenant: tenantId,
    accessToken: tokens.data.accessToken,
    refreshToken: tokens.data.refreshToken,
    tokenExpiresAt: tokens.data.expiresAt.toISOString(),
    connected: true,
  };

  if (existing.docs?.length > 0) {
    // Update existing connection
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (payload as any).update({
      collection: 'gbp-connections',
      id: existing.docs[0].id,
      data: tokenData,
      overrideAccess: true,
    });
  } else {
    // Create new connection
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (payload as any).create({
      collection: 'gbp-connections',
      data: tokenData,
      overrideAccess: true,
    });
  }

  return NextResponse.redirect(`${env.APP_URL}/admin?gbp_connected=1`);
}
