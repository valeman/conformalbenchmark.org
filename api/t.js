// Canonical Strand 7 First-Party Telemetry Relay (/api/t)
// Receives compact `empire_session_summary` beacons from empire_behavior_wam.js.
// Enforces Origin check, payload cap, rate limit, bot scoring, strict PII scrubbing,
// structured log output, optional PostHog EU server-side capture (recovers adblock blind spots),
// and optional Hetzner ingest mirror. Zero vendor disclosure in client HTTP responses.
import crypto from 'crypto';

const EMAIL_RX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const TOKEN_RX = /(?:bearer\s+|sk_[a-z]+_|re_|phc_|ghp_)[A-Za-z0-9_-]{8,}/gi;
const RATE_BUCKETS = new Map();
const RATE_LIMIT = 60;
const RATE_WINDOW_MS = 60_000;

const CLOUD_ASNS = new Set(['16509', '14618', '8075', '396982', '15169', '13335', '14061', '24940', '20473', '63949']);

export const EMPIRE_SITE_IDS = {
  'valeriy.ai': 'valeriy_ai',
  'forecastzero.ai': 'forecastzero',
  'forecastzero.com': 'forecastzero',
  'russianmathbooks.com': 'russianmathbooks',
  'conformalprediction.com': 'conformalprediction',
  'conformalbenchmark.org': 'conformalbenchmark',
  'conformalbench.org': 'conformalbenchmark',
  'conformalforecasting.org': 'conformalbenchmark',
  'openconformal.org': 'conformalbenchmark',
  'conformalquant.com': 'conformalquant',
  'zeroerrata.com': 'zeroerrata',
  'dailymath.academy': 'dailymath_academy',
  'dailychinese.academy': 'dailychinese_academy',
  'dailyspanish.academy': 'dailyspanish_academy',
  'dailyportuguese.academy': 'dailyportuguese_academy',
  'hiddensovietai.com': 'hiddensovietai',
  'hiddenrussianmath.com': 'hiddenrussianmath',
  'moderntimeseriesforecastingbook.com': 'mmtsf_book',
  'rachinskymath.com': 'rachinskymath',
  'ukmathsindex.co.uk': 'ukmathsindex',
  'russianphysicsbooks.com': 'russianphysicsbooks',
  'russianchemistry.com': 'russianchemistry',
  'russiansciencebooks.com': 'russiansciencebooks',
  'mathbear.academy': 'mathbear_academy',
};

export function resolveSiteId(rawSite, host) {
  const cleanHost = String(host || '').toLowerCase().replace(/^www\./, '').split(':')[0];
  const candidate = String(rawSite || '').toLowerCase().replace(/^www\./, '').trim();
  if (candidate && EMPIRE_SITE_IDS[candidate]) return EMPIRE_SITE_IDS[candidate];
  if (cleanHost && EMPIRE_SITE_IDS[cleanHost]) return EMPIRE_SITE_IDS[cleanHost];
  if (candidate && /^[a-z0-9_-]{2,40}$/.test(candidate)) return candidate;
  return (cleanHost || 'unknown').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 40) || 'unknown';
}

