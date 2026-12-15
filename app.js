let DATA = null;
let state = { track: 'track_a', split: 'all', pillar: 'P1_Energy_Grid_Weather' };

const PILLAR_LABELS = {
  P1_Energy_Grid_Weather: 'P1 Energy & Weather',
  P2_Mobility_Traffic: 'P2 Mobility & Traffic',
  P3_Macro_Economics_Classic: 'P3 Macro & Classic',
  P4_Retail_Supply_Health: 'P4 Retail & Health',
  P5_Cloud_IoT_Web: 'P5 Cloud & IoT',
  P6_HighFreq_BOOM: 'P6 High-Freq BOOM',
  P7_MultiAsset_Finance: 'P7 Multi-Asset Finance',
};

function fmtCI(lo, hi) {
  return `[${lo.toFixed(4)}, ${hi.toFixed(4)}]`;
}

function mcsBadge(p, isTop) {
  if (isTop && p >= 0.999) return `<span class="mcs-badge mcs-star">★ MCS #1 (${p.toFixed(3)})</span>`;
  if (p >= 0.05) return `<span class="mcs-badge mcs-in">In 95% MCS (${p.toFixed(3)})</span>`;
  return `<span class="mcs-badge mcs-out">p = ${p.toFixed(4)}</span>`;
}

function renderLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  const splitObj = DATA[state.track][state.split];

  if (state.track === 'track_a') {
    callout.innerHTML = `<strong>Track A (H = 1 Online Rolling-Origin) · split = <code>${state.split}</code> (${splitObj.n_units} units, 7 equal-weight pillars):</strong> Lower rel WIS vs <code>SplitConformal</code> is better. Failures/NaNs incur a strict <code>100×</code> penalty (no silent drops). Highlighted rows belong to the 95% Hansen–Lunde–Nason Model Confidence Set.`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th><th>rel WIS (7-Pillar)</th><th>95% Bootstrap CI</th>
      <th>DM t</th><th>BH-FDR p</th><th>95% MCS</th><th>W/L vs Split</th>
      <th>cov95</th><th>cov90</th><th>Faults</th><th>Med Wall (s)</th>
    </tr>`;
    tbody.innerHTML = splitObj.table.map((r, i) => `
      <tr class="${r.mcs_p >= 0.05 ? 'row-mcs' : ''}">
        <td class="mono">${i + 1}</td>
        <td><strong>${r.method}</strong></td>
        <td class="mono"><strong>${r.rel_wis_7p.toFixed(4)}</strong></td>
        <td class="mono muted">${fmtCI(r.ci95_lo, r.ci95_hi)}</td>
        <td class="mono">${r.dm_t_vs_split.toFixed(2)}</td>
        <td class="mono">${r.dm_p_fdr.toExponential(2)}</td>
        <td>${mcsBadge(r.mcs_p, i === 0)}</td>
        <td class="mono">${r.wins_vs_split}/${r.losses_vs_split}</td>
        <td class="mono ${r.cov95 < 0.88 ? 'cov-bad' : 'cov-ok'}">${r.cov95.toFixed(3)}</td>
        <td class="mono">${r.cov90.toFixed(3)}</td>
        <td class="mono ${r.faults > 0 ? 'cov-bad' : ''}">${r.faults}</td>
        <td class="mono">${r.med_wall_s.toFixed(2)}</td>
      </tr>`).join('');
  } else {
    callout.innerHTML = `<strong>Track B (H &gt; 1 Multi-Step Matched Windows) · split = <code>${state.split}</code> (${splitObj.n_ds} datasets, ${splitObj.n_win} windows vs <code>Laplace 0.17.0</code>):</strong> Exposes recursive rollout collapse vs direct <code>h</code>-step conformal residual pools (including one-shot <code>CSP v1.1.0</code> confirmation).`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th><th>rel CRPS vs Lap</th><th>95% Cluster CI</th>
      <th>rel MSIS</th><th>DM t</th><th>BH-FDR p</th><th>95% MCS</th>
      <th>Win %</th><th>cov95</th><th>Med Wall (s)</th>
    </tr>`;
    tbody.innerHTML = splitObj.table.map((r, i) => `
      <tr class="${r.mcs_p >= 0.05 ? 'row-mcs' : ''}">
        <td class="mono">${i + 1}</td>
        <td><strong>${r.method}</strong></td>
        <td class="mono"><strong>${r.rel_crps.toFixed(4)}</strong></td>
        <td class="mono muted">${r.crps_ci95 ? fmtCI(r.crps_ci95[0], r.crps_ci95[1]) : '—'}</td>
        <td class="mono">${r.rel_msis.toFixed(4)}</td>
        <td class="mono">${r.dm_t_vs_lap !== undefined ? r.dm_t_vs_lap.toFixed(2) : '—'}</td>
        <td class="mono">${r.dm_p_fdr !== undefined ? r.dm_p_fdr.toExponential(2) : '—'}</td>
        <td>${r.mcs_p !== undefined ? mcsBadge(r.mcs_p, i === 0) : '<span class="mcs-badge mcs-in">v1.1.0 Confirmation</span>'}</td>
        <td class="mono">${r.win_crps_pct.toFixed(1)}%</td>
        <td class="mono ${r.cov95 < 0.80 ? 'cov-bad' : 'cov-ok'}">${r.cov95.toFixed(3)}</td>
        <td class="mono">${r.med_wall_s.toFixed(3)}</td>
      </tr>`).join('');
  }
}

