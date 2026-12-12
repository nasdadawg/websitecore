/**
 * POST /api/onboarding
 *
 * Receives the completed onboarding form from /onboarding.
 * - Emails the full structured intake to the agency (ndogdagreat@gmail.com) via Resend
 * - Returns 200 on success
 *
 * No auth required — this is a public intake form.
 * Rate-limited via the existing Upstash middleware (IP-based).
 */

import { NextRequest, NextResponse } from 'next/server';
import { Resend } from 'resend';
import { env } from '@/lib/env';

const AGENCY_EMAIL = 'ndogdagreat@gmail.com';

function getResend() {
  if (!env.RESEND_API_KEY) return null;
  return new Resend(env.RESEND_API_KEY);
}

function row(label: string, value: unknown): string {
  if (!value || (Array.isArray(value) && value.length === 0)) return '';
  const display = Array.isArray(value) ? value.join(', ') : String(value);
  if (!display.trim()) return '';
  return `
    <tr>
      <td style="padding:8px 12px;font-size:13px;color:#6b7280;font-weight:600;white-space:nowrap;vertical-align:top;width:160px">${label}</td>
      <td style="padding:8px 12px;font-size:13px;color:#111827">${display.replace(/\n/g, '<br/>')}</td>
    </tr>`;
}

function section(title: string, rows: string): string {
  if (!rows.trim()) return '';
  return `
    <tr><td colspan="2" style="padding:16px 12px 4px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.08em;color:#9ca3af;border-top:1px solid #f3f4f6">${title}</td></tr>
    ${rows}`;
}

function buildHtml(d: Record<string, unknown>): string {
  const niche = String(d.niche ?? '');
  const nicheLabel = { contractor: '🔨 Contractor', auto: '🚗 Auto', real_estate: '🏠 Real Estate' }[niche] ?? niche;

  const basics = section('Business', [
    row('Niche', nicheLabel),
    row('Business name', d.businessName),
    row('Owner', d.ownerName),
    row('Phone', d.ownerPhone),
    row('Email', d.ownerEmail),
    row('Website', d.websiteUrl),
  ].join(''));

  const location = section('Location & Coverage', [
    row('Address', d.businessAddress),
    row('City / State', `${d.businessCity ?? ''}, ${d.businessState ?? ''}`),
    row('Service cities', d.serviceCities),
    row('GBP URL', d.gbpUrl),
    row('Review link', d.reviewLink),
  ].join(''));

  const ops = section('Operations', [
    row('Weekday hours', d.hoursWeekdays),
    row('Saturday', d.hoursSaturday),
    row('Sunday', d.hoursSunday),
    row('After hours', d.afterHoursPolicy),
    row('Lead notify', `${d.notifyName ?? ''} · ${d.notifyPhone ?? ''} · ${d.notifyEmail ?? ''}`),
    row('Response goal', d.responseGoal),
  ].join(''));

  const contractorRows = niche === 'contractor' ? section('Contractor Details', [
    row('Trades', d.contractorTrades),
    row('Market', d.contractorMarket),
    row('License', d.contractorLicense),
    row('General Liability', d.contractorHasGL),
    row("Workers' Comp", d.contractorHasWC),
    row('Avg job size', d.contractorAvgJob),
    row('Free estimate', d.contractorFreeEstimate),
    row('Estimate time', d.contractorEstimateTime),
    row('Insurance claims', d.contractorInsuranceClaims),
    row('Financing', d.contractorFinancing),
    row('Financing partner', d.contractorFinancingPartner),
    row('Certifications', d.contractorCertifications),
  ].join('')) : '';

  const autoRows = niche === 'auto' ? section('Auto Details', [
    row('Business type', d.autoType),
    row('Location', d.autoLocation),
    row('Vehicles', d.autoVehicles),
    row('Appointments', d.autoAppointments),
    row('Pickup/delivery', d.autoPickupDelivery),
    row('Top services', d.autoServices),
    row('Turnaround', d.autoTurnaround),
    row('Ceramic/PPF', d.autoCeramicPPF),
    row('Fleet', d.autoFleet),
  ].join('')) : '';

  const reRows = niche === 'real_estate' ? section('Real Estate Details', [
    row('Role', d.reRole),
    row('Focus', d.reFocus),
    row('Areas', d.reAreas),
    row('Price range', d.rePriceRange),
    row('Specialties', d.reSpecialties),
    row('Languages', d.reLanguages),
    row('AI action', d.reAiAction),
    row('Virtual tours', d.reVirtualTours),
    row('Active listings', d.reActiveListings),
  ].join('')) : '';

  const aiPrefs = section('AI Preferences', [
    row('Voice calls', d.aiVoiceEnabled),
    row('Tone', d.aiTone),
    row('Avoid phrases', d.aiAvoidPhrases),
    row('Main selling pt', d.aiMainSelling),
    row('Competitors', d.aiCompetitors),
  ].join(''));

  const gbp = section('Google Business Profile', [
    row('Current rating', d.gbpRating),
    row('Review count', d.gbpReviewCount),
    row('Has GBP access', d.gbpHasAccess),
    row('Post frequency', d.gbpPostFrequency),
    row('Responds to reviews', d.gbpRespondsToReviews),
    row('Auto-respond', d.gbpAutoRespond),
  ].join(''));

  const notes = d.additionalNotes ? section('Notes', row('Additional notes', d.additionalNotes)) : '';

  return `<!DOCTYPE html><html><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f9fafb;margin:0;padding:24px">
  <div style="max-width:640px;margin:0 auto;background:white;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1)">
    <div style="background:#1d4ed8;padding:24px 32px">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:0.1em;color:#93c5fd;font-weight:700">New Onboarding Submission</div>
      <div style="font-size:22px;font-weight:800;color:white;margin-top:4px">${String(d.businessName ?? 'Unknown Business')}</div>
      <div style="font-size:14px;color:#bfdbfe;margin-top:2px">${nicheLabel} · ${String(d.businessCity ?? '')}, ${String(d.businessState ?? '')}</div>
    </div>
    <table style="width:100%;border-collapse:collapse">
      ${basics}${location}${ops}${contractorRows}${autoRows}${reRows}${aiPrefs}${gbp}${notes}
    </table>
    <div style="padding:20px 32px;border-top:1px solid #f3f4f6">
      <div style="font-size:12px;color:#9ca3af">Submitted via cantclone-core /onboarding · ${new Date().toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })} PT</div>
    </div>
  </div>
</body></html>`;
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  if (!body.businessName || !body.niche) {
    return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
  }

  const resend = getResend();
  if (!resend) {
    // No Resend key — still return success so form doesn't break.
    console.warn('[onboarding] RESEND_API_KEY not set — email not sent', body.businessName);
    return NextResponse.json({ ok: true, note: 'email_skipped' });
  }

  const niche = String(body.niche ?? '');
  const nicheMap: Record<string, string> = { contractor: '🔨 Contractor', auto: '🚗 Auto', real_estate: '🏠 Real Estate' };
  const nicheLabel = nicheMap[niche] ?? niche;

  const { error } = await resend.emails.send({
    from: 'CANTCLONE Onboarding <onboarding@cantclone.net>',
    to: AGENCY_EMAIL,
    subject: `New client onboarding: ${String(body.businessName)} (${nicheLabel})`,
    html: buildHtml(body),
  });

  if (error) {
    console.error('[onboarding] Resend error:', error);
    return NextResponse.json({ error: 'Failed to send confirmation email' }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
