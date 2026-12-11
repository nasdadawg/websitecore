# M11–M15: Tools Integration Plan
# cantclone-core — Contractor / Auto / Real Estate

> **Goal:** Extend cantclone-core into a full multi-niche AI tools backend.
> One Payload instance. Three niches. Every tool tenant-toggleable.
> Client sites call this backend — they never touch AI keys directly.

---

## Architecture Overview

```
cantclone-core (Payload CMS — control plane)
│
├── Tenant config: niche + enabledTools + integrations (GBP, Twilio)
├── Tool registry: slug + muapiEndpoint + niche tags
├── MuAPI proxy: POST /api/tools/[tool] — validates tenant secret → calls MuAPI
├── GBP automation: OAuth per tenant → posts, review replies, rank tracking
├── Review flywheel: job complete → Twilio SMS → Google review link
└── Niche tools:
    ├── Contractors: headshots, before/after, room redesign, renovation viz
    ├── Auto: car photo studio, before/after detailing
    └── Real Estate: virtual staging, listing copy, voice lead follow-up
```

**New env vars needed:**
- `MUAPI_API_KEY`
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`
- `GBP_CLIENT_ID`, `GBP_CLIENT_SECRET`
- `VAPI_API_KEY` (M15, real estate voice)

**New Payload collections:**
- `tools` — registry of available tools
- `tool-usage` — per-tenant usage log
- `gbp-connections` — GBP OAuth tokens per tenant
- `review-requests` — SMS review request log

**Existing collections touched:**
- `tenants` — add `niche` + `enabledTools` + `notifyPhone`
- `sites` — no changes
- `leads` — add `jobCompletedAt` to trigger review flywheel

---

## M11 — Tool Registry + Tenant Config Foundation

**Goal:** Payload schema that powers all future tool toggles.
**Commit target:** `feat: M11 tool registry and tenant config`

---

### Task 1: Add niche + notifyPhone + enabledTools to Tenants

**Files:**
- Modify: `collections/Tenants.ts`

```typescript
// Add these fields to the fields array in Tenants.ts
{
  name: 'niche',
  type: 'select',
  required: true,
  defaultValue: 'contractor',
  options: [
    { label: 'Contractor / Home Service', value: 'contractor' },
    { label: 'Auto', value: 'auto' },
    { label: 'Real Estate', value: 'real_estate' },
  ],
},
{
  name: 'notifyPhone',
  type: 'text',
  admin: { description: 'E.164 format e.g. +13105550100 — used for SMS review requests' },
},
{
  name: 'enabledTools',
  type: 'select',
  hasMany: true,
  options: [
    // Shared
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
    { label: 'Voice Lead Follow-up', value: 'voice-followup' },
  ],
},
{
  name: 'muapiSpendLimitCents',
  type: 'number',
  defaultValue: 5000,
  admin: { description: 'Monthly MuAPI spend cap per tenant in cents (default $50)' },
},
```

**Verify:** `npx tsc --noEmit` → 0

**Commit:** `feat: M11 add niche + enabledTools + notifyPhone to Tenant`

---

### Task 2: Create Tool collection (registry)

**Files:**
- Create: `collections/Tools.ts`

```typescript
import type { CollectionConfig } from 'payload';
import { adminOnly } from '../access';

export const Tools: CollectionConfig = {
  slug: 'tools',
  admin: {
    useAsTitle: 'label',
    description: 'Registry of available AI tools. Managed by agency owner.',
  },
  access: {
    read: () => true,   // tenant sites can read the tool list
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    { name: 'slug', type: 'text', required: true, unique: true, index: true },
    { name: 'label', type: 'text', required: true },
    {
      name: 'niches',
      type: 'select',
      hasMany: true,
      options: [
        { label: 'All', value: 'all' },
        { label: 'Contractor', value: 'contractor' },
        { label: 'Auto', value: 'auto' },
        { label: 'Real Estate', value: 'real_estate' },
      ],
    },
    {
      name: 'muapiEndpoint',
      type: 'text',
      admin: { description: 'MuAPI model/endpoint slug e.g. flux-pro-ultra' },
    },
    {
      name: 'inputSchema',
      type: 'json',
      admin: { description: 'JSON schema for the tool\'s input fields' },
    },
    { name: 'enabled', type: 'checkbox', defaultValue: true },
  ],
};
```

**Files:**
- Modify: `collections/index.ts` — add `Tools` to exports + plugins array

**Verify:** `npx tsc --noEmit` → 0

**Commit:** `feat: M11 add Tools collection`

---

### Task 3: Create ToolUsage collection (per-tenant usage log)

**Files:**
- Create: `collections/ToolUsage.ts`

```typescript
import type { CollectionConfig } from 'payload';
import { adminOnly, tenantScopedRead } from '../access';

