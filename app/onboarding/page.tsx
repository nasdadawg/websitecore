'use client';

/**
 * /onboarding — Client intake form
 *
 * Business owner fills this out once. The answers directly configure:
 *   - VAPI call scripts (what the AI says on calls)
 *   - SMS follow-up copy (niche + service context)
 *   - GBP post/reply tone
 *   - Which AI tools are enabled for the tenant
 *   - Review flywheel link
 *
 * On submit → POST /api/onboarding → Resend email to agency
 */

import { useState, type ChangeEvent } from 'react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

type Niche = 'contractor' | 'auto' | 'real_estate' | '';

interface FormData {
  // Step 1
  niche: Niche;
  // Step 2
  businessName: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
  websiteUrl: string;
  // Step 3
  businessAddress: string;
  businessCity: string;
  businessState: string;
  serviceCities: string;
  gbpUrl: string;
  reviewLink: string;
  // Step 4
  hoursWeekdays: string;
  hoursSaturday: string;
  hoursSunday: string;
  afterHoursPolicy: string;
  notifyName: string;
  notifyPhone: string;
  notifyEmail: string;
  responseGoal: string;
  // Contractor
  contractorTrades: string[];
  contractorMarket: string;
  contractorLicense: string;
  contractorHasGL: string;
  contractorHasWC: string;
  contractorAvgJob: string;
  contractorFreeEstimate: string;
  contractorEstimateTime: string;
  contractorInsuranceClaims: string;
  contractorFinancing: string;
  contractorFinancingPartner: string;
  contractorCertifications: string;
  // Auto
  autoType: string;
  autoLocation: string;
  autoVehicles: string[];
  autoAppointments: string;
  autoPickupDelivery: string;
  autoServices: string;
  autoTurnaround: string;
  autoCeramicPPF: string;
  autoFleet: string;
  // Real Estate
  reRole: string;
  reFocus: string;
  reAreas: string;
  rePriceRange: string[];
  reSpecialties: string[];
  reLanguages: string;
  reAiAction: string;
  reVirtualTours: string;
  reActiveListings: string;
  // Step 6 — AI prefs
  aiVoiceEnabled: string;
  aiTone: string;
  aiAvoidPhrases: string;
  aiMainSelling: string;
  aiCompetitors: string;
  // Step 7 — GBP
  gbpRating: string;
  gbpReviewCount: string;
  gbpHasAccess: string;
  gbpPostFrequency: string;
  gbpRespondsToReviews: string;
  gbpAutoRespond: string;
  // Final
  additionalNotes: string;
}

const EMPTY: FormData = {
  niche: '',
  businessName: '',
  ownerName: '',
  ownerPhone: '',
  ownerEmail: '',
  websiteUrl: '',
  businessAddress: '',
  businessCity: '',
  businessState: '',
  serviceCities: '',
  gbpUrl: '',
  reviewLink: '',
  hoursWeekdays: '',
  hoursSaturday: '',
  hoursSunday: '',
  afterHoursPolicy: '',
  notifyName: '',
  notifyPhone: '',
  notifyEmail: '',
  responseGoal: '',
  contractorTrades: [],
  contractorMarket: '',
  contractorLicense: '',
  contractorHasGL: '',
  contractorHasWC: '',
  contractorAvgJob: '',
  contractorFreeEstimate: '',
  contractorEstimateTime: '',
  contractorInsuranceClaims: '',
  contractorFinancing: '',
  contractorFinancingPartner: '',
  contractorCertifications: '',
  autoType: '',
  autoLocation: '',
  autoVehicles: [],
  autoAppointments: '',
  autoPickupDelivery: '',
  autoServices: '',
  autoTurnaround: '',
  autoCeramicPPF: '',
  autoFleet: '',
  reRole: '',
  reFocus: '',
  reAreas: '',
  rePriceRange: [],
  reSpecialties: [],
  reLanguages: '',
  reAiAction: '',
  reVirtualTours: '',
  reActiveListings: '',
  aiVoiceEnabled: '',
  aiTone: '',
  aiAvoidPhrases: '',
  aiMainSelling: '',
  aiCompetitors: '',
  gbpRating: '',
  gbpReviewCount: '',
  gbpHasAccess: '',
  gbpPostFrequency: '',
  gbpRespondsToReviews: '',
  gbpAutoRespond: '',
  additionalNotes: '',
};

const TOTAL_STEPS = 8;

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <div className="mb-1">
      <span className="block text-sm font-semibold text-gray-800">{children}</span>
      {hint && <span className="block text-xs text-gray-500 mt-0.5">{hint}</span>}
    </div>
  );
}

function Input({
  value,
  onChange,
  placeholder,
  type = 'text',
  required,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <input
      type={type}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      required={required}
      className="w-full border border-gray-300 rounded-lg px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition"
    />
  );
}

function Textarea({
  value,
  onChange,
  placeholder,
  rows = 3,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      className="w-full border border-gray-300 rounded-lg px-4 py-3 text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition resize-none"
    />
  );
}

