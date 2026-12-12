/**
 * Tool registry seed — run once after first deploy.
 * npx tsx seed/tools.ts
 *
 * Seeds the Tools collection with all 11 supported tools,
 * their Fal.ai endpoints, OpenRouter models, and estimated costs.
 */

const TOOLS = [
  // ─── Shared (all niches) ──────────────────────────────────────────────────
  {
    slug: 'headshots',
    label: 'AI Headshots',
    toolType: 'image',
    niches: ['all'],
    falEndpoint: 'fal-ai/image-apps-v2/headshot-photo',
    estCostHundredthsCent: 4000, // $0.04/image → 4000 hundredths of a cent
    enabled: true,
  },
  {
    slug: 'gbp',
    label: 'GBP Automation',
    toolType: 'text',
    niches: ['all'],
    openrouterModel: 'anthropic/claude-haiku',
    estCostHundredthsCent: 10,
    enabled: true,
  },
  {
    slug: 'review-flywheel',
    label: 'Review Flywheel (SMS)',
    toolType: 'text',
    niches: ['all'],
    estCostHundredthsCent: 0, // Twilio cost billed separately
    enabled: true,
  },

  // ─── Contractor ───────────────────────────────────────────────────────────
  {
    slug: 'before-after',
    label: 'Before/After Photo Restore',
    toolType: 'image',
    niches: ['contractor'],
    falEndpoint: 'fal-ai/image-apps-v2/photo-restoration',
    estCostHundredthsCent: 300,
    enabled: true,
  },
  {
    slug: 'room-redesign',
    label: 'Room Redesign / Staging',
    toolType: 'image',
    niches: ['contractor', 'real_estate'],
    falEndpoint: 'fal-ai/flux-2-lora-gallery/apartment-staging',
    estCostHundredthsCent: 500,
    enabled: true,
  },
  {
    slug: 'renovation-viz',
    label: 'Renovation Visualizer',
    toolType: 'image',
    niches: ['contractor'],
    falEndpoint: 'fal-ai/flux-2-lora-gallery/apartment-staging',
    estCostHundredthsCent: 500,
    enabled: true,
  },

  // ─── Auto ─────────────────────────────────────────────────────────────────
  {
    slug: 'car-photo-studio',
    label: 'Car Photo Studio',
    toolType: 'image',
    niches: ['auto'],
    falEndpoint: 'fal-ai/birefnet/v2',
    estCostHundredthsCent: 100,
    enabled: true,
  },
  {
    slug: 'car-before-after',
    label: 'Car Before/After',
    toolType: 'image',
    niches: ['auto'],
    falEndpoint: 'fal-ai/sima-upscaler',
    estCostHundredthsCent: 200,
    enabled: true,
  },

  // ─── Real Estate ──────────────────────────────────────────────────────────
  {
    slug: 'virtual-staging',
    label: 'Virtual Staging',
    toolType: 'image',
    niches: ['real_estate'],
    falEndpoint: 'fal-ai/flux-2-lora-gallery/apartment-staging',
    estCostHundredthsCent: 500,
    enabled: true,
  },
  {
    slug: 'listing-copy',
    label: 'Listing Copy Generator',
    toolType: 'text',
    niches: ['real_estate'],
    openrouterModel: 'google/gemini-flash-1.5',
    defaultPrompt: 'You are a professional real estate copywriter. Write MLS-ready listing copy.',
    estCostHundredthsCent: 5,
    enabled: true,
  },
  {
    slug: 'voice-followup',
    label: 'Voice Lead Follow-up (VAPI)',
    toolType: 'voice',
    niches: ['real_estate'],
    estCostHundredthsCent: 0, // VAPI billed separately
    enabled: true,
  },
];

console.log('Tools to seed:');
TOOLS.forEach((t) => console.log(`  ${t.slug} [${t.toolType}] → niches: ${t.niches.join(', ')}`));
console.log('\nRun via Payload Local API to actually insert:');
console.log('  npx payload seed (wire this to src/seed.ts in next phase)');
console.log('\nOr paste TOOLS array into Payload admin → Tools → Create.');

export { TOOLS };
