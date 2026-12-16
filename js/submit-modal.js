/* ============================================================================
 * ConformalBenchmark.org — Accessible Model Submission Modal (shared across all pages)
 * Triggered by any element with [data-open-submit]. Posts to /api/submit (Resend).
 * ============================================================================ */
(function () {
  'use strict';

  var MODAL_HTML = '' +
    '<div class="modal-backdrop" id="submit-modal" role="dialog" aria-modal="true" aria-labelledby="submit-modal-title" hidden>' +
    '  <div class="modal-card">' +
    '    <div class="modal-head">' +
    '      <div>' +
    '        <span class="pill pill-accent" style="margin-bottom:6px">UCFB v1.2 Open Evaluation</span>' +
    '        <h2 id="submit-modal-title" style="margin:4px 0 2px;font-size:1.3rem">Submit a Forecasting Model</h2>' +
    '        <p class="muted" style="font-size:0.84rem">Submit an open-source Python forecaster or conformal wrapper for reproducible Track A (H=1) and/or Track B (H&gt;1) scoring.</p>' +
    '      </div>' +
    '      <button type="button" class="modal-close" id="submit-modal-close" aria-label="Close modal">&times;</button>' +
    '    </div>' +
    '    <form id="ucfb-submit-form" class="modal-form" novalidate>' +
    '      <input type="text" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;opacity:0" aria-hidden="true" />' +
    '      <div class="form-grid">' +
    '        <label class="field">' +
    '          <span>Model / Method Name *</span>' +
    '          <input type="text" name="modelName" required maxlength="120" placeholder="e.g. ConformalTheta-v2 or PatchTST-CQR" />' +
    '        </label>' +
    '        <label class="field">' +
    '          <span>Target Evaluation Track *</span>' +
    '          <select name="track">' +
    '            <option value="Both Tracks (Track A H=1 + Track B H>1)">Both Tracks (Track A H=1 + Track B H&gt;1)</option>' +
    '            <option value="Track A (H=1 Online Conformal)">Track A (H=1 Online Conformal · 336 units)</option>' +
    '            <option value="Track B (H>1 Multi-Step)">Track B (H&gt;1 Multi-Step · 242 views / 2,534 windows)</option>' +
    '          </select>' +
    '        </label>' +
    '      </div>' +
    '      <div class="form-grid">' +
    '        <label class="field">' +
    '          <span>Method Family</span>' +
    '          <select name="family">' +
    '            <option value="Conformal / Adaptive CP">Conformal / Adaptive CP</option>' +
    '            <option value="Statistical / State-Space">Statistical / State-Space</option>' +
    '            <option value="GBDT / Machine Learning">GBDT / Machine Learning</option>' +
    '            <option value="Deep Learning / Neural">Deep Learning / Neural</option>' +
    '            <option value="Time-Series Foundation Model">Time-Series Foundation Model</option>' +
    '            <option value="Ensemble / Other">Ensemble / Other</option>' +
    '          </select>' +
    '        </label>' +
    '        <label class="field">' +
    '          <span>Affiliation / Organization</span>' +
    '          <input type="text" name="affiliation" maxlength="140" placeholder="University, lab, company, or independent" />' +
    '        </label>' +
    '      </div>' +
    '      <div class="form-grid">' +
    '        <label class="field">' +
    '          <span>Your Name *</span>' +
    '          <input type="text" name="authorName" required maxlength="120" placeholder="Dr. Jane Smith" />' +
    '        </label>' +
    '        <label class="field">' +
    '          <span>Contact Email *</span>' +
    '          <input type="email" name="email" required maxlength="254" placeholder="name@institution.edu" />' +
    '        </label>' +
    '      </div>' +
    '      <div class="form-grid">' +
    '        <label class="field">' +
    '          <span>Public Code / PyPI Repository URL *</span>' +
    '          <input type="url" name="repoUrl" required maxlength="300" placeholder="https://github.com/org/repo" />' +
    '        </label>' +
    '        <label class="field">' +
    '          <span>Paper / Preprint / Docs URL</span>' +
    '          <input type="url" name="paperUrl" maxlength="300" placeholder="https://arxiv.org/abs/..." />' +
    '        </label>' +
    '      </div>' +
    '      <label class="field">' +
    '        <span>Install Command &amp; Reproducibility Notes</span>' +
    '        <textarea name="notes" rows="3" maxlength="3000" placeholder="e.g. pip install my-forecaster==1.0.0 — hardware requirements (CPU/GPU), pinned seed behavior, expected runtime per series."></textarea>' +
    '      </label>' +
    '      <div id="ucfb-submit-status" class="submit-status" role="status" aria-live="polite" hidden></div>' +
    '      <div class="modal-actions">' +
    '        <button type="submit" class="btn-primary" id="ucfb-submit-btn">Submit Model for UCFB Review</button>' +
    '        <a href="https://github.com/valeman/ucfb/issues/new" target="_blank" rel="noopener" class="pill">Or open GitHub Issue ↗</a>' +
    '      </div>' +
    '    </form>' +
    '  </div>' +
    '</div>';

  function mount() {
    if (document.getElementById('submit-modal')) return;
    var wrap = document.createElement('div');
    wrap.innerHTML = MODAL_HTML;
    document.body.appendChild(wrap.firstElementChild);

    var modal = document.getElementById('submit-modal');
    var closeBtn = document.getElementById('submit-modal-close');
    var form = document.getElementById('ucfb-submit-form');
    var statusEl = document.getElementById('ucfb-submit-status');
    var submitBtn = document.getElementById('ucfb-submit-btn');

    function openModal() {
      modal.hidden = false;
      document.body.style.overflow = 'hidden';
      var first = form.querySelector('input[name="modelName"]');
      if (first) setTimeout(function () { first.focus(); }, 40);
      if (typeof window.ucfbTrack === 'function') window.ucfbTrack('model_submit_open', location.pathname);
    }

    function closeModal() {
      modal.hidden = true;
      document.body.style.overflow = '';
    }

    document.addEventListener('click', function (e) {
      var trigger = e.target && e.target.closest ? e.target.closest('[data-open-submit]') : null;
      if (trigger) {
        e.preventDefault();
        openModal();
      }
    });

    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', function (e) {
      if (e.target === modal) closeModal();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeModal();
    });

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      statusEl.hidden = false;
      statusEl.className = 'submit-status status-info';
      statusEl.textContent = 'Submitting to ConformalBenchmark.org evaluation queue...';
      submitBtn.disabled = true;

      var fd = new FormData(form);
      var payload = {};
      fd.forEach(function (v, k) { payload[k] = String(v); });

      try {
        var r = await fetch('/api/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        var data = await r.json().catch(function () { return {}; });
        if (r.ok && data.ok) {
          statusEl.className = 'submit-status status-ok';
          statusEl.textContent = data.message || 'Submission received!';
          form.reset();
          if (typeof window.ucfbTrack === 'function') window.ucfbTrack('model_submit_success', payload.modelName || 'model');
        } else {
          statusEl.className = 'submit-status status-err';
          statusEl.innerHTML = '';
          var span = document.createElement('span');
          span.textContent = data.error || 'Could not submit right now.';
          statusEl.appendChild(span);
          if (data.fallbackGithubUrl) {
            var a = document.createElement('a');
            a.href = data.fallbackGithubUrl;
            a.target = '_blank';
            a.rel = 'noopener';
            a.className = 'fallback-link';
            a.textContent = ' Submit pre-filled GitHub Issue ↗';
            statusEl.appendChild(a);
          }
        }
      } catch (err) {
        statusEl.className = 'submit-status status-err';
        statusEl.textContent = 'Network error. Please retry or open an issue on github.com/valeman/ucfb.';
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
