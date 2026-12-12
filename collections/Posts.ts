import type { CollectionConfig } from 'payload';
import { adminOnly, tenantScopedWrite } from '../access';

export const Posts: CollectionConfig = {
  slug: 'posts',
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'publishedAt'],
  },
  access: {
    // Public read so client sites can fetch posts without auth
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
      admin: { description: 'URL-friendly identifier — unique within your tenant (e.g. "how-to-pick-a-roofer")' },
    },
    {
      name: 'excerpt',
      type: 'textarea',
      admin: { description: '1–2 sentences shown in blog listings and meta description fallback' },
    },
    {
      name: 'content',
      type: 'textarea',
      admin: { description: 'Markdown content for the blog post body' },
    },
    {
      name: 'coverImage',
      type: 'text',
      admin: { description: 'Full URL of the cover image (Unsplash, Cloudinary, etc.)' },
    },
    {
      name: 'status',
      type: 'select',
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
    },
    { name: 'publishedAt', type: 'date' },
    {
      name: 'tags',
      type: 'text',
      hasMany: true,
      admin: { description: 'Topics (e.g. "roofing", "insurance claims")' },
    },
    // SEO overrides
    {
      name: 'seoTitle',
      type: 'text',
      admin: {
        description: 'Override for <title> tag (60 chars max). Defaults to post title if blank.',
      },
    },
    {
      name: 'seoDescription',
      type: 'textarea',
      admin: {
        description: 'Meta description shown in Google (150–160 chars)',
      },
    },
  ],
};
