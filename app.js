let DATA = null;
let state = {
  track: 'track_a',
  split: 'all',
  pillar: 'P1_Energy_Grid_Weather',
  family: 'all',
  sortKey: null,
  sortDir: 'asc',
};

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

function getFamily(method, track) {
  if (method.startsWith('ConformalAuto')) return { key: 'cf', label: 'Auto', cls: 'fam-cf' };
  if (method.startsWith('CEP')) return { key: 'cep', label: 'CEP', cls: 'fam-cep' };
  if (track === 'track_b' && (method === 'CSP_Ultra' || method === 'CSP_Plus')) {
    return { key: 'csp', label: 'CSP v1.1', cls: 'fam-cspv' };
  }
  if (method.startsWith('CSP')) return { key: 'csp', label: 'CSP', cls: 'fam-csp' };
  if (method.includes('Laplace')) return { key: 'cp', label: 'Ref', cls: 'fam-lap' };
  return { key: 'cp', label: 'CP', cls: 'fam-cp' };
}

function mcsBadge(p, isTop) {
  if (isTop && p >= 0.999) return `<span class="mcs-badge mcs-star">★ MCS #1 (${p.toFixed(3)})</span>`;
  if (p >= 0.05) return `<span class="mcs-badge mcs-in">In 95% MCS (${p.toFixed(3)})</span>`;
  return `<span class="mcs-badge mcs-out">p = ${p.toFixed(4)}</span>`;
}

function rankBadge(idx) {
  const r = idx + 1;
  const cls = r === 1 ? 'rank-1' : (r === 2 ? 'rank-2' : (r === 3 ? 'rank-3' : ''));
  return `<span class="rank-pill ${cls}">${r}</span>`;
}

function sparkBar(val, maxVal, color) {
  const pct = Math.max(6, Math.min(100, (val / maxVal) * 100));
  return `<div class="spark-track"><div class="spark-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div></div>`;
}

function renderLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  const splitObj = DATA[state.track][state.split];
  const baseRows = splitObj.table.map((r, i) => ({ ...r, _origRank: i }));

  let rows = baseRows.filter(r => {
    if (state.family === 'all') return true;
    if (state.family === 'mcs') return r.mcs_p >= 0.05;
    return getFamily(r.method).key === state.family;
  });

  if (state.sortKey) {
    const k = state.sortKey;
    const dir = state.sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => ((a[k] ?? 0) - (b[k] ?? 0)) * dir);
  }

  const thSort = (label, key) => {
    const active = state.sortKey === key;
    const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
    return `<th class="sortable ${active ? 'sort-active' : ''}" data-sort="${key}">${label}${arrow}</th>`;
  };

  if (state.track === 'track_a') {
    callout.innerHTML = `<strong>Track A (H = 1 Online Rolling-Origin) · split = <code>${state.split}</code> (${splitObj.n_units} units, 7 equal-weight pillars):</strong> Lower rel WIS vs <code>SplitConformal</code> is better. Failures/NaNs incur a strict <code>100×</code> penalty (no silent drops). Shaded rows belong to the 95% Hansen–Lunde–Nason Model Confidence Set.`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('rel WIS (7P)', 'rel_wis_7p')}
      <th>95% Boot CI</th>
      ${thSort('DM t', 'dm_t_vs_split')}
      <th>BH-FDR p</th>
      ${thSort('95% MCS', 'mcs_p')}
      ${thSort('W/L', 'wins_vs_split')}
      ${thSort('cov95', 'cov95')}
      ${thSort('cov90', 'cov90')}
      ${thSort('Flt', 'faults')}
      ${thSort('Wall (s)', 'med_wall_s')}
    </tr>`;
    tbody.innerHTML = rows.map(r => {
      const fam = getFamily(r.method, state.track);
      const barCol = r.mcs_p >= 0.05 ? 'linear-gradient(90deg,#10b981,#38bdf8)' : (r.rel_wis_7p >= 1.0 ? '#64748b' : '#818cf8');
      return `
      <tr class="${r.mcs_p >= 0.05 ? 'row-mcs' : ''}">
        <td>${rankBadge(r._origRank)}</td>
        <td><span class="method-cell"><strong>${r.method}</strong><span class="fam-tag ${fam.cls}">${fam.label}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${r.rel_wis_7p.toFixed(4)}</strong>${sparkBar(r.rel_wis_7p, 1.05, barCol)}</div></td>
        <td class="mono muted">${fmtCI(r.ci95_lo, r.ci95_hi)}</td>
        <td class="mono">${r.dm_t_vs_split.toFixed(2)}</td>
        <td class="mono">${r.dm_p_fdr.toExponential(2)}</td>
        <td>${mcsBadge(r.mcs_p, r._origRank === 0)}</td>
        <td class="mono">${r.wins_vs_split}/${r.losses_vs_split}</td>
        <td class="mono ${r.cov95 < 0.88 ? 'cov-bad' : 'cov-ok'}">${r.cov95.toFixed(3)}</td>
        <td class="mono">${r.cov90.toFixed(3)}</td>
        <td class="mono ${r.faults > 0 ? 'cov-bad' : ''}">${r.faults}</td>
        <td class="mono">${r.med_wall_s.toFixed(2)}</td>
      </tr>`;
    }).join('');
  } else {
    callout.innerHTML = `<strong>Track B (H &gt; 1 Multi-Step Matched Windows) · split = <code>${state.split}</code> (${splitObj.n_ds} datasets, ${splitObj.n_win} windows vs <code>Laplace 0.17.0</code>):</strong> Evaluates current shipped <code>CSP v1.1.0</code> direct <code>h</code>-step pools, <code>ConformalAuto*</code>, and the <code>CEP-C9</code> research champion (0 faults across all 11 active methods).`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('rel CRPS', 'rel_crps')}
      <th>95% Cluster CI</th>
      ${thSort('rel MSIS', 'rel_msis')}
      ${thSort('DM t', 'dm_t_vs_lap')}
      <th>BH-FDR p</th>
      ${thSort('95% MCS', 'mcs_p')}
      ${thSort('Win %', 'win_crps_pct')}
      ${thSort('cov95', 'cov95')}
      ${thSort('Wall (s)', 'med_wall_s')}
    </tr>`;
    tbody.innerHTML = rows.map(r => {
      const fam = getFamily(r.method, state.track);
      const barCol = r.mcs_p >= 0.05 ? 'linear-gradient(90deg,#10b981,#2dd4bf)' : (r.cov95 < 0.75 ? '#ef4444' : '#38bdf8');
      return `
      <tr class="${r.mcs_p >= 0.05 ? 'row-mcs' : ''}">
        <td>${rankBadge(r._origRank)}</td>
        <td><span class="method-cell"><strong>${r.method}</strong><span class="fam-tag ${fam.cls}">${fam.label}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${r.rel_crps.toFixed(4)}</strong>${sparkBar(r.rel_crps, 1.05, barCol)}</div></td>
        <td class="mono muted">${r.crps_ci95 ? fmtCI(r.crps_ci95[0], r.crps_ci95[1]) : '—'}</td>
        <td class="mono">${r.rel_msis.toFixed(4)}</td>
        <td class="mono">${r.dm_t_vs_lap !== undefined ? r.dm_t_vs_lap.toFixed(2) : '—'}</td>
        <td class="mono">${r.dm_p_fdr !== undefined ? r.dm_p_fdr.toExponential(2) : '—'}</td>
        <td>${r.mcs_p !== undefined ? mcsBadge(r.mcs_p, r._origRank === 0) : '—'}</td>
        <td class="mono">${r.win_crps_pct.toFixed(1)}%</td>
        <td class="mono ${r.cov95 < 0.80 ? 'cov-bad' : 'cov-ok'}">${r.cov95.toFixed(3)}</td>
        <td class="mono">${r.med_wall_s.toFixed(3)}</td>
      </tr>`;
    }).join('');
  }

  thead.querySelectorAll('th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const k = th.dataset.sort;
      if (state.sortKey === k) {
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortKey = k;
        state.sortDir = (k === 'mcs_p' || k === 'wins_vs_split' || k === 'win_crps_pct' || k === 'cov95') ? 'desc' : 'asc';
      }
      renderLeaderboard();
    });
  });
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
  const maxV = Math.max(...pData.map(x => x.rel_wis), 1.15);
  document.getElementById('pillar-bars').innerHTML = pData.map((d, idx) => {
    const pct = Math.min(100, (d.rel_wis / maxV) * 100);
    const isBest = idx === 0;
    let cls = 'cp';
    if (d.method === 'SplitConformal') cls = 'baseline';
    else if (d.rel_wis > 1.0) cls = 'bad';
    else if (isBest) cls = 'best';
    else if (d.method.startsWith('ConformalAuto')) cls = 'cf';
    else if (d.method.startsWith('CEP') || d.method.startsWith('CSP')) cls = 'cep';
    return `<div class="bar-row">
      <div class="bar-label ${isBest ? 'is-best' : ''}" title="${d.method}">${isBest ? '★ ' : ''}${d.method}</div>
      <div class="bar-track"><div class="bar-fill ${cls}" style="width:${pct.toFixed(1)}%"></div></div>
      <div class="mono" style="text-align:right;font-weight:${isBest ? 700 : 500};color:${isBest ? '#34d399' : '#cbd5e1'}">${d.rel_wis.toFixed(3)}</div>
    </div>`;
  }).join('');
}

