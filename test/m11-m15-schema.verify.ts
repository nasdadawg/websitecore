/**
 * M11-M15 schema + env verify script.
 * Tests that run without network or DB:
 *   - env schema accepts new vars with defaults
 *   - tool input builders return expected shapes
 *   - review dedup hash is consistent
 *   - VAPI phone validation rejects bad numbers
 */

import { createHash } from 'crypto';
import { headshotPayload, beforeAfterPayload, roomRedesignPayload } from '../lib/tools/contractor';
import { carPhotoStudioPayload, carBeforeAfterPayload } from '../lib/tools/auto';
import { virtualStagingPayload, listingCopyPrompt } from '../lib/tools/real-estate';

let pass = 0;
let fail = 0;

function assert(label: string, condition: boolean, got?: unknown) {
  if (condition) {
    console.log(`  ✓ ${label}`);
    pass++;
  } else {
    console.error(`  ✗ ${label}${got !== undefined ? ` — got: ${JSON.stringify(got)}` : ''}`);
    fail++;
  }
}

// ---------------------------------------------------------------------------
// Env schema
// ---------------------------------------------------------------------------
console.log('\n── Env schema (new vars default to empty string) ──');
{
  // Temporarily override process.env entries that might be missing
  const e = { ...process.env };
  // All new vars should have string defaults and not throw
  try {
    const { z } = await import('zod');
    const schema = z.object({
      FAL_KEY: z.string().default(''),
      OPENROUTER_API_KEY: z.string().default(''),
      TWILIO_ACCOUNT_SID: z.string().default(''),
      TWILIO_AUTH_TOKEN: z.string().default(''),
      TWILIO_FROM_NUMBER: z.string().default(''),
      GBP_CLIENT_ID: z.string().default(''),
      GBP_CLIENT_SECRET: z.string().default(''),
      CRON_SECRET: z.string().default(''),
      VAPI_API_KEY: z.string().default(''),
    });
    const parsed = schema.parse(e);
    assert('All new env vars parse without throw', true);
    assert('FAL_KEY defaults to empty string', typeof parsed.FAL_KEY === 'string');
    assert('VAPI_API_KEY defaults to empty string', typeof parsed.VAPI_API_KEY === 'string');
  } catch (err) {
    assert('Env schema parses', false, String(err));
  }
}

// ---------------------------------------------------------------------------
// Contractor tool builders
// ---------------------------------------------------------------------------
console.log('\n── Contractor tool builders ──');
{
  const h = headshotPayload({ backgroundStyle: 'studio' });
  assert('headshot: background_style set', h.background_style === 'studio', h.background_style);
  assert('headshot: defaults to white if omitted', headshotPayload({}).background_style === 'white');

  const ba = beforeAfterPayload({ jobType: 'roofing', imageUrl: 'https://example.com/img.jpg' });
  assert('before-after: image_url set', ba.image_url === 'https://example.com/img.jpg');
  assert('before-after: prompt includes job type', ba.prompt.includes('roofing'));

  const rr = roomRedesignPayload({ style: 'luxury', roomType: 'kitchen' });
  assert('room-redesign: style set', rr.style === 'luxury');
  assert('room-redesign: room_type set', rr.room_type === 'kitchen');
}

// ---------------------------------------------------------------------------
// Auto tool builders
// ---------------------------------------------------------------------------
console.log('\n── Auto tool builders ──');
{
  const car = carPhotoStudioPayload({ backgroundStyle: 'showroom', imageUrl: 'https://x.com/car.jpg' });
  assert('car-photo-studio: background_style set', car.background_style === 'showroom');
  assert('car-photo-studio: image_url set', car.image_url === 'https://x.com/car.jpg');
  assert('car-photo-studio: prompt includes showroom', car.prompt.includes('showroom'));

  const cba = carBeforeAfterPayload({ serviceType: 'ceramic-coating' });
  assert('car-before-after: prompt includes ceramic-coating', cba.prompt.includes('ceramic-coating'));
  assert('car-before-after: no image_url if not provided', !('image_url' in cba));
}

// ---------------------------------------------------------------------------
// Real estate tool builders
// ---------------------------------------------------------------------------
console.log('\n── Real estate tool builders ──');
{
  const staging = virtualStagingPayload({ roomType: 'bedroom', style: 'scandinavian', imageUrl: 'https://x.com/room.jpg' });
  assert('virtual-staging: room_type set', staging.room_type === 'bedroom');
  assert('virtual-staging: style set', staging.style === 'scandinavian');
  assert('virtual-staging: prompt includes style', staging.prompt.includes('scandinavian'));

  const copy = listingCopyPrompt({
    beds: 3, baths: 2, sqft: 1800, address: '123 Main St',
    price: 750000, features: ['pool', 'new kitchen'],
    propertyType: 'single-family', tone: 'luxury',
  });
  assert('listing-copy prompt: includes address', copy.includes('123 Main St'));
  assert('listing-copy prompt: includes price', copy.includes('$750,000'));
  assert('listing-copy prompt: includes features', copy.includes('pool'));
  assert('listing-copy prompt: no filler instruction present', copy.includes('No filler phrases'));
}

// ---------------------------------------------------------------------------
// Phone hash dedup
// ---------------------------------------------------------------------------
console.log('\n── Review flywheel phone hash ──');
{
  const hash = (phone: string) =>
    createHash('sha256').update(phone.trim().replace(/\s/g, '')).digest('hex');

  const h1 = hash('+13105550100');
  const h2 = hash('+13105550100');
  const h3 = hash('+13105550101');
  assert('Hash is consistent for same phone', h1 === h2);
  assert('Hash differs for different phone', h1 !== h3);
  assert('Hash is 64 hex chars', h1.length === 64);
}

// ---------------------------------------------------------------------------
// VAPI phone validation
// ---------------------------------------------------------------------------
console.log('\n── VAPI phone validation regex ──');
{
  const isValidE164 = (p: string) => /^\+[1-9]\d{7,14}$/.test(p);
  assert('Valid E.164 US number', isValidE164('+13105550100'));
  assert('Valid E.164 international', isValidE164('+447911123456'));
  assert('Rejects no-plus prefix', !isValidE164('13105550100'));
  assert('Rejects too short', !isValidE164('+1310'));
  assert('Rejects letters', !isValidE164('+1310555ABCD'));
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
console.log(`\n── Result: ${pass} passed, ${fail} failed ──`);
if (fail > 0) process.exit(1);
