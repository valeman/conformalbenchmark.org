// Canonical Strand 7 Edge Geo-Consent Endpoint (/api/consent-geo)
// Reads edge country header (x-vercel-ip-country / cf-ipcountry) for EU/EEA/UK/CH
// Zero third-party calls, zero vendor disclosure in JSON response.
const GDPR_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR', 'DE', 'GR',
  'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL', 'PL', 'PT', 'RO', 'SK',
  'SI', 'ES', 'SE', 'IS', 'LI', 'NO', 'GB', 'UK', 'CH',
]);

export const POLICY_VERSION = process.env.EMPIRE_CONSENT_POLICY_VERSION || '2026-12-31.1';

export function isGdprCountry(code) {
  if (!code) return true; // Fail-closed when country header absent on edge
  return GDPR_COUNTRIES.has(String(code).trim().toUpperCase());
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
  const country = String(rawCountry).trim().toUpperCase().slice(0, 2) || null;
  const gdprRegion = isGdprCountry(country);
  const rawRate = Number(process.env.EMPIRE_TELEMETRY_SAMPLING_RATE || '1');
  const samplingRate = Number.isFinite(rawRate) && rawRate >= 0 && rawRate <= 1 ? rawRate : 1.0;

  res.status(200).json({
    ok: true,
    gdpr_region: gdprRegion,
    country,
    policy_version: POLICY_VERSION,
    sampling_rate: samplingRate,
  });
}
