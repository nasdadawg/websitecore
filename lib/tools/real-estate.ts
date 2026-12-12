/**
 * M14 — Real estate niche tool input builders.
 */

export interface VirtualStagingOptions {
  imageUrl?: string;
  roomType?: 'living' | 'bedroom' | 'kitchen' | 'dining' | 'bathroom' | 'outdoor' | 'office';
  style?: 'modern' | 'traditional' | 'scandinavian' | 'luxury' | 'farmhouse' | 'minimalist';
  furnished?: boolean; // if true: de-furnish first, then stage
}

export interface ListingCopyOptions {
  beds: number;
  baths: number;
  sqft: number;
  address: string;
  price: number;
  features: string[];       // e.g. ['new kitchen', 'hardwood floors', 'pool']
  propertyType?: 'single-family' | 'condo' | 'townhouse' | 'multi-family' | 'land';
  tone?: 'professional' | 'warm' | 'luxury' | 'investment';
}

export interface VoiceFollowupOptions {
  customerPhone: string;    // E.164
  customerName: string;
  agentName: string;
  propertyAddress?: string;
}

/** Virtual staging — empty room → furnished */
export function virtualStagingPayload(opts: VirtualStagingOptions) {
  return {
    ...(opts.imageUrl ? { image_url: opts.imageUrl } : {}),
    room_type: opts.roomType ?? 'living',
    style: opts.style ?? 'modern',
    prompt:
      `${opts.style ?? 'modern'} ${opts.roomType ?? 'living room'} staging, ` +
      `professional real estate photography, bright natural light, luxury furniture, clean lines`,
  };
}

/** Listing copy — structured property data → MLS-ready copy prompt */
export function listingCopyPrompt(opts: ListingCopyOptions): string {
  const price = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(opts.price);

  return (
    `Write a compelling real estate listing for:\n` +
    `Address: ${opts.address}\n` +
    `Type: ${opts.propertyType ?? 'single-family'}\n` +
    `Price: ${price}\n` +
    `${opts.beds} bed / ${opts.baths} bath / ${opts.sqft.toLocaleString()} sqft\n` +
    `Key features: ${opts.features.join(', ')}\n\n` +
    `Write 3 sections:\n` +
    `1. HEADLINE (1 punchy line, under 10 words)\n` +
    `2. DESCRIPTION (2–3 short paragraphs, ${opts.tone ?? 'professional'} tone, MLS-ready)\n` +
    `3. BULLET POINTS (5 key highlights, single line each)\n\n` +
    `No filler phrases. No "dream home." No "you'll love it." Just facts + benefits.`
  );
}
