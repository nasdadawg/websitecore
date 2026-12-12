/**
 * M12 — Tool resolver.
 *
 * Given a site secret + tool slug:
 *   1. Resolves site → tenant (401 if secret invalid)
 *   2. Checks tool is in tenant's enabledTools (403 if not)
 *   3. Looks up tool registry entry (404 if not found/disabled)
 *   4. Returns tenant ID, tool type, and endpoint for the caller
 */
import { getPayload } from 'payload';
import config from '@/payload.config';

export type ToolResolveResult =
  | {
      ok: true;
      tenantId: string;
      toolType: 'image' | 'text' | 'voice';
      falEndpoint: string;
      openrouterModel: string;
      defaultPrompt: string;
      estCostHundredthsCent: number;
    }
  | { ok: false; status: 400 | 401 | 403 | 404; error: string };

export async function resolveTool(
  siteSecret: string,
  toolSlug: string,
): Promise<ToolResolveResult> {
  if (!siteSecret) {
    return { ok: false, status: 401, error: 'Missing site secret' };
  }
  if (!toolSlug) {
    return { ok: false, status: 400, error: 'Missing tool slug' };
  }

  const payload = await getPayload({ config });

  // 1. Resolve site → tenant
  const sites = await payload.find({
    collection: 'sites',
    where: { secret: { equals: siteSecret } },
    limit: 1,
    overrideAccess: true,
  });

  if (!sites.docs.length) {
    return { ok: false, status: 401, error: 'Invalid site secret' };
  }

  const site = sites.docs[0];
  const tenantRef = site.tenant as string | { id: string } | null;
  const tenantId =
    tenantRef && typeof tenantRef === 'object' ? tenantRef.id : (tenantRef ?? '');

  if (!tenantId) {
    return { ok: false, status: 401, error: 'Site has no tenant assigned' };
  }

  // 2. Load tenant + check tool enabled
  const tenant = await payload.findByID({
    collection: 'tenants',
    id: tenantId,
    overrideAccess: true,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const enabledTools = ((tenant as any).enabledTools as string[] | null) ?? [];
  if (!enabledTools.includes(toolSlug)) {
    return {
      ok: false,
      status: 403,
      error: `Tool '${toolSlug}' is not enabled for this tenant`,
    };
  }

  // 3. Look up tool registry
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tools = await (payload as any).find({
    collection: 'tools',
    where: {
      and: [{ slug: { equals: toolSlug } }, { enabled: { equals: true } }],
    },
    limit: 1,
    overrideAccess: true,
  });

  if (!tools.docs.length) {
    return { ok: false, status: 404, error: `Tool '${toolSlug}' not found in registry` };
  }

  const tool = tools.docs[0];

  return {
    ok: true,
    tenantId,
    toolType: (tool.toolType as 'image' | 'text' | 'voice') ?? 'image',
    falEndpoint: (tool.falEndpoint as string) ?? '',
    openrouterModel: (tool.openrouterModel as string) ?? '',
    defaultPrompt: (tool.defaultPrompt as string) ?? '',
    estCostHundredthsCent: (tool.estCostHundredthsCent as number) ?? 400,
  };
}
