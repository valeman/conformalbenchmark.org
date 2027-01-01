// Canonical Strand 7 v3 Edge Geo-Consent Endpoint (/api/consent-geo — Node Serverless)
// Reads edge country + region headers for EU/EEA/UK/CH AND California (US-CA) + Sec-GPC.
// Option A (Strictest CIPA §631 + GDPR/UK-PECR + CalOPPA + GPC Shield).
// Zero third-party calls, zero vendor disclosure in JSON response.
const GDPR_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR',
  'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK',
  'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'UK', 'CH',
]);

export const POLICY_VERSION = process.env.EMPIRE_CONSENT_POLICY_VERSION || '2027-01-01.1';

export function isGdprCountry(code) {
  if (!code) return true; // Fail-closed when country header absent on edge
  return GDPR_COUNTRIES.has(String(code).trim().toUpperCase());
}

export function isCaliforniaRegion(country, region) {
  return (
    String(country || '').trim().toUpperCase() === 'US' &&
    String(region || '').trim().toUpperCase() === 'CA'
  );
}

export function isConsentRequired(country, region) {
  return isGdprCountry(country) || isCaliforniaRegion(country, region);
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.status(405).json({ ok: false, error: 'method_not_allowed' });
    return;
  }
  const rawCountry =
    req.headers['x-vercel-ip-country'] ||
    req.headers['cf-ipcountry'] ||
    req.headers['x-country-code'] ||
    '';
  const rawRegion =
    req.headers['x-vercel-ip-country-region'] ||
    req.headers['cf-region-code'] ||
    req.headers['x-region-code'] ||
    '';
  const country = String(rawCountry).trim().toUpperCase().slice(0, 2) || null;
  const region = String(rawRegion).trim().toUpperCase().slice(0, 6) || null;
  const gdprOnly = isGdprCountry(country);
  const californiaRegion = isCaliforniaRegion(country, region);
  const consentRequired = gdprOnly || californiaRegion;
  const gpcSignal = String(req.headers['sec-gpc'] || '').trim() === '1';
  const rawRate = Number(process.env.EMPIRE_TELEMETRY_SAMPLING_RATE || '1');
  const samplingRate = Number.isFinite(rawRate) && rawRate >= 0 && rawRate <= 1 ? rawRate : 1.0;

  res.status(200).json({
    ok: true,
    gdpr_region: consentRequired,
    california_region: californiaRegion,
    consent_required: consentRequired,
    country,
    region,
    gpc_signal: gpcSignal,
    policy_version: POLICY_VERSION,
    sampling_rate: samplingRate,
  });
}
