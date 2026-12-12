import type { CollectionConfig } from 'payload';
import { adminOnly, isAgencyOwner, tenantSelfRead } from '../access';

export const Tenants: CollectionConfig = {
  slug: 'tenants',
  admin: {
    useAsTitle: 'name',
    // Hide the Tenants collection from client-role navigation (agency-owner only).
    hidden: ({ user }) => !isAgencyOwner(user as never),
  },
  access: {
    read: tenantSelfRead,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true, index: true },
    { name: 'notifyEmail', type: 'email', required: true },
    // M11 — niche determines which tool toggles are shown in the admin UI
    {
      name: 'niche',
      type: 'select',
      defaultValue: 'contractor',
      options: [
        { label: 'Contractor / Home Service', value: 'contractor' },
        { label: 'Auto', value: 'auto' },
        { label: 'Real Estate', value: 'real_estate' },
      ],
    },
    // M11 — phone for Twilio SMS review requests
    {
      name: 'notifyPhone',
      type: 'text',
      admin: { description: 'E.164 format e.g. +13105550100 — used for SMS review requests' },
    },
    // M13 — Google review link included in SMS flywheel
    {
      name: 'googleReviewLink',
      type: 'text',
      admin: { description: 'Full Google review URL for this business' },
    },
    // M11 — which AI tools are active for this tenant's client sites
    {
      name: 'enabledTools',
      type: 'select',
      hasMany: true,
      admin: { description: 'Tools available on client sites for this tenant' },
      options: [
        // Shared across all niches
        { label: 'AI Headshots', value: 'headshots' },
        { label: 'GBP Automation', value: 'gbp' },
        { label: 'Review Flywheel (SMS)', value: 'review-flywheel' },
        // Contractor
        { label: 'Before/After Photo Restore', value: 'before-after' },
        { label: 'Room Redesign / Virtual Staging', value: 'room-redesign' },
        { label: 'Renovation Visualizer', value: 'renovation-viz' },
        // Auto
        { label: 'Car Photo Studio', value: 'car-photo-studio' },
        { label: 'Car Before/After', value: 'car-before-after' },
        // Real Estate
        { label: 'Virtual Staging', value: 'virtual-staging' },
        { label: 'Listing Copy Generator', value: 'listing-copy' },
        { label: 'Voice Lead Follow-up — AI calls within 60s (VAPI)', value: 'voice-followup' },
      ],
    },
    // M11 — monthly AI spend cap in cents (default $50)
    {
      name: 'aiSpendLimitCents',
      type: 'number',
      defaultValue: 5000,
      admin: { description: 'Monthly Fal.ai spend cap per tenant in cents (5000 = $50)' },
    },
  ],
};
