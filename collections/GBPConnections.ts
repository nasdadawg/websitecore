/**
 * M13 — Google Business Profile OAuth connections.
 * One record per tenant per GBP location.
 * Access tokens stored with read: false — never exposed via API.
 * Tenant-scoped via multi-tenant plugin.
 */
import type { CollectionConfig } from 'payload';
import { adminOnly, tenantScopedRead } from '../access';

export const GBPConnections: CollectionConfig = {
  slug: 'gbp-connections',
  admin: {
    useAsTitle: 'locationName',
    defaultColumns: ['locationName', 'connected', 'tokenExpiresAt'],
    description: 'Google Business Profile OAuth connections per tenant location.',
  },
  access: {
    read: tenantScopedRead,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    { name: 'locationName', type: 'text', admin: { readOnly: true } },
    {
      name: 'gbpAccountId',
      type: 'text',
      admin: { readOnly: true, description: 'GBP account ID from Google API' },
    },
    {
      name: 'gbpLocationId',
      type: 'text',
      admin: { readOnly: true, description: 'GBP location name e.g. accounts/123/locations/456' },
    },
    // OAuth tokens — NEVER readable via API (only server-side reads with overrideAccess)
    {
      name: 'accessToken',
      type: 'text',
      access: { read: () => false },
      admin: { hidden: true },
    },
    {
      name: 'refreshToken',
      type: 'text',
      access: { read: () => false },
      admin: { hidden: true },
    },
    {
      name: 'tokenExpiresAt',
      type: 'date',
      admin: { readOnly: true },
    },
    { name: 'connected', type: 'checkbox', defaultValue: false },
    // Track last auto-post and last review-reply to avoid duplicates
    { name: 'lastAutoPostAt', type: 'date', admin: { readOnly: true } },
    { name: 'lastReviewCheckAt', type: 'date', admin: { readOnly: true } },
  ],
};