export const ToolUsage: CollectionConfig = {
  slug: 'tool-usage',
  admin: { useAsTitle: 'toolSlug' },
  access: {
    read: tenantScopedRead,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    {
      name: 'tenant',
      type: 'relationship',
      relationTo: 'tenants',
      required: true,
      index: true,
    },
    { name: 'toolSlug', type: 'text', required: true, index: true },
    { name: 'costCents', type: 'number', defaultValue: 0 },
    { name: 'inputSummary', type: 'text', admin: { description: 'No PII — file type + dimensions only' } },
    { name: 'success', type: 'checkbox', defaultValue: true },
    { name: 'errorMessage', type: 'text' },
    { name: 'createdAt', type: 'date' },
  ],
};
```

**Modify:** `collections/index.ts` — add `ToolUsage`

**Verify:** `npx tsc --noEmit` → 0, `npm run build` → 0

**Commit:** `feat: M11 add ToolUsage collection`

---

### Task 4: Add MUAPI_API_KEY to env schema

**Files:**
- Modify: `lib/env.ts`

```typescript
// Add inside envSchema:
MUAPI_API_KEY: z.string().default(""),
TWILIO_ACCOUNT_SID: z.string().default(""),
TWILIO_AUTH_TOKEN: z.string().default(""),
TWILIO_FROM_NUMBER: z.string().default(""),
GBP_CLIENT_ID: z.string().default(""),
GBP_CLIENT_SECRET: z.string().default(""),
```

**Verify:** `npx tsc --noEmit` → 0

**Commit:** `feat: M11 add new env vars to schema`

---

### Task 5: Run migration + verify:all

```bash
cd ~/cantclone-core
npm run build
npm run verify:all
```

All 23 vitest + 5 verify scripts must pass.

**Commit:** `feat: M11 schema foundation complete`

---

## M12 — MuAPI Proxy + Image Tools

**Goal:** Single server-side route that proxies all AI image calls to MuAPI.
Tenant secret → validates tenant → checks tool enabled → calls MuAPI → logs usage → returns result.

**Commit target:** `feat: M12 MuAPI proxy and image tools`

---

### Task 6: Create MuAPI client lib

**Files:**
- Create: `lib/muapi.ts`

```typescript
import { captureException } from "@sentry/node";
import { env } from "@/lib/env";

export interface MuAPIRequest {
  model: string;           // e.g. "flux-pro-ultra"
  inputs: Record<string, unknown>;
}

export interface MuAPIResult {
  ok: true;
  imageUrl: string;
  costCents: number;
} | {
  ok: false;
  error: string;
}

const MUAPI_BASE = "https://api.muapi.ai/v1";

export async function callMuAPI(req: MuAPIRequest): Promise<MuAPIResult> {
  try {
    const res = await fetch(`${MUAPI_BASE}/images/generations`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.MUAPI_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ model: req.model, ...req.inputs }),
    });

    if (!res.ok) {
      const err = await res.text();
      return { ok: false, error: `MuAPI ${res.status}: ${err}` };
    }

    const data = await res.json();
    // MuAPI returns { data: [{ url }], usage: { cost } }
    return {
      ok: true,
      imageUrl: data.data?.[0]?.url ?? "",
      costCents: Math.round((data.usage?.cost ?? 0) * 100),
    };
  } catch (err) {
    captureException(err, { tags: { muapi_error: "true" } });
    return { ok: false, error: String(err) };
  }
}
```

**Verify:** `npx tsc --noEmit` → 0

**Commit:** `feat: M12 MuAPI client lib`

---

### Task 7: Create tool resolver (tenant auth + tool check)

**Files:**
- Create: `lib/tools/resolve-tool.ts`

```typescript
import { getPayload } from "payload";
import config from "@/payload.config";

export type ToolResolveResult =
  | { ok: true; tenantId: string; muapiEndpoint: string }
  | { ok: false; status: number; error: string };

