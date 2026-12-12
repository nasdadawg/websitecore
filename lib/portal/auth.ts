/**
 * Portal auth helpers — validate a Payload session token server-side.
 * Used by portal API routes and server components.
 */
import { env } from '@/lib/env';

export interface PortalUser {
  id: string;
  email: string;
  role: 'agency-owner' | 'client';
  tenantId: string | null;
  tenantName: string | null;
}

/**
 * Validate a Payload token by calling the /api/users/me endpoint.
 * Returns the user if valid, null if expired/invalid.
 */
export async function validatePortalToken(token: string): Promise<PortalUser | null> {
  if (!token) return null;

  try {
    const res = await fetch(`${env.APP_URL}/api/users/me`, {
      headers: { Authorization: `JWT ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      user?: {
        id?: string;
        email?: string;
        role?: string;
        tenants?: { tenant?: { id?: string; name?: string } | string }[];
      };
    };

    const u = data.user;
    if (!u?.id) return null;

    // Extract first tenant (client users have exactly one)
    const tenantEntry = u.tenants?.[0]?.tenant;
    const tenantId = typeof tenantEntry === 'object' ? String(tenantEntry?.id ?? '') : String(tenantEntry ?? '');
    const tenantName = typeof tenantEntry === 'object' ? String(tenantEntry?.name ?? '') : null;

    return {
      id: String(u.id),
      email: u.email ?? '',
      role: (u.role ?? 'client') as PortalUser['role'],
      tenantId: tenantId || null,
      tenantName: tenantName || null,
    };
  } catch {
    return null;
  }
}

/** Extract token from Next.js request cookies */
export function tokenFromCookieHeader(cookieHeader: string | null): string {
  if (!cookieHeader) return '';
  const match = cookieHeader.match(/payload-token=([^;]+)/);
  return match?.[1] ?? '';
}
