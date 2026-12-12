/**
 * M11 — Per-tenant AI tool usage log.
 * Tenant-scoped via the multi-tenant plugin (tenant field auto-added).
 * Logs every Fal.ai / OpenRouter call: cost, success/failure, tool slug.
 * Used for spend cap enforcement and billing transparency.
 */
import type { CollectionConfig } from 'payload';
import { adminOnly, tenantScopedRead } from '../access';

export const ToolUsage: CollectionConfig = {
  slug: 'tool-usage',
  admin: {
    useAsTitle: 'toolSlug',
    defaultColumns: ['toolSlug', 'costCents', 'success', 'createdAt'],
    description: 'AI tool call logs — read-only, written by the proxy route.',
  },
  access: {
    read: tenantScopedRead,
    // Written only by server-side proxy (overrideAccess: true); no user may create/edit.
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    { name: 'toolSlug', type: 'text', required: true, index: true },
    // Cost in cents (Fal.ai charges in fractions — multiply by 100 and round)
    { name: 'costCents', type: 'number', defaultValue: 0 },
    {
      name: 'inputSummary',
      type: 'text',
      admin: { description: 'No PII — file type + size only e.g. "image/jpeg 1.2MB"' },
    },
    { name: 'success', type: 'checkbox', defaultValue: true },
    {
      name: 'errorMessage',
      type: 'text',
      admin: { readOnly: true },
    },
    {
      name: 'falRequestId',
      type: 'text',
      admin: { readOnly: true, description: 'Fal.ai request ID for support lookups' },
    },
    // Explicit createdAt — multi-tenant plugin doesn't add timestamps automatically
    { name: 'createdAt', type: 'date', admin: { readOnly: true } },
  ],
  // Compound index: (tenant, createdAt) for monthly spend queries
  indexes: [{ fields: ['tenant', 'createdAt'] }],
};
