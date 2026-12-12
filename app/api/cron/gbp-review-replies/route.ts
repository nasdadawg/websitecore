/**
 * M13 — GBP daily review-reply cron.
 * GET /api/cron/gbp-review-replies
 *
 * Vercel Cron calls this daily at 8am PT.
 * Protected by CRON_SECRET header.
 *
 * For each tenant with gbp enabled + connected GBPConnection:
 *   1. Fetch reviews updated since lastReviewCheckAt
 *   2. For each unanswered review: generate reply via OpenRouter
 *   3. Post reply via GBP API
 *   4. Update lastReviewCheckAt
 */
import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { listNewReviews, replyToReview, refreshAccessToken } from '@/lib/gbp';
import { callOpenRouter } from '@/lib/openrouter';
import { env } from '@/lib/env';
import { captureException } from '@sentry/node';

export const runtime = 'nodejs';

const STAR_MAP: Record<string, number> = {
  ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5,
};

export async function GET(req: NextRequest) {
  const cronSecret = req.headers.get('x-cron-secret') ?? '';
  if (env.CRON_SECRET && cronSecret !== env.CRON_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const payload = await getPayload({ config });

  const tenants = await payload.find({
    collection: 'tenants',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    where: { enabledTools: { contains: 'gbp' } } as any,
    limit: 100,
    overrideAccess: true,
  });

  const results: { tenantId: string; repliesSent: number; errors: number }[] = [];

  for (const tenant of tenants.docs) {
    let repliesSent = 0;
    let errors = 0;

    try {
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

      if (!connections.docs?.length) continue;

      const conn = connections.docs[0];
      let accessToken = conn.accessToken as string;

      // Refresh if needed
      const expiresAt = conn.tokenExpiresAt ? new Date(conn.tokenExpiresAt as string) : new Date(0);
      if (expiresAt.getTime() - Date.now() < 10 * 60 * 1000) {
        const refreshed = await refreshAccessToken(conn.refreshToken as string);
        if (!refreshed.ok) { errors++; continue; }
        accessToken = refreshed.data.accessToken;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await (payload as any).update({
          collection: 'gbp-connections',
          id: conn.id,
          data: { accessToken: refreshed.data.accessToken, tokenExpiresAt: refreshed.data.expiresAt.toISOString() },
          overrideAccess: true,
        });
      }

      // Fetch reviews since last check (default: 48h ago)
      const since = conn.lastReviewCheckAt
        ? new Date(conn.lastReviewCheckAt as string)
        : new Date(Date.now() - 48 * 60 * 60 * 1000);

      const reviewsResult = await listNewReviews(conn.gbpLocationId as string, accessToken, since);
      if (!reviewsResult.ok) { errors++; continue; }

      for (const review of reviewsResult.data) {
        try {
          const stars = STAR_MAP[review.starRating] ?? 3;
          const sentiment = stars >= 4 ? 'positive' : stars === 3 ? 'neutral' : 'negative';

          const replyText = await callOpenRouter({
            model: 'google/gemini-flash-1.5',
            systemPrompt:
              `You write professional Google review replies for a local service business. ` +
              `Business name: ${tenant.name as string}. ` +
              `Keep replies under 80 words. Friendly, genuine, no fake enthusiasm. ` +
              `For negative reviews: acknowledge the concern, apologize briefly, offer to make it right. ` +
              `Never argue. Never mention specific prices or staff names.`,
            userPrompt:
              `Write a reply to this ${stars}-star (${sentiment}) review: "${review.comment ?? '(no comment)'}"`,
            maxTokens: 120,
            temperature: 0.6,
          });

          if (!replyText.ok) { errors++; continue; }

          const posted = await replyToReview(
            conn.gbpLocationId as string,
            accessToken,
            review.reviewId,
            replyText.text,
          );

          if (posted.ok) repliesSent++;
          else errors++;
        } catch (err) {
          captureException(err, { tags: { cron_error: 'review_reply', reviewId: review.reviewId } });
          errors++;
        }
      }

      // Update lastReviewCheckAt
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (payload as any).update({
        collection: 'gbp-connections',
        id: conn.id,
        data: { lastReviewCheckAt: new Date().toISOString() },
        overrideAccess: true,
      });
    } catch (err) {
      captureException(err, { tags: { cron_error: 'review_replies', tenantId: String(tenant.id) } });
      errors++;
    }

    results.push({ tenantId: String(tenant.id), repliesSent, errors });
  }

  const totalReplies = results.reduce((s, r) => s + r.repliesSent, 0);
  return NextResponse.json({ ok: true, tenants: results.length, totalReplies, results });
}