export async function resolveTool(
  siteSecret: string,
  toolSlug: string
): Promise<ToolResolveResult> {
  const payload = await getPayload({ config });

  // 1. Resolve site → tenant
  const sites = await payload.find({
    collection: "sites",
    where: { secret: { equals: siteSecret } },
    limit: 1,
    overrideAccess: true,
  });

  if (!sites.docs.length) {
    return { ok: false, status: 401, error: "Invalid site secret" };
  }

  const site = sites.docs[0];
  const tenantId = typeof site.tenant === "string"
    ? site.tenant
    : (site.tenant as { id: string }).id;

  // 2. Load tenant + check tool enabled
  const tenant = await payload.findByID({
    collection: "tenants",
    id: tenantId,
    overrideAccess: true,
  });

  const enabledTools = (tenant.enabledTools as string[]) ?? [];
  if (!enabledTools.includes(toolSlug)) {
    return { ok: false, status: 403, error: `Tool '${toolSlug}' not enabled for this tenant` };
  }

  // 3. Load tool registry entry
  const tools = await payload.find({
    collection: "tools",
    where: {
      and: [
        { slug: { equals: toolSlug } },
        { enabled: { equals: true } },
      ],
    },
    limit: 1,
    overrideAccess: true,
  });

  if (!tools.docs.length) {
    return { ok: false, status: 404, error: `Tool '${toolSlug}' not found` };
  }

  return {
    ok: true,
    tenantId,
    muapiEndpoint: tools.docs[0].muapiEndpoint as string,
  };
}
```

**Verify:** `npx tsc --noEmit` → 0

**Commit:** `feat: M12 tool resolver`

---

### Task 8: Create MuAPI proxy route

**Files:**
- Create: `app/api/tools/[tool]/route.ts`

```typescript
import { NextRequest, NextResponse } from "next/server";
import { resolveTool } from "@/lib/tools/resolve-tool";
import { callMuAPI } from "@/lib/muapi";
import { getPayload } from "payload";
import config from "@/payload.config";

export async function POST(
  req: NextRequest,
  { params }: { params: { tool: string } }
) {
  const toolSlug = params.tool;

  // Auth via Authorization: Bearer <site-secret>
  const secret = req.headers.get("authorization")?.replace("Bearer ", "") ?? "";
  if (!secret) {
    return NextResponse.json({ error: "Missing site secret" }, { status: 401 });
  }

  const resolved = await resolveTool(secret, toolSlug);
  if (!resolved.ok) {
    return NextResponse.json({ error: resolved.error }, { status: resolved.status });
  }

  const body = await req.json().catch(() => ({}));

  const result = await callMuAPI({
    model: resolved.muapiEndpoint,
    inputs: body,
  });

  // Log usage (non-blocking)
  const payload = await getPayload({ config });
  payload.create({
    collection: "tool-usage",
    data: {
      tenant: resolved.tenantId,
      toolSlug,
      costCents: result.ok ? result.costCents : 0,
      success: result.ok,
      errorMessage: result.ok ? undefined : result.error,
      createdAt: new Date().toISOString(),
    },
    overrideAccess: true,
  }).catch(() => {}); // fire-and-forget

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  return NextResponse.json({ imageUrl: result.imageUrl });
}
```

**Verify:** `npx tsc --noEmit` → 0, `npm run build` → 0

**Commit:** `feat: M12 MuAPI proxy route POST /api/tools/[tool]`

---

### Task 9: Write tool proxy tests

**Files:**
- Create: `test/m12-tools-proxy.verify.ts`

Tests to cover:
1. No auth header → 401
2. Valid secret, tool not enabled → 403
3. Valid secret, tool enabled, MuAPI key missing (empty) → graceful error not 500
4. Tool slug not in registry → 404

Run: `npx tsx test/m12-tools-proxy.verify.ts` → exit 0

**Commit:** `test: M12 tool proxy verify script`

---

### Task 10: Seed tool registry with initial tools

**Files:**
- Create: `seed/tools.ts`

```typescript
// Run once: npx tsx seed/tools.ts
// Seeds the Tools collection with all supported tools + their MuAPI endpoints.