function RadioGroup({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; sub?: string }[];
}) {
  return (
    <div className="space-y-2">
      {options.map((opt) => (
        <label
          key={opt.value}
          className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition ${
            value === opt.value
              ? 'border-blue-500 bg-blue-50'
              : 'border-gray-200 hover:border-gray-300 bg-white'
          }`}
        >
          <input
            type="radio"
            name={Math.random().toString()}
            value={opt.value}
            checked={value === opt.value}
            onChange={() => onChange(opt.value)}
            className="mt-0.5 accent-blue-600"
          />
          <div>
            <span className="text-sm font-medium text-gray-800">{opt.label}</span>
            {opt.sub && <span className="block text-xs text-gray-500">{opt.sub}</span>}
          </div>
        </label>
      ))}
    </div>
  );
}

function CheckGroup({
  values,
  onChange,
  options,
}: {
  values: string[];
  onChange: (v: string[]) => void;
  options: { value: string; label: string }[];
}) {
  const toggle = (v: string) => {
    onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v]);
  };
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => toggle(opt.value)}
          className={`px-3 py-2 rounded-lg text-sm font-medium border transition ${
            values.includes(opt.value)
              ? 'bg-blue-600 text-white border-blue-600'
              : 'bg-white text-gray-700 border-gray-300 hover:border-blue-400'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function Select({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full border border-gray-300 rounded-lg px-4 py-3 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 transition bg-white"
    >
      {placeholder && (
        <option value="" disabled>
          {placeholder}
        </option>
      )}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

function FieldRow({ children }: { children: React.ReactNode }) {
  return <div className="mb-5">{children}</div>;
}

function SectionTitle({ children, sub }: { children: React.ReactNode; sub?: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-xl font-bold text-gray-900">{children}</h2>
      {sub && <p className="text-sm text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step components
// ---------------------------------------------------------------------------

function StepNiche({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  const cards: { niche: Niche; icon: string; title: string; examples: string }[] = [
    {
      niche: 'contractor',
      icon: '🔨',
      title: 'Contractor',
      examples: 'Roofing · Painting · Landscaping · Plumbing · HVAC · Electrical · General Contractor',
    },
    {
      niche: 'auto',
      icon: '🚗',
      title: 'Auto',
      examples: 'Detailing · Body Shop · Repair · Tint & Wraps · Ceramic Coating',
    },
    {
      niche: 'real_estate',
      icon: '🏠',
      title: 'Real Estate',
      examples: 'Agents · Teams · Brokerages',
    },
  ];

  return (
    <div>
      <SectionTitle
        sub="Choose the category that best describes your business. This sets up the right AI tools, scripts, and follow-up copy."
      >
        What type of business is this?
      </SectionTitle>
      <div className="space-y-3">
        {cards.map((c) => (
          <button
            key={c.niche}
            type="button"
            onClick={() => set('niche', c.niche)}
            className={`w-full text-left p-5 rounded-xl border-2 transition ${
              data.niche === c.niche
                ? 'border-blue-600 bg-blue-50'
                : 'border-gray-200 hover:border-blue-300 bg-white'
            }`}
          >
            <div className="flex items-center gap-4">
              <span className="text-3xl">{c.icon}</span>
              <div>
                <div className="font-bold text-gray-900">{c.title}</div>
                <div className="text-sm text-gray-500 mt-0.5">{c.examples}</div>
              </div>
              {data.niche === c.niche && (
                <div className="ml-auto w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center text-white text-xs font-bold">✓</div>
              )}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function StepBusiness({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  return (
    <div>
      <SectionTitle sub="Basic info about your business. This shows up in every AI message so get the name exactly right.">
        Business Info
      </SectionTitle>
      <FieldRow>
        <Label hint="Exactly as it appears on your Google Business Profile">Business name *</Label>
        <Input value={data.businessName} onChange={(v) => set('businessName', v)} placeholder="South Bay Roofing Co." required />
      </FieldRow>
      <FieldRow>
        <Label hint="Who we coordinate with — your name, not the business name">Your name *</Label>
        <Input value={data.ownerName} onChange={(v) => set('ownerName', v)} placeholder="James Martinez" required />
      </FieldRow>
      <FieldRow>
        <Label hint="Best number to reach you at. NOT what the AI texts — that's configured separately">Your cell phone *</Label>
        <Input value={data.ownerPhone} onChange={(v) => set('ownerPhone', v)} placeholder="+1 (310) 555-0100" type="tel" required />
      </FieldRow>
      <FieldRow>
        <Label>Your email *</Label>
        <Input value={data.ownerEmail} onChange={(v) => set('ownerEmail', v)} placeholder="james@southbayroofing.com" type="email" required />
      </FieldRow>
      <FieldRow>
        <Label hint="Leave blank if you don't have one yet">Website (if any)</Label>
        <Input value={data.websiteUrl} onChange={(v) => set('websiteUrl', v)} placeholder="https://southbayroofing.com" type="url" />
      </FieldRow>
    </div>
  );
}

function StepLocation({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  return (
    <div>
      <SectionTitle sub="Where you're based and where you work. The AI uses your service area to screen leads — this is important.">
        Location & Coverage
      </SectionTitle>
      <FieldRow>
        <Label hint="Your shop, office, or home base address">Business address</Label>
        <Input value={data.businessAddress} onChange={(v) => set('businessAddress', v)} placeholder="1234 Main St, Torrance, CA 90501" />
      </FieldRow>
      <div className="grid grid-cols-2 gap-3 mb-5">
        <div>
          <Label>City *</Label>
          <Input value={data.businessCity} onChange={(v) => set('businessCity', v)} placeholder="Torrance" required />
        </div>
        <div>
          <Label>State *</Label>
          <Input value={data.businessState} onChange={(v) => set('businessState', v)} placeholder="CA" required />
        </div>
      </div>
      <FieldRow>
        <Label hint="Comma-separated. The AI will use this to validate that leads are actually in your area">Cities / zip codes you serve *</Label>
        <Textarea
          value={data.serviceCities}
          onChange={(v) => set('serviceCities', v)}
          placeholder="Torrance, Redondo Beach, Hermosa Beach, Manhattan Beach, Hawthorne — or zip codes: 90501, 90502, 90503..."
          rows={2}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Paste the full URL of your Google Business listing (google.com/maps/place/...)">Google Business Profile URL</Label>
        <Input value={data.gbpUrl} onChange={(v) => set('gbpUrl', v)} placeholder="https://www.google.com/maps/place/..." type="url" />
      </FieldRow>
      <FieldRow>
        <Label hint="The direct link customers click to leave you a Google review. Find it in your GBP dashboard under 'Get more reviews'">Your Google review link *</Label>
        <Input value={data.reviewLink} onChange={(v) => set('reviewLink', v)} placeholder="https://g.page/r/..." type="url" required />
      </FieldRow>
    </div>
  );
}

function StepOperations({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  return (
    <div>
      <SectionTitle sub="How your business runs day-to-day. The AI won't promise availability it can't back up.">
        How You Operate
      </SectionTitle>
      <div className="grid grid-cols-1 gap-3 mb-5">
        <div>
          <Label hint="e.g. Mon–Fri 7am–6pm">Weekday hours *</Label>
          <Input value={data.hoursWeekdays} onChange={(v) => set('hoursWeekdays', v)} placeholder="Mon–Fri 7am–6pm" required />
        </div>
        <div>
          <Label>Saturday hours</Label>
          <Input value={data.hoursSaturday} onChange={(v) => set('hoursSaturday', v)} placeholder="Sat 8am–2pm  or  Closed" />
        </div>
        <div>
          <Label>Sunday hours</Label>
          <Input value={data.hoursSunday} onChange={(v) => set('hoursSunday', v)} placeholder="Closed  or  By appointment" />
        </div>
      </div>
      <FieldRow>
        <Label hint="Leads can come in at any hour. What should the AI tell them about reaching you after hours?">After-hours policy *</Label>
        <RadioGroup
          value={data.afterHoursPolicy}
          onChange={(v) => set('afterHoursPolicy', v)}
          options={[
            { value: 'yes', label: 'Yes, I answer after-hours for urgent jobs', sub: 'Emergency calls, storm damage, burst pipes, etc.' },
            { value: 'next_day', label: 'No — I call back first thing next business day' },
            { value: 'depends', label: 'Depends on the job type' },
          ]}
        />
      </FieldRow>

      <div className="border-t border-gray-100 pt-5 mt-2 mb-5">
        <SectionTitle sub="Who gets notified the moment a new lead comes in. This should be whoever follows up fastest.">
          Lead Notifications
        </SectionTitle>
        <FieldRow>
          <Label>Name of person who gets notified</Label>
          <Input value={data.notifyName} onChange={(v) => set('notifyName', v)} placeholder="James Martinez" />
        </FieldRow>
        <FieldRow>
          <Label hint="They'll get a text the moment a lead comes in">Their cell phone *</Label>
          <Input value={data.notifyPhone} onChange={(v) => set('notifyPhone', v)} placeholder="+1 (310) 555-0100" type="tel" required />
        </FieldRow>
        <FieldRow>
          <Label>Their email (optional)</Label>
          <Input value={data.notifyEmail} onChange={(v) => set('notifyEmail', v)} placeholder="james@southbayroofing.com" type="email" />
        </FieldRow>
      </div>

      <FieldRow>
        <Label hint="The AI mentions this to leads so they know when to expect you">How fast do you typically follow up? *</Label>
        <RadioGroup
          value={data.responseGoal}
          onChange={(v) => set('responseGoal', v)}
          options={[
            { value: 'same_hour', label: 'Within the hour (same business hour)' },
            { value: 'same_day', label: 'Same business day' },
            { value: '24h', label: 'Within 24 hours' },
            { value: '48h', label: '1–2 business days' },
          ]}
        />
      </FieldRow>
    </div>
  );
}

function StepNicheSpecific({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  if (data.niche === 'contractor') return <StepContractor data={data} set={set} />;
  if (data.niche === 'auto') return <StepAuto data={data} set={set} />;
  if (data.niche === 'real_estate') return <StepRealEstate data={data} set={set} />;
  return null;
}

function StepContractor({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  const isRoofer = data.contractorTrades.includes('roofing');
  return (
    <div>
      <SectionTitle sub="Contractor-specific details. These shape every AI call script, estimate offer, and GBP post.">
        About Your Contracting Business
      </SectionTitle>
      <FieldRow>
        <Label hint="Select all that apply — if you do multiple trades, the AI tailors each call">Trade(s) you do *</Label>
        <CheckGroup
          values={data.contractorTrades}
          onChange={(v) => set('contractorTrades', v)}
          options={[
            { value: 'roofing', label: 'Roofing' },
            { value: 'general', label: 'General Contracting' },
            { value: 'painting', label: 'Painting' },
            { value: 'landscaping', label: 'Landscaping' },
            { value: 'plumbing', label: 'Plumbing' },
            { value: 'hvac', label: 'HVAC / AC' },
            { value: 'electrical', label: 'Electrical' },
            { value: 'concrete', label: 'Concrete / Masonry' },
            { value: 'fencing', label: 'Fencing' },
            { value: 'flooring', label: 'Flooring' },
            { value: 'remodeling', label: 'Kitchen / Bath Remodeling' },
            { value: 'solar', label: 'Solar' },
            { value: 'other', label: 'Other' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label>You primarily work on *</Label>
        <RadioGroup
          value={data.contractorMarket}
          onChange={(v) => set('contractorMarket', v)}
          options={[
            { value: 'residential', label: 'Residential homes' },
            { value: 'commercial', label: 'Commercial properties' },
            { value: 'both', label: 'Both' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Builds trust in AI-generated copy and GBP posts. Leave blank if not applicable.">State contractor license number</Label>
        <Input value={data.contractorLicense} onChange={(v) => set('contractorLicense', v)} placeholder="CA #1012345" />
      </FieldRow>
      <div className="grid grid-cols-2 gap-3 mb-5">
        <div>
          <Label hint="General Liability protects customers' property">Carry General Liability insurance? *</Label>
          <RadioGroup
            value={data.contractorHasGL}
            onChange={(v) => set('contractorHasGL', v)}
            options={[
              { value: 'yes', label: 'Yes' },
              { value: 'no', label: 'No' },
            ]}
          />
        </div>
        <div>
          <Label hint="Workers' Comp protects the customer if a worker gets hurt on their property">Carry Workers' Comp? *</Label>
          <RadioGroup
            value={data.contractorHasWC}
            onChange={(v) => set('contractorHasWC', v)}
            options={[
              { value: 'yes', label: 'Yes' },
              { value: 'no', label: 'No' },
            ]}
          />
        </div>
      </div>
      <FieldRow>
        <Label hint="Helps the AI qualify leads — someone asking about a $500 job isn't your customer if your minimum is $5K">Average job size *</Label>
        <RadioGroup
          value={data.contractorAvgJob}
          onChange={(v) => set('contractorAvgJob', v)}
          options={[
            { value: 'under1k', label: 'Under $1,000' },
            { value: '1k_5k', label: '$1,000 – $5,000' },
            { value: '5k_15k', label: '$5,000 – $15,000' },
            { value: '15k_50k', label: '$15,000 – $50,000' },
            { value: '50k_plus', label: '$50,000+' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label>Do you offer free estimates? *</Label>
        <RadioGroup
          value={data.contractorFreeEstimate}
          onChange={(v) => set('contractorFreeEstimate', v)}
          options={[
            { value: 'yes_free', label: 'Yes — free, no obligation' },
            { value: 'yes_paid', label: 'Yes, but we charge for the estimate (applied to job)' },
            { value: 'virtual_first', label: 'Virtual/phone estimate first, in-person if serious' },
            { value: 'no', label: 'No formal estimate — we quote on-site' },
          ]}
        />
      </FieldRow>
      {data.contractorFreeEstimate && data.contractorFreeEstimate !== 'no' && (
        <FieldRow>
          <Label hint="The AI will tell leads what to expect time-wise">How long does an estimate appointment take?</Label>
          <RadioGroup
            value={data.contractorEstimateTime}
            onChange={(v) => set('contractorEstimateTime', v)}
            options={[
              { value: '15min', label: '15 minutes' },
              { value: '30min', label: '30 minutes' },
              { value: '1hr', label: 'About 1 hour' },
              { value: '2hr', label: '1–2 hours' },
              { value: 'varies', label: 'Varies by job size' },
            ]}
          />
        </FieldRow>
      )}
      {isRoofer && (
        <>
          <FieldRow>
            <Label hint="Insurance claims are a major lead qualifier for roofers after storms">Do you help customers file insurance claims? *</Label>
            <RadioGroup
              value={data.contractorInsuranceClaims}
              onChange={(v) => set('contractorInsuranceClaims', v)}
              options={[
                { value: 'yes', label: 'Yes — we handle the whole process with the adjuster' },
                { value: 'guidance', label: 'We guide them but they file themselves' },
                { value: 'no', label: 'No — cash/out-of-pocket jobs only' },
              ]}
            />
          </FieldRow>
          <FieldRow>
            <Label hint="Manufacturer certs are a strong trust signal — GAF Master Elite puts you in top 3% of roofers">Manufacturer certifications (if any)</Label>
            <Input
              value={data.contractorCertifications}
              onChange={(v) => set('contractorCertifications', v)}
              placeholder="GAF Master Elite · Owens Corning Preferred · CertainTeed SELECT ShingleMaster"
            />
          </FieldRow>
        </>
      )}
      <FieldRow>
        <Label hint="Financing closes jobs that would otherwise get lost to sticker shock">Do you offer financing? *</Label>
        <RadioGroup
          value={data.contractorFinancing}
          onChange={(v) => set('contractorFinancing', v)}
          options={[
            { value: 'yes', label: 'Yes' },
            { value: 'no', label: 'No' },
            { value: 'considering', label: 'Not yet but interested' },
          ]}
        />
      </FieldRow>
      {data.contractorFinancing === 'yes' && (
        <FieldRow>
          <Label>Financing partner name</Label>
          <Input
            value={data.contractorFinancingPartner}
            onChange={(v) => set('contractorFinancingPartner', v)}
            placeholder="GreenSky · Synchrony · Service Finance · Other"
          />
        </FieldRow>
      )}
    </div>
  );
}

function StepAuto({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  return (
    <div>
      <SectionTitle sub="Every auto shop is different. These answers make the AI sound like it actually knows your business.">
        About Your Auto Business
      </SectionTitle>
      <FieldRow>
        <Label hint="Pick the closest one — this shapes the AI's entire approach and tone">Type of auto business *</Label>
        <RadioGroup
          value={data.autoType}
          onChange={(v) => set('autoType', v)}
          options={[
            { value: 'detailer', label: 'Auto Detailer', sub: 'Wash, wax, interior, ceramic coating, PPF' },
            { value: 'body_shop', label: 'Body Shop', sub: 'Collision repair, paint, dents, bumpers' },
            { value: 'repair', label: 'Auto Repair & Maintenance', sub: 'Oil changes, brakes, tires, diagnostics' },
            { value: 'tint', label: 'Tint & Window Film' },
            { value: 'wraps', label: 'Vehicle Wraps & Graphics' },
            { value: 'sales', label: 'Car Sales / Dealership' },
            { value: 'other', label: 'Other' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label>Where do you work? *</Label>
        <RadioGroup
          value={data.autoLocation}
          onChange={(v) => set('autoLocation', v)}
          options={[
            { value: 'shop', label: 'Shop only — customers come to me' },
            { value: 'mobile', label: 'Mobile — I go to them' },
            { value: 'both', label: 'Both — shop + mobile' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Multi-select — the AI qualifies that the customer's vehicle is one you work on">Vehicle types you specialize in *</Label>
        <CheckGroup
          values={data.autoVehicles}
          onChange={(v) => set('autoVehicles', v)}
          options={[
            { value: 'all', label: 'All vehicles' },
            { value: 'domestic', label: 'Domestic (Ford, Chevy, Dodge)' },
            { value: 'import', label: 'Import (Honda, Toyota, BMW)' },
            { value: 'luxury', label: 'Luxury & Exotic' },
            { value: 'trucks', label: 'Trucks & SUVs' },
            { value: 'fleet', label: 'Fleet & Commercial' },
            { value: 'motorcycles', label: 'Motorcycles' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label>Appointments or walk-ins? *</Label>
        <RadioGroup
          value={data.autoAppointments}
          onChange={(v) => set('autoAppointments', v)}
          options={[
            { value: 'appointment', label: 'Appointment only' },
            { value: 'walkin', label: 'Walk-ins welcome' },
            { value: 'appointment_preferred', label: 'Appointment preferred, walk-ins sometimes OK' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="A strong value-add — the AI mentions this to close fence-sitters">Do you offer pickup & delivery? *</Label>
        <RadioGroup
          value={data.autoPickupDelivery}
          onChange={(v) => set('autoPickupDelivery', v)}
          options={[
            { value: 'yes', label: 'Yes — we pick up and drop off' },
            { value: 'delivery_only', label: 'Drop-off only (we deliver when done)' },
            { value: 'no', label: 'No' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="These go into GBP posts and AI responses. Include rough price ranges so leads know what to expect.">Your top 3 services + price ranges *</Label>
        <Textarea
          value={data.autoServices}
          onChange={(v) => set('autoServices', v)}
          placeholder={`1. Full detail — interior + exterior — $200–$350\n2. Ceramic coating — from $799\n3. Paint correction — $400–$900 depending on condition`}
          rows={4}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="The AI sets expectations for the customer before they book">Typical turnaround time *</Label>
        <RadioGroup
          value={data.autoTurnaround}
          onChange={(v) => set('autoTurnaround', v)}
          options={[
            { value: 'same_day', label: 'Same day (drop off and pick up)' },
            { value: '1_2_days', label: '1–2 days' },
            { value: '3_5_days', label: '3–5 days' },
            { value: '1_week', label: '1+ week' },
            { value: 'varies', label: 'Varies by service' },
          ]}
        />
      </FieldRow>
      <div className="grid grid-cols-2 gap-3 mb-5">
        <div>
          <Label hint="High-value service — worth highlighting in every AI touchpoint">Ceramic coating or PPF?</Label>
          <RadioGroup
            value={data.autoCeramicPPF}
            onChange={(v) => set('autoCeramicPPF', v)}
            options={[
              { value: 'yes_both', label: 'Both' },
              { value: 'ceramic', label: 'Ceramic only' },
              { value: 'ppf', label: 'PPF only' },
              { value: 'no', label: 'Neither' },
            ]}
          />
        </div>
        <div>
          <Label hint="Fleet = recurring revenue — the AI can mention fleet pricing">Fleet / commercial accounts?</Label>
          <RadioGroup
            value={data.autoFleet}
            onChange={(v) => set('autoFleet', v)}
            options={[
              { value: 'yes', label: 'Yes' },
              { value: 'no', label: 'No' },
            ]}
          />
        </div>
      </div>
    </div>
  );
}

function StepRealEstate({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  return (
    <div>
      <SectionTitle sub="Real estate is relationship-driven. The AI collects information and books time — it doesn't close the deal for you.">
        About Your Real Estate Business
      </SectionTitle>
      <FieldRow>
        <Label>You are a *</Label>
        <RadioGroup
          value={data.reRole}
          onChange={(v) => set('reRole', v)}
          options={[
            { value: 'agent', label: 'Solo agent' },
            { value: 'team', label: 'Team (multiple agents)' },
            { value: 'brokerage', label: 'Brokerage' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label>Primary focus *</Label>
        <RadioGroup
          value={data.reFocus}
          onChange={(v) => set('reFocus', v)}
          options={[
            { value: 'buyers', label: 'Mostly buyers' },
            { value: 'sellers', label: 'Mostly sellers / listings' },
            { value: 'both', label: 'Both equally' },
            { value: 'investors', label: 'Investors (buy and hold / fix and flip)' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Your farm area — the neighborhoods where you're the expert">Primary markets / areas you work *</Label>
        <Textarea
          value={data.reAreas}
          onChange={(v) => set('reAreas', v)}
          placeholder="Torrance, Redondo Beach, Palos Verdes, South Bay area"
          rows={2}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Multi-select — the AI won't waste time qualifying leads outside your range">Price range(s) you work in *</Label>
        <CheckGroup
          values={data.rePriceRange}
          onChange={(v) => set('rePriceRange', v)}
          options={[
            { value: 'under_400k', label: 'Under $400K' },
            { value: '400k_800k', label: '$400K – $800K' },
            { value: '800k_1_5m', label: '$800K – $1.5M' },
            { value: '1_5m_3m', label: '$1.5M – $3M' },
            { value: '3m_plus', label: '$3M+ (Luxury)' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="The AI personalizes follow-ups based on your specialty">Specialties (select all that apply)</Label>
        <CheckGroup
          values={data.reSpecialties}
          onChange={(v) => set('reSpecialties', v)}
          options={[
            { value: 'first_time', label: 'First-time buyers' },
            { value: 'move_up', label: 'Move-up buyers' },
            { value: 'investors', label: 'Investors' },
            { value: 'relocation', label: 'Relocations' },
            { value: 'luxury', label: 'Luxury' },
            { value: 'vacation', label: 'Vacation / 2nd homes' },
            { value: 'land', label: 'Vacant land / lots' },
            { value: 'commercial', label: 'Commercial' },
            { value: 'new_construction', label: 'New construction' },
            { value: '55_plus', label: '55+ communities' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Bilingual agents have a massive edge — the AI can mention this">Languages you speak fluently</Label>
        <Input
          value={data.reLanguages}
          onChange={(v) => set('reLanguages', v)}
          placeholder="English, Spanish, Mandarin..."
        />
      </FieldRow>
      <FieldRow>
        <Label hint="This directly controls what the AI says on the phone call — be specific">When a new lead calls in, what do you want the AI to do? *</Label>
        <RadioGroup
          value={data.reAiAction}
          onChange={(v) => set('reAiAction', v)}
          options={[
            {
              value: 'just_qualify',
              label: 'Collect their info only — I\'ll book the showing myself',
              sub: 'AI gets name, timeline, budget, what they\'re looking for, then tells them you\'ll call back',
            },
            {
              value: 'book_showing',
              label: 'Try to book a showing or call directly',
              sub: 'AI asks for availability and confirms a time — you approve before it\'s locked in',
            },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label>Do you offer virtual / video showings? *</Label>
        <RadioGroup
          value={data.reVirtualTours}
          onChange={(v) => set('reVirtualTours', v)}
          options={[
            { value: 'yes', label: 'Yes — FaceTime, Zoom, or Matterport' },
            { value: 'no', label: 'In-person only' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Optional — if you have active listings, the AI can reference them on calls to inbound leads">Current active listing(s) (optional)</Label>
        <Textarea
          value={data.reActiveListings}
          onChange={(v) => set('reActiveListings', v)}
          placeholder="123 Ocean Ave, Redondo Beach — 3bd/2ba — asking $1.1M&#10;456 Prospect St, Torrance — 4bd/3ba — asking $850K"
          rows={3}
        />
      </FieldRow>
    </div>
  );
}

function StepAIPrefs({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  return (
    <div>
      <SectionTitle sub="These settings control the personality and behavior of every AI touchpoint — calls, texts, GBP posts.">
        AI & Follow-up Preferences
      </SectionTitle>
      <FieldRow>
        <Label hint="When a lead submits a form, the AI calls them within 60 seconds. Studies show 9x higher contact rate vs. waiting 30+ minutes.">
          AI calls new leads automatically? *
        </Label>
        <RadioGroup
          value={data.aiVoiceEnabled}
          onChange={(v) => set('aiVoiceEnabled', v)}
          options={[
            { value: 'yes', label: 'Yes — call immediately (recommended)', sub: 'Best for businesses where speed matters: roofing after storms, real estate, body shops' },
            { value: 'sms_only', label: 'SMS follow-ups only — no calls', sub: 'Better for businesses with longer sales cycles or appointment-only models' },
            { value: 'off', label: 'Off for now — just notify me when leads come in' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="This sets the tone for every AI message — calls, texts, GBP posts. Pick what fits your brand.">Communication tone *</Label>
        <RadioGroup
          value={data.aiTone}
          onChange={(v) => set('aiTone', v)}
          options={[
            { value: 'professional', label: 'Professional & formal', sub: 'Suits luxury real estate, high-end detailers, commercial contractors' },
            { value: 'friendly', label: 'Friendly & casual', sub: 'Suits residential contractors, neighborhood auto shops, family-run businesses' },
            { value: 'direct', label: 'Direct & to the point', sub: 'No fluff — fast, confident, action-focused' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Words or phrases the AI must NEVER use — claims you can't back up, competitor names, anything legally sensitive">Words / phrases to AVOID (optional)</Label>
        <Textarea
          value={data.aiAvoidPhrases}
          onChange={(v) => set('aiAvoidPhrases', v)}
          placeholder={'e.g. "cheapest in town" · "guaranteed" · "best in LA" · competitor names'}
          rows={2}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="The AI leads every call and text with this. One sentence. Make it count.">Your #1 selling point in one sentence *</Label>
        <Textarea
          value={data.aiMainSelling}
          onChange={(v) => set('aiMainSelling', v)}
          placeholder={
            data.niche === 'contractor'
              ? '"We show up on time, do the job right, and back it with a 5-year warranty — most roofers won\'t do that."'
              : data.niche === 'auto'
              ? '"We use the same products the dealerships charge 3x for — yours, the right way, at a fair price."'
              : '"I live in this market. I know these streets. I\'ll get you into the right home at the right price."'
          }
          rows={2}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Knowing your competitors helps the AI craft differentiated follow-ups without mentioning them by name">Main competitors in your area (1–3)</Label>
        <Input
          value={data.aiCompetitors}
          onChange={(v) => set('aiCompetitors', v)}
          placeholder="ABC Roofing, South Bay Pro, etc. — we won't mention them, just helps us position you"
        />
      </FieldRow>
    </div>
  );
}

function StepGBP({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  return (
    <div>
      <SectionTitle sub="Google Business Profile is free marketing most businesses ignore. We automate the work so you don't have to think about it.">
        Google Business Profile
      </SectionTitle>
      <div className="grid grid-cols-2 gap-3 mb-5">
        <div>
          <Label hint="Out of 5 stars. Be honest — this helps us set realistic goals.">Current Google rating</Label>
          <Select
            value={data.gbpRating}
            onChange={(v) => set('gbpRating', v)}
            placeholder="Select rating"
            options={[
              { value: '5', label: '5.0 ⭐️⭐️⭐️⭐️⭐️' },
              { value: '4.5', label: '4.5+ ⭐️⭐️⭐️⭐️½' },
              { value: '4', label: '4.0–4.4 ⭐️⭐️⭐️⭐️' },
              { value: '3.5', label: '3.5–3.9' },
              { value: 'under_3_5', label: 'Under 3.5' },
              { value: 'no_reviews', label: 'No reviews yet' },
            ]}
          />
        </div>
        <div>
          <Label hint="Total number of Google reviews right now">Number of Google reviews</Label>
          <Select
            value={data.gbpReviewCount}
            onChange={(v) => set('gbpReviewCount', v)}
            placeholder="Select range"
            options={[
              { value: '0', label: '0 (just getting started)' },
              { value: '1_10', label: '1–10' },
              { value: '11_25', label: '11–25' },
              { value: '26_50', label: '26–50' },
              { value: '51_100', label: '51–100' },
              { value: '100_plus', label: '100+' },
            ]}
          />
        </div>
      </div>
      <FieldRow>
        <Label hint="We need this to connect the auto-posting and auto-reply features">Do you have login access to your GBP? *</Label>
        <RadioGroup
          value={data.gbpHasAccess}
          onChange={(v) => set('gbpHasAccess', v)}
          options={[
            { value: 'yes', label: 'Yes — I can log in at business.google.com' },
            { value: 'no', label: 'No / not sure — I\'ll need help setting it up' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Most businesses post zero times. We auto-post weekly with fresh content — this sets your baseline.">How often do you post to GBP currently?</Label>
        <RadioGroup
          value={data.gbpPostFrequency}
          onChange={(v) => set('gbpPostFrequency', v)}
          options={[
            { value: 'never', label: 'Never — it\'s empty' },
            { value: 'rarely', label: 'Rarely (a few times a year)' },
            { value: 'monthly', label: 'Monthly-ish' },
            { value: 'weekly', label: 'Weekly or more' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="Responding to reviews — especially negative ones — is one of the highest-ROI things any business can do. We automate it.">Do you currently respond to Google reviews?</Label>
        <RadioGroup
          value={data.gbpRespondsToReviews}
          onChange={(v) => set('gbpRespondsToReviews', v)}
          options={[
            { value: 'always', label: 'Yes — I respond to every review' },
            { value: 'sometimes', label: 'Sometimes' },
            { value: 'rarely', label: 'Rarely' },
            { value: 'never', label: 'No — haven\'t been doing it' },
          ]}
        />
      </FieldRow>
      <FieldRow>
        <Label hint="The AI drafts responses that sound like you. For negative reviews it de-escalates professionally.">Auto-respond to new reviews? *</Label>
        <RadioGroup
          value={data.gbpAutoRespond}
          onChange={(v) => set('gbpAutoRespond', v)}
          options={[
            { value: 'yes', label: 'Yes — respond automatically', sub: 'AI responds within hours of every new review' },
            { value: 'approve', label: 'Draft responses, I\'ll approve before posting' },
            { value: 'no', label: 'No — I\'ll handle reviews manually' },
          ]}
        />
      </FieldRow>
    </div>
  );
}

function StepReview({ data, set }: { data: FormData; set: (k: keyof FormData, v: unknown) => void }) {
  const nicheLabelMap: Record<string, string> = { contractor: '🔨 Contractor', auto: '🚗 Auto', real_estate: '🏠 Real Estate' };
  const nicheLabel = nicheLabelMap[data.niche] ?? '';
  const rows: { label: string; value: string }[] = [
    { label: 'Niche', value: nicheLabel },
    { label: 'Business', value: data.businessName },
    { label: 'Owner', value: data.ownerName },
    { label: 'Phone', value: data.ownerPhone },
    { label: 'Email', value: data.ownerEmail },
    { label: 'City', value: `${data.businessCity}, ${data.businessState}` },
    { label: 'Service area', value: data.serviceCities },
    { label: 'Hours', value: `${data.hoursWeekdays} · Sat: ${data.hoursSaturday || 'n/a'} · Sun: ${data.hoursSunday || 'n/a'}` },
    { label: 'After hours', value: data.afterHoursPolicy },
    { label: 'Lead notify', value: `${data.notifyName} · ${data.notifyPhone}` },
    { label: 'Response goal', value: data.responseGoal },
    { label: 'AI voice calls', value: data.aiVoiceEnabled },
    { label: 'AI tone', value: data.aiTone },
    { label: 'Main selling pt', value: data.aiMainSelling },
    { label: 'GBP rating', value: data.gbpRating },
    { label: 'GBP reviews', value: data.gbpReviewCount },
    { label: 'GBP auto-respond', value: data.gbpAutoRespond },
  ];

  return (
    <div>
      <SectionTitle sub="Almost done. Review your answers below, then hit Submit. We'll follow up within 24 hours to get everything live.">
        Review & Submit
      </SectionTitle>
      <div className="bg-gray-50 rounded-xl divide-y divide-gray-200 mb-5 overflow-hidden border border-gray-200">
        {rows.map(
          (r) =>
            r.value && (
              <div key={r.label} className="flex gap-4 px-4 py-3">
                <span className="text-xs font-semibold text-gray-500 w-32 shrink-0 pt-0.5">{r.label}</span>
                <span className="text-sm text-gray-800 break-all">{r.value}</span>
              </div>
            ),
        )}
      </div>
      <FieldRow>
        <Label hint="Anything that doesn't fit the form above — specific concerns, things we should know, questions for us">Anything else we should know?</Label>
        <Textarea
          value={data.additionalNotes}
          onChange={(v) => set('additionalNotes', v)}
          placeholder="e.g. We only work in areas with permits. We don't do apartments. Our busiest season is Oct–Feb for roofing..."
          rows={4}
        />
      </FieldRow>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step titles + validation
// ---------------------------------------------------------------------------

const STEP_META: { title: string; validate: (d: FormData) => string | null }[] = [
  { title: 'Business Type', validate: (d) => (!d.niche ? 'Please select a business type' : null) },
  { title: 'Business Info', validate: (d) => (!d.businessName || !d.ownerName || !d.ownerPhone || !d.ownerEmail ? 'Please fill in all required fields' : null) },
  { title: 'Location', validate: (d) => (!d.businessCity || !d.businessState || !d.serviceCities || !d.reviewLink ? 'Please fill in all required fields' : null) },
  { title: 'Operations', validate: (d) => (!d.hoursWeekdays || !d.afterHoursPolicy || !d.notifyPhone || !d.responseGoal ? 'Please fill in all required fields' : null) },
  { title: 'Your Business', validate: () => null },
  { title: 'AI Preferences', validate: (d) => (!d.aiVoiceEnabled || !d.aiTone || !d.aiMainSelling ? 'Please fill in all required fields' : null) },
  { title: 'Google Profile', validate: (d) => (!d.gbpHasAccess || !d.gbpAutoRespond ? 'Please fill in all required fields' : null) },
  { title: 'Review & Submit', validate: () => null },
];

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function OnboardingPage() {
  const [step, setStep] = useState(0);
  const [data, setData] = useState<FormData>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const set = (k: keyof FormData, v: unknown) => {
    setData((prev) => ({ ...prev, [k]: v }));
    setError(null);
  };

  const next = () => {
    const err = STEP_META[step].validate(data);
    if (err) { setError(err); return; }
    setError(null);
    setStep((s) => Math.min(s + 1, TOTAL_STEPS - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const back = () => {
    setError(null);
    setStep((s) => Math.max(s - 1, 0));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error((j as { error?: string }).error ?? 'Submission failed');
      }
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full text-center">
          <div className="text-5xl mb-4">✅</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">You're all set.</h1>
          <p className="text-gray-600 mb-6">
            We got your info. Someone will reach out within 24 hours to confirm everything and get your tools live.
          </p>
          <p className="text-sm text-gray-400">You can close this window.</p>
        </div>
      </div>
    );
  }

  const isLast = step === TOTAL_STEPS - 1;

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-lg mx-auto px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              {STEP_META[step].title}
            </span>
            <span className="text-xs text-gray-400">
              {step + 1} of {TOTAL_STEPS}
            </span>
          </div>
          {/* Progress bar */}
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 rounded-full transition-all duration-300"
              style={{ width: `${((step + 1) / TOTAL_STEPS) * 100}%` }}
            />
          </div>
        </div>
      </div>

      {/* Form body */}
      <div className="max-w-lg mx-auto px-4 py-8">
        {step === 0 && <StepNiche data={data} set={set} />}
        {step === 1 && <StepBusiness data={data} set={set} />}
        {step === 2 && <StepLocation data={data} set={set} />}
        {step === 3 && <StepOperations data={data} set={set} />}
        {step === 4 && <StepNicheSpecific data={data} set={set} />}
        {step === 5 && <StepAIPrefs data={data} set={set} />}
        {step === 6 && <StepGBP data={data} set={set} />}
        {step === 7 && <StepReview data={data} set={set} />}

        {/* Error */}
        {error && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Navigation */}
        <div className="flex gap-3 mt-8">
          {step > 0 && (
            <button
              type="button"
              onClick={back}
              className="flex-1 py-3 px-4 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition"
            >
              ← Back
            </button>
          )}
          {isLast ? (
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              className="flex-1 py-3 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 transition"
            >
              {submitting ? 'Submitting...' : 'Submit →'}
            </button>
          ) : (
            <button
              type="button"
              onClick={next}
              className="flex-1 py-3 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition"
            >
              Next →
            </button>
          )}
        </div>

        <p className="text-xs text-center text-gray-400 mt-6">
          Your information is kept private and used only to set up your AI tools.
        </p>
      </div>
    </div>
  );
}
