import type { CollectionConfig } from 'payload';
import { adminOnly, tenantScopedWrite } from '../access';

export const Services: CollectionConfig = {
  slug: 'services',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'featured', 'sortOrder'],
  },
  access: {
    // Public read so client sites can render service pages without auth
    read: () => true,
    create: tenantScopedWrite,
    update: tenantScopedWrite,
    delete: adminOnly,
  },
  fields: [
    { name: 'title', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      index: true,
      admin: { description: 'URL slug for the service page (e.g. "roof-replacement")' },
    },
    {
      name: 'shortDescription',
      type: 'textarea',
      admin: { description: '1–2 sentences for service cards and schema markup' },
    },
    {
      name: 'content',
      type: 'textarea',
      admin: { description: 'Full service page body copy (Markdown)' },
    },
    {
      name: 'icon',
      type: 'text',
      admin: { description: 'Phosphor icon name (e.g. "HouseSimple", "Wrench") used in service cards' },
    },
    {
      name: 'coverImage',
      type: 'text',
      admin: { description: 'Full URL of the service hero/thumbnail image' },
    },
    {
      name: 'priceRange',
      type: 'text',
      admin: { description: 'Display price range (e.g. "Starting at $850" or "$500–$3,000")' },
    },
    {
      name: 'duration',
      type: 'text',
      admin: { description: 'Typical job duration shown to customers (e.g. "1–2 days")' },
    },
    {
      name: 'featured',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Show prominently on the homepage services section' },
    },
    {
      name: 'sortOrder',
      type: 'number',
      defaultValue: 100,
      admin: { description: 'Lower number = shown first (ascending sort)' },
    },
    // SEO
    {
      name: 'seoTitle',
      type: 'text',
      admin: { description: '<title> tag override for the service page (60 chars max)' },
    },
    {
      name: 'seoDescription',
      type: 'textarea',
      admin: { description: 'Meta description for the service page (150–160 chars)' },
    },
  ],
};
