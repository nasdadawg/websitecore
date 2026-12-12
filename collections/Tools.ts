/**
 * M11 — Tool registry.
 * Global (not tenant-scoped). Managed by agency owner only.
 * Defines every AI tool slug, its Fal.ai endpoint, and niche tags.
 * Client sites use this to discover available tools; the proxy uses it
 * to look up the correct Fal.ai endpoint.
 */
import type { CollectionConfig } from 'payload';
import { adminOnly } from '../access';

export const Tools: CollectionConfig = {
  slug: 'tools',
  admin: {
    useAsTitle: 'label',
    description: 'Registry of available AI tools. Agency owner managed.',
    defaultColumns: ['slug', 'label', 'niches', 'falEndpoint', 'enabled'],
  },
  access: {
    // Any authenticated user (or server-side override) can read the registry.
    read: ({ req: { user } }) => !!user,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: { description: 'Matches the enabledTools value on the Tenant e.g. "headshots"' },
    },
    { name: 'label', type: 'text', required: true },
    {
      name: 'toolType',
      type: 'select',
      required: true,
      defaultValue: 'image',
      options: [
        { label: 'Image Generation (Fal.ai)', value: 'image' },
        { label: 'Text Generation (OpenRouter)', value: 'text' },
        { label: 'Voice (VAPI)', value: 'voice' },
      ],
    },
    {
      name: 'niches',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'All Niches', value: 'all' },
        { label: 'Contractor / Home Service', value: 'contractor' },
        { label: 'Auto', value: 'auto' },
        { label: 'Real Estate', value: 'real_estate' },
      ],
    },
    {
      name: 'falEndpoint',
      type: 'text',
      admin: {
        description: 'Fal.ai model endpoint e.g. "fal-ai/image-apps-v2/headshot-photo"',
        condition: (data) => data?.toolType === 'image',
      },
    },
    {
      name: 'openrouterModel',
      type: 'text',
      admin: {
        description: 'OpenRouter model slug e.g. "google/gemini-flash-1.5"',
        condition: (data) => data?.toolType === 'text',
      },
    },
    {
      name: 'defaultPrompt',
      type: 'textarea',
      admin: { description: 'Default system/user prompt template for text tools' },
    },
    {
      name: 'inputSchema',
      type: 'json',
      admin: { description: 'JSON schema describing the tool input fields' },
    },
    // Cost estimate in hundredths of a cent for display/billing math
    {
      name: 'estCostHundredthsCent',
      type: 'number',
      defaultValue: 400,
      admin: { description: 'Estimated cost per call in 1/100 cents (400 = $0.04)' },
    },
    { name: 'enabled', type: 'checkbox', defaultValue: true },
  ],
};
