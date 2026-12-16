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
  if (list.length >= 4) return true;
  list.push(now);
  hits.set(ip, list);
  return false;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function validHttpsUrl(u) {
  try {
    const parsed = new URL(u);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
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
    return res.status(200).json({ ok: true, message: 'Thank you — your model submission has been received.' });
  }

  const modelName = String(body.modelName || '').trim().slice(0, 120);
  const track = String(body.track || 'Both Tracks (Track A H=1 + Track B H>1)').trim().slice(0, 80);
  const family = String(body.family || 'Conformal / Adaptive CP').trim().slice(0, 80);
  const authorName = String(body.authorName || '').trim().slice(0, 120);
  const email = String(body.email || '').trim().slice(0, 254);
  const affiliation = String(body.affiliation || '').trim().slice(0, 140);
  const repoUrl = String(body.repoUrl || '').trim().slice(0, 300);
  const paperUrl = String(body.paperUrl || '').trim().slice(0, 300);
  const notes = String(body.notes || '').trim().slice(0, 4000);

  if (!modelName || modelName.length < 2) {
    return res.status(400).json({ ok: false, error: 'Please enter a model or method name.' });
  }
  if (!authorName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: 'Please enter your name and a valid contact email.' });
  }
  if (!repoUrl || !validHttpsUrl(repoUrl)) {
    return res.status(400).json({ ok: false, error: 'Please provide a valid public GitHub, PyPI, or code repository URL for reproducible evaluation.' });
  }
  if (paperUrl && !validHttpsUrl(paperUrl)) {
    return res.status(400).json({ ok: false, error: 'Paper / documentation URL must start with https:// or http://.' });
  }
  if (isRateLimited(clientIp(req))) {
    return res.status(429).json({ ok: false, error: 'Too many submissions. Please wait a minute and try again.' });
  }

  const subId = 'UCFB-' + createHash('sha256')
    .update(`${modelName.toLowerCase()}:${email.toLowerCase()}:${repoUrl}:${Math.floor(Date.now() / 60000)}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();

  // Always emit structured production log for auditability
  console.log('[UCFB_MODEL_SUBMISSION] ' + JSON.stringify({
    submission_id: subId,
    ts_utc: new Date().toISOString(),
    modelName,
    track,
    family,
    authorName,
    affiliation: affiliation || null,
    repoUrl,
    paperUrl: paperUrl || null,
    country: req.headers['x-vercel-ip-country'] || null,
  }));

  if (getConfiguredProviders().length === 0) {
    return res.status(503).json({
      ok: false,
      submissionId: subId,
      fallbackGithubUrl: `https://github.com/valeman/ucfb/issues/new?title=${encodeURIComponent(`[Model Submission] ${modelName} (${track})`)}&body=${encodeURIComponent(`**Model:** ${modelName}\n**Track:** ${track}\n**Family:** ${family}\n**Author:** ${authorName}${affiliation ? ` (${affiliation})` : ''}\n**Repo / Package:** ${repoUrl}\n${paperUrl ? `**Paper / Docs:** ${paperUrl}\n` : ''}\n**Notes:**\n${notes}`)}`,
      error: 'Email delivery is pending Resend key configuration. Your details are ready to submit via GitHub Issue below.',
    });
  }

  const adminHtml = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:640px;line-height:1.6;color:#0F172A">
      <h2 style="margin:0 0 12px;color:#1D4ED8">New UCFB Model Submission (${esc(subId)})</h2>
      <table style="width:100%;border-collapse:collapse;font-size:14px">
        <tr><td style="padding:6px 10px;border:1px solid #E2E8F0;background:#F8FAFC;font-weight:600">Model / Method</td><td style="padding:6px 10px;border:1px solid #E2E8F0">${esc(modelName)}</td></tr>
        <tr><td style="padding:6px 10px;border:1px solid #E2E8F0;background:#F8FAFC;font-weight:600">Target Track</td><td style="padding:6px 10px;border:1px solid #E2E8F0">${esc(track)}</td></tr>
        <tr><td style="padding:6px 10px;border:1px solid #E2E8F0;background:#F8FAFC;font-weight:600">Method Family</td><td style="padding:6px 10px;border:1px solid #E2E8F0">${esc(family)}</td></tr>
        <tr><td style="padding:6px 10px;border:1px solid #E2E8F0;background:#F8FAFC;font-weight:600">Submitter</td><td style="padding:6px 10px;border:1px solid #E2E8F0">${esc(authorName)}${affiliation ? ` (${esc(affiliation)})` : ''} &lt;${esc(email)}&gt;</td></tr>
        <tr><td style="padding:6px 10px;border:1px solid #E2E8F0;background:#F8FAFC;font-weight:600">Code / Package URL</td><td style="padding:6px 10px;border:1px solid #E2E8F0"><a href="${esc(repoUrl)}">${esc(repoUrl)}</a></td></tr>
        ${paperUrl ? `<tr><td style="padding:6px 10px;border:1px solid #E2E8F0;background:#F8FAFC;font-weight:600">Paper / Docs URL</td><td style="padding:6px 10px;border:1px solid #E2E8F0"><a href="${esc(paperUrl)}">${esc(paperUrl)}</a></td></tr>` : ''}
      </table>
      ${notes ? `<h3 style="margin:18px 0 6px;font-size:15px">Reproducibility Notes</h3><p style="white-space:pre-wrap;background:#F8FAFC;padding:12px;border-radius:8px;border:1px solid #E2E8F0">${esc(notes)}</p>` : ''}
      <p style="font-size:12px;color:#64748B;margin-top:16px">Sent via ConformalBenchmark.org Model Submission API · Reply directly to contact the submitter.</p>
    </div>
  `;

  const adminDelivery = await sendEmailWithFailover({
    from: FROM,
    to: [TO],
    replyTo: email,
    subject: `[UCFB Submission ${subId}] ${modelName} — ${track}`,
    idempotencyKey: `ucfb-sub-admin-${subId}`,
    html: adminHtml,
  });

  if (!adminDelivery.ok) {
    return res.status(502).json({
      ok: false,
      submissionId: subId,
      fallbackGithubUrl: `https://github.com/valeman/ucfb/issues/new?title=${encodeURIComponent(`[Model Submission] ${modelName} (${track})`)}`,
      error: 'Email delivery temporarily unavailable. Please use the GitHub Issue button below.',
    });
  }

  // Send polite automated receipt to submitter (informational only; non-blocking if rejected)
  const receiptHtml = `
    <div style="font-family:system-ui,-apple-system,sans-serif;max-width:600px;line-height:1.6;color:#0F172A">
      <h2 style="margin:0 0 10px;color:#0F172A">Submission Received — ConformalBenchmark.org (${esc(subId)})</h2>
      <p>Hello ${esc(authorName)},</p>
      <p>We received your model evaluation submission for the <strong>Unified Conformal Forecasting Benchmark (UCFB v1.2)</strong>:</p>
      <ul>
        <li><strong>Model:</strong> ${esc(modelName)}</li>
        <li><strong>Track:</strong> ${esc(track)}</li>
        <li><strong>Repository:</strong> <a href="${esc(repoUrl)}">${esc(repoUrl)}</a></li>
      </ul>
      <p>Submissions are reviewed for reproducibility, canonical-split compliance, and pinned package dependencies prior to Track A / Track B evaluation.</p>
      <p style="font-size:13px;color:#475569">Benchmark &amp; protocol docs: <a href="https://conformalbenchmark.org/methodology">conformalbenchmark.org/methodology</a> · Reference code: <a href="https://github.com/valeman/ucfb">github.com/valeman/ucfb</a></p>
    </div>
  `;

  await sendEmailWithFailover({
    from: FROM,
    to: [email],
    replyTo: TO,
    subject: `Receipt [${subId}]: ${modelName} submitted to ConformalBenchmark.org`,
    idempotencyKey: `ucfb-sub-receipt-${subId}`,
    html: receiptHtml,
  }).catch(() => {});

  return res.status(200).json({
    ok: true,
    submissionId: subId,
    message: `Submitted (${subId})! A confirmation receipt has been sent to ${email}.`,
  });
}
