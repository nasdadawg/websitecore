import type { CollectionConfig } from 'payload';
import { adminOnly, tenantScopedWrite } from '../access';

export const Testimonials: CollectionConfig = {
  slug: 'testimonials',
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'rating', 'featured', 'source'],
  },
  access: {
    // Public read so client sites can display reviews without auth
    read: () => true,
    create: tenantScopedWrite,
    update: tenantScopedWrite,
    delete: adminOnly,
  },
  fields: [
    { name: 'name', type: 'text', required: true, admin: { description: 'Reviewer first name + last initial (e.g. "Maria G.")' } },
    {
      name: 'role',
      type: 'text',
      admin: { description: 'Short context shown under name (e.g. "Homeowner in Torrance" or "2024 Civic Type R")' },
    },
    {
      name: 'quote',
      type: 'textarea',
      required: true,
      admin: { description: 'Review text — keep under 3 lines for display (100–180 chars ideal)' },
    },
    {
      name: 'rating',
      type: 'number',
      defaultValue: 5,
      min: 1,
      max: 5,
      admin: { description: 'Star rating 1–5' },
    },
    {
      name: 'avatar',
      type: 'text',
      admin: { description: 'Full URL of reviewer avatar/photo (optional)' },
    },
    {
      name: 'featured',
      type: 'checkbox',
      defaultValue: false,
      admin: { description: 'Show on homepage testimonials section' },
    },
    {
      name: 'source',
      type: 'select',
      defaultValue: 'google',
      options: [
        { label: 'Google', value: 'google' },
        { label: 'Yelp', value: 'yelp' },
        { label: 'Facebook', value: 'facebook' },
        { label: 'Direct', value: 'direct' },
      ],
    },
    { name: 'reviewDate', type: 'date', admin: { description: 'Date of original review' } },
  ],
};