const TOOLS = [
  // Shared
  { slug: "headshots",      label: "AI Headshots",             niches: ["all"],         muapiEndpoint: "flux-pro-ultra" },
  // Contractor
  { slug: "before-after",   label: "Before/After Restore",     niches: ["contractor"],  muapiEndpoint: "clarity-upscaler" },
  { slug: "room-redesign",  label: "Room Redesign / Staging",  niches: ["contractor", "real_estate"], muapiEndpoint: "interior-design" },
  { slug: "renovation-viz", label: "Renovation Visualizer",    niches: ["contractor"],  muapiEndpoint: "interior-design" },
  // Auto
  { slug: "car-photo-studio",  label: "Car Photo Studio",      niches: ["auto"],        muapiEndpoint: "background-removal" },
  { slug: "car-before-after",  label: "Car Before/After",      niches: ["auto"],        muapiEndpoint: "clarity-upscaler" },
  // Real Estate
  { slug: "virtual-staging",   label: "Virtual Staging",       niches: ["real_estate"], muapiEndpoint: "interior-design" },
  { slug: "listing-copy",      label: "Listing Copy Generator",niches: ["real_estate"], muapiEndpoint: null }, // uses OpenAI, not MuAPI
];
```

**Commit:** `feat: M12 tool seed script`

---

## M13 — GBP Automation + Review Flywheel

**Goal:** Each tenant authorizes their Google Business Profile once.
Then: auto-posts, auto-replies to reviews, SMS review requests after job completion.

**Commit target:** `feat: M13 GBP automation and review flywheel`

---

### Task 11: Create GBPConnection collection

**Files:**
- Create: `collections/GBPConnections.ts`

```typescript
import type { CollectionConfig } from 'payload';
import { adminOnly, tenantScopedRead } from '../access';

export const GBPConnections: CollectionConfig = {
  slug: 'gbp-connections',
  admin: { useAsTitle: 'locationName' },
  access: {
    read: tenantScopedRead,
    create: adminOnly,
    update: adminOnly,
    delete: adminOnly,
  },
  fields: [
    { name: 'tenant', type: 'relationship', relationTo: 'tenants', required: true, index: true },
    { name: 'locationName', type: 'text' },
    { name: 'gbpAccountId', type: 'text' },
    { name: 'gbpLocationId', type: 'text' },
    // Tokens stored encrypted — never expose in API reads
    {
      name: 'accessToken',
      type: 'text',
      access: { read: () => false },
    },
    {
      name: 'refreshToken',
      type: 'text',
      access: { read: () => false },
    },
    { name: 'tokenExpiresAt', type: 'date' },
    { name: 'connected', type: 'checkbox', defaultValue: false },
  ],
};
```

**Commit:** `feat: M13 GBPConnections collection`

---

### Task 12: GBP OAuth flow routes

**Files:**
- Create: `app/api/gbp/connect/route.ts` — redirects tenant to Google OAuth
- Create: `app/api/gbp/callback/route.ts` — exchanges code for tokens, saves to GBPConnections

```typescript
// connect/route.ts — initiates OAuth
// Tenant calls: GET /api/gbp/connect?secret=<site-secret>
// Redirects to Google OAuth consent screen