const PLOTLY_CONFIG = {
  responsive: true,
  displaylogo: false,
  scrollZoom: true,
  modeBarButtonsToRemove: ['select2d', 'lasso2d', 'autoScale2d', 'zoomIn2d', 'zoomOut2d'],
  toImageButtonOptions: { format: 'png', scale: 2, filename: 'ucfb_pareto' },
};

function renderParetoA() {
  const el = document.getElementById('pareto-a');
  const rows = DATA.track_a.all.table;

  // Compute non-dominated Pareto frontier
  const byTime = [...rows].sort((a, b) => a.med_wall_s - b.med_wall_s);
  const frontier = [];
  let bestY = Infinity;
  for (const r of byTime) {
    if (r.rel_wis_7p < bestY) {
      frontier.push(r);
      bestY = r.rel_wis_7p;
    }
  }

  const groups = [
    {
      name: '★ MCS · Auto*',
      color: '#38bdf8',
      symbol: 'circle',
      size: 13,
      rows: rows.filter(r => r.mcs_p >= 0.05 && r.method.startsWith('ConformalAuto')),
    },
    {
      name: '★ MCS · CEP/CSP',
      color: '#10b981',
      symbol: 'diamond',
      size: 13,
      rows: rows.filter(r => r.mcs_p >= 0.05 && !r.method.startsWith('ConformalAuto')),
    },
    {
      name: 'Other Auto/CSP',
      color: '#06b6d4',
      symbol: 'circle',
      size: 10,
      rows: rows.filter(r => r.mcs_p < 0.05 && (r.method.startsWith('ConformalAuto') || r.method.startsWith('CSP'))),
    },
    {
      name: 'Classical CP',
      color: '#818cf8',
      symbol: 'square',
      size: 10,
      rows: rows.filter(r => r.mcs_p < 0.05 && !r.method.startsWith('ConformalAuto') && !r.method.startsWith('CSP') && !r.method.includes('Laplace')),
    },
    {
      name: 'Laplace / Parametric',
      color: '#fb7185',
      symbol: 'triangle-up',
      size: 12,
      rows: rows.filter(r => r.method.includes('Laplace')),
    },
  ];

  // Clean non-overlapping text positions in full view (hover shows all 19, zoom reveals dense cluster)
  const FULL_LABELS_A = new Set([
    'CEP_C9_bc789e4', 'ConformalAutoForecast', 'ConformalAutoETS',
    'CSP_Ultra', 'CSP_Plus', 'CSP', 'BCACI_clip', 'Laplace_skaters', 'SplitConformal',
  ]);
  const TEXT_POS_A = {
    CEP_C9_bc789e4: 'middle left',
    ConformalAutoForecast: 'bottom right',
    ConformalAutoARIMA: 'middle right',
    ConformalAutoETS: 'middle left',
    ConformalAutoMFLES: 'top right',
    ConformalAutoTheta: 'top left',
    ConformalAutoTBATS: 'top left',
    CEP_C6_dfece1f: 'middle left',
    CSP_Ultra: 'middle right',
    CSP_Plus: 'top right',
    CSP: 'middle right',
    BCACI_clip: 'bottom right',
    RCI: 'middle left',
    EnbPI_Ridge: 'top right',
    AgACI_EnbPI: 'top right',
    DtACI: 'top right',
    RollingOriginCP: 'top left',
    Laplace_skaters: 'top left',
    WeightedConformal: 'bottom right',
    SplitConformal: 'top right',
  };

  const traces = [
    {
      name: 'Pareto Frontier',
      type: 'scatter',
      mode: 'lines',
      x: frontier.map(r => r.med_wall_s),
      y: frontier.map(r => r.rel_wis_7p),
      line: { color: '#10b981', width: 2.5, dash: 'dash' },
      hoverinfo: 'skip',
    },
  ];

  groups.forEach(g => {
    traces.push({
      name: g.name,
      type: 'scatter',
      mode: 'markers+text',
      x: g.rows.map(r => Math.max(r.med_wall_s, 0.05)),
      y: g.rows.map(r => r.rel_wis_7p),
      text: g.rows.map(r => FULL_LABELS_A.has(r.method) ? r.method.replace('Conformal', '') : ''),
      customdata: g.rows.map(r => [
        r.method,
        r.rel_wis_7p.toFixed(4),
        fmtCI(r.ci95_lo, r.ci95_hi),
        r.mcs_p.toFixed(4),
        r.cov95.toFixed(3),
        r.cov90.toFixed(3),
        `${r.wins_vs_split}/${r.losses_vs_split}`,
        r.med_wall_s.toFixed(2),
        r.faults,
      ]),
      textposition: g.rows.map(r => TEXT_POS_A[r.method] || 'top right'),
      textfont: { family: 'Inter, sans-serif', size: 11.5, color: '#e2e8f0' },
      marker: {
        color: g.color,
        symbol: g.symbol,
        size: g.size,
        line: { color: '#070c18', width: 1.8 },
      },
      error_y: {
        type: 'data',
        symmetric: false,
        array: g.rows.map(r => Math.max(0, r.ci95_hi - r.rel_wis_7p)),
        arrayminus: g.rows.map(r => Math.max(0, r.rel_wis_7p - r.ci95_lo)),
        color: g.color,
        thickness: 1.6,
        width: 4,
        opacity: 0.45,
      },
      hovertemplate:
        '<b>%{customdata[0]}</b><br>' +
        'rel WIS (7-pillar): <b>%{customdata[1]}</b><br>' +
        '95% Bootstrap CI: %{customdata[2]}<br>' +
        '95% MCS p-value: %{customdata[3]}<br>' +
        'cov95 / cov90: %{customdata[4]} / %{customdata[5]}<br>' +
        'W/L vs SplitCP: %{customdata[6]} · Faults: %{customdata[8]}<br>' +
        'Median Wall Time: <b>%{customdata[7]} s</b><extra></extra>',
    });
  });

  const layout = {
    paper_bgcolor: 'rgba(11, 18, 36, 0)',
    plot_bgcolor: 'rgba(7, 12, 24, 0.55)',
    font: { family: 'Inter, sans-serif', color: '#cbd5e1', size: 12 },
    margin: { l: 70, r: 28, t: 46, b: 58 },
    hovermode: 'closest',
    hoverlabel: {
      bgcolor: '#0b1224',
      bordercolor: '#38bdf8',
      font: { family: 'JetBrains Mono, monospace', size: 12, color: '#f8fafc' },
    },
    legend: {
      orientation: 'h',
      yanchor: 'bottom',
      y: 1.02,
      xanchor: 'left',
      x: 0,
      bgcolor: 'rgba(0,0,0,0)',
      font: { size: 11.5, color: '#cbd5e1' },
    },
    xaxis: {
      type: 'log',
      range: [Math.log10(0.045), Math.log10(320)],
      title: { text: 'Median Wall Time per Dataset (seconds · log scale)', standoff: 10 },
      gridcolor: 'rgba(148, 163, 184, 0.12)',
      zeroline: false,
      tickvals: [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 100],
      ticktext: ['0.05s', '0.1s', '0.2s', '0.5s', '1s', '2s', '5s', '10s', '30s', '100s'],
      tickfont: { family: 'JetBrains Mono, monospace', size: 11, color: '#94a3b8' },
    },
    yaxis: {
      range: [0.54, 1.06],
      title: { text: 'Equal-Weight 7-Pillar Relative WIS (Lower Is Better)', standoff: 10 },
      gridcolor: 'rgba(148, 163, 184, 0.12)',
      zeroline: false,
      tickformat: '.2f',
      tickfont: { family: 'JetBrains Mono, monospace', size: 11, color: '#94a3b8' },
    },
    shapes: [
      {
        type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 1.0, y1: 1.0,
        line: { color: 'rgba(248, 113, 113, 0.48)', width: 1.4, dash: 'dash' },
      },
      {
        type: 'rect', xref: 'x', yref: 'y',
        x0: 0.14, x1: 1.05, y0: 0.56, y1: 0.76,
        fillcolor: 'rgba(16, 185, 129, 0.06)',
        line: { color: 'rgba(52, 211, 153, 0.25)', width: 1, dash: 'dot' },
      },
    ],
    annotations: [
      {
        xref: 'paper', yref: 'paper', x: 0.015, y: 0.04,
        text: '↙ PARETO-OPTIMAL QUADRANT (FASTER & SHARPER)',
        showarrow: false,
        font: { size: 11, color: '#34d399', family: 'Inter, sans-serif' },
      },
      {
        xref: 'x', yref: 'y', x: Math.log10(0.35), y: 0.765,
        text: 'Fast Cluster — click "Zoom: Fast Cluster" above',
        showarrow: false,
        font: { size: 10.5, color: '#6ee7b7' },
      },
    ],
  };

  Plotly.newPlot(el, traces, layout, PLOTLY_CONFIG);

  // Dynamically reveal ALL labels when zoomed in, keep crisp subset in full view
  function applyLabelsA(showAll) {
    const newTexts = [undefined]; // trace 0 is Pareto line
    groups.forEach(g => {
      newTexts.push(g.rows.map(r => (showAll || FULL_LABELS_A.has(r.method)) ? r.method.replace('Conformal', '') : ''));
    });
    for (let i = 1; i < traces.length; i++) {
      Plotly.restyle(el, { text: [newTexts[i]] }, [i]);
    }
  }

  el.on('plotly_relayout', ev => {
    if (ev['xaxis.autorange']) {
      applyLabelsA(false);
    } else if (ev['xaxis.range[0]'] !== undefined && ev['xaxis.range[1]'] !== undefined) {
      const span = ev['xaxis.range[1]'] - ev['xaxis.range[0]'];
      applyLabelsA(span < 2.2);
    }
  });

  document.querySelectorAll('[data-zoom-a]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-zoom-a]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const mode = btn.dataset.zoomA;
      if (mode === 'full') {
        Plotly.relayout(el, { 'xaxis.range': [Math.log10(0.045), Math.log10(320)], 'yaxis.range': [0.52, 1.06] });
        applyLabelsA(false);
      } else if (mode === 'fast') {
        Plotly.relayout(el, { 'xaxis.range': [Math.log10(0.14), Math.log10(1.15)], 'yaxis.range': [0.535, 0.765] });
        applyLabelsA(true);
      } else if (mode === 'mcs') {
        Plotly.relayout(el, { 'xaxis.range': [Math.log10(0.14), Math.log10(260)], 'yaxis.range': [0.52, 0.775] });
        applyLabelsA(true);
      }
    });
  });
}

