/**
 * M13 — GBP weekly auto-post cron.
 * GET /api/cron/gbp-weekly-post
 *
 * Vercel Cron calls this every Monday 9am PT.
 * Protected by CRON_SECRET header.
 *
 * For each tenant with:
 *   - gbp in enabledTools
 *   - a connected GBPConnection
 * → generates a short seasonal post via OpenRouter → posts to GBP.
 */
import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { postUpdate, refreshAccessToken } from '@/lib/gbp';
import { callOpenRouter } from '@/lib/openrouter';
import { env } from '@/lib/env';
import { captureException } from '@sentry/node';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  // Guard — only Vercel Cron or our own CRON_SECRET
  const cronSecret = req.headers.get('x-cron-secret') ?? '';
  if (env.CRON_SECRET && cronSecret !== env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const payload = await getPayload({ config });

  // Find all tenants with gbp enabled
  const tenants = await payload.find({
    collection: 'tenants',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    where: { enabledTools: { contains: 'gbp' } } as any,
    limit: 100,
    overrideAccess: true,
  });

  const results: { tenantId: string; ok: boolean; error?: string }[] = [];

  for (const tenant of tenants.docs) {
    try {
      // Find connected GBP connection for this tenant
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const connections = await (payload as any).find({
        collection: 'gbp-connections',
        where: {
          and: [
            { tenant: { equals: tenant.id } },
            { connected: { equals: true } },
          ],
        },
        limit: 1,
        overrideAccess: true,
      });

      if (!connections.docs?.length) {
        results.push({ tenantId: String(tenant.id), ok: false, error: 'No connected GBP' });
        continue;
      }

      const conn = connections.docs[0];

      // Refresh token if expired or expiring within 10 minutes
      let accessToken = conn.accessToken as string;
      const expiresAt = conn.tokenExpiresAt ? new Date(conn.tokenExpiresAt as string) : new Date(0);
      const expiresInMs = expiresAt.getTime() - Date.now();

      if (expiresInMs < 10 * 60 * 1000) {
        const refreshed = await refreshAccessToken(conn.refreshToken as string);
        if (!refreshed.ok) {
          results.push({ tenantId: String(tenant.id), ok: false, error: 'Token refresh failed' });
          continue;
        }
        accessToken = refreshed.data.accessToken;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (payload as any).update({
          collection: 'gbp-connections',
          id: conn.id,
          data: {
            accessToken: refreshed.data.accessToken,
            tokenExpiresAt: refreshed.data.expiresAt.toISOString(),
          },
          overrideAccess: true,
        });
      }

      // Generate post copy via OpenRouter
      const month = new Date().toLocaleString('en-US', { month: 'long' });
      const copyResult = await callOpenRouter({
        model: 'anthropic/claude-haiku',
        systemPrompt:
          `You write short Google Business Profile posts for local service businesses. ` +
          `Keep it under 100 words. Professional, friendly, no emojis, no hashtags. ` +
          `Business name: ${tenant.name as string}.`,
        userPrompt:
          `Write a short ${month} update for a local business. ` +
          `Mention seasonal availability, a quick tip for homeowners, or a special offer. ` +
          `End with a simple call to action like "Call us today" or "Get a free quote."`,
        maxTokens: 150,
        temperature: 0.8,
      });

      if (!copyResult.ok) {
        results.push({ tenantId: String(tenant.id), ok: false, error: copyResult.error });
        continue;
      }

      // Post to GBP
      const postResult = await postUpdate(
        conn.gbpLocationId as string,
        accessToken,
        copyResult.text,
      );

      if (!postResult.ok) {
        results.push({ tenantId: String(tenant.id), ok: false, error: postResult.error });
        continue;
      }

      // Update lastAutoPostAt
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (payload as any).update({
        collection: 'gbp-connections',
        id: conn.id,
        data: { lastAutoPostAt: new Date().toISOString() },
        overrideAccess: true,
      });

      results.push({ tenantId: String(tenant.id), ok: true });
    } catch (err) {
      captureException(err, { tags: { cron_error: 'gbp_weekly_post', tenantId: String(tenant.id) } });
      results.push({ tenantId: String(tenant.id), ok: false, error: String(err) });
    }
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok).length;

  return NextResponse.json({ ok: true, processed: results.length, passed, failed, results });
}