// callback/route.ts — Google redirects here with ?code=...&state=<tenantId>
// Exchanges code for access + refresh tokens
// Saves to GBPConnections, marks connected: true
// Redirects tenant to /admin (success confirmation)
```

**Env needed:** `GBP_CLIENT_ID`, `GBP_CLIENT_SECRET`, `APP_URL` (already in env.ts)

**Commit:** `feat: M13 GBP OAuth connect + callback routes`

---

### Task 13: GBP post + review-reply lib

**Files:**
- Create: `lib/gbp.ts`

```typescript
// Wraps Google Business Profile API v4
// Functions:
//   postUpdate(locationId, token, text, photoUrl?) — creates a GBP post
//   replyToReview(locationId, token, reviewId, reply) — posts review reply
//   listNewReviews(locationId, token, since: Date) — fetches reviews since date
//   refreshAccessToken(refreshToken) → new accessToken + expiry
```

**Commit:** `feat: M13 GBP lib (post, reply, list reviews)`

---

### Task 14: Review Flywheel — SMS trigger on lead completion

**Files:**
- Create: `collections/ReviewRequests.ts` — log of sent requests
- Create: `lib/review-request.ts` — Twilio SMS sender

```typescript
// lib/review-request.ts
// triggerReviewRequest(tenantId, customerPhone, customerName)
//   1. Checks ReviewRequests: has this phone been asked in last 90 days? → skip
//   2. Sends SMS via Twilio: "Hi {name}, thanks for choosing {business}!
//      We'd love your feedback: {googleReviewLink}"
//   3. Logs to ReviewRequests collection
```

- Modify: `collections/Leads.ts` — add `jobCompletedAt` date field + `customerPhone` field
- Create: `app/api/leads/[id]/complete/route.ts` — PATCH endpoint, sets `jobCompletedAt`, triggers review SMS if `review-flywheel` tool enabled for tenant

**Commit:** `feat: M13 review flywheel SMS on lead completion`

---

### Task 15: GBP auto-post cron (weekly)

**Files:**
- Create: `app/api/cron/gbp-weekly-post/route.ts`

```typescript
// Called by Vercel Cron weekly (vercel.json schedule)
// For each tenant with gbp enabled + connected GBPConnection:
//   1. Generates a post via OpenAI (short seasonal update or offer)
//   2. Posts to GBP via lib/gbp.ts postUpdate()
//   3. Logs to ToolUsage
// Protected by CRON_SECRET header check
```

- Create: `vercel.json` (or modify if exists) — add cron schedule

**Commit:** `feat: M13 GBP weekly auto-post cron`

---

### Task 16: Auto-reply to new reviews cron (daily)

**Files:**
- Create: `app/api/cron/gbp-review-replies/route.ts`

```typescript
// Runs daily via Vercel Cron
// For each tenant with gbp enabled + connected GBPConnection:
//   1. Fetches reviews since last run via listNewReviews()
//   2. For each unanswered review: generate reply via OpenAI
//      (tone: professional, grateful, no PII, mentions business name)
//   3. Posts reply via replyToReview()
//   4. Logs to ToolUsage
```

**Commit:** `feat: M13 GBP daily review-reply cron`

---

### Task 17: M13 verify scripts + verify:all

- Create: `test/m13-gbp.verify.ts` — unit tests for lib/gbp token refresh, post format
- Create: `test/m13-review-flywheel.verify.ts` — dedup check (same phone < 90 days → skip)
- Add both to `verify:all` in `package.json`

Run: `npm run verify:all` → all pass

**Commit:** `test: M13 GBP and review flywheel verify scripts`

---

## M14 — Niche-Specific Tools

**Goal:** Thin wrappers per niche that call the MuAPI proxy with the right
inputs. Client sites import these as typed helpers.

**Commit target:** `feat: M14 niche-specific tool wrappers`

---

### Task 18: Contractor tools

**Files:**
- Create: `lib/tools/contractor.ts`

```typescript
// headshots(siteSecret, photoBase64) → imageUrl
//   Calls POST /api/tools/headshots
//   MuAPI model: flux-pro-ultra, prompt: "professional headshot, clean background"

// beforeAfter(siteSecret, beforeBase64, jobType) → imageUrl
//   Calls POST /api/tools/before-after
//   Model: clarity-upscaler

// roomRedesign(siteSecret, roomPhotoBase64, style) → imageUrl
//   Calls POST /api/tools/room-redesign
//   Model: interior-design, prompt includes style param

// renovationViz(siteSecret, roomPhotoBase64, renovationType, budget) → imageUrl + estimatedCost
//   Calls POST /api/tools/renovation-viz
//   Returns AI image + rough cost estimate
```

**Commit:** `feat: M14 contractor tool helpers`

---

### Task 19: Auto tools

**Files:**
- Create: `lib/tools/auto.ts`

```typescript
// carPhotoStudio(siteSecret, carPhotoBase64, backgroundStyle) → imageUrl
//   Calls POST /api/tools/car-photo-studio
//   backgroundStyle: 'showroom' | 'outdoor' | 'gradient' | 'white'
//   Model: background-removal + composite

// carBeforeAfter(siteSecret, beforeBase64) → imageUrl
//   Calls POST /api/tools/car-before-after
//   Model: clarity-upscaler, enhanced for automotive detail work
```

**Commit:** `feat: M14 auto tool helpers`

---

### Task 20: Real estate tools

**Files:**
- Create: `lib/tools/real-estate.ts`

```typescript
// virtualStaging(siteSecret, roomPhotoBase64, roomType, style) → imageUrl
//   Calls POST /api/tools/virtual-staging
//   roomType: 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'exterior'
//   style: 'modern' | 'traditional' | 'scandinavian' | 'luxury'

// listingCopy(siteSecret, propertyData) → { headline, description, bullets }
//   Calls OpenAI directly (not MuAPI — text generation)
//   propertyData: { beds, baths, sqft, address, features[], price }
//   Returns MLS-ready listing copy, SEO-optimized