function renderPillars() {
  const tabs = document.getElementById('pillar-tabs');
  tabs.innerHTML = Object.entries(PILLAR_LABELS).map(([k, lbl]) => `
    <button class="pillar-tab ${state.pillar === k ? 'active' : ''}" data-pillar="${k}">${lbl}</button>
  `).join('');
  tabs.querySelectorAll('.pillar-tab').forEach(btn => {
    btn.addEventListener('click', () => { state.pillar = btn.dataset.pillar; renderPillars(); });
  });

  const pData = DATA.pillars_all[state.pillar] || [];
  document.getElementById('pillar-chart-title').textContent = `${PILLAR_LABELS[state.pillar]} — Track A rel WIS (Lower Is Better)`;
  const maxV = Math.max(...pData.map(x => x.rel_wis), 1.2);
  document.getElementById('pillar-bars').innerHTML = pData.map(d => {
    const pct = Math.min(100, (d.rel_wis / maxV) * 100);
    const cls = d.method === 'SplitConformal' ? 'baseline' : (d.rel_wis > 1.0 ? 'bad' : '');
    return `<div class="bar-row">
      <div class="mono">${d.method}</div>
      <div class="bar-track"><div class="bar-fill ${cls}" style="width:${pct.toFixed(1)}%"></div></div>
      <div class="mono" style="text-align:right">${d.rel_wis.toFixed(3)}</div>
    </div>`;
  }).join('');
}

function pillLabel(x, y, text, color, align = 'start') {
  const padX = 7;
  const w = text.length * 6.9 + padX * 2;
  const h = 21;
  const rx = align === 'end' ? x - w : (align === 'middle' ? x - w / 2 : x);
  const tx = rx + w / 2;
  return `<g pointer-events="none">
    <rect x="${rx.toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h}" rx="6"
          fill="rgba(9, 14, 28, 0.88)" stroke="${color}" stroke-opacity="0.55" stroke-width="1"/>
    <text x="${tx.toFixed(1)}" y="${(y + 4).toFixed(1)}" fill="#f1f5f9" font-size="11.5" font-weight="600"
          text-anchor="middle" font-family="Inter, sans-serif">${text}</text>
  </g>`;
}

