/**
 * M13 — Google Business Profile API v4 wrapper.
 *
 * Covers:
 *   postUpdate()       — create a GBP Local Post
 *   replyToReview()    — post/update a reply on a review
 *   listNewReviews()   — fetch reviews updated since a given date
 *   refreshToken()     — exchange refresh token for new access token
 *
 * All tokens are stored server-side only (GBPConnections collection,
 * read: () => false). Never exposed to client.
 *
 * OAuth scopes needed:
 *   https://www.googleapis.com/auth/business.manage
 */
import { captureException } from '@sentry/node';
import { env } from '@/lib/env';

const GBP_BASE = 'https://mybusiness.googleapis.com/v4';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface GBPReview {
  reviewId: string;
  reviewer: { displayName: string };
  starRating: 'ONE' | 'TWO' | 'THREE' | 'FOUR' | 'FIVE';
  comment?: string;
  updateTime: string;
  reviewReply?: { comment: string };
}

export type GBPResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; status?: number };

// ---------------------------------------------------------------------------
// Token refresh
// ---------------------------------------------------------------------------

export async function refreshAccessToken(
  refreshToken: string,
): Promise<GBPResult<{ accessToken: string; expiresAt: Date }>> {
  try {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.GBP_CLIENT_ID,
        client_secret: env.GBP_CLIENT_SECRET,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      return { ok: false, error: `Token refresh ${res.status}: ${err}`, status: res.status };
    }

    const data = (await res.json()) as { access_token: string; expires_in: number };
    const expiresAt = new Date(Date.now() + data.expires_in * 1000);

    return { ok: true, data: { accessToken: data.access_token, expiresAt } };
  } catch (err) {
    captureException(err, { tags: { gbp_error: 'token_refresh' } });
    return { ok: false, error: String(err) };
  }
}

// ---------------------------------------------------------------------------
// Post update
// ---------------------------------------------------------------------------

export async function postUpdate(
  locationId: string,
  accessToken: string,
  text: string,
  photoUrl?: string,
): Promise<GBPResult<{ postName: string }>> {
  try {
    const body: Record<string, unknown> = {
      languageCode: 'en-US',
      summary: text,
      topicType: 'STANDARD',
    };

    if (photoUrl) {
      body.media = [{ mediaFormat: 'PHOTO', sourceUrl: photoUrl }];
    }

    const res = await fetch(`${GBP_BASE}/${locationId}/localPosts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.text();
      return { ok: false, error: `Post update ${res.status}: ${err}`, status: res.status };
    }

    const data = (await res.json()) as { name: string };
    return { ok: true, data: { postName: data.name } };
  } catch (err) {
    captureException(err, { tags: { gbp_error: 'post_update' } });
    return { ok: false, error: String(err) };
  }
}

// ---------------------------------------------------------------------------
// Review reply
// ---------------------------------------------------------------------------

export async function replyToReview(
  locationId: string,
  accessToken: string,
  reviewId: string,
  replyText: string,
): Promise<GBPResult> {
  try {
    const res = await fetch(
      `${GBP_BASE}/${locationId}/reviews/${reviewId}/reply`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ comment: replyText }),
      },
    );

    if (!res.ok) {
      const err = await res.text();
      return { ok: false, error: `Review reply ${res.status}: ${err}`, status: res.status };
    }

    return { ok: true, data: undefined };
  } catch (err) {
    captureException(err, { tags: { gbp_error: 'review_reply' } });
    return { ok: false, error: String(err) };
  }
}

// ---------------------------------------------------------------------------
// List reviews since date
// ---------------------------------------------------------------------------

export async function listNewReviews(
  locationId: string,
  accessToken: string,
  since: Date,
): Promise<GBPResult<GBPReview[]>> {
  try {
    const res = await fetch(
      `${GBP_BASE}/${locationId}/reviews?pageSize=50&orderBy=updateTime+desc`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      },
    );

    if (!res.ok) {
      const err = await res.text();
      return { ok: false, error: `List reviews ${res.status}: ${err}`, status: res.status };
    }

    const data = (await res.json()) as { reviews?: GBPReview[] };
    const reviews = (data.reviews ?? []).filter(
      (r) => new Date(r.updateTime) > since && !r.reviewReply,
    );

    return { ok: true, data: reviews };
  } catch (err) {
    captureException(err, { tags: { gbp_error: 'list_reviews' } });
    return { ok: false, error: String(err) };
  }
}

// ---------------------------------------------------------------------------
// OAuth URL helper (used by /api/gbp/connect)
// ---------------------------------------------------------------------------

export function buildOAuthUrl(state: string, redirectUri: string): string {
  const params = new URLSearchParams({
    client_id: env.GBP_CLIENT_ID,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/business.manage',
    access_type: 'offline',
    prompt: 'consent',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

// ---------------------------------------------------------------------------
// Exchange auth code for tokens (used by /api/gbp/callback)
// ---------------------------------------------------------------------------

export async function exchangeCodeForTokens(
  code: string,
  redirectUri: string,
): Promise<GBPResult<{ accessToken: string; refreshToken: string; expiresAt: Date }>> {
  try {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GBP_CLIENT_ID,
        client_secret: env.GBP_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      return { ok: false, error: `Token exchange ${res.status}: ${err}`, status: res.status };
    }

    const data = (await res.json()) as {
      access_token: string;
      refresh_token: string;
      expires_in: number;
    };

    return {
      ok: true,
      data: {
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
        expiresAt: new Date(Date.now() + data.expires_in * 1000),
      },
    };
  } catch (err) {
    captureException(err, { tags: { gbp_error: 'code_exchange' } });
    return { ok: false, error: String(err) };
  }
}