// voiceFollowup(siteSecret, leadPhone, leadName, propertyAddress) → callId
//   Calls VAPI API to initiate an AI voice call
//   Script: introduce agent, confirm interest, offer to book showing
//   Returns VAPI call ID for status tracking
```

**Commit:** `feat: M14 real estate tool helpers`

---

### Task 21: M14 verify scripts

- Create: `test/m14-tools.verify.ts`
  - contractor: headshots input validation
  - auto: carPhotoStudio valid backgrounds accepted
  - real estate: listingCopy required fields enforced

Run: `npm run verify:all` → all pass

**Commit:** `test: M14 tool helper verify scripts`

---

## M15 — Voice Lead Follow-up (Real Estate)

**Goal:** When a real estate lead comes in, trigger an AI voice call within
60 seconds via VAPI. Lead answers → AI qualifies, books showing.

**Commit target:** `feat: M15 VAPI voice lead follow-up`

---

### Task 22: Add VAPI_API_KEY to env

**Files:**
- Modify: `lib/env.ts` — add `VAPI_API_KEY: z.string().default("")`

**Commit:** `feat: M15 add VAPI_API_KEY to env`

---

### Task 23: VAPI client lib

**Files:**
- Create: `lib/vapi.ts`

```typescript
// initiateLeadCall(leadPhone, leadName, agentName, propertyAddress) → callId
//   POST https://api.vapi.ai/call
//   Uses VAPI_API_KEY
//   Script template: "Hi {leadName}, this is {agentName}'s AI assistant.
//     You just inquired about {propertyAddress}. Are you available to..."
//   Returns callId for status polling

// getCallStatus(callId) → 'queued' | 'in-progress' | 'completed' | 'failed'
```

**Commit:** `feat: M15 VAPI client lib`

---

### Task 24: Wire voice follow-up to lead intake

**Files:**
- Modify: `lib/leads/intake.ts`

```typescript
// After lead is written to Payload:
// If tenant has 'voice-followup' in enabledTools AND tenant.niche === 'real_estate':
//   fire-and-forget: initiateLeadCall(lead.phone, lead.name, tenant.name, site.domain)
//   Log VAPI callId to LeadEvents
```

**Commit:** `feat: M15 wire voice follow-up to lead intake`

---

### Task 25: M15 verify + final verify:all

- Create: `test/m15-voice.verify.ts`
  - voice-followup not triggered for non-real_estate tenants
  - voice-followup not triggered when tool not in enabledTools
  - fires when both conditions met (mock VAPI)

Run: `npm run verify:all` → all pass

**Commit:** `test: M15 voice follow-up verify scripts`

---

## Milestone Summary

| Milestone | What it ships | New routes | New collections |
|---|---|---|---|
| **M11** | Tool registry + tenant config schema | — | tools, tool-usage |
| **M12** | MuAPI proxy — all AI image tools | POST /api/tools/[tool] | — |
| **M13** | GBP automation + review flywheel | /api/gbp/connect, /api/gbp/callback, /api/leads/[id]/complete, 2 crons | gbp-connections, review-requests |
| **M14** | Niche tool helpers (contractor/auto/RE) | — | — |
| **M15** | VAPI voice follow-up (real estate) | — | — |

## New env vars by milestone

```bash
# M11-M12
MUAPI_API_KEY=

# M13
TWILIO_ACCOUNT_SID=
TWILIO_AUTH_TOKEN=
TWILIO_FROM_NUMBER=   # E.164 e.g. +13105550100
GBP_CLIENT_ID=
GBP_CLIENT_SECRET=
CRON_SECRET=          # random string, protects cron endpoints

# M15
VAPI_API_KEY=
```

## Per-niche toggle cheatsheet (admin reference)

| enabledTools value | Contractor | Auto | Real Estate |
|---|---|---|---|
| `headshots` | ✅ | ✅ | ✅ |
| `gbp` | ✅ | ✅ | ✅ |
| `review-flywheel` | ✅ | ✅ | ✅ |
| `before-after` | ✅ | — | — |
| `room-redesign` | ✅ | — | ✅ |
| `renovation-viz` | ✅ | — | — |
| `car-photo-studio` | — | ✅ | — |
| `car-before-after` | — | ✅ | — |
| `virtual-staging` | — | — | ✅ |
| `listing-copy` | — | — | ✅ |
| `voice-followup` | — | — | ✅ |

---

*Plan saved. Build order: M11 → M12 → M13 → M14 → M15.*
*Each milestone is independently deployable and smoke-testable.*
