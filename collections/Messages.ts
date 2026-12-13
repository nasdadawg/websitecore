import type { CollectionConfig } from 'payload';
import { tenantScopedRead, tenantScopedWrite } from '../access';

/**
 * M20 — Two-way SMS thread storage.
 * One document per message (inbound OR outbound).
 * Grouped by lead relationship for conversation view.
 */
export const Messages: CollectionConfig = {
  slug: 'messages',
  admin: {
    useAsTitle: 'body',
    defaultColumns: ['direction', 'body', 'from', 'to', 'status', 'createdAt'],
  },
  access: {
    read: tenantScopedRead,
    create: tenantScopedWrite,
    update: () => false,     // messages are immutable once created
    delete: () => false,
  },
  fields: [
    {
      name: 'lead',
      type: 'relationship',
      relationTo: 'leads',
      index: true,
      admin: { description: 'Lead this message belongs to' },
    },
    {
      name: 'direction',
      type: 'select',
      required: true,
      options: [
        { label: 'Outbound (we sent)', value: 'outbound' },
        { label: 'Inbound (they replied)', value: 'inbound' },
      ],
    },
    {
      name: 'body',
      type: 'textarea',
      required: true,
    },
    { name: 'from', type: 'text', required: true },
    { name: 'to',   type: 'text', required: true },
    {
      name: 'twilioSid',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true, description: 'Twilio message SID (dedup key)' },
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'sent',
      options: [
        { label: 'Sent',      value: 'sent' },
        { label: 'Delivered', value: 'delivered' },
        { label: 'Failed',    value: 'failed' },
        { label: 'Received',  value: 'received' },
      ],
    },
  ],
  indexes: [
    { fields: ['tenant', 'lead', 'createdAt'] },
  ],
};