function renderParetoA() {
  const svg = document.getElementById('pareto-a');
  const rows = DATA.track_a.all.table;
  const W = 1120, H = 490, pad = { l: 82, r: 44, t: 28, b: 64 };
  const xMin = Math.log10(0.045), xMax = Math.log10(240.0);
  const yMin = 0.54, yMax = 1.06;
  const sx = x => pad.l + ((x - xMin) / (xMax - xMin)) * (W - pad.l - pad.r);
  const sy = y => pad.t + ((yMax - y) / (yMax - yMin)) * (H - pad.t - pad.b);

  // Compute non-dominated Pareto frontier (minimize time, minimize rel_wis_7p)
  const byTime = [...rows].sort((a, b) => a.med_wall_s - b.med_wall_s);
  const frontier = [];
  let bestY = Infinity;
  for (const r of byTime) {
    if (r.rel_wis_7p < bestY) {
      frontier.push(r);
      bestY = r.rel_wis_7p;
    }
  }

  let html = `
  <defs>
    <linearGradient id="optGradA" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0%" stop-color="#10b981" stop-opacity="0.16"/>
      <stop offset="55%" stop-color="#06b6d4" stop-opacity="0.04"/>
      <stop offset="100%" stop-color="#0b1020" stop-opacity="0"/>
    </linearGradient>
    <filter id="glowEmerald" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="4" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect x="${pad.l}" y="${pad.t}" width="${W - pad.l - pad.r}" height="${H - pad.t - pad.b}" rx="10"
        fill="url(#optGradA)" stroke="rgba(148,163,184,0.22)" stroke-width="1.2"/>
  <text x="${pad.l + 16}" y="${H - pad.b - 16}" fill="#34d399" fill-opacity="0.8" font-size="12" font-weight="700" letter-spacing="0.04em">
    ↙ PARETO-OPTIMAL QUADRANT (FASTER &amp; SHARPER)
  </text>`;

  // Horizontal gridlines
  [0.60, 0.70, 0.80, 0.90, 1.00].forEach(yv => {
    const py = sy(yv);
    const isBase = yv === 1.0;
    html += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${py}" y2="${py}"
      stroke="${isBase ? 'rgba(248,113,113,0.45)' : 'rgba(148,163,184,0.13)'}"
      stroke-dasharray="${isBase ? '6 5' : 'none'}" stroke-width="${isBase ? 1.4 : 1}"/>`;
    html += `<text x="${pad.l - 12}" y="${py + 4}" fill="${isBase ? '#fca5a5' : '#94a3b8'}" font-size="12" text-anchor="end" font-family="JetBrains Mono">${yv.toFixed(2)}</text>`;
  });

  // Vertical log-time gridlines
  [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 100].forEach(xv => {
    const px = sx(Math.log10(xv));
    html += `<line x1="${px}" x2="${px}" y1="${pad.t}" y2="${H - pad.b}" stroke="rgba(148,163,184,0.12)"/>`;
    html += `<text x="${px}" y="${H - pad.b + 22}" fill="#94a3b8" font-size="12" text-anchor="middle" font-family="JetBrains Mono">${xv}s</text>`;
  });

  html += `<text x="${(pad.l + W - pad.r) / 2}" y="${H - 12}" fill="#cbd5e1" font-size="13" font-weight="600" text-anchor="middle">Median Wall Time per Dataset (seconds · log scale)</text>`;
  html += `<text x="24" y="${(pad.t + H - pad.b) / 2}" fill="#cbd5e1" font-size="13" font-weight="600" text-anchor="middle" transform="rotate(-90 24 ${(pad.t + H - pad.b) / 2})">Equal-Weight 7-Pillar Relative WIS (Lower Is Better)</text>`;

  // Draw glowing Pareto frontier polyline
  if (frontier.length >= 2) {
    const pts = frontier.map(r => `${sx(Math.log10(r.med_wall_s)).toFixed(1)},${sy(r.rel_wis_7p).toFixed(1)}`).join(' ');
    html += `<polyline points="${pts}" fill="none" stroke="#10b981" stroke-width="2.6" stroke-dasharray="7 5" opacity="0.85" filter="url(#glowEmerald)"/>`;
  }

  // Hand-tuned zero-overlap label offsets [dx, dy, align]
  const OFFSETS = {
    ConformalAutoForecast: [18, -22, 'start'],
    ConformalAutoARIMA:    [18,   0, 'start'],
    ConformalAutoETS:      [-16, -14, 'end'],
    ConformalAutoMFLES:    [18,  20, 'start'],
    ConformalAutoTheta:    [-16,  10, 'end'],
    ConformalAutoTBATS:    [-16,  24, 'end'],
    CEP_C6_dfece1f:        [-16,  -4, 'end'],
    CSP_Ultra:             [16,  -4, 'start'],
    CSP_Plus:              [16,  -8, 'start'],
    CSP:                   [15,   6, 'start'],
    BCACI_clip:            [14, -14, 'start'],
    RCI:                   [-14, -14, 'end'],
    EnbPI_Ridge:           [14,   4, 'start'],
    AgACI_EnbPI:           [-15,  -4, 'end'],
    DtACI:                 [14,  -4, 'start'],
    RollingOriginCP:       [14,  15, 'start'],
    Laplace_skaters:       [-16,  -4, 'end'],
    WeightedConformal:     [-12, -16, 'end'],
    SplitConformal:        [14,  12, 'start'],
  };

  // Draw 95% CI whiskers first, then points, then clean pill labels
  rows.forEach(r => {
    const cx = sx(Math.log10(Math.max(r.med_wall_s, 0.05)));
    const cy = sy(r.rel_wis_7p);
    const yLo = sy(Math.max(r.ci95_lo, yMin + 0.005));
    const yHi = sy(Math.min(r.ci95_hi, yMax - 0.005));
    const isMCS = r.mcs_p >= 0.05;
    const isCF = r.method.startsWith('ConformalAuto');
    const isLap = r.method.includes('Laplace');
    const col = isMCS ? '#10b981' : (isCF ? '#38bdf8' : (r.method === 'CSP' ? '#06b6d4' : (isLap ? '#fb7185' : '#818cf8')));

    // Vertical 95% CI whisker (Chatbot Arena style)
    html += `<line x1="${cx}" x2="${cx}" y1="${yLo}" y2="${yHi}" stroke="${col}" stroke-opacity="0.42" stroke-width="2"/>`;
    html += `<line x1="${cx - 4.5}" x2="${cx + 4.5}" y1="${yLo}" y2="${yLo}" stroke="${col}" stroke-opacity="0.55" stroke-width="1.6"/>`;
    html += `<line x1="${cx - 4.5}" x2="${cx + 4.5}" y1="${yHi}" y2="${yHi}" stroke="${col}" stroke-opacity="0.55" stroke-width="1.6"/>`;

    // Outer halo for 95% MCS leaders
    if (isMCS) {
      html += `<circle cx="${cx}" cy="${cy}" r="14" fill="${col}" fill-opacity="0.18" stroke="${col}" stroke-opacity="0.5" stroke-width="1.4"/>`;
    }

    const fam = isMCS ? (isCF ? '95% MCS · ConformalAuto' : (r.method.includes('CEP') ? '95% MCS · CEP-C6' : '95% MCS Leader')) : (isCF ? 'ConformalAuto v0.3.1' : (r.method === 'CSP' ? 'CSP Tier 1' : (isLap ? 'Parametric/Skater' : 'Classical CP')));
    const tipObj = encodeURIComponent(JSON.stringify({
      title: r.method,
      badge: fam,
      color: col,
      rows: [
        ['rel WIS (7-pillar)', `${r.rel_wis_7p.toFixed(4)}`],
        ['95% Bootstrap CI', fmtCI(r.ci95_lo, r.ci95_hi)],
        ['95% MCS p-value', r.mcs_p.toFixed(4)],
        ['cov95 / cov90', `${r.cov95.toFixed(3)} / ${r.cov90.toFixed(3)}`],
        ['W / L vs SplitCP', `${r.wins_vs_split} / ${r.losses_vs_split}`],
        ['Median Latency', `${r.med_wall_s.toFixed(2)} s`],
      ],
    }));

    html += `<circle class="pt-dot" cx="${cx}" cy="${cy}" r="${isMCS ? 9 : 7}" fill="${col}" stroke="#090e1c" stroke-width="2" data-tip-json="${tipObj}"/>`;

    const [dx, dy, align] = OFFSETS[r.method] || [14, 0, 'start'];
    const lx = cx + dx, ly = cy + dy;
    html += `<line x1="${cx}" y1="${cy}" x2="${lx}" y2="${ly}" stroke="${col}" stroke-opacity="0.35" stroke-width="1"/>`;
    const shortName = isMCS ? `★ ${r.method}` : r.method;
    html += pillLabel(lx, ly, shortName, col, align);
  });

  svg.innerHTML = html;
}

function renderParetoB() {
  const svg = document.getElementById('pareto-b');
  const rows = DATA.track_b.all.table;
  const W = 1120, H = 470, pad = { l: 82, r: 44, t: 28, b: 64 };
  const xMin = 0.56, xMax = 1.04, yMin = 0.54, yMax = 1.05;
  const sx = x => pad.l + ((x - xMin) / (xMax - xMin)) * (W - pad.l - pad.r);
  const sy = y => pad.t + ((yMax - y) / (yMax - yMin)) * (H - pad.t - pad.b);

  const x90 = sx(0.90), x96 = sx(0.96), x95 = sx(0.95), x75 = sx(0.75);

  let html = `
  <defs>
    <marker id="arrowAmber" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#f59e0b"/>
    </marker>
    <linearGradient id="dangerGrad" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#ef4444" stop-opacity="0.16"/>
      <stop offset="100%" stop-color="#ef4444" stop-opacity="0.02"/>
    </linearGradient>
  </defs>
  <rect x="${pad.l}" y="${pad.t}" width="${W - pad.l - pad.r}" height="${H - pad.t - pad.b}" rx="10"
        fill="rgba(0,0,0,0.22)" stroke="rgba(148,163,184,0.22)" stroke-width="1.2"/>

  <!-- Under-coverage danger zone (< 0.75) -->
  <rect x="${pad.l}" y="${pad.t}" width="${x75 - pad.l}" height="${H - pad.t - pad.b}" fill="url(#dangerGrad)"/>
  <text x="${pad.l + 14}" y="${pad.t + 22}" fill="#fca5a5" fill-opacity="0.85" font-size="11.5" font-weight="700" letter-spacing="0.04em">
    UNDER-COVERAGE ZONE (RECURSIVE ROLLOUT COLLAPSE)
  </text>

  <!-- Target calibration band (0.90 - 0.96) -->
  <rect x="${x90}" y="${pad.t}" width="${x96 - x90}" height="${H - pad.t - pad.b}" fill="#10b981" fill-opacity="0.12"/>
  <line x1="${x95}" x2="${x95}" y1="${pad.t}" y2="${H - pad.b}" stroke="#34d399" stroke-dasharray="6 4" stroke-width="1.8"/>
  <text x="${x95}" y="${pad.t + 22}" fill="#34d399" font-size="11.5" font-weight="700" text-anchor="middle">Target 0.95</text>`;

  // Horizontal & vertical gridlines
  [0.60, 0.70, 0.80, 0.90, 1.00].forEach(yv => {
    const py = sy(yv);
    html += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${py}" y2="${py}" stroke="rgba(148,163,184,0.13)"/>`;
    html += `<text x="${pad.l - 12}" y="${py + 4}" fill="#94a3b8" font-size="12" text-anchor="end" font-family="JetBrains Mono">${yv.toFixed(2)}</text>`;
  });
  [0.60, 0.65, 0.70, 0.75, 0.80, 0.85, 0.90, 0.95].forEach(xv => {
    const px = sx(xv);
    html += `<line x1="${px}" x2="${px}" y1="${pad.t}" y2="${H - pad.b}" stroke="rgba(148,163,184,0.1)"/>`;
    html += `<text x="${px}" y="${H - pad.b + 22}" fill="#94a3b8" font-size="12" text-anchor="middle" font-family="JetBrains Mono">${xv.toFixed(2)}</text>`;
  });

  html += `<text x="${(pad.l + W - pad.r) / 2}" y="${H - 12}" fill="#cbd5e1" font-size="13" font-weight="600" text-anchor="middle">Empirical 95% Interval Coverage (Closer to 0.95 Target Is Better)</text>`;
  html += `<text x="24" y="${(pad.t + H - pad.b) / 2}" fill="#cbd5e1" font-size="13" font-weight="600" text-anchor="middle" transform="rotate(-90 24 ${(pad.t + H - pad.b) / 2})">Relative CRPS vs Laplace 0.17.0 (Lower Is Better)</text>`;

  // Curved recovery arrows from v1.0.1 -> v1.1.0
  const byName = Object.fromEntries(rows.map(r => [r.method, r]));
  if (byName.CSP_Ultra && byName.CSP_Ultra_v110) {
    const x1 = sx(byName.CSP_Ultra.cov95) + 10, y1 = sy(byName.CSP_Ultra.rel_crps) - 4;
    const x2 = sx(byName.CSP_Ultra_v110.cov95) - 12, y2 = sy(byName.CSP_Ultra_v110.rel_crps) - 4;
    const mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 46;
    html += `<path d="M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}" fill="none" stroke="#f59e0b" stroke-width="2.4" stroke-dasharray="6 4" marker-end="url(#arrowAmber)"/>`;
    html += pillLabel(mx, my + 16, 'Direct H>1 Fix: +27.4 pp cov95 · -40.3% MSIS', '#f59e0b', 'middle');
  }

  const OFFSETS_B = {
    CEP_C6_dfece1f:        [18, -14, 'start'],
    CEP_C4_d92c2fa:        [18,  14, 'start'],
    ConformalAutoETS:      [18,   8, 'start'],
    ConformalAutoForecast: [24, -14, 'start'],
    ConformalAutoARIMA:    [-18,  22, 'end'],
    ConformalAutoTBATS:    [-18,   2, 'end'],
    CSP_Ultra_v110:        [-22, -18, 'end'],
    CSP_Plus_v110:         [24, -34, 'start'],
    ConformalAutoTheta:    [-22, -36, 'end'],
    CSP_Ultra:             [14,  -16, 'start'],
    CSP_Plus:              [14,   18, 'start'],
    ConformalAutoMFLES:    [-18, -18, 'end'],
    CSP:                   [22, -24, 'start'],
    'Laplace_0.17.0':      [-16,   4, 'end'],
  };

  rows.forEach(r => {
    const cx = sx(r.cov95), cy = sy(r.rel_crps);
    const isCEP = r.method.includes('CEP');
    const isCF = r.method.startsWith('ConformalAuto');
    const isV110 = r.method.includes('v110');
    const isLap = r.method.includes('Laplace');
    const isBad = r.cov95 < 0.75;
    const col = isCEP ? '#10b981' : (isCF ? '#38bdf8' : (isV110 ? '#f59e0b' : (isBad ? '#ef4444' : (isLap ? '#fb7185' : '#06b6d4'))));

    if (isCEP || isV110 || (isCF && r.mcs_p >= 0.05)) {
      html += `<circle cx="${cx}" cy="${cy}" r="14" fill="${col}" fill-opacity="0.18" stroke="${col}" stroke-opacity="0.55" stroke-width="1.4"/>`;
    }

    const fam = isCEP ? (r.mcs_p >= 0.999 ? 'Track B #1 (95% MCS)' : 'CEP (95% MCS)') : (isCF ? 'ConformalAuto v0.3.1' : (isV110 ? 'Direct H>1 (v1.1.0)' : (isBad ? 'Recursive v1.0.1' : (isLap ? 'Reference Baseline' : 'CSP Native Direct'))));
    const tipObj = encodeURIComponent(JSON.stringify({
      title: r.method,
      badge: fam,
      color: col,
      rows: [
        ['rel CRPS vs Laplace', r.rel_crps.toFixed(4)],
        ['rel MSIS vs Laplace', r.rel_msis.toFixed(4)],
        ['Empirical cov95', r.cov95.toFixed(3)],
        ['Window Win Rate', `${r.win_crps_pct.toFixed(1)}%`],
        ['Median Latency', `${r.med_wall_s.toFixed(3)} s`],
      ],
    }));

    html += `<circle class="pt-dot" cx="${cx}" cy="${cy}" r="${(isCEP || isV110) ? 9.5 : 7.5}" fill="${col}" stroke="#090e1c" stroke-width="2" data-tip-json="${tipObj}"/>`;

    const [dx, dy, align] = OFFSETS_B[r.method] || [14, 0, 'start'];
    const lx = cx + dx, ly = cy + dy;
    html += `<line x1="${cx}" y1="${cy}" x2="${lx}" y2="${ly}" stroke="${col}" stroke-opacity="0.38" stroke-width="1"/>`;
    const disp = isCEP ? `★ ${r.method}` : r.method;
    html += pillLabel(lx, ly, disp, col, align);
  });

  svg.innerHTML = html;
}

