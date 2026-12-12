import { NextRequest, NextResponse } from 'next/server';
import { getPayload } from 'payload';
import config from '@/payload.config';
import { validatePortalToken, tokenFromCookieHeader } from '@/lib/portal/auth';

export async function GET(req: NextRequest) {
  const token = tokenFromCookieHeader(req.headers.get('cookie'));
  const user = await validatePortalToken(token);
  if (!user || !user.tenantId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { searchParams } = req.nextUrl;
  const page = Number(searchParams.get('page') ?? '1');
  const status = searchParams.get('status') ?? '';
  const search = searchParams.get('search') ?? '';
  const limit = 20;

  const where: Record<string, unknown> = { tenant: { equals: user.tenantId } };
  if (status) where.status = { equals: status };
  if (search) where.or = [
    { name: { like: search } },
    { phone: { like: search } },
    { email: { like: search } },
  ];

  const payload = await getPayload({ config });
  const result = await (payload as any).find({
    collection: 'leads',
    where,
    page,
    limit,
    sort: '-createdAt',
    overrideAccess: true,
  });

  return NextResponse.json({
    docs: result.docs ?? [],
    totalDocs: result.totalDocs ?? 0,
    totalPages: result.totalPages ?? 1,
    page: result.page ?? 1,
  });
}
