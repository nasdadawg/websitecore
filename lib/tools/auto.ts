/**
 * M14 — Auto niche tool input builders.
 * Client sites import these helpers and pass the output as the POST body
 * to /api/tools/[tool] on cantclone-core.
 */

export interface CarPhotoStudioOptions {
  imageUrl?: string;
  backgroundStyle?: 'showroom' | 'outdoor-road' | 'gradient' | 'white' | 'studio-grey';
  angle?: 'front' | 'rear' | 'side' | 'three-quarter';
}

export interface CarBeforeAfterOptions {
  imageUrl?: string;
  serviceType?: 'full-detail' | 'paint-correction' | 'ceramic-coating' | 'wrap' | 'general';
}

/** Car photo studio — remove lot background, place on clean backdrop */
export function carPhotoStudioPayload(opts: CarPhotoStudioOptions) {
  return {
    ...(opts.imageUrl ? { image_url: opts.imageUrl } : {}),
    background_style: opts.backgroundStyle ?? 'showroom',
    angle: opts.angle ?? 'three-quarter',
    prompt: `Professional automotive photography, ${opts.backgroundStyle ?? 'showroom'} background, studio lighting, luxury dealership quality`,
  };
}

/** Car before/after — enhance and restore detailing photos */
export function carBeforeAfterPayload(opts: CarBeforeAfterOptions) {
  return {
    ...(opts.imageUrl ? { image_url: opts.imageUrl } : {}),
    prompt: `After ${opts.serviceType ?? 'full detail'}, clean professional automotive photo, showroom quality`,
  };
}
