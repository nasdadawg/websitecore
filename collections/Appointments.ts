import type { CollectionConfig } from 'payload';
import { tenantScopedRead, tenantScopedWrite } from '../access';

/**
 * M20 — Appointment bookings (internal website form + Calendly sync).
 * Internal: POST /api/book
 * Calendly:  POST /api/calendly/webhook
 */
export const Appointments: CollectionConfig = {
  slug: 'appointments',
  admin: {
    useAsTitle: 'inviteeName',
    defaultColumns: ['inviteeName', 'startTime', 'status', 'source', 'createdAt'],
  },
  access: {
    read: tenantScopedRead,
    create: tenantScopedWrite,
    update: tenantScopedWrite,
    delete: () => false,
  },
  fields: [
    {
      name: 'lead',
      type: 'relationship',
      relationTo: 'leads',
      index: true,
      admin: { description: 'Lead this appointment belongs to (auto-matched by phone/email)' },
    },
    // ── Calendly event data ────────────────────────────────────────────
    {
      name: 'calendlyEventUri',
      type: 'text',
      unique: true,
      index: true,
      admin: { readOnly: true },
    },
    { name: 'calendlyInviteeUri', type: 'text', admin: { readOnly: true } },
    // ── Timing ────────────────────────────────────────────────────────
    { name: 'startTime', type: 'date', required: true, index: true },
    { name: 'endTime',   type: 'date' },
    // ── Invitee contact ───────────────────────────────────────────────
    { name: 'inviteeName',  type: 'text' },
    { name: 'inviteeEmail', type: 'email' },
    { name: 'inviteePhone', type: 'text' },
    // ── Status ────────────────────────────────────────────────────────
    {
      name: 'status',
      type: 'select',
      defaultValue: 'scheduled',
      options: [
        { label: 'Scheduled',  value: 'scheduled' },
        { label: 'Completed',  value: 'completed' },
        { label: 'Cancelled',  value: 'cancelled' },
        { label: 'No Show',    value: 'no_show' },
      ],
    },
    {
      name: 'source',
      type: 'select',
      defaultValue: 'website',
      options: [
        { label: 'Website Form', value: 'website' },
        { label: 'Calendly',     value: 'calendly' },
        { label: 'Manual',       value: 'manual' },
      ],
    },
    { name: 'service', type: 'text', admin: { description: 'Service requested at time of booking' } },
    { name: 'notes', type: 'textarea' },
  ],
  indexes: [
    { fields: ['tenant', 'startTime'] },
  ],
};