function renderParetoB() {
  const el = document.getElementById('pareto-b');
  const rows = DATA.track_b.all.table;

  const groups = [
    {
      name: '★ CEP-C9 (95% MCS #1)',
      color: '#10b981',
      symbol: 'diamond',
      size: 14,
      rows: rows.filter(r => r.method.startsWith('CEP')),
    },
    {
      name: 'ConformalAuto* (Open-Source)',
      color: '#38bdf8',
      symbol: 'circle',
      size: 12,
      rows: rows.filter(r => r.method.startsWith('ConformalAuto')),
    },
    {
      name: 'CSP v1.1.0 (Direct H>1)',
      color: '#f59e0b',
      symbol: 'star',
      size: 14,
      rows: rows.filter(r => r.method === 'CSP_Ultra' || r.method === 'CSP_Plus'),
    },
    {
      name: 'CSP (Native Direct)',
      color: '#06b6d4',
      symbol: 'circle',
      size: 10,
      rows: rows.filter(r => r.method === 'CSP'),
    },
    {
      name: 'Laplace 0.17.0 (Ref)',
      color: '#fb7185',
      symbol: 'triangle-up',
      size: 12,
      rows: rows.filter(r => r.method.includes('Laplace')),
    },
  ];

  // All 11 active methods cleanly separated across [0.855, 0.975]
  const TEXT_POS_B = {
    CEP_C9_bc789e4: 'middle right',
    CEP_C6_dfece1f: 'middle right',
    CEP_C4_d92c2fa: 'top left',
    ConformalAutoETS: 'middle right',
    ConformalAutoForecast: 'middle right',
    ConformalAutoARIMA: 'bottom left',
    ConformalAutoTBATS: 'middle left',
    CSP_Ultra: 'top right',
    CSP_Plus: 'bottom right',
    ConformalAutoTheta: 'top left',
    CSP: 'bottom right',
    ConformalAutoMFLES: 'top left',
    'Laplace_0.17.0': 'bottom left',
  };

  const traces = groups.map(g => ({
    name: g.name,
    type: 'scatter',
    mode: 'markers+text',
    x: g.rows.map(r => r.cov95),
    y: g.rows.map(r => r.rel_crps),
    text: g.rows.map(r => r.method.replace('Conformal', '')),
    customdata: g.rows.map(r => [
      r.method,
      r.rel_crps.toFixed(4),
      r.crps_ci95 ? fmtCI(r.crps_ci95[0], r.crps_ci95[1]) : '—',
      r.rel_msis.toFixed(4),
      r.mcs_p.toFixed(4),
      r.cov95.toFixed(3),
      `${r.win_crps_pct.toFixed(1)}%`,
      r.med_wall_s.toFixed(3),
    ]),
    textposition: g.rows.map(r => TEXT_POS_B[r.method] || 'top right'),
    textfont: { family: 'Inter, sans-serif', size: 11.5, color: '#e2e8f0' },
    marker: {
      color: g.color,
      symbol: g.symbol,
      size: g.size,
      line: { color: '#070c18', width: 1.6 },
    },
    hovertemplate:
      '<b>%{customdata[0]}</b><br>' +
      'rel CRPS vs Laplace: <b>%{customdata[1]}</b><br>' +
      '95% Cluster CI: %{customdata[2]}<br>' +
      'rel MSIS: %{customdata[3]} · MCS p: %{customdata[4]}<br>' +
      'Empirical cov95: <b>%{customdata[5]}</b><br>' +
      'Window Win Rate: %{customdata[6]} · Wall: %{customdata[7]} s<extra></extra>',
  }));

  const annotations = [
    {
      xref: 'x', yref: 'paper', x: 0.952, xanchor: 'left', y: 0.97,
      text: 'Target 0.95',
      showarrow: false,
      font: { size: 11, color: '#34d399' },
    },
    {
      xref: 'x', yref: 'paper', x: 0.925, xanchor: 'center', y: 0.97,
      text: 'OPTIMAL BAND (0.90–0.96)',
      showarrow: false,
      font: { size: 10.5, color: '#6ee7b7' },
    },
  ];

  const layout = {
    paper_bgcolor: 'rgba(11, 18, 36, 0)',
    plot_bgcolor: 'rgba(7, 12, 24, 0.55)',
    font: { family: 'Inter, sans-serif', color: '#cbd5e1', size: 12 },
    margin: { l: 70, r: 28, t: 46, b: 58 },
    hovermode: 'closest',
    hoverlabel: {
      bgcolor: '#0b1224',
      bordercolor: '#2dd4bf',
      font: { family: 'JetBrains Mono, monospace', size: 12, color: '#f8fafc' },
    },
    legend: {
      orientation: 'h',
      yanchor: 'bottom',
      y: 1.02,
      xanchor: 'left',
      x: 0,
      bgcolor: 'rgba(0,0,0,0)',
      font: { size: 11.5, color: '#cbd5e1' },
    },
    xaxis: {
      range: [0.852, 0.975],
      title: { text: 'Empirical 95% Interval Coverage (Closer to 0.95 Target Is Better)', standoff: 10 },
      gridcolor: 'rgba(148, 163, 184, 0.11)',
      zeroline: false,
      tickformat: '.2f',
      tickfont: { family: 'JetBrains Mono, monospace', size: 11, color: '#94a3b8' },
    },
    yaxis: {
      range: [0.555, 1.045],
      title: { text: 'Relative CRPS vs Laplace 0.17.0 (Lower Is Better)', standoff: 10 },
      gridcolor: 'rgba(148, 163, 184, 0.12)',
      zeroline: false,
      tickformat: '.2f',
      tickfont: { family: 'JetBrains Mono, monospace', size: 11, color: '#94a3b8' },
    },
    shapes: [
      {
        type: 'rect', xref: 'x', yref: 'paper', x0: 0.90, x1: 0.96, y0: 0, y1: 1,
        fillcolor: 'rgba(16, 185, 129, 0.12)', line: { width: 0 },
      },
      {
        type: 'line', xref: 'x', yref: 'paper', x0: 0.95, x1: 0.95, y0: 0, y1: 1,
        line: { color: '#34d399', width: 1.8, dash: 'dash' },
      },
    ],
    annotations,
  };

  Plotly.newPlot(el, traces, layout, PLOTLY_CONFIG);

  document.querySelectorAll('[data-zoom-b]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-zoom-b]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const mode = btn.dataset.zoomB;
      if (mode === 'full') {
        Plotly.relayout(el, { 'xaxis.range': [0.852, 0.975], 'yaxis.range': [0.555, 1.045] });
      } else if (mode === 'band') {
        Plotly.relayout(el, { 'xaxis.range': [0.878, 0.945], 'yaxis.range': [0.565, 0.725] });
      }
    });
  });
}

