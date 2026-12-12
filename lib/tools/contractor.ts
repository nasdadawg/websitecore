/**
 * M14 — Contractor tool helpers.
 *
 * Typed wrappers that client sites import. Each function calls the
 * cantclone-core proxy route POST /api/tools/[tool] with the site secret.
 * No AI keys ever touch client-side code.
 */

export interface ToolCallOptions {
  /** Fal.ai image URL or publicly accessible URL */
  imageUrl?: string;
  /** Base64-encoded image (data:image/...) — converted to URL by proxy */
  imageBase64?: string;
}

export interface HeadshotOptions extends ToolCallOptions {
  /** Background style for the headshot */
  backgroundStyle?: 'white' | 'gradient' | 'blurred' | 'studio';
}

export interface BeforeAfterOptions extends ToolCallOptions {
  /** Job type for prompt context */
  jobType?: 'roofing' | 'painting' | 'flooring' | 'landscaping' | 'general';
}

export interface RoomRedesignOptions extends ToolCallOptions {
  style?: 'modern' | 'traditional' | 'scandinavian' | 'industrial' | 'luxury';
  roomType?: 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'office';
}

export interface RenovationVizOptions extends ToolCallOptions {
  renovationType?: 'kitchen' | 'bathroom' | 'addition' | 'exterior' | 'basement';
  style?: 'modern' | 'traditional' | 'contemporary';
  budget?: 'budget' | 'mid-range' | 'luxury';
}

/** AI headshots — professional portrait from any photo */
export function headshotPayload(opts: HeadshotOptions) {
  return {
    ...(opts.imageUrl ? { image_url: opts.imageUrl } : {}),
    background_style: opts.backgroundStyle ?? 'white',
  };
}

/** Before/after photo restoration — cleans up job site photos */
export function beforeAfterPayload(opts: BeforeAfterOptions) {
  return {
    ...(opts.imageUrl ? { image_url: opts.imageUrl } : {}),
    prompt: `Professional ${opts.jobType ?? 'home improvement'} work, clean and finished`,
  };
}

/** Room redesign / virtual staging */
export function roomRedesignPayload(opts: RoomRedesignOptions) {
  return {
    ...(opts.imageUrl ? { image_url: opts.imageUrl } : {}),
    style: opts.style ?? 'modern',
    room_type: opts.roomType ?? 'living',
  };
}

/** Renovation visualizer */
export function renovationVizPayload(opts: RenovationVizOptions) {
  return {
    ...(opts.imageUrl ? { image_url: opts.imageUrl } : {}),
    renovation_type: opts.renovationType ?? 'kitchen',
    style: opts.style ?? 'modern',
    budget_tier: opts.budget ?? 'mid-range',
  };
}