function wireTooltips() {
  const tip = document.getElementById('tooltip');
  document.querySelectorAll('[data-tip-json]').forEach(el => {
    el.addEventListener('mouseenter', e => {
      const obj = JSON.parse(decodeURIComponent(el.getAttribute('data-tip-json')));
      tip.style.borderColor = obj.color;
      tip.innerHTML = `
        <div class="tip-title"><span>${obj.title}</span><span style="color:${obj.color};font-size:0.74rem">${obj.badge}</span></div>
        <div class="tip-grid">${obj.rows.map(([k, v]) => `<span class="tip-k">${k}</span><span style="text-align:right">${v}</span>`).join('')}</div>`;
      tip.hidden = false;
      positionTip(e, tip);
    });
    el.addEventListener('mousemove', e => positionTip(e, tip));
    el.addEventListener('mouseleave', () => { tip.hidden = true; });
  });
}

function positionTip(e, tip) {
  const pad = 16;
  let left = e.clientX + pad;
  let top = e.clientY - 24;
  if (left + 290 > window.innerWidth) left = e.clientX - 290;
  if (top + 160 > window.innerHeight) top = e.clientY - 150;
  tip.style.left = `${Math.max(8, left)}px`;
  tip.style.top = `${Math.max(8, top)}px`;
}

async function init() {
  const resp = await fetch('data/ucfb_v1_data.json');
  DATA = await resp.json();

  document.querySelectorAll('[data-track]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-track]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.track = btn.dataset.track;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-split]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-split]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.split = btn.dataset.split;
      renderLeaderboard();
    });
  });

  document.getElementById('copy-bib').addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('bibtex-block').textContent.trim());
    document.getElementById('copy-bib').textContent = 'Copied!';
    setTimeout(() => { document.getElementById('copy-bib').textContent = 'Copy BibTeX'; }, 1600);
  });

  renderLeaderboard();
  renderPillars();
  renderParetoA();
  renderParetoB();
  wireTooltips();
}

init();