function decodeEdgeCity(raw) {
  if (!raw) return null;
  try { return decodeURIComponent(String(raw)).replace(/[^\p{L}\p{N}\s.'-]/gu, '').trim().slice(0, 48) || null; }
  catch { return String(raw).replace(/[^a-zA-Z0-9\s.'-]/g, '').trim().slice(0, 48) || null; }
}

function bucketCoord(raw) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < -180 || n > 180) return null;
  return Math.round(n * 10) / 10; // ~11 km city-level bucket; zero home-address precision
}

export function scrubPii(val) {
  if (typeof val === 'string') {
    return val.replace(EMAIL_RX, '[redacted]').replace(TOKEN_RX, '[redacted]').slice(0, 240);
  }
  if (Array.isArray(val)) return val.slice(0, 30).map(scrubPii);
  if (val && typeof val === 'object') {
    const out = {};
    let n = 0;
    for (const [k, v] of Object.entries(val)) {
      if (n++ >= 48) break;
      out[String(k).slice(0, 40)] = scrubPii(v);
    }
    return out;
  }
  return val;
}

function checkRateLimit(ip) {
  const now = Date.now();
  let b = RATE_BUCKETS.get(ip);
  if (!b || now - b.start > RATE_WINDOW_MS) {
    b = { start: now, count: 1 };
    RATE_BUCKETS.set(ip, b);
    if (RATE_BUCKETS.size > 5000) RATE_BUCKETS.clear();
    return true;
  }
  b.count += 1;
  return b.count <= RATE_LIMIT;
}

function getClientIp(req) {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
  return String(req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown');
}

function scoreBot(ua, req) {
  let score = 0;
  const u = (ua || '').toLowerCase();
  const asn = String(req.headers['x-vercel-ip-as-number'] || '').trim();
  if (!u || u.length < 15) score += 60;
  if (/(headless|puppeteer|playwright|selenium|phantom|bot|crawl|spider|scrape|curl|wget|python)/i.test(u)) score += 70;
  if (CLOUD_ASNS.has(asn)) score += 55;
  if (!req.headers['accept-language']) score += 20;
  return Math.min(100, score);
}

export function createRelayHandler({ allowedOrigins = null, siteTag = null } = {}) {
  const originSet = allowedOrigins ? new Set(allowedOrigins) : null;

  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');

    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'method_not_allowed' });
      return;
    }

    const origin = String(req.headers.origin || '');
    const host = String(req.headers.host || '');
    if (origin) {
      const sameHost = origin === `https://${host}` || origin === `http://${host}`;
      if (!sameHost && (!originSet || !originSet.has(origin))) {
        res.status(403).json({ ok: false, error: 'forbidden_origin' });
        return;
      }
    }

    const ip = getClientIp(req);
    if (!checkRateLimit(ip)) {
      res.status(429).json({ ok: false, error: 'rate_limited' });
      return;
    }

    let rawBody = req.body;
    if (typeof rawBody === 'string') {
      if (rawBody.length > 8192) {
        res.status(413).json({ ok: false, error: 'payload_too_large' });
        return;
      }
      try { rawBody = JSON.parse(rawBody); } catch { rawBody = {}; }
    } else if (Buffer.isBuffer(rawBody)) {
      if (rawBody.length > 8192) {
        res.status(413).json({ ok: false, error: 'payload_too_large' });
        return;
      }
      try { rawBody = JSON.parse(rawBody.toString('utf8')); } catch { rawBody = {}; }
    }
    if (!rawBody || typeof rawBody !== 'object') {
      res.status(400).json({ ok: false, error: 'invalid_json' });
      return;
    }

    const clean = scrubPii(rawBody);
    const ua = String(req.headers['user-agent'] || '').slice(0, 220);
    const botScore = scoreBot(ua, req);
    const siteId = resolveSiteId(siteTag || clean.site_id || clean.site, host);
    const country = String(req.headers['x-vercel-ip-country'] || req.headers['cf-ipcountry'] || '').toUpperCase().slice(0, 2) || null;
    const region = String(req.headers['x-vercel-ip-country-region'] || '').slice(0, 16) || null;
    const city = decodeEdgeCity(req.headers['x-vercel-ip-city']);
    const lat = bucketCoord(req.headers['x-vercel-ip-latitude']);
    const lon = bucketCoord(req.headers['x-vercel-ip-longitude']);

    // Upgrade 3: Strictly CNIL/ICO-aligned cookieless aggregate hit counter
    // Zero cookies, zero localStorage, zero ip_hash, zero distinct_id, zero cross-site user stitching.
    if (clean.mode === 'aggregate_hit') {
      const hitRecord = {
        event: 'empire_aggregate_hit',
        ts_utc: new Date().toISOString(),
        site_id: siteId,
        site: siteId,
        host: host.slice(0, 80),
        path: String(clean.path || '/').slice(0, 160),
        ref_bucket: String(clean.ref_bucket || 'direct').slice(0, 48),
        vp: String(clean.vp || 'unknown').slice(0, 16),
        country,
        region,
        city,
        lat,
        lon,
        bot_score: botScore,
      };
      console.log('[EMPIRE_AGGREGATE_HIT] ' + JSON.stringify(hitRecord));
      const ingestUrl = process.env.EMPIRE_WAM_INGEST_URL || process.env.TELEMETRY_INGEST_URL || '';
      const ingestToken = process.env.EMPIRE_WAM_INGEST_TOKEN || process.env.TELEMETRY_INGEST_TOKEN || '';
      if (ingestUrl && ingestToken && botScore < 70) {
        try {
          await fetch(ingestUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ingestToken}` },
            body: JSON.stringify(hitRecord),
            signal: AbortSignal.timeout(1500),
          });
        } catch {}
      }
      res.status(200).json({ ok: true, mode: 'aggregate_hit' });
      return;
    }

    const ipHash = crypto.createHash('sha256').update(ip + '|' + (process.env.EMPIRE_IP_SALT || 'emp')).digest('hex').slice(0, 16);

    const record = {
      event: 'empire_session_summary',
      ts_utc: new Date().toISOString(),
      site_id: siteId,
      site: siteId,
      host: host.slice(0, 80),
      country,
      region,
      city,
      lat,
      lon,
      asn: req.headers['x-vercel-ip-as-number'] || null,
      ip_hash: ipHash,
      bot_score: botScore,
      from_site_id: clean.from_site_id ? resolveSiteId(clean.from_site_id, '') : null,
      journey: Array.isArray(clean.journey) ? clean.journey.slice(0, 8) : [],
      summary: clean,
    };

    console.log('[EMPIRE_WAM_SUMMARY] ' + JSON.stringify(record));

    // Server-side PostHog EU mirror ONLY when client-side PostHog was blocked (no double-counting!)
    const phKey = process.env.POSTHOG_PUBLIC_KEY || process.env.NEXT_PUBLIC_POSTHOG_KEY || '';
    const clientPhOk = !!(clean.env && clean.env.ph_ok);
    if (phKey && !clientPhOk && botScore < 70) {
      try {
        await fetch('https://eu.i.posthog.com/capture/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            api_key: phKey,
            event: 'empire_session_summary',
            distinct_id: clean.cohort || ipHash,
            properties: Object.assign({}, clean, {
              site: record.site,
              site_id: record.site_id,
              country: record.country,
              region: record.region,
              city: record.city,
              from_site_id: record.from_site_id,
              relay_recovered: true,
            }),
          }),
          signal: AbortSignal.timeout(1500),
        });
      } catch {
        // Non-blocking best-effort mirror
      }
    }

    // Optional mirror to Hetzner central WAM JSONL/SQLite sink
    const ingestUrl = process.env.EMPIRE_WAM_INGEST_URL || process.env.TELEMETRY_INGEST_URL || '';
    const ingestToken = process.env.EMPIRE_WAM_INGEST_TOKEN || process.env.TELEMETRY_INGEST_TOKEN || '';
    if (ingestUrl && ingestToken && botScore < 70) {
      try {
        await fetch(ingestUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ingestToken}` },
          body: JSON.stringify(record),
          signal: AbortSignal.timeout(1500),
        });
      } catch {}
    }

    res.status(200).json({ ok: true });
  };
}

export default createRelayHandler();
