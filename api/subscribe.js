import { createHash } from 'node:crypto';
import { getConfiguredProviders, sendEmailWithFailover } from './_lib/multi_esp_mailer.js';

const FROM = process.env.SUBMIT_FROM_EMAIL || 'ConformalBenchmark.org <submissions@conformalbenchmark.org>';
const TO = process.env.SUBMIT_TO_EMAIL || 'val@valeriy.ai';

const hits = new Map();

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(ip) {
  const now = Date.now();
  if (hits.size > 3000) hits.clear();
  const list = (hits.get(ip) || []).filter((t) => now - t < 60_000);
  if (list.length >= 5) return true;
  list.push(now);
  hits.set(ip, list);
  return false;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  }

  let body = {};
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch {
    return res.status(400).json({ ok: false, error: 'Invalid JSON payload.' });
  }

  // Honeypot anti-spam trap
  if (String(body.website || '').trim()) {
    return res.status(200).json({ ok: true, message: 'Subscribed to UCFB benchmark release alerts.' });
  }

  const email = String(body.email || '').trim().toLowerCase().slice(0, 254);
  const role = String(body.role || '').trim().slice(0, 100);
  const source = String(body.source || 'home_alert_bar').trim().slice(0, 60);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
  }
  if (isRateLimited(clientIp(req))) {
    return res.status(429).json({ ok: false, error: 'Too many requests. Please wait a minute and try again.' });
  }

  const subHash = createHash('sha256').update(email).digest('hex').slice(0, 12).toUpperCase();
  const country = String(req.headers['x-vercel-ip-country'] || '').slice(0, 8) || null;

  // Always emit structured production log (never raw secrets)
  console.log('[UCFB_ALERT_SIGNUP] ' + JSON.stringify({
    sub_hash: subHash,
    ts_utc: new Date().toISOString(),
    source,
    role: role || null,
    country,
  }));

  if (getConfiguredProviders().length > 0) {
    // 1. Notify benchmark maintainer
    await sendEmailWithFailover({
      from: FROM,
      to: [TO],
      replyTo: email,
      subject: `[ConformalBenchmark.org] New Release Alert Subscriber (${subHash})`,
      idempotencyKey: `ucfb-alert-admin-${subHash}-${Math.floor(Date.now() / 86400000)}`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:560px;line-height:1.6;color:#0F172A">
        <h3 style="margin:0 0 8px;color:#1D4ED8">New ConformalBenchmark.org Release Alert Subscriber</h3>
        <p style="margin:0;font-size:14px"><strong>Email:</strong> ${esc(email)}<br>
        <strong>Focus / Role:</strong> ${esc(role || 'Not specified')}<br>
        <strong>Source:</strong> ${esc(source)} · <strong>Country:</strong> ${esc(country || 'n/a')}</p>
      </div>`,
    }).catch(() => {});

    // 2. Clean, zero-obligation confirmation to subscriber
    await sendEmailWithFailover({
      from: FROM,
      to: [email],
      subject: 'Subscribed: Unified Conformal Forecasting Benchmark (UCFB) Release Alerts',
      idempotencyKey: `ucfb-alert-welcome-${subHash}-${Math.floor(Date.now() / 86400000)}`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:600px;line-height:1.6;color:#0F172A">
        <h2 style="margin:0 0 10px;color:#0F172A">You&rsquo;re on the UCFB Release Alert List</h2>
        <p style="font-size:14px">Thank you for subscribing to <strong>ConformalBenchmark.org</strong>. You will receive concise, low-frequency notifications only when major leaderboard releases (such as UCFB v2), new dual-horizon methods, or updated preprints publish.</p>
        <p style="font-size:14px;margin-top:14px">
          &bull; <a href="https://conformalbenchmark.org/">Live Track A &amp; Track B Leaderboard</a><br>
          &bull; <a href="https://conformalbenchmark.org/paper/UCFB_v1_Preprint.pdf">Download UCFB v1.3 Preprint (PDF)</a><br>
          &bull; <a href="https://github.com/valeman/ucfb">Reproducible Artifacts on GitHub</a><br>
          &bull; <a href="https://valeriy.ai/books/probabilistic-forecasting-conformal-prediction/">Companion Book: Probabilistic Forecasting with Conformal Prediction in Python</a>
        </p>
        <p style="font-size:12px;color:#64748B;margin-top:18px">Reply &ldquo;unsubscribe&rdquo; at any time to be removed immediately.</p>
      </div>`,
    }).catch(() => {});
  }

  return res.status(200).json({
    ok: true,
    message: 'Subscribed! Check your inbox for your UCFB v1.3 preprint and release-alert confirmation.',
  });
}