async function init() {
  const resp = await fetch('data/ucfb_v1_data.json');
  DATA = await resp.json();

  document.querySelectorAll('[data-track]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-track]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.track = btn.dataset.track;
      state.sortKey = null;
      renderLeaderboard();
      if (typeof window.ucfbTrack === 'function') window.ucfbTrack('leaderboard_track', state.track);
    });
  });
  document.querySelectorAll('[data-split]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sp = btn.dataset.split;
      document.querySelectorAll('[data-split]').forEach(b => {
        b.classList.toggle('active', b.dataset.split === sp);
      });
      state.split = sp;
      renderLeaderboard();
      if (typeof window.ucfbTrack === 'function') window.ucfbTrack('leaderboard_split', sp);
    });
  });
  document.querySelectorAll('[data-family]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-family]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.family = btn.dataset.family;
      renderLeaderboard();
      if (typeof window.ucfbTrack === 'function') window.ucfbTrack('leaderboard_family', state.family);
    });
  });

  document.getElementById('copy-bib').addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('bibtex-block').textContent.trim());
    document.getElementById('copy-bib').textContent = 'Copied!';
    if (typeof window.ucfbTrack === 'function') window.ucfbTrack('bibtex_copy', 'ucfb_v1_2');
    setTimeout(() => { document.getElementById('copy-bib').textContent = 'Copy BibTeX'; }, 1600);
  });

  renderLeaderboard();
  renderPillars();
  renderParetoA();
  renderParetoB();
}

init();
