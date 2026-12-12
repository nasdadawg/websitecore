/**
 * M13 — SMS review request log.
 * Records every outbound Twilio SMS so we never re-send to the same
 * customer within 90 days (dedup logic lives in lib/review-request.ts).
 * Tenant-scoped via multi-tenant plugin.
 */
import type { CollectionConfig } from 'payload';
import { adminOnly, tenantScopedRead } from '../access';

export const ReviewRequests: CollectionConfig = {
  slug: 'review-requests',
  admin: {
    useAsTitle: 'customerPhone',
    defaultColumns: ['customerPhone', 'customerName', 'status', 'createdAt'],
    description: 'SMS review request log — written by the review flywheel.',
  },
  access: {
    read: tenantScopedRead,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    // Phone stored hashed for dedup — raw value never persisted
    {
      name: 'customerPhone',
      type: 'text',
      required: true,
      index: true,
      admin: { description: 'SHA-256 hash of E.164 phone — not raw number' },
    },
    { name: 'customerName', type: 'text' },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'sent',
      options: [
        { label: 'Sent', value: 'sent' },
        { label: 'Delivered', value: 'delivered' },
        { label: 'Failed', value: 'failed' },
        { label: 'Opted Out', value: 'opted-out' },
      ],
    },
    {
      name: 'twilioSid',
      type: 'text',
      admin: { readOnly: true, description: 'Twilio message SID for delivery tracking' },
    },
    // Link back to the lead that triggered the request
    {
      name: 'lead',
      type: 'relationship',
      relationTo: 'leads',
      admin: { readOnly: true },
    },
    { name: 'createdAt', type: 'date', admin: { readOnly: true } },
  ],
  // Compound index: (tenant, customerPhone, createdAt) for 90-day dedup
  indexes: [{ fields: ['tenant', 'customerPhone', 'createdAt'] }],
};
