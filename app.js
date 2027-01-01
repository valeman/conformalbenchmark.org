let DATA = null;
let FM_DATA = null;
let CALIB_DATA = null;
let INT_DATA = null;
let AUTOML_DATA = null;
let PROPHET_DATA = null;
let TABULAR_DATA = null;
let FM_TABULAR_DATA = null;
let MM_DATA = null;
let state = {
  track: 'track_a',
  split: 'all',
  pillar: 'P1_Energy_Grid_Weather',
  family: 'all',
  fmView: 'raw_aci',
  fmOod: 'all',
  fmChartMetric: 'off95',
  tfmScope: 'all',
  tfmX: 'amce',
  tfmY: 'crps',
  tfmStress: 'stress_bimodal_r_dep_x',
  tfmSelected: null,
  mmView: 'gbdt_unseen',
  calibPil: 'p1',
  intSub: 'prob',
  intSbc: 'all',
  intFam: 'all',
  amDom: 'all',
  amFam: 'all',
  prDom: 'all',
  tbTask: 'all',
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

function getIntFamily(method) {
  if (method.startsWith('Conformal')) return { key: 'cf', label: 'CF', cls: 'fam-cf' };
  if (method.startsWith('Amazon_')) return { key: 'amzn', label: 'Amazon DRP', cls: 'fam-amzn' };
  if (method.startsWith('SF_')) return { key: 'sf', label: 'Nixtla SF', cls: 'fam-sf' };
  return { key: 'ref', label: 'Ref', cls: 'fam-cp' };
}

function fmtFva(pct) {
  if (pct === undefined || pct === null || Number.isNaN(pct)) return '—';
  const sign = pct >= 0 ? '+' : '';
  const cls = pct > 0.05 ? 'fva-pos' : (pct < -0.05 ? 'fva-neg' : 'muted');
  return `<span class="${cls}">${sign}${pct.toFixed(1)}%</span>`;
}

function renderIntermittentLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  if (!INT_DATA) {
    callout.innerHTML = 'Loading IntermittentBench v1.0 data…';
    return;
  }
  const spMap = { all: 'all', sealed_lockbox: 'lockbox', dev_confirm: 'dev' };
  const spKey = spMap[state.split] || 'all';
  const spObj = INT_DATA.splits[spKey] || INT_DATA.splits.all;
  const mf = INT_DATA.manifest;

  const thSort = (label, key) => {
    const active = state.sortKey === key;
    const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
    return `<th class="sortable ${active ? 'sort-active' : ''}" data-sort="${key}">${label}${arrow}</th>`;
  };

  if (state.intSbc !== 'all') {
    const qLabels = { I: 'Intermittent (ADI ≥ 1.32, CV² < 0.49)', L: 'Lumpy (ADI ≥ 1.32, CV² ≥ 0.49)', E: 'Erratic (ADI < 1.32, CV² ≥ 0.49)', S: 'Smooth Control (ADI < 1.32, CV² < 0.49)' };
    const qRows = (spObj.by_sbc[state.intSbc] || []).map((r, i) => ({ ...r, _origRank: i }));
    let rows = qRows.filter(r => state.intFam === 'all' || getIntFamily(r.method).key === state.intFam);
    const defKey = state.intSub === 'point' ? 'rel_mae' : 'rel_wql';
    const k = state.sortKey || defKey;
    const dir = state.sortKey ? (state.sortDir === 'asc' ? 1 : -1) : 1;
    rows.sort((a, b) => ((a[k] ?? 999) - (b[k] ?? 999)) * dir);
    callout.innerHTML = `<strong>IntermittentBench v1.0 · SBC Quadrant ${state.intSbc} — ${qLabels[state.intSbc]} · split = <code>${spKey}</code>:</strong> Dataset-equal geometric mean across all datasets containing ≥12 forecasts in Quadrant ${state.intSbc}, normalized to <code>Classical_Croston = 1.000</code>. <a href="paper/IntermittentBench_v1_Preprint.pdf?v=1.0" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">Read IntermittentBench v1.0 Paper (PDF) ↗</a>`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('Rel wQL', 'rel_wql')}
      <th>FVA (wQL)</th>
      ${thSort('Rel MAE', 'rel_mae')}
      ${thSort('CSL95', 'csl95')}
      ${thSort('Cov90', 'cov90')}
      ${thSort('Datasets', 'n_ds')}
    </tr>`;
    tbody.innerHTML = rows.map((r, idx) => {
      const fam = getIntFamily(r.method);
      const isCF = fam.key === 'cf';
      const barCol = isCF ? 'linear-gradient(90deg,#10b981,#38bdf8)' : (r.rel_wql >= 1.0 ? '#ef4444' : '#f59e0b');
      return `<tr class="${isCF ? 'row-mcs' : ''}">
        <td>${rankBadge(idx)}</td>
        <td><span class="method-cell"><strong>${r.method}</strong><span class="fam-tag ${fam.cls}">${fam.label}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${Number(r.rel_wql).toFixed(3)}</strong>${sparkBar(r.rel_wql, 1.25, barCol)}</div></td>
        <td class="mono">${fmtFva((1.0 - r.rel_wql) * 100)}</td>
        <td class="mono">${Number(r.rel_mae).toFixed(3)}</td>
        <td class="mono ${r.csl95 < 0.85 ? 'cov-bad' : 'cov-ok'}">${(r.csl95 * 100).toFixed(1)}%</td>
        <td class="mono ${r.cov90 < 0.72 ? 'cov-bad' : ''}">${(r.cov90 * 100).toFixed(1)}%</td>
        <td class="mono">${r.n_ds}</td>
      </tr>`;
    }).join('');
  } else if (state.intSub === 'point') {
    const base = [...spObj.leaderboard].sort((a, b) => a.rel_cum_rmsse - b.rel_cum_rmsse).map((r, i) => ({ ...r, _origRank: i }));
    let rows = base.filter(r => state.intFam === 'all' || getIntFamily(r.method).key === state.intFam);
    if (state.sortKey) {
      const k = state.sortKey;
      const dir = state.sortDir === 'asc' ? 1 : -1;
      rows.sort((a, b) => ((a[k] ?? 0) - (b[k] ?? 0)) * dir);
    }
    callout.innerHTML = `<strong>IntermittentBench v1.0 · Track 1 Point Forecasting (Croston-Scaled Cumulative RMSSE) · split = <code>${spKey}</code> (${mf.n_datasets} datasets · ${mf.n_domains} domains · ${mf.total_series.toLocaleString()} series · ${mf.total_leadtime_forecasts.toLocaleString()} lead-time forecasts/method):</strong> Normalized to 1972 <code>Classical_Croston = 1.000</code> (<code>FVA% = (1 − Rel) × 100</code>). <strong>Headline finding:</strong> All 3 Amazon <code>DeepRenewal</code> neural variants post negative FVA (<code>-1.1%</code> to <code>-2.7%</code> overall; <code>-3.4%</code> to <code>-7.1%</code> on Lockbox) vs. 1972 Croston, while <code>conformalforecasting</code> sweeps #1–#7 with 0 faults. <a href="paper/IntermittentBench_v1_Preprint.pdf?v=1.0" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">Read IntermittentBench v1.0 Paper (PDF) ↗</a>`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('CumRMSSE', 'rel_cum_rmsse')}
      ${thSort('FVA%', 'fva_cum_rmsse_pct')}
      ${thSort('IntOnly ≥20%', 'int_only_rel_cum_rmsse')}
      ${thSort('StepRMSSE', 'rel_rmsse')}
      ${thSort('Rel MAE', 'rel_mae_cum')}
      ${thSort('Rel MASE', 'rel_mase')}
      ${thSort('Rel SPEC', 'rel_spec')}
      ${thSort('MedBias', 'bias_rel_med')}
      ${thSort('Flt', 'faults')}
      ${thSort('ms', 'ms_med')}
    </tr>`;
    tbody.innerHTML = rows.map(r => {
      const fam = getIntFamily(r.method);
      const isCF = fam.key === 'cf';
      const barCol = isCF ? 'linear-gradient(90deg,#10b981,#38bdf8)' : (r.rel_cum_rmsse >= 1.0 ? '#ef4444' : '#818cf8');
      return `<tr class="${isCF ? 'row-mcs' : ''}">
        <td>${rankBadge(r._origRank)}</td>
        <td><span class="method-cell"><strong>${r.method}</strong><span class="fam-tag ${fam.cls}">${fam.label}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${r.rel_cum_rmsse.toFixed(3)}</strong>${sparkBar(r.rel_cum_rmsse, 1.35, barCol)}</div></td>
        <td class="mono">${fmtFva(r.fva_cum_rmsse_pct)}</td>
        <td class="mono">${r.int_only_rel_cum_rmsse.toFixed(3)}</td>
        <td class="mono">${r.rel_rmsse.toFixed(3)}</td>
        <td class="mono">${r.rel_mae_cum.toFixed(3)}</td>
        <td class="mono">${r.rel_mase.toFixed(3)}</td>
        <td class="mono">${r.rel_spec.toFixed(3)}</td>
        <td class="mono">${r.bias_rel_med >= 0 ? '+' : ''}${r.bias_rel_med.toFixed(3)}</td>
        <td class="mono ${r.faults > 0 ? 'cov-bad' : ''}">${r.faults}</td>
        <td class="mono">${Number(r.ms_med).toFixed(1)}</td>
      </tr>`;
    }).join('');
  } else {
    const base = [...spObj.leaderboard].sort((a, b) => a.rel_wql - b.rel_wql).map((r, i) => ({ ...r, _origRank: i }));
    let rows = base.filter(r => state.intFam === 'all' || getIntFamily(r.method).key === state.intFam);
    if (state.sortKey) {
      const k = state.sortKey;
      const dir = state.sortDir === 'asc' ? 1 : -1;
      rows.sort((a, b) => ((a[k] ?? 0) - (b[k] ?? 0)) * dir);
    }
    callout.innerHTML = `<strong>IntermittentBench v1.0 · Track 2 Probabilistic &amp; Multi-Lead-Time Inventory · split = <code>${spKey}</code> (${mf.n_datasets} datasets · ${mf.n_domains} domains · ${mf.total_series.toLocaleString()} series · ${mf.total_leadtime_forecasts.toLocaleString()} lead-time forecasts/method):</strong> Cumulative demand over 4 frequency-multiple lead times normalized to 1972 <code>Classical_Croston = 1.000</code>. All 8 <code>conformalforecasting</code> models sweep #1–#8 (<code>+21.6%</code> to <code>+28.6%</code> FVA, 0 faults) ahead of Amazon <code>DeepRenewal_Exact</code> (#9) and Nixtla <code>statsforecast</code> (#10–#12, 62–70% Cov90). <a href="paper/IntermittentBench_v1_Preprint.pdf?v=1.0" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">Read IntermittentBench v1.0 Paper (PDF) ↗</a>`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('Rel wQL', 'rel_wql')}
      ${thSort('FVA%', 'fva_wql_pct')}
      ${thSort('IntOnly ≥20%', 'int_only_rel_wql')}
      ${thSort('DomEq', 'dom_eq_rel_wql')}
      ${thSort('Rel q95', 'rel_q95')}
      ${thSort('CSL95', 'csl95')}
      ${thSort('Cov90', 'cov90')}
      ${thSort('Short95', 'short95_pct')}
      ${thSort('PIT', 'pit_edge')}
      ${thSort('Flt', 'faults')}
      ${thSort('ms', 'ms_med')}
    </tr>`;
    tbody.innerHTML = rows.map(r => {
      const fam = getIntFamily(r.method);
      const isCF = fam.key === 'cf';
      const barCol = isCF ? 'linear-gradient(90deg,#10b981,#2dd4bf)' : (r.rel_wql >= 1.0 ? '#ef4444' : '#f59e0b');
      return `<tr class="${isCF ? 'row-mcs' : ''}">
        <td>${rankBadge(r._origRank)}</td>
        <td><span class="method-cell"><strong>${r.method}</strong><span class="fam-tag ${fam.cls}">${fam.label}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${r.rel_wql.toFixed(3)}</strong>${sparkBar(r.rel_wql, 1.25, barCol)}</div></td>
        <td class="mono">${fmtFva(r.fva_wql_pct)}</td>
        <td class="mono">${r.int_only_rel_wql.toFixed(3)}</td>
        <td class="mono">${r.dom_eq_rel_wql.toFixed(3)}</td>
        <td class="mono">${r.rel_q95.toFixed(3)}</td>
        <td class="mono ${r.csl95 < 0.85 ? 'cov-bad' : 'cov-ok'}">${(r.csl95 * 100).toFixed(1)}%</td>
        <td class="mono ${r.cov90 < 0.72 ? 'cov-bad' : ''}">${(r.cov90 * 100).toFixed(1)}%</td>
        <td class="mono">${r.short95_pct.toFixed(2)}%</td>
        <td class="mono">${r.pit_edge.toFixed(3)}</td>
        <td class="mono ${r.faults > 0 ? 'cov-bad' : ''}">${r.faults}</td>
        <td class="mono">${Number(r.ms_med).toFixed(1)}</td>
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
        state.sortDir = (k.includes('fva') || k === 'csl95' || k === 'cov90' || k === 'n_ds') ? 'desc' : 'asc';
      }
      renderLeaderboard();
    });
  });
}

function getAutoMLFamily(method) {
  if (method.startsWith('ConformalAutoML')) {
    const label = method.includes('ultra') ? 'CF + FM + CQR' : (method.includes('fast') ? 'Pure NumPy' : 'Zero-PyTorch ML');
    return { key: 'cf', label, cls: 'fam-cf' };
  }
  if (method.startsWith('AG_')) {
    const label = method === 'AG_no_foundation' ? 'AG No-FM' : 'AutoGluon 1.6.4';
    return { key: 'ag', label, cls: 'fam-amzn' };
  }
  return { key: 'ref', label: 'Anchor', cls: 'fam-cp' };
}

function renderAutoMLLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  if (!AUTOML_DATA) {
    callout.innerHTML = 'Loading AutoMLBench v1.0 data…';
    return;
  }
  const spMap = { all: 'all', sealed_lockbox: 'lockbox', dev_confirm: 'dev' };
  const spKey = spMap[state.split] || 'all';
  const spObj = AUTOML_DATA.splits[spKey] || AUTOML_DATA.splits.all;
  const mf = AUTOML_DATA.manifest;

  const thSort = (label, key) => {
    const active = state.sortKey === key;
    const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
    return `<th class="sortable ${active ? 'sort-active' : ''}" data-sort="${key}">${label}${arrow}</th>`;
  };

  if (state.amDom !== 'all') {
    const domLabels = { energy: 'Energy & Utilities', traffic: 'Traffic & Mobility', retail: 'Retail & Grocery', supply_chain: 'Supply Chain & Spare Parts', environment: 'Weather & Environment', macro_health: 'Healthcare, Hospitality & Macro' };
    const base = (spObj.by_domain[state.amDom] || []).map((r, i) => ({ ...r, _origRank: i }));
    let rows = base.filter(r => state.amFam === 'all' || getAutoMLFamily(r.method).key === state.amFam);
    const k = state.sortKey || 'rel_wql';
    const dir = state.sortKey ? (state.sortDir === 'asc' ? 1 : -1) : 1;
    rows.sort((a, b) => ((a[k] ?? 999) - (b[k] ?? 999)) * dir);
    callout.innerHTML = `<strong>AutoMLBench v1.0 · Domain: ${domLabels[state.amDom] || state.amDom} · split = <code>${spKey}</code>:</strong> Geometric mean Rel WQL normalized to <code>SeasonalNaive = 1.000</code>. Zero quantile-crossing penalty inflation (crossings reported cleanly in <code>Xng</code>).`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('Rel WQL', 'rel_wql')}
      <th>Skill%</th>
      ${thSort('Cov90', 'cov90')}
      ${thSort('Xng', 'crossings')}
      ${thSort('Datasets', 'n_ds')}
    </tr>`;
    tbody.innerHTML = rows.map((r, idx) => {
      const fam = getAutoMLFamily(r.method);
      const isCF = fam.key === 'cf';
      const barCol = isCF ? 'linear-gradient(90deg,#10b981,#38bdf8)' : (r.rel_wql >= 1.0 ? '#ef4444' : '#f59e0b');
      return `<tr class="${isCF ? 'row-mcs' : ''}">
        <td>${rankBadge(idx)}</td>
        <td><span class="method-cell"><strong>${r.method}</strong><span class="fam-tag ${fam.cls}">${fam.label}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${Number(r.rel_wql).toFixed(3)}</strong>${sparkBar(r.rel_wql, 1.15, barCol)}</div></td>
        <td class="mono">${fmtFva(r.skill_pct)}</td>
        <td class="mono ${Math.abs(r.cov90 - 0.90) <= 0.025 ? 'cov-ok' : ''}">${(r.cov90 * 100).toFixed(1)}%</td>
        <td class="mono ${r.crossings > 0 ? 'cov-bad' : ''}">${r.crossings}</td>
        <td class="mono">${r.n_ds}</td>
      </tr>`;
    }).join('');
  } else {
    const base = [...spObj.leaderboard].sort((a, b) => a.rel_wql - b.rel_wql).map((r, i) => ({ ...r, _origRank: i }));
    let rows = base.filter(r => state.amFam === 'all' || getAutoMLFamily(r.method).key === state.amFam);
    if (state.sortKey) {
      const k = state.sortKey;
      const dir = state.sortDir === 'asc' ? 1 : -1;
      rows.sort((a, b) => ((a[k] ?? 0) - (b[k] ?? 0)) * dir);
    }
    callout.innerHTML = `<strong>AutoMLBench v1.0 · ConformalAutoML vs. Amazon AutoGluon-TimeSeries 1.6.4 · split = <code>${spKey}</code> (${spKey === 'all' ? mf.n_datasets : 12} datasets · ${mf.n_domains} domain pillars · ${mf.total_series.toLocaleString()} series · ${mf.total_forecast_points.toLocaleString()} forecast points):</strong> <strong><code>ConformalAutoML_ultra</code> ranks #1</strong> across All 24 datasets (<code>0.573</code> Rel WQL vs. <code>AG_high_quality 0.606</code>, <code>2.1×</code> faster, <code>0</code> crossings vs. <code>149</code>) and sweeps Sealed Lockbox (<code>0.558</code> vs. <code>0.622</code>, <code>Cov90 = 89.6%</code>). Without PyTorch/Foundation Models, <code>ConformalAutoML_high</code> (<code>0.695</code>, <code>Cov90 = 89.5%</code>) beats <code>AG_no_foundation</code> (<code>0.823</code>) by <code>-15.5%</code> WQL. <a href="paper/AutoMLBench_v1_Preprint.pdf?v=1.0" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">Read AutoMLBench v1.0 Paper (PDF) ↗</a>`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('Rel WQL', 'rel_wql')}
      ${thSort('Skill%', 'skill_wql_pct')}
      ${thSort('Rel WIS', 'rel_wis')}
      ${thSort('MASE', 'rel_mase')}
      ${thSort('RMSSE', 'rel_rmsse')}
      ${thSort('Cov90', 'cov90')}
      ${thSort('ECE90', 'ece90')}
      ${thSort('CSL95', 'csl95')}
      ${thSort('Flt', 'faults')}
      ${thSort('Xng', 'crossings')}
      ${thSort('Med (s)', 'med_sec')}
      ${thSort('Total (s)', 'total_sec')}
    </tr>`;
    tbody.innerHTML = rows.map(r => {
      const fam = getAutoMLFamily(r.method);
      const isCF = fam.key === 'cf';
      const barCol = isCF ? 'linear-gradient(90deg,#10b981,#38bdf8)' : (r.rel_wql >= 1.0 ? '#ef4444' : '#f59e0b');
      return `<tr class="${isCF ? 'row-mcs' : ''}">
        <td>${rankBadge(r._origRank)}</td>
        <td><span class="method-cell"><strong>${r.method}</strong><span class="fam-tag ${fam.cls}">${fam.label}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${r.rel_wql.toFixed(3)}</strong>${sparkBar(r.rel_wql, 1.10, barCol)}</div></td>
        <td class="mono">${fmtFva(r.skill_wql_pct)}</td>
        <td class="mono">${r.rel_wis.toFixed(3)}</td>
        <td class="mono">${r.rel_mase.toFixed(3)}</td>
        <td class="mono">${r.rel_rmsse.toFixed(3)}</td>
        <td class="mono ${r.ece90 <= 2.0 ? 'cov-ok' : ''}">${(r.cov90 * 100).toFixed(1)}%</td>
        <td class="mono ${r.ece90 <= 1.0 ? 'cov-ok' : (r.ece90 >= 3.0 ? 'cov-bad' : '')}">${r.ece90.toFixed(1)}%</td>
        <td class="mono">${(r.csl95 * 100).toFixed(1)}%</td>
        <td class="mono ${r.faults > 0 ? 'cov-bad' : ''}">${r.faults}</td>
        <td class="mono ${r.crossings > 0 ? 'cov-bad' : ''}">${r.crossings}</td>
        <td class="mono">${r.med_sec.toFixed(1)}</td>
        <td class="mono">${Math.round(r.total_sec)}</td>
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
        state.sortDir = (k === 'skill_wql_pct' || k === 'cov90' || k === 'csl95') ? 'desc' : 'asc';
      }
      renderAutoMLLeaderboard();
    });
  });
}

function getProphetFamily(method) {
  if (method.startsWith('ConformalProphet')) return { key: 'cf', label: 'ConformalProphet', cls: 'fam-cf' };
  if (method.startsWith('NeuralProphet')) return { key: 'np', label: 'PyTorch AR-Net', cls: 'fam-amzn' };
  if (method.startsWith('Facebook Prophet')) return { key: 'fb', label: 'Stan Prophet', cls: 'fam-sf' };
  return { key: 'ref', label: 'Baseline', cls: 'fam-cp' };
}

function renderProphetLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  if (!PROPHET_DATA) {
    callout.innerHTML = 'Loading ProphetBench v1.0 data…';
    return;
  }
  const thSort = (label, key) => {
    const active = state.sortKey === key;
    const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
    return `<th class="sortable ${active ? 'sort-active' : ''}" data-sort="${key}">${label}${arrow}</th>`;
  };

  if (state.prDom !== 'all') {
    const dm = PROPHET_DATA.domains[state.prDom];
    let rows = PROPHET_DATA.methods.map(m => ({
      method: m.method,
      ...m.domains[state.prDom],
      ms_median: m.ms_median,
    }));
    rows.sort((a, b) => a.crps - b.crps);
    rows = rows.map((r, i) => ({ ...r, _origRank: i }));
    if (state.sortKey) {
      const k = state.sortKey;
      const dir = state.sortDir === 'asc' ? 1 : -1;
      rows.sort((a, b) => ((a[k] ?? 0) - (b[k] ?? 0)) * dir);
    }
    callout.innerHTML = `<strong>ProphetBench v1.0 · Domain: ${dm.label} (freq = <code>${dm.freq}</code>, H = <code>${dm.horizon}</code>, N = <code>${dm.n}</code> series):</strong> <strong><code>ConformalProphet v0.2.0</code> sweeps 6 out of 6 domains</strong> on CRPS while restoring nominal 90% coverage. <a href="paper/ConformalProphet_v1_Preprint.pdf?v=1.0" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">Read ConformalProphet Paper (PDF) ↗</a>`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('Scaled CRPS', 'crps')}
      ${thSort('MASE', 'mase')}
      ${thSort('sMAPE%', 'smape')}
      ${thSort('Cov90', 'cov90')}
      ${thSort('Cov80', 'cov80')}
      ${thSort('Cov50', 'cov50')}
      ${thSort('W90', 'w90')}
    </tr>`;
    tbody.innerHTML = rows.map(r => {
      const fam = getProphetFamily(r.method);
      const isCF = fam.key === 'cf';
      const barCol = isCF ? 'linear-gradient(90deg,#10b981,#38bdf8)' : '#f59e0b';
      return `<tr class="${isCF ? 'row-mcs' : ''}">
        <td>${rankBadge(r._origRank)}</td>
        <td><span class="method-cell"><strong>${r.method}</strong><span class="fam-tag ${fam.cls}">${fam.label}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${r.crps.toFixed(4)}</strong>${sparkBar(r.crps, 1.15, barCol)}</div></td>
        <td class="mono">${r.mase.toFixed(4)}</td>
        <td class="mono">${r.smape.toFixed(2)}%</td>
        <td class="mono ${Math.abs(r.cov90 - 90) <= 3.0 ? 'cov-ok' : 'cov-bad'}">${r.cov90.toFixed(1)}%</td>
        <td class="mono">${r.cov80.toFixed(1)}%</td>
        <td class="mono">${r.cov50.toFixed(1)}%</td>
        <td class="mono">${r.w90.toFixed(3)}</td>
      </tr>`;
    }).join('');
  } else {
    let rows = PROPHET_DATA.methods.map((r, i) => ({ ...r, _origRank: i }));
    if (state.sortKey) {
      const k = state.sortKey;
      const dir = state.sortDir === 'asc' ? 1 : -1;
      rows.sort((a, b) => ((a[k] ?? 0) - (b[k] ?? 0)) * dir);
    }
    callout.innerHTML = `<strong>ProphetBench v1.0 · ConformalProphet v0.2.0 vs. Facebook Prophet 1.6 &amp; NeuralProphet 0.9 (${PROPHET_DATA.n_series} held-out real series · ${PROPHET_DATA.n_domains} domains · ${PROPHET_DATA.n_frequencies} frequencies):</strong> <strong><code>ConformalProphet (default)</code></strong> cuts CRPS by <code>-33.4%</code> vs. Prophet (<code>p = 1.97e-15</code>) and <code>-18.3%</code> vs. NeuralProphet (<code>p = 4.04e-12</code>), sweeps <strong>6/6 domains</strong>, restores <code>89.3%</code> 90% coverage (<code>11.2%</code> narrower than Prophet), and runs at <code>19.1 ms/series</code> (<strong>35× faster than Prophet · 1,174× faster than NeuralProphet</strong>) with NumPy as the sole hard dependency. <a href="paper/ConformalProphet_v1_Preprint.pdf?v=1.0" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">Read ConformalProphet Paper (PDF) ↗</a>`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('Scaled CRPS', 'crps')}
      ${thSort('vs Prophet', 'gain_vs_prophet_pct')}
      ${thSort('MASE', 'mase')}
      ${thSort('sMAPE%', 'smape')}
      ${thSort('Cov90', 'cov90')}
      ${thSort('Cov80', 'cov80')}
      ${thSort('CalErr', 'cal_err')}
      ${thSort('W90', 'w90')}
      ${thSort('Med (ms)', 'ms_median')}
      ${thSort('Speedup', 'speedup_vs_prophet')}
    </tr>`;
    tbody.innerHTML = rows.map(r => {
      const fam = getProphetFamily(r.method);
      const isCF = fam.key === 'cf';
      const barCol = isCF ? 'linear-gradient(90deg,#10b981,#38bdf8)' : (fam.key === 'np' ? '#ef4444' : '#f59e0b');
      return `<tr class="${isCF ? 'row-mcs' : ''}">
        <td>${rankBadge(r._origRank)}</td>
        <td><span class="method-cell"><strong>${r.method}</strong><span class="fam-tag ${fam.cls}">${fam.label}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${r.crps.toFixed(4)}</strong>${sparkBar(r.crps, 0.85, barCol)}</div></td>
        <td class="mono">${fmtFva(r.gain_vs_prophet_pct)}</td>
        <td class="mono">${r.mase.toFixed(4)}</td>
        <td class="mono">${r.smape.toFixed(2)}%</td>
        <td class="mono ${r.ece90 <= 2.0 ? 'cov-ok' : 'cov-bad'}">${r.cov90.toFixed(1)}%</td>
        <td class="mono">${r.cov80.toFixed(1)}%</td>
        <td class="mono ${r.cal_err <= 2.5 ? 'cov-ok' : 'cov-bad'}">${r.cal_err.toFixed(2)}%</td>
        <td class="mono">${r.w90.toFixed(3)}</td>
        <td class="mono"><strong>${r.ms_median >= 100 ? Math.round(r.ms_median).toLocaleString() : r.ms_median.toFixed(1)}</strong></td>
        <td class="mono">${r.speedup_vs_prophet >= 10 ? r.speedup_vs_prophet.toFixed(0) + '×' : r.speedup_vs_prophet.toFixed(1) + '×'}</td>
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
        state.sortDir = (k === 'gain_vs_prophet_pct' || k === 'speedup_vs_prophet' || k === 'cov90') ? 'desc' : 'asc';
      }
      renderProphetLeaderboard();
    });
  });
}

function renderTabularLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  if (!TABULAR_DATA) {
    callout.innerHTML = 'Loading TabularBench v1.0 data…';
    return;
  }
  const spMap = { all: 'all', sealed_lockbox: 'lockbox', dev_confirm: 'dev' };
  const spKey = spMap[state.split] || 'all';
  const spSum = TABULAR_DATA.splits[spKey] || TABULAR_DATA.splits.all;
  const hq = spSum.ag_high_quality;
  const md = spSum.ag_medium_quality;

  let rows = TABULAR_DATA.datasets.filter(d => (spKey === 'all' || d.split === spKey) && (state.tbTask === 'all' || d.task === state.tbTask));
  callout.innerHTML = `<strong>TabularBench v1.0 · ConformalTabular v0.2 vs. Official AutoGluon-Tabular 1.6.4 · split = <code>${spKey}</code> (${spSum.n} datasets · ${spSum.n_bin} binary, ${spSum.n_mul} multiclass, ${spSum.n_reg} regression):</strong> <strong>ConformalTabular wins <code>${hq.ll_wins}/${hq.ll_n}</code> classification LogLoss</strong> vs. <code>AG_high_quality</code> (<code>${hq.ll_mean_ctp.toFixed(4)}</code> vs. <code>${hq.ll_mean_ag.toFixed(4)}</code>, <code>p = ${hq.p_ll}</code>) and <code>${md.ll_wins}/${md.ll_n}</code> vs. <code>AG_medium_quality</code>, leads binary AUC (<code>${hq.auc_mean_ctp.toFixed(4)}</code> vs. <code>${hq.auc_mean_ag.toFixed(4)}</code>) &amp; Venn-Abers ECE (<code>${hq.ece_mean_ctp.toFixed(4)}</code> vs. <code>${hq.ece_mean_ag.toFixed(4)}</code>), runs <strong><code>${hq.speedup.toFixed(1)}×</code> faster</strong> (<code>${spSum.med_sec_ctp}s</code> vs. <code>${spSum.med_sec_ag_hq}s</code> median), and delivers native finite-sample 90% conformal coverage (<code>${spSum.cov90_reg_mean.toFixed(1)}%</code> CQR regression). <a href="paper/TabularBench_v1_Preprint.pdf?v=1.0" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">Read TabularBench v1.0 Paper (PDF) ↗</a>`;

  thead.innerHTML = `<tr>
    <th>#</th><th>Dataset</th><th>Task</th><th>Split</th>
    <th>CTP Primary</th><th>AG-HQ Primary</th>
    <th>CTP LogLoss</th><th>AG-HQ LogLoss</th>
    <th>CTP ECE</th><th>AG-HQ ECE</th>
    <th>CTP Cov90</th><th>CTP (s)</th><th>AG-HQ (s)</th>
  </tr>`;

  tbody.innerHTML = rows.map((r, idx) => {
    const isBin = r.task === 'binary';
    const isMul = r.task === 'multiclass';
    const cPrim = isBin ? r.ctp.auc.toFixed(4) : (isMul ? (r.ctp.acc * 100).toFixed(2) + '%' : (r.ctp.rmse > 1000 ? Math.round(r.ctp.rmse).toLocaleString() : r.ctp.rmse.toFixed(4)));
    const aPrim = isBin ? r.ag_high_quality.auc.toFixed(4) : (isMul ? (r.ag_high_quality.acc * 100).toFixed(2) + '%' : (r.ag_high_quality.rmse > 1000 ? Math.round(r.ag_high_quality.rmse).toLocaleString() : r.ag_high_quality.rmse.toFixed(4)));
    const primWin = isBin ? (r.ctp.auc >= r.ag_high_quality.auc) : (isMul ? (r.ctp.acc >= r.ag_high_quality.acc) : (r.ctp.rmse <= r.ag_high_quality.rmse));
    const llWin = (isBin || isMul) && r.ctp.logloss < r.ag_high_quality.logloss;
    const eceWin = isBin && r.ctp.ece < r.ag_high_quality.ece;
    const taskCls = isBin ? 'fam-cf' : (isMul ? 'fam-cep' : 'fam-cspv');
    return `<tr class="${llWin || primWin ? 'row-mcs' : ''}">
      <td>${rankBadge(idx)}</td>
      <td><strong>${r.dataset}</strong> <span class="muted small">(${r.n_train + r.n_test}×${r.n_features})</span></td>
      <td><span class="fam-tag ${taskCls}">${r.task}</span></td>
      <td class="mono">${r.split === 'lockbox' ? '<strong>LBX</strong>' : 'dev'}</td>
      <td class="mono ${primWin ? 'cov-ok' : ''}"><strong>${cPrim}</strong></td>
      <td class="mono">${aPrim}</td>
      <td class="mono ${llWin ? 'cov-ok' : ''}">${(isBin || isMul) ? '<strong>' + r.ctp.logloss.toFixed(4) + '</strong>' : '—'}</td>
      <td class="mono">${(isBin || isMul) ? r.ag_high_quality.logloss.toFixed(4) : '—'}</td>
      <td class="mono ${eceWin ? 'cov-ok' : ''}">${isBin ? r.ctp.ece.toFixed(4) : '—'}</td>
      <td class="mono">${isBin ? r.ag_high_quality.ece.toFixed(4) : '—'}</td>
      <td class="mono cov-ok"><strong>${r.ctp.cov90.toFixed(1)}%</strong></td>
      <td class="mono"><strong>${r.ctp.sec.toFixed(1)}</strong></td>
      <td class="mono">${r.ag_high_quality.sec.toFixed(1)}</td>
    </tr>`;
  }).join('');
}

function renderFMLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  if (!FM_DATA) {
    callout.innerHTML = 'Loading FM-ConformalBench v1.0 data…';
    return;
  }
  const spMap = { all: 'all', sealed_lockbox: 'sealed_lockbox', dev_confirm: 'dev' };
  const spKey = spMap[state.split] || 'all';
  const spObj = FM_DATA.splits[spKey] || FM_DATA.splits.all;
  const meta = FM_DATA.model_meta || {};
  const mcsMap = spObj.mcs_95_rel_wis || {};
  const fmOrder = ['timesfm_3_0', 'chronos_3_base', 't0_gamma', 'tirex_35m', 'chronos_2', 'ctsfm_large_v6_ood', 'ctsfm_base_v5_ood', 'ctsfm_base_v4_ood', 'ctsfm_base_v3_ood', 'chronos_bolt_base'];
  const ucfbLeaders = ['CEP_C14_73f372b', 'ConformalAutoForecast', 'CSP_Ultra', 'ConformalAutoARIMA', 'Laplace_skaters'];

  const wrapperTag = (w) => {
    if (w === 'Raw') return '<span class="fam-tag fam-lap">Raw Native</span>';
    if (w === 'ACI_CQR') return '<span class="fam-tag fam-cep">+ACI-CQR</span>';
    if (w === 'ScaledCQR') return '<span class="fam-tag fam-cf">+ScaledCQR</span>';
    if (w === 'UCFB v1') return '<span class="fam-tag fam-csp">UCFB v1 (No GPU)</span>';
    return `<span class="fam-tag fam-cp">+${w}</span>`;
  };

  const thSort = (label, key) => {
    const active = state.sortKey === key;
    const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
    return `<th class="sortable ${active ? 'sort-active' : ''}" data-sort="${key}">${label}${arrow}</th>`;
  };

  const rows = [];
  if ((state.fmOod === 'unified_1008' && FM_DATA.unified_1008) || (state.fmOod === 'postcutoff_672' && FM_DATA.postcutoff_672) || (state.fmOod === 'unified_743' && FM_DATA.unified_743) || (state.fmOod === 'postcutoff_407' && FM_DATA.postcutoff_407) || (state.fmOod === 'postcutoff_v2' && FM_DATA.postcutoff_v2)) {
    const isAll1008 = state.fmOod === 'unified_1008';
    const isPc672 = state.fmOod === 'postcutoff_672';
    const isAll743 = state.fmOod === 'unified_743';
    const isPc407 = state.fmOod === 'postcutoff_407';
    const packObj = isAll1008 ? FM_DATA.unified_1008 : (isPc672 ? FM_DATA.postcutoff_672 : (isAll743 ? FM_DATA.unified_743 : (isPc407 ? FM_DATA.postcutoff_407 : FM_DATA.postcutoff_v2)));
    const pcModels = packObj.models || {};
    const wList = state.fmView === 'raw_only' ? ['Raw'] : (state.fmView === 'aci_only' ? ['ACI_CQR'] : ['Raw', 'ScaledCQR', 'ACI_CQR']);
    const order8 = ['timesfm_3_0', 'chronos_3_base', 't0_gamma', 'tirex_35m', 'chronos_2', 'ctsfm_large_v10_ood', 'ctsfm_large_v9_ood', 'ctsfm_large_v8_ood', 'ctsfm_large_v7_ood', 'ctsfm_large_v6_ood', 'ctsfm_base_v5_ood', 'chronos_bolt_base'];
    for (const m of order8) {
      const mObj = pcModels[m];
      if (!mObj) continue;
      for (const w of wList) {
        const d = mObj.wrappers[w];
        if (!d) continue;
        rows.push({
          model: meta[m]?.label || m,
          org: meta[m]?.org || '',
          oodNote: m.startsWith('ctsfm_') ? '100% OOD' : '',
          wrapper: w,
          rel_wis: d.rel_wis_pil_gm,
          mase: mObj.mase_pil_gm,
          cov95: d.cov95,
          off95: d.pct_off5pp_95,
          cov80: d.cov80,
          off80: d.pct_off5pp_80,
          isConformal: w !== 'Raw',
          isUcfb: false,
        });
      }
    }
    if (packObj.conformal_baselines) {
      for (const [bname, b] of Object.entries(packObj.conformal_baselines)) {
        rows.push({
          model: bname,
          org: 'Training-Free',
          oodNote: 'Zero GPU',
          wrapper: 'UCFB v1',
          rel_wis: b.rel_wis_7pil_gm,
          mase: b.mase_7pil_gm,
          cov95: b.cov95,
          off95: b.pct_off5pp_95,
          cov80: null,
          off80: null,
          isConformal: true,
          isUcfb: true,
        });
      }
    }
    const k = state.sortKey || 'rel_wis';
    const dir = state.sortKey ? (state.sortDir === 'asc' ? 1 : -1) : 1;
    rows.sort((a, b) => ((a[k] ?? 999) - (b[k] ?? 999)) * dir);
    if (isAll1008) {
      callout.innerHTML = `<strong>FM-ConformalBench v1.3 · Full Unified Corpus (1,008 Unique Canonical Datasets · 7 Pillars · Strictly Causal Foundation Models · Uniform ConformalNaive Denominator):</strong> Combines all 336 UCFB v1 datasets + 672 strict post-cutoff datasets (zero BOOM duplication; zero cross-split overlap; strict 100× fault penalty; <code>Chronos-3-Base</code> verified <code>cross_learning=False</code> with <code>0.0</code> counterfactual delta across every pack). Training-free <code>CEP_C24</code> (0 faults, Zero GPU) ranks <strong>#1 overall across all 1,008 datasets at 0.5742 rel WIS (0.5648 MASE) and exact 95.0% cov95 (9.2% off &gt;5pp)</strong> — beating <code>CEP_C23_7P</code> (0.6031), Amazon <code>Chronos-3-Base +ScaledCQR</code> (0.6089, <strong>−5.70%</strong>; Raw 0.6255, 61.2% off), Google <code>TimesFM-3.0</code> (Raw 0.6125 / +ScaledCQR 0.6366, <strong>−9.80%</strong>), <code>t0-gamma 256M</code> (0.6198 / 0.6384), <code>TiRex-35M</code> (0.6388 / 0.6600), and <code>Chronos-2</code> (0.6911 / 0.7041), winning <strong>5/7 pillars</strong> vs <code>Chronos-3-Base</code> and <strong>7/7 pillars</strong> vs <code>TimesFM-3.0 +ScaledCQR</code>. Zero-leak OOD control <code>CTSFM-Large v10</code> (185M, 8,189-base blocked) improves over v9 on every split (<strong>0.7169</strong> Raw / <strong>0.7365</strong> +ScaledCQR, 0 faults) and outperforms Amazon <code>Chronos-Bolt</code> (0.7948 / 0.7924). Strictly causal <code>+ACI-CQR</code> slashes 95% miscalibration by <strong>71%–88%</strong> across every foundation model.`;
    } else if (isPc672) {
      callout.innerHTML = `<strong>FM-ConformalBench v1.3 · Strict Post-Cutoff Expansion (672 Brand-New Deduplicated Datasets · Zero Pretraining Contamination):</strong> Zero overlap with UCFB 336 (185 v2 + 222 v3 + 265 v4 delta; strict 100× fault penalty). Training-free <code>CEP_C24</code> (0 faults, Zero GPU) ranks <strong>#1 overall at 0.6180 rel WIS and 94.9% cov95 (8.0% off &gt;5pp)</strong> — beating <code>CEP_C23_7P</code> (0.6280, <strong>−1.59%</strong>), Amazon <code>Chronos-3-Base +ScaledCQR</code> (0.6416, <strong>−3.68%</strong>) and <code>Chronos-3-Base Raw</code> (0.6557, 61.9% off, <strong>−5.75%</strong>), <code>t0-gamma</code> (0.6549 Raw / 0.6813 +ScaledCQR), Google <code>TimesFM-3.0</code> (0.6554 Raw / 0.6887 +ScaledCQR, <strong>−10.27%</strong>), <code>TiRex-35M</code> (0.6703 / 0.6979), and <code>Chronos-2</code> (0.7276 / 0.7495). Zero-leak <code>CTSFM-Large v10</code> reaches <strong>0.7497</strong> Raw / <strong>0.7754</strong> +ScaledCQR (0 faults), outperforming <code>CTSFM-Large v9</code> (0.7523 Raw) and Amazon <code>Chronos-Bolt</code> (0.8297).`;
    } else if (isAll743) {
      callout.innerHTML = `<strong>FM-ConformalBench v1.2 · Full Unified Corpus (743 Unique Canonical Datasets · 7 Pillars · Strictly Causal Foundation Models · Uniform ConformalNaive Denominator):</strong> Combines all 336 UCFB v1 datasets + 407 fresh post-cutoff datasets (zero cross-split overlap; strict 100× fault penalty; <code>Chronos-3-Base</code> strictly <code>cross_learning=False</code>; <code>t0-gamma</code> 256M counterfactual delta = <code>0.0</code>). Training-free <code>CEP_C22_7P_28e6349</code> (0 faults, Zero GPU) ranks <strong>#1 overall in point accuracy across all 743 datasets (0.5083 MASE vs 0.5158 Amazon Chronos-3-Base, 0.5581 Google TimesFM-3.0, 0.5713 t0-gamma, 0.5962 TiRex-35M)</strong>, while <code>CEP_C23_7P_a08ed1c</code> achieves <strong>0.5788</strong> 7P rel WIS / <strong>0.5113</strong> MASE and <strong>95.1%</strong> cov95 (<strong>7.4%</strong> off &gt;5pp — beating <code>TimesFM-3.0 +CQR</code> 0.5803 and cutting miscalibration &gt;2.1× vs <code>Chronos-3-Base +ScaledCQR</code> at 0.5751 / 16.0%). Zero-leak OOD control <code>CTSFM-Large v8</code> reaches <strong>0.6836</strong> (+CQR) with 0 faults. Strictly causal <code>+ACI-CQR</code> slashes 95% miscalibration by <strong>70%–86%</strong> across every single foundation model.`;
    } else {
      callout.innerHTML = `<strong>FM-ConformalBench v1.2 · Fresh Post-Cutoff Expansion (407 Brand-New Deduplicated Datasets · Strictly Causal Foundation Models + Training-Free Baselines):</strong> Zero overlap with UCFB 336 (185 v2 + 222 v3 delta; strict 100× fault penalty). Training-free <code>CEP_C23_7P_a08ed1c</code> (0 faults, Zero GPU) sets a new <strong>#1 overall record</strong> at <strong>0.5947</strong> 7P rel WIS (0.5867 MASE) and exact nominal <strong>95.0%</strong> cov95 (<strong>7.9%</strong> off &gt;5pp), outperforming Amazon <code>Chronos-3-Base +ScaledCQR</code> (0.6072, 16.2% off, <strong>−2.06%</strong>), <code>Chronos-3-Base Raw</code> (0.6225, 63.9% off), <code>t0-gamma +ScaledCQR</code> (0.6362), Google <code>TimesFM-3.0 +ScaledCQR</code> (0.6433, <strong>−7.55%</strong>), and <code>TiRex-35M +ScaledCQR</code> (0.6638), winning <strong>5/7 pillars</strong> vs <code>Chronos-3-Base</code> and <strong>6/7 pillars</strong> vs <code>TimesFM-3.0</code>. Zero-leak <code>CTSFM-Large v8</code> (+CQR <strong>0.7206</strong>) closes within <strong>0.66%</strong> of Amazon <code>Chronos-2</code> (0.7159).`;
    }
    thead.innerHTML = `<tr>
      <th>#</th><th>Model</th><th>Wrapper</th>
      ${thSort('rel WIS (7P)', 'rel_wis')}
      ${thSort('MASE', 'mase')}
      ${thSort('Cov95', 'cov95')}
      ${thSort('Off >5pp (95%)', 'off95')}
      ${thSort('Cov80', 'cov80')}
      ${thSort('Off >5pp (80%)', 'off80')}
    </tr>`;
    tbody.innerHTML = rows.map((r, idx) => {
      const barCol = r.isUcfb ? 'linear-gradient(90deg,#06b6d4,#38bdf8)' : (r.isConformal ? 'linear-gradient(90deg,#10b981,#38bdf8)' : '#f87171');
      const off95Cls = r.off95 <= 10 ? 'cov-ok' : (r.off95 >= 20 ? 'cov-bad' : '');
      const off80Cls = r.off80 !== null ? (r.off80 <= 22 ? 'cov-ok' : (r.off80 >= 40 ? 'cov-bad' : '')) : '';
      return `<tr class="${r.wrapper === 'ACI_CQR' || r.isUcfb ? 'row-mcs' : ''}">
        <td>${rankBadge(idx)}</td>
        <td><span class="method-cell"><strong>${r.model}</strong><span class="fam-tag ${r.isUcfb ? 'fam-cep' : (r.oodNote ? 'fam-cspv' : 'fam-sf')}">${r.oodNote || r.org}</span></span></td>
        <td>${wrapperTag(r.wrapper)}</td>
        <td class="mono"><div class="score-cell"><strong>${r.rel_wis.toFixed(4)}</strong>${sparkBar(r.rel_wis, 0.95, barCol)}</div></td>
        <td class="mono">${r.mase.toFixed(4)}</td>
        <td class="mono ${Math.abs(r.cov95 - 0.95) <= 0.015 ? 'cov-ok' : (Math.abs(r.cov95 - 0.95) >= 0.03 ? 'cov-bad' : '')}">${(r.cov95 * 100).toFixed(1)}%</td>
        <td class="mono ${off95Cls}"><strong>${r.off95.toFixed(1)}%</strong></td>
        <td class="mono">${r.cov80 !== null ? (r.cov80 * 100).toFixed(1) + '%' : '—'}</td>
        <td class="mono ${off80Cls}">${r.off80 !== null ? '<strong>' + r.off80.toFixed(1) + '%</strong>' : '—'}</td>
      </tr>`;
    }).join('');
  } else if (state.fmOod !== 'all') {
    const oodKey = state.fmOod;
    const oodTitle = oodKey === 'strict_unseen_ood' ? 'Strictly Unseen OOD (P6 BOOM + P7 Finance)' : 'Public Archive (P1–P5)';
    const wList = state.fmView === 'raw_only' ? ['Raw'] : (state.fmView === 'aci_only' ? ['ACI_CQR'] : ['Raw', 'ScaledCQR', 'ACI_CQR']);
    let nOod = 0;
    for (const m of fmOrder) {
      const mObj = spObj.fm_models[m];
      if (!mObj || !mObj.by_ood || !mObj.by_ood[oodKey]) continue;
      for (const w of wList) {
        const d = mObj.by_ood[oodKey][w];
        if (!d) continue;
        nOod = d.n;
        rows.push({
          model: meta[m]?.label || m,
          org: meta[m]?.org || '',
          oodNote: m.startsWith('ctsfm_') ? '100% OOD' : '',
          wrapper: w,
          rel_wis: d.rel_wis_gm,
          mase: d.mase_gm,
          cov95: d.cov95,
          off95: d.pct_off5pp_95,
          cov80: d.cov80,
          off80: d.pct_off5pp_80,
          isConformal: w !== 'Raw',
        });
      }
    }
    const k = state.sortKey || 'rel_wis';
    const dir = state.sortKey ? (state.sortDir === 'asc' ? 1 : -1) : 1;
    rows.sort((a, b) => ((a[k] ?? 999) - (b[k] ?? 999)) * dir);
    callout.innerHTML = `<strong>FM-ConformalBench v1.0 · ${oodTitle} · split = <code>${spKey}</code> (${nOod} datasets):</strong> Tests Hypothesis H6 (seen public archives vs. strictly unseen OOD). Raw decile-only FMs suffer a <strong>+11.7 to +13.3 pp surge</strong> in 95% miscalibration on strict OOD, while strictly causal <code>+ACI-CQR</code> collapses OOD miscalibration to <strong>2.0%–6.8%</strong> (−84% to −95%). <a href="paper/FM_ConformalBench_v1_Preprint.pdf?v=1.0" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">Read FM-ConformalBench v1.0 Paper (PDF) ↗</a>`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Foundation Model</th><th>Wrapper</th>
      ${thSort('rel WIS (GM)', 'rel_wis')}
      ${thSort('MASE', 'mase')}
      ${thSort('Cov95', 'cov95')}
      ${thSort('Off >5pp (95%)', 'off95')}
      ${thSort('Cov80', 'cov80')}
      ${thSort('Off >5pp (80%)', 'off80')}
    </tr>`;
    tbody.innerHTML = rows.map((r, idx) => {
      const barCol = r.isConformal ? 'linear-gradient(90deg,#10b981,#38bdf8)' : '#f87171';
      const off95Cls = r.off95 <= 10 ? 'cov-ok' : (r.off95 >= 20 ? 'cov-bad' : '');
      const off80Cls = r.off80 <= 18 ? 'cov-ok' : (r.off80 >= 40 ? 'cov-bad' : '');
      return `<tr class="${r.wrapper === 'ACI_CQR' ? 'row-mcs' : ''}">
        <td>${rankBadge(idx)}</td>
        <td><span class="method-cell"><strong>${r.model}</strong><span class="fam-tag ${r.oodNote ? 'fam-cspv' : 'fam-sf'}">${r.oodNote || r.org}</span></span></td>
        <td>${wrapperTag(r.wrapper)}</td>
        <td class="mono"><div class="score-cell"><strong>${r.rel_wis.toFixed(4)}</strong>${sparkBar(r.rel_wis, 0.95, barCol)}</div></td>
        <td class="mono">${r.mase.toFixed(4)}</td>
        <td class="mono ${Math.abs(r.cov95 - 0.95) <= 0.015 ? 'cov-ok' : (Math.abs(r.cov95 - 0.95) >= 0.03 ? 'cov-bad' : '')}">${(r.cov95 * 100).toFixed(1)}%</td>
        <td class="mono ${off95Cls}"><strong>${r.off95.toFixed(1)}%</strong></td>
        <td class="mono">${(r.cov80 * 100).toFixed(1)}%</td>
        <td class="mono ${off80Cls}"><strong>${r.off80.toFixed(1)}%</strong></td>
      </tr>`;
    }).join('');
  } else {
    const wList = state.fmView === 'all_wrappers'
      ? ['Raw', 'SplitCP', 'CQR', 'ScaledCQR', 'NexCQR', 'ACI_CQR']
      : (state.fmView === 'raw_only' ? ['Raw'] : (state.fmView === 'aci_only' ? ['ACI_CQR'] : ['Raw', 'ScaledCQR', 'ACI_CQR']));

    for (const m of fmOrder) {
      const mObj = spObj.fm_models[m];
      if (!mObj) continue;
      for (const w of wList) {
        const d = mObj.wrappers[w];
        if (!d) continue;
        const mcsKey = `${m}__${w}`;
        rows.push({
          model: meta[m]?.label || m,
          org: meta[m]?.org || '',
          oodNote: m.startsWith('ctsfm_') ? '100% OOD' : '',
          wrapper: w,
          rel_wis_7p: d.rel_wis_7p,
          ci95: d.rel_wis_ci95,
          mase_7p: d.mase_7p,
          cov95: d.cov95,
          off95: d.pct_off5pp_95,
          off80: d.pct_off5pp_80,
          shift95: d.shift_cov95,
          mcs_p: mcsMap[mcsKey] !== undefined ? mcsMap[mcsKey] : null,
          isUcfb: false,
        });
      }
    }
    for (const b of ucfbLeaders) {
      const d = spObj.ucfb_baselines?.[b];
      if (!d) continue;
      rows.push({
        model: b,
        org: 'Training-Free',
        oodNote: 'Zero GPU',
        wrapper: 'UCFB v1',
        rel_wis_7p: d.rel_wis_7p,
        ci95: null,
        mase_7p: d.mase_7p,
        cov95: d.cov95,
        off95: d.pct_off5pp_95,
        off80: null,
        shift95: null,
        mcs_p: mcsMap[b] !== undefined ? mcsMap[b] : null,
        isUcfb: true,
      });
    }
    const baseSorted = [...rows].sort((a, b) => a.rel_wis_7p - b.rel_wis_7p).map((r, i) => ({ ...r, _origRank: i }));
    const k = state.sortKey;
    if (k) {
      const dir = state.sortDir === 'asc' ? 1 : -1;
      baseSorted.sort((a, b) => ((a[k] ?? 999) - (b[k] ?? 999)) * dir);
    }

    callout.innerHTML = `<strong>FM-ConformalBench v1.2 · Does Conformal Prediction Make Foundation Models Better? · split = <code>${spKey}</code> (${spObj.n_units} UCFB datasets, 7 equal-weight pillars, exact 11-alpha WIS vs <code>SplitConformal</code>):</strong> Strictly causal <code>+ACI-CQR</code> slashes per-dataset 95% miscalibration by <strong>69%–88%</strong> across all 8 frontier TSFMs (including Google <code>TimesFM-3.0</code>, Amazon <code>Chronos-3-Base</code>, The Forecasting Company <code>t0-gamma 256M</code>, NX-AI <code>TiRex-35M</code>, and zero-leak <code>CTSFM-Large v6 / Base v5</code>), while training-free <code>CEP_C14_73f372b</code> leads overall MASE (<strong>0.3863</strong>) and hits <strong>0.5834</strong> rel WIS inside the same 95% MCS. Use <strong>Full Corpus (743 DS)</strong> or <strong>Fresh Post-Cutoff (407 DS)</strong> above to inspect the full 743-dataset expansion. <em>Causality note:</em> <code>Chronos-3-Base</code> is run strictly with <code>cross_learning=False</code>; <code>t0-gamma</code> verified <code>0.0</code> counterfactual delta. <a href="paper/FM_ConformalBench_v1_Preprint.pdf?v=1.3" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">Read FM-ConformalBench Paper (PDF) ↗</a>`;

    thead.innerHTML = `<tr>
      <th>#</th><th>Model</th><th>Wrapper</th>
      ${thSort('rel WIS (7P)', 'rel_wis_7p')}
      <th>95% Boot CI</th>
      ${thSort('MASE', 'mase_7p')}
      ${thSort('Cov95', 'cov95')}
      ${thSort('Off >5pp (95%)', 'off95')}
      ${thSort('Off >5pp (80%)', 'off80')}
      ${thSort('Shift Cov95', 'shift95')}
      ${thSort('95% MCS', 'mcs_p')}
    </tr>`;
    tbody.innerHTML = baseSorted.map(r => {
      const inMcs = r.mcs_p !== null && r.mcs_p >= 0.05;
      const barCol = r.isUcfb ? 'linear-gradient(90deg,#06b6d4,#38bdf8)' : (r.wrapper === 'Raw' ? '#f87171' : 'linear-gradient(90deg,#10b981,#38bdf8)');
      const off95Cls = r.off95 <= 10 ? 'cov-ok' : (r.off95 >= 20 ? 'cov-bad' : '');
      const off80Cls = r.off80 !== null ? (r.off80 <= 18 ? 'cov-ok' : (r.off80 >= 40 ? 'cov-bad' : '')) : '';
      const covCls = Math.abs(r.cov95 - 0.95) <= 0.015 ? 'cov-ok' : (Math.abs(r.cov95 - 0.95) >= 0.03 ? 'cov-bad' : '');
      return `<tr class="${inMcs ? 'row-mcs' : ''}">
        <td>${rankBadge(r._origRank)}</td>
        <td><span class="method-cell"><strong>${r.model}</strong><span class="fam-tag ${r.isUcfb ? 'fam-cep' : (r.oodNote ? 'fam-cspv' : 'fam-sf')}">${r.oodNote || r.org}</span></span></td>
        <td>${wrapperTag(r.wrapper)}</td>
        <td class="mono"><div class="score-cell"><strong>${r.rel_wis_7p.toFixed(4)}</strong>${sparkBar(r.rel_wis_7p, 0.98, barCol)}</div></td>
        <td class="mono muted">${r.ci95 ? fmtCI(r.ci95[0], r.ci95[1]) : '—'}</td>
        <td class="mono">${r.mase_7p.toFixed(4)}</td>
        <td class="mono ${covCls}">${(r.cov95 * 100).toFixed(1)}%</td>
        <td class="mono ${off95Cls}"><strong>${r.off95.toFixed(1)}%</strong></td>
        <td class="mono ${off80Cls}">${r.off80 !== null ? '<strong>' + r.off80.toFixed(1) + '%</strong>' : '—'}</td>
        <td class="mono">${r.shift95 !== null ? (r.shift95 * 100).toFixed(1) + '%' : '—'}</td>
        <td>${r.mcs_p !== null ? mcsBadge(r.mcs_p, r.mcs_p >= 0.999) : '<span class="muted small">—</span>'}</td>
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
        state.sortDir = (k === 'mcs_p' || k === 'shift95' || k === 'cov95') ? 'desc' : 'asc';
      }
      renderLeaderboard();
    });
  });
}

function renderCalibBenchLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  if (!CALIB_DATA) {
    callout.innerHTML = 'Loading Unified CalibBench v1.0 data…';
    return;
  }
  const p = CALIB_DATA.pillars;
  if (state.calibPil === 'p1') {
    const p1 = p.pillar1_tabular_classification;
    callout.innerHTML = `<strong>${p1.title}</strong> (<a href="${p1.source_url}" target="_blank" rel="noopener" style="color:#38bdf8;font-weight:600;text-decoration:underline">${p1.source} ↗</a>): ${p1.protocol}. <strong>Key finding:</strong> ${p1.headline} <em>Note:</em> ${p1.model_caveat}`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Post-Hoc Calibrator</th><th>Family</th>
      <th>Δ Log-Loss</th><th>LL Win %</th>
      <th>Δ Brier</th><th>Brier Win %</th>
      <th>AUC Impact</th><th class="wrap-note">Key Takeaway</th>
    </tr>`;
    tbody.innerHTML = p1.calibrators.map((c, idx) => {
      const isConf = c.family === 'Conformal';
      const llStr = c.delta_logloss_pct !== null ? `<span class="cov-ok"><strong>${c.delta_logloss_pct.toFixed(2)}%</strong></span>` : '<span class="cov-bad">Degrades</span>';
      const wlStr = c.win_logloss_pct !== null ? `${c.win_logloss_pct.toFixed(1)}%` : '—';
      const brStr = c.delta_brier_pct !== null ? `<span class="cov-ok"><strong>${c.delta_brier_pct.toFixed(2)}%</strong></span>` : '<span class="muted">See paper</span>';
      const wbStr = c.win_brier_pct !== null ? `${c.win_brier_pct.toFixed(1)}%` : '—';
      return `<tr class="${isConf ? 'row-mcs' : ''}">
        <td>${rankBadge(idx)}</td>
        <td><strong>${c.method}</strong></td>
        <td><span class="fam-tag ${isConf ? 'fam-cep' : (c.family === 'Parametric' ? 'fam-cf' : 'fam-cp')}">${c.family}</span></td>
        <td class="mono">${llStr}</td>
        <td class="mono">${wlStr}</td>
        <td class="mono">${brStr}</td>
        <td class="mono">${wbStr}</td>
        <td class="mono muted wrap-auc">${c.auc_note}</td>
        <td class="wrap-note">${c.notes}</td>
      </tr>`;
    }).join('');
  } else if (state.calibPil === 'p2') {
    const p2 = p.pillar2_tabular_regression;
    callout.innerHTML = `<strong>${p2.pillar} (${p2.n_datasets} Unique Real-World Datasets, 5-Fold CV):</strong> ${p2.protocol}. <strong>Headline finding:</strong> Raw Quantile GBDT fails 95% and 80% calibration on <strong>72.7%</strong> of datasets (88.3% / 70.8% coverage). Distribution-free <code>CQR</code> and <code>Scaled CQR</code> drive miscalibration to <strong>0.0%</strong> at both 95% and 80% while simultaneously cutting 95% Interval Score by <strong>−4.93%</strong> (<strong>11/11 dataset wins</strong>, Wilcoxon p = 9.77e-4).`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th><th>Cov95</th><th>Off &gt;5pp (95%)</th>
      <th>Cov90</th><th>Cov80</th><th>Off &gt;5pp (80%)</th>
      <th>rel IS95 vs Raw</th><th>Δ IS95 %</th><th>Wins vs Raw</th><th>Wilcoxon p</th>
    </tr>`;
    const order = ['CQR', 'ScaledCQR', 'Raw_QGBDT', 'SplitCP'];
    tbody.innerHTML = order.map((m, idx) => {
      const v = p2.summary[m];
      const isBest = m === 'CQR' || m === 'ScaledCQR';
      const off95Cls = v.pct_off5pp_95 === 0 ? 'cov-ok' : 'cov-bad';
      const off80Cls = v.pct_off5pp_80 === 0 ? 'cov-ok' : (v.pct_off5pp_80 > 20 ? 'cov-bad' : '');
      return `<tr class="${isBest ? 'row-mcs' : ''}">
        <td>${rankBadge(idx)}</td>
        <td><span class="method-cell"><strong>${m}</strong><span class="fam-tag ${isBest ? 'fam-cep' : (m === 'Raw_QGBDT' ? 'fam-lap' : 'fam-cf')}">${m === 'Raw_QGBDT' ? 'Uncalibrated' : 'Conformal'}</span></span></td>
        <td class="mono ${Math.abs(v.cov95 - 0.95) <= 0.01 ? 'cov-ok' : 'cov-bad'}">${(v.cov95 * 100).toFixed(1)}%</td>
        <td class="mono ${off95Cls}"><strong>${v.pct_off5pp_95.toFixed(1)}%</strong></td>
        <td class="mono">${(v.cov90 * 100).toFixed(1)}%</td>
        <td class="mono">${(v.cov80 * 100).toFixed(1)}%</td>
        <td class="mono ${off80Cls}"><strong>${v.pct_off5pp_80.toFixed(1)}%</strong></td>
        <td class="mono"><strong>${v.rel_is95_vs_raw.toFixed(4)}</strong></td>
        <td class="mono ${v.delta_is95_pct < 0 ? 'cov-ok' : (v.delta_is95_pct > 0 ? 'cov-bad' : '')}">${v.delta_is95_pct >= 0 ? '+' : ''}${v.delta_is95_pct.toFixed(2)}%</td>
        <td class="mono">${m === 'Raw_QGBDT' ? '—' : `${v.wins_vs_raw_is95}/${v.n_datasets}`}</td>
        <td class="mono">${m === 'Raw_QGBDT' ? '—' : v.wilcoxon_p_vs_raw_is95.toExponential(2)}</td>
      </tr>`;
    }).join('');
  } else if (state.calibPil === 'p2_ds') {
    const p2 = p.pillar2_tabular_regression;
    callout.innerHTML = `<strong>Pillar 2 · Per-Dataset Breakdown (${p2.n_datasets} Unique Real-World Regression Datasets, 5-Fold CV):</strong> Every single dataset (11/11) shows strict 95% Interval Score improvement AND exact ~95% coverage restoration under <code>CQR</code>.`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Dataset</th><th>Domain</th><th>Shape</th>
      <th>Raw Cov95</th><th>CQR Cov95</th><th>ScaledCQR Cov95</th>
      <th>Raw IS95</th><th>CQR IS95</th><th>ScaledCQR IS95</th>
    </tr>`;
    tbody.innerHTML = p2.datasets.map((ds, idx) => {
      const r = ds.metrics.Raw_QGBDT['95'];
      const c = ds.metrics.CQR['95'];
      const s = ds.metrics.ScaledCQR['95'];
      return `<tr class="row-mcs">
        <td>${rankBadge(idx)}</td>
        <td><strong>${ds.dataset}</strong></td>
        <td><span class="fam-tag fam-sf">${ds.domain}</span></td>
        <td class="mono muted">${ds.n_rows.toLocaleString()}×${ds.n_features}</td>
        <td class="mono ${Math.abs(r.cov - 0.95) > 0.05 ? 'cov-bad' : ''}">${(r.cov * 100).toFixed(1)}%</td>
        <td class="mono cov-ok"><strong>${(c.cov * 100).toFixed(1)}%</strong></td>
        <td class="mono cov-ok"><strong>${(s.cov * 100).toFixed(1)}%</strong></td>
        <td class="mono">${r.is_norm.toFixed(3)}</td>
        <td class="mono cov-ok"><strong>${c.is_norm.toFixed(3)}</strong></td>
        <td class="mono cov-ok">${s.is_norm.toFixed(3)}</td>
      </tr>`;
    }).join('');
  } else {
    const p3 = p.pillar3_tsfm_summary;
    const srcMap = p3.all_1008 || p3.all_743 || p3.postcutoff_v2;
    const is1008 = Boolean(p3.all_1008);
    const is743 = Boolean(p3.all_743);
    callout.innerHTML = `<strong>${p3.title}:</strong> ${p3.headline} Switch to the <strong>TS Foundation Models + CP · 1,008 DS</strong> tab for full 1,008-dataset, 672 post-cutoff, 743 v1.2, and 336 UCFB wrapper filters plus interactive Plotly diagnostics.`;
    thead.innerHTML = `<tr>
      <th>#</th><th>TSFM Architecture</th><th>${is1008 ? 'Raw rel WIS (1,008 DS)' : (is743 ? 'Raw rel WIS (743 DS)' : 'Raw rel WIS (185 PC2)')}</th><th>MASE</th>
      <th>Raw Off &gt;5pp (95%)</th><th>+ScaledCQR Off95</th><th>+ACI-CQR Off95</th>
      <th>Raw Off &gt;5pp (80%)</th><th>+ACI-CQR Off80</th>
    </tr>`;
    const names = {
      timesfm_3_0: 'TimesFM-3.0 (Google, 200M)',
      chronos_3_base: 'Chronos-3-Base (Causal, 1 flt)',
      t0_gamma: 't0-gamma (Forecasting Co., 256M)',
      tirex_35m: 'TiRex-35M (NX-AI)',
      chronos_2: 'Chronos-2 (Amazon, 120M)',
      ctsfm_large_v10_ood: 'CTSFM-Large v10 (185M, 100% OOD)',
      ctsfm_large_v9_ood: 'CTSFM-Large v9 (185M, 100% OOD)',
      ctsfm_large_v8_ood: 'CTSFM-Large v8 (185M, 100% OOD)',
      ctsfm_large_v7_ood: 'CTSFM-Large v7 (185M, 100% OOD)',
      ctsfm_large_v6_ood: 'CTSFM-Large v6 (185M, 100% OOD)',
      ctsfm_base_v5_ood: 'CTSFM-Base v5 (83M, 100% OOD)',
      ctsfm_base_v4_ood: 'CTSFM-Base v4 (42M, 100% OOD)',
      chronos_bolt_base: 'Chronos-Bolt-Base (205M)',
    };
    tbody.innerHTML = Object.entries(srcMap).map(([m, obj], idx) => {
      const r = obj.wrappers.Raw, sc = obj.wrappers.ScaledCQR, ac = obj.wrappers.ACI_CQR;
      return `<tr class="${idx < 3 ? 'row-mcs' : ''}">
        <td>${rankBadge(idx)}</td>
        <td><strong>${names[m] || m}</strong></td>
        <td class="mono"><strong>${r.rel_wis_pil_gm.toFixed(4)}</strong></td>
        <td class="mono">${obj.mase_pil_gm.toFixed(4)}</td>
        <td class="mono cov-bad">${r.pct_off5pp_95.toFixed(1)}%</td>
        <td class="mono">${sc.pct_off5pp_95.toFixed(1)}%</td>
        <td class="mono cov-ok"><strong>${ac.pct_off5pp_95.toFixed(1)}%</strong></td>
        <td class="mono cov-bad">${r.pct_off5pp_80.toFixed(1)}%</td>
        <td class="mono cov-ok"><strong>${ac.pct_off5pp_80.toFixed(1)}%</strong></td>
      </tr>`;
    }).join('');
  }
}

function renderLeaderboard() {
  const fmBar = document.getElementById('fm-toolbar');
  const tfmBar = document.getElementById('tfm-toolbar');
  const mmBar = document.getElementById('mm-toolbar');
  const calibBar = document.getElementById('calib-toolbar');
  const intBar = document.getElementById('intermittent-toolbar');
  const amBar = document.getElementById('automl-toolbar');
  const prBar = document.getElementById('prophet-toolbar');
  const tbBar = document.getElementById('tabular-toolbar');
  const stdBar = document.getElementById('std-filter-toolbar');
  const isFm = state.track === 'track_f';
  const isTfm = state.track === 'track_tfm';
  const isMm = state.track === 'track_mm';
  const isCal = state.track === 'track_c';
  const isInt = state.track === 'track_i';
  const isAm = state.track === 'track_m';
  const isPr = state.track === 'track_p';
  const isTb = state.track === 'track_t';
  if (fmBar) fmBar.style.display = isFm ? 'flex' : 'none';
  if (tfmBar) tfmBar.style.display = isTfm ? 'flex' : 'none';
  if (mmBar) mmBar.style.display = isMm ? 'flex' : 'none';
  if (calibBar) calibBar.style.display = isCal ? 'flex' : 'none';
  if (intBar) intBar.style.display = isInt ? 'flex' : 'none';
  if (amBar) amBar.style.display = isAm ? 'flex' : 'none';
  if (prBar) prBar.style.display = isPr ? 'flex' : 'none';
  if (tbBar) tbBar.style.display = isTb ? 'flex' : 'none';
  if (stdBar) stdBar.style.display = (!isFm && !isTfm && !isMm && !isCal && !isInt && !isAm && !isPr && !isTb) ? 'flex' : 'none';
  if (isFm) {
    renderFMLeaderboard();
    return;
  }
  if (isTfm) {
    renderFMTabularLeaderboard();
    return;
  }
  if (isMm) {
    renderMultimodalLeaderboard();
    return;
  }
  if (isCal) {
    renderCalibBenchLeaderboard();
    return;
  }
  if (isInt) {
    renderIntermittentLeaderboard();
    return;
  }
  if (isAm) {
    renderAutoMLLeaderboard();
    return;
  }
  if (isPr) {
    renderProphetLeaderboard();
    return;
  }
  if (isTb) {
    renderTabularLeaderboard();
    return;
  }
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
    callout.innerHTML = `<strong>Track B (H &gt; 1 Multi-Step Matched Windows) · split = <code>${state.split}</code> (${splitObj.n_ds} datasets, ${splitObj.n_win} windows vs <code>Laplace 0.17.0</code>):</strong> Evaluates current shipped <code>CSP v1.1.0</code> direct <code>h</code>-step pools, <code>ConformalAuto*</code>, and the <code>CEP-C14</code> research champion (0 faults across all 11 active methods).`;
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
  toImageButtonOptions: { format: 'png', width: 1360, height: 720, scale: 2, filename: 'ucfb_v1_3_pareto' },
};

function renderParetoA() {
  const el = document.getElementById('pareto-a');
  if (!el || !DATA || !window.Plotly) return;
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
    'CEP_C14_73f372b', 'ConformalAutoForecast', 'ConformalAutoETS',
    'CSP_Ultra', 'CSP_Plus', 'CSP', 'BCACI_clip', 'Laplace_skaters', 'SplitConformal',
  ]);
  const TEXT_POS_A = {
    CEP_C14_73f372b: 'top left',
    CEP_C9_bc789e4: 'top left',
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

  const isMobA = (el.clientWidth || window.innerWidth) < 560;
  const MOB_LABELS_A = new Set(['CEP_C14_73f372b', 'ConformalAutoForecast', 'SplitCP']);
  groups.forEach(g => {
    traces.push({
      name: g.name,
      type: 'scatter',
      mode: 'markers+text',
      x: g.rows.map(r => Math.max(r.med_wall_s, 0.05)),
      y: g.rows.map(r => r.rel_wis_7p),
      text: g.rows.map(r => {
        const keep = isMobA ? MOB_LABELS_A.has(r.method) : FULL_LABELS_A.has(r.method);
        return keep ? r.method.replace('Conformal', '').replace('CEP_C14_73f372b', 'CEP-C14') : '';
      }),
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
      cliponaxis: true,
      textfont: { family: 'Inter, sans-serif', size: isMobA ? 10 : 11.5, color: '#e2e8f0' },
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
    paper_bgcolor: '#0b1224',
    plot_bgcolor: '#070c18',
    font: { family: 'Inter, sans-serif', color: '#e2e8f0', size: 12 },
    margin: { l: isMobA ? 52 : 74, r: isMobA ? 14 : 34, t: isMobA ? 76 : 54, b: 56 },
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
      bgcolor: '#0b1224',
      font: { size: isMobA ? 10 : 12, color: '#e2e8f0' },
    },
    xaxis: {
      type: 'log',
      range: [Math.log10(0.045), Math.log10(360)],
      title: { text: isMobA ? 'Median Wall Time (s · log)' : 'Median Wall Time per Dataset (seconds · log scale)', standoff: 10, font: { color: '#cbd5e1', size: isMobA ? 10.5 : 12 } },
      gridcolor: 'rgba(148, 163, 184, 0.14)',
      linecolor: 'rgba(148, 163, 184, 0.24)',
      mirror: true,
      zeroline: false,
      tickvals: isMobA ? [0.1, 1, 10, 100] : [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 100],
      ticktext: isMobA ? ['0.1s', '1s', '10s', '100s'] : ['0.05s', '0.1s', '0.2s', '0.5s', '1s', '2s', '5s', '10s', '30s', '100s'],
      tickfont: { family: 'JetBrains Mono, monospace', size: isMobA ? 10 : 11, color: '#cbd5e1' },
    },
    yaxis: {
      range: [0.515, 1.06],
      title: { text: isMobA ? '7-Pillar Rel WIS ↓' : 'Equal-Weight 7-Pillar Relative WIS (Lower Is Better)', standoff: 10, font: { color: '#cbd5e1', size: isMobA ? 10.5 : 12 } },
      gridcolor: 'rgba(148, 163, 184, 0.14)',
      linecolor: 'rgba(148, 163, 184, 0.24)',
      mirror: true,
      zeroline: false,
      tickformat: '.2f',
      tickfont: { family: 'JetBrains Mono, monospace', size: isMobA ? 10 : 11, color: '#cbd5e1' },
    },
    shapes: [
      {
        type: 'line', xref: 'paper', x0: 0, x1: 1, y0: 1.0, y1: 1.0,
        line: { color: 'rgba(248, 113, 113, 0.55)', width: 1.5, dash: 'dash' },
      },
      {
        type: 'rect', xref: 'x', yref: 'y',
        x0: 0.14, x1: 1.05, y0: 0.56, y1: 0.76,
        fillcolor: 'rgba(16, 185, 129, 0.08)',
        line: { color: 'rgba(52, 211, 153, 0.30)', width: 1, dash: 'dot' },
      },
    ],
    annotations: isMobA ? [
      {
        xref: 'paper', yref: 'paper', x: 0.02, y: 0.02, yanchor: 'bottom',
        text: '↙ PARETO-OPTIMAL',
        showarrow: false,
        font: { size: 10, color: '#34d399', family: 'Inter, sans-serif' },
      },
    ] : [
      {
        xref: 'paper', yref: 'paper', x: 0.015, y: 0.018, yanchor: 'bottom',
        text: '↙ PARETO-OPTIMAL QUADRANT (FASTER & SHARPER)',
        showarrow: false,
        font: { size: 11, color: '#34d399', family: 'Inter, sans-serif' },
      },
      {
        xref: 'x', yref: 'y', x: Math.log10(0.35), y: 0.768,
        text: 'Fast Cluster — click "Zoom: Fast Cluster" above',
        showarrow: false,
        font: { size: 10.5, color: '#6ee7b7' },
      },
      {
        xref: 'paper', yref: 'paper', x: 0.992, y: 0.982, xanchor: 'right', yanchor: 'top',
        text: 'ConformalBenchmark.org · UCFB v1.5 (Track A · 336 Units)',
        showarrow: false,
        font: { size: 10.5, color: '#94a3b8', family: 'JetBrains Mono, monospace' },
      },
    ],
  };

  Plotly.newPlot(el, traces, layout, {
    ...PLOTLY_CONFIG,
    toImageButtonOptions: { format: 'png', width: 1360, height: 720, scale: 2, filename: 'ucfb_v1_3_track_a_pareto' },
  });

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
        Plotly.relayout(el, { 'xaxis.range': [Math.log10(0.045), Math.log10(360)], 'yaxis.range': [0.515, 1.06] });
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
  if (!el || !DATA || !window.Plotly) return;
  const rows = DATA.track_b.all.table;

  const groups = [
    {
      name: '★ CEP-C14 (95% MCS #1)',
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

  const isMobB = (el.clientWidth || window.innerWidth) < 560;
  const MOB_LABELS_B = new Set(['CEP_C14_73f372b', 'ConformalAutoETS', 'CSP_Ultra', 'Laplace_0.17.0']);
  // All 11 active methods cleanly separated across [0.855, 0.975]
  const TEXT_POS_B = {
    CEP_C14_73f372b: 'middle right',
    CEP_C9_bc789e4: 'middle right',
    CEP_C6_dfece1f: 'middle right',
    CEP_C4_d92c2fa: 'top left',
    ConformalAutoETS: 'middle right',
    ConformalAutoForecast: 'bottom right',
    ConformalAutoARIMA: 'bottom left',
    ConformalAutoTBATS: 'middle left',
    CSP_Ultra: 'bottom right',
    CSP_Plus: 'top right',
    ConformalAutoTheta: 'middle left',
    CSP: 'top right',
    ConformalAutoMFLES: 'top left',
    'Laplace_0.17.0': 'bottom left',
  };

  const traces = groups.map(g => ({
    name: g.name,
    type: 'scatter',
    mode: 'markers+text',
    x: g.rows.map(r => r.cov95),
    y: g.rows.map(r => r.rel_crps),
    text: g.rows.map(r => {
      if (isMobB && !MOB_LABELS_B.has(r.method)) return '';
      return r.method.replace('Conformal', '').replace('CEP_C14_73f372b', 'CEP-C14');
    }),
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
    cliponaxis: true,
    textfont: { family: 'Inter, sans-serif', size: isMobB ? 10 : 11.5, color: '#e2e8f0' },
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

  const annotations = isMobB ? [
    {
      xref: 'x', yref: 'paper', x: 0.948, xanchor: 'right', y: 0.97,
      text: 'Target 0.95',
      showarrow: false,
      font: { size: 10, color: '#34d399' },
    },
  ] : [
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
    {
      xref: 'paper', yref: 'paper', x: 0.012, y: 0.012, xanchor: 'left', yanchor: 'bottom',
      text: 'ConformalBenchmark.org · UCFB v1.5 (Track B · 242 Views / 2,534 Windows)',
      showarrow: false,
      font: { size: 10.5, color: '#64748b', family: 'JetBrains Mono, monospace' },
    },
  ];

  const layout = {
    paper_bgcolor: '#0b1224',
    plot_bgcolor: '#070c18',
    font: { family: 'Inter, sans-serif', color: '#e2e8f0', size: isMobB ? 10.5 : 12 },
    margin: { l: isMobB ? 52 : 74, r: isMobB ? 14 : 34, t: isMobB ? 76 : 54, b: 56 },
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
      bgcolor: '#0b1224',
      font: { size: isMobB ? 10 : 12, color: '#e2e8f0' },
    },
    xaxis: {
      range: [0.852, 0.975],
      title: { text: isMobB ? 'Empirical 95% Coverage (Target 0.95)' : 'Empirical 95% Interval Coverage (Closer to 0.95 Target Is Better)', standoff: 10, font: { color: '#cbd5e1', size: isMobB ? 10.5 : 12 } },
      gridcolor: 'rgba(148, 163, 184, 0.14)',
      linecolor: 'rgba(148, 163, 184, 0.24)',
      mirror: true,
      zeroline: false,
      tickformat: '.2f',
      tickfont: { family: 'JetBrains Mono, monospace', size: isMobB ? 10 : 11, color: '#cbd5e1' },
    },
    yaxis: {
      range: [0.530, 1.045],
      title: { text: isMobB ? 'Rel CRPS vs Laplace ↓' : 'Relative CRPS vs Laplace 0.17.0 (Lower Is Better)', standoff: 10, font: { color: '#cbd5e1', size: isMobB ? 10.5 : 12 } },
      gridcolor: 'rgba(148, 163, 184, 0.14)',
      linecolor: 'rgba(148, 163, 184, 0.24)',
      mirror: true,
      zeroline: false,
      tickformat: '.2f',
      tickfont: { family: 'JetBrains Mono, monospace', size: isMobB ? 10 : 11, color: '#cbd5e1' },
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

  Plotly.newPlot(el, traces, layout, {
    ...PLOTLY_CONFIG,
    toImageButtonOptions: { format: 'png', width: 1360, height: 720, scale: 2, filename: 'ucfb_v1_3_track_b_calibration' },
  });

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

function renderFMDumbbell() {
  const el = document.getElementById('fm-dumbbell-chart');
  if (!el || !FM_DATA || !window.Plotly) return;
  const fms = FM_DATA.splits.all.fm_models;
  const meta = FM_DATA.model_meta || {};
  const isMobD = (el.clientWidth || window.innerWidth) < 560;
  const isTabD = (el.clientWidth || window.innerWidth) < 820;
  const order = ['timesfm_3_0', 'chronos_3_base', 't0_gamma', 'tirex_35m', 'chronos_2', 'ctsfm_large_v6_ood', 'ctsfm_base_v5_ood', 'chronos_bolt_base'].filter(m => fms[m]);
  const shortOrg = isMobD ? {
    timesfm_3_0: 'TimesFM-3.0',
    chronos_3_base: 'Chronos-3',
    t0_gamma: 't0-gamma',
    tirex_35m: 'TiRex-35M',
    chronos_2: 'Chronos-2',
    ctsfm_large_v6_ood: 'CTSFM-L v6',
    ctsfm_base_v5_ood: 'CTSFM-B v5',
    chronos_bolt_base: 'Chronos-Bolt',
  } : (isTabD ? {
    timesfm_3_0: 'TimesFM-3.0 (Google)',
    chronos_3_base: 'Chronos-3 (Amazon)',
    t0_gamma: 't0-gamma 256M',
    tirex_35m: 'TiRex-35M (NX-AI)',
    chronos_2: 'Chronos-2 (Amazon)',
    ctsfm_large_v6_ood: 'CTSFM-Large v6 (OOD)',
    ctsfm_base_v5_ood: 'CTSFM-Base v5 (OOD)',
    chronos_bolt_base: 'Chronos-Bolt (Amazon)',
  } : {
    timesfm_3_0: 'TimesFM-3.0 (Google)',
    chronos_3_base: 'Chronos-3-Base (Amazon)',
    t0_gamma: 't0-gamma 256M (Forecasting Co.)',
    tirex_35m: 'TiRex-35M (NX-AI)',
    chronos_2: 'Chronos-2 (Amazon)',
    ctsfm_large_v6_ood: 'CTSFM-Large v6 (185M · OOD)',
    ctsfm_base_v5_ood: 'CTSFM-Base v5 (83M · OOD)',
    chronos_bolt_base: 'Chronos-Bolt (Amazon)',
  });
  const labels = order.map(m => shortOrg[m] || `${meta[m]?.label || m}`);

  const metric = state.fmChartMetric || 'off95';
  const isShift = metric === 'shift95';
  const getVal = (m, w) => {
    const obj = fms[m].wrappers[w];
    if (metric === 'off95') return obj.pct_off5pp_95;
    if (metric === 'off80') return obj.pct_off5pp_80;
    return obj.shift_cov95 * 100;
  };

  const rawV = order.map(m => getVal(m, 'Raw'));
  const scV = order.map(m => getVal(m, 'ScaledCQR'));
  const aciV = order.map(m => getVal(m, 'ACI_CQR'));

  const traces = [];
  order.forEach((m, i) => {
    traces.push({
      x: [rawV[i], aciV[i]],
      y: [labels[i], labels[i]],
      mode: 'lines',
      line: { color: 'rgba(148, 163, 184, 0.45)', width: 5 },
      hoverinfo: 'skip',
      showlegend: false,
    });
  });

  traces.push({
    name: 'Raw Native FM',
    x: rawV,
    y: labels,
    mode: isMobD ? 'markers' : 'markers+text',
    text: rawV.map(v => ` ${v.toFixed(1)}%`),
    textposition: isShift ? 'middle left' : 'middle right',
    cliponaxis: true,
    textfont: { family: 'JetBrains Mono, monospace', size: 11, color: '#fda4af' },
    marker: { color: '#ef4444', size: isMobD ? 11 : 14, symbol: 'circle', line: { color: '#0b1224', width: 1.5 } },
    hovertemplate: '<b>%{y}</b><br>Raw Native FM: <b>%{x:.1f}%</b><extra></extra>',
  });

  traces.push({
    name: '+ Scaled CQR',
    x: scV,
    y: labels,
    mode: 'markers',
    marker: { color: '#38bdf8', size: isMobD ? 10 : 13, symbol: 'diamond', line: { color: '#0b1224', width: 1.5 } },
    hovertemplate: '<b>%{y}</b><br>+Scaled CQR: <b>%{x:.1f}%</b><extra></extra>',
  });

  traces.push({
    name: '+ Online ACI-CQR',
    x: aciV,
    y: labels,
    mode: isMobD ? 'markers' : 'markers+text',
    text: aciV.map((v, i) => {
      if (isShift) {
        const diff = v - rawV[i];
        return ` ${v.toFixed(1)}% (${diff >= 0 ? '+' : ''}${diff.toFixed(1)} pp)`;
      }
      const red = ((rawV[i] - v) / Math.max(rawV[i], 1e-6)) * 100;
      return ` ${v.toFixed(1)}% (−${red.toFixed(0)}%)`;
    }),
    textposition: isShift ? 'middle right' : 'top right',
    cliponaxis: true,
    textfont: { family: 'JetBrains Mono, monospace', size: 11, color: '#34d399' },
    marker: { color: '#10b981', size: isMobD ? 11 : 14, symbol: 'square', line: { color: '#0b1224', width: 1.5 } },
    hovertemplate: '<b>%{y}</b><br>+Online ACI-CQR: <b>%{x:.1f}%</b><extra></extra>',
  });

  const xTitle = metric === 'off95'
    ? (isTabD ? '% Miscalibrated (>5pp Off 95% · ↓)' : '% of 336 Datasets Miscalibrated (> 5 pp Off Nominal 95% Coverage · Lower Is Better)')
    : (metric === 'off80'
      ? (isTabD ? '% Miscalibrated (>5pp Off 80% · ↓)' : '% of 336 Datasets Miscalibrated (> 5 pp Off Nominal 80% Coverage · Lower Is Better)')
      : (isTabD ? '95% Coverage Under Shift (%)' : '95% Empirical Coverage Under Abrupt Level Shifts (% · Closer to 95% Target Is Better)'));

  const layout = {
    paper_bgcolor: '#0b1224',
    plot_bgcolor: '#0d1425',
    font: { family: 'Inter, sans-serif', color: '#e2e8f0', size: isMobD ? 10.5 : 12 },
    margin: { l: isMobD ? 96 : (isTabD ? 168 : 245), r: isMobD ? 16 : 64, t: isMobD ? 72 : 62, b: 56 },
    hovermode: 'closest',
    hoverlabel: { bgcolor: '#0f172a', bordercolor: '#38bdf8', font: { family: 'JetBrains Mono, monospace', size: 12, color: '#f8fafc' } },
    legend: { orientation: 'h', yanchor: 'bottom', y: 1.03, xanchor: 'left', x: 0, bgcolor: '#0b1224', font: { size: isMobD ? 10 : 12, color: '#e2e8f0' } },
    xaxis: {
      range: isShift ? [55, 104] : [-2, Math.max(...rawV) + (isMobD ? 8 : 16)],
      dtick: isMobD ? 20 : undefined,
      title: { text: xTitle, standoff: 10, font: { color: '#cbd5e1', size: isMobD ? 10 : 12 } },
      gridcolor: 'rgba(148, 163, 184, 0.14)',
      linecolor: 'rgba(148, 163, 184, 0.24)',
      mirror: true,
      zeroline: false,
      tickfont: { family: 'JetBrains Mono, monospace', size: isMobD ? 10 : 11, color: '#cbd5e1' },
    },
    yaxis: {
      range: [order.length - 0.35, -1.05],
      gridcolor: 'rgba(148, 163, 184, 0.08)',
      linecolor: 'rgba(148, 163, 184, 0.24)',
      mirror: true,
      tickfont: { size: isMobD ? 10 : 11.5, color: '#f8fafc' },
    },
    shapes: isShift ? [{
      type: 'line', xref: 'x', yref: 'paper', x0: 95, x1: 95, y0: 0, y1: 1,
      line: { color: '#34d399', width: 1.8, dash: 'dash' },
    }] : [],
  };

  Plotly.newPlot(el, traces, layout, {
    ...PLOTLY_CONFIG,
    toImageButtonOptions: { format: 'png', width: 1360, height: 680, scale: 2, filename: `fm_conformal_bench_v1_${metric}` },
  });
}

function renderFMPillarHeatmap() {
  const el = document.getElementById('fm-pillar-heatmap');
  if (!el || !FM_DATA || !window.Plotly) return;
  const fms = FM_DATA.splits.all.fm_models;
  const meta = FM_DATA.model_meta || {};
  const isMobH = (el.clientWidth || window.innerWidth) < 560;
  const isTabH = (el.clientWidth || window.innerWidth) < 820;
  const order = ['timesfm_3_0', 'chronos_3_base', 't0_gamma', 'tirex_35m', 'chronos_2', 'ctsfm_large_v6_ood', 'ctsfm_base_v5_ood', 'chronos_bolt_base'].filter(m => fms[m]);
  const pillars = Object.keys(PILLAR_LABELS);
  const xLabels = isMobH
    ? pillars.map((_, idx) => `P${idx + 1}`)
    : (isTabH
      ? ['P1 Energy', 'P2 Mobility', 'P3 Macro', 'P4 Retail', 'P5 Cloud', 'P6 High-Freq', 'P7 Multi-Asset']
      : ['P1 Energy & Weather', 'P2 Mobility & Traffic', 'P3 Macro & Classic', 'P4 Retail & Health', 'P5 Cloud & IoT', 'P6 High-Freq', 'P7 Multi-Asset']);
  const yLabels = order.map(m => {
    const lbl = `${meta[m]?.label || m}`;
    return isMobH ? lbl.replace(' (185M)', '').replace(' (83M)', '').replace('-Base', '') : lbl;
  });

  const z = [];
  const text = [];
  const customdata = [];
  for (const m of order) {
    const zRow = [];
    const tRow = [];
    const cRow = [];
    for (const p of pillars) {
      const cell = fms[m].by_pillar[p]?.ScaledCQR;
      const v = cell ? cell.rel_wis_gm : null;
      zRow.push(v);
      tRow.push(v !== null ? (isMobH ? v.toFixed(2) : v.toFixed(3)) : '—');
      cRow.push(cell ? `${PILLAR_LABELS[p]} · n=${cell.n} · MASE=${cell.mase_gm.toFixed(3)} · Cov95=${(cell.cov95 * 100).toFixed(1)}%` : '');
    }
    z.push(zRow);
    text.push(tRow);
    customdata.push(cRow);
  }

  const trace = {
    type: 'heatmap',
    z,
    x: xLabels,
    y: yLabels,
    text,
    customdata,
    xgap: 2,
    ygap: 2,
    texttemplate: isMobH ? '%{text}' : '<b>%{text}</b>',
    textfont: { family: 'JetBrains Mono, monospace', size: isMobH ? 8.5 : 11.5, color: '#f8fafc' },
    colorscale: [
      [0.0, '#059669'],
      [0.35, '#0891b2'],
      [0.65, '#334155'],
      [0.85, '#b45309'],
      [1.0, '#dc2626'],
    ],
    zmin: 0.35,
    zmax: 1.00,
    showscale: !isMobH,
    colorbar: {
      x: 1.02,
      thickness: isMobH ? 10 : 16,
      title: { text: 'rel WIS', font: { color: '#cbd5e1', size: isMobH ? 9.5 : 11 } },
      tickfont: { family: 'JetBrains Mono, monospace', color: '#cbd5e1', size: isMobH ? 9.5 : 11 },
    },
    hovertemplate: '<b>%{y} (+ScaledCQR)</b><br>%{customdata}<br>rel WIS: <b>%{z:.4f}</b><extra></extra>',
  };

  const layout = {
    paper_bgcolor: '#0b1224',
    plot_bgcolor: '#0d1425',
    font: { family: 'Inter, sans-serif', color: '#e2e8f0', size: isMobH ? 10 : 12 },
    margin: { l: isMobH ? 74 : (isTabH ? 155 : 195), r: isMobH ? 10 : 85, t: 32, b: isMobH ? 38 : (isTabH ? 105 : 96) },
    xaxis: { range: [-0.5, xLabels.length - 0.5], tickangle: isMobH ? 0 : (isTabH ? -42 : -26), tickfont: { size: isMobH ? 9.5 : (isTabH ? 10 : 11.5), color: '#e2e8f0' }, automargin: true },
    yaxis: { range: [yLabels.length - 0.42, -0.58], tickfont: { size: isMobH ? 9 : 11.5, color: '#f8fafc' }, automargin: true },
  };

  Plotly.newPlot(el, [trace], layout, {
    ...PLOTLY_CONFIG,
    toImageButtonOptions: { format: 'png', width: 1360, height: 640, scale: 2, filename: 'fm_conformal_bench_v1_7pillar_heatmap' },
  });
}

const SHARE_ICONS = {
  png: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16l-5-5h3V4h4v7h3l-5 5zm-7 2h14v2H5v-2z"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  li: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>',
  wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.816 9.816 0 0 0 12.04 2m5.81 13.97c-.24.68-1.41 1.3-1.95 1.38-.5.08-1.13.11-1.83-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.21-4.97-4.41-.14-.2-1.18-1.57-1.18-3 0-1.43.75-2.13 1.01-2.42.27-.29.58-.36.78-.36.19 0 .39.01.56.01.18.01.42-.07.66.5.24.58.83 2.02.9 2.17.07.15.12.32.02.52-.1.2-.15.32-.29.49-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.03 1.12 1 2.07 1.31 2.36 1.46.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.2-.29.39-.24.66-.15.27.1 1.7.8 1.99.95.29.15.49.22.56.34.07.12.07.7-.17 1.38z"/></svg>',
  hn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 2h20v20H2V2zm9.4 11.4V18h1.2v-4.6L16.4 6h-1.45L12 11.95 9.05 6H7.6l3.8 7.4z"/></svg>',
  rd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm5.8 11.3a1.4 1.4 0 0 1-.4 1c0 2.1-2.4 3.8-5.4 3.8s-5.4-1.7-5.4-3.8a1.4 1.4 0 1 1 1.5-2.3 6.7 6.7 0 0 1 3.5-1l.7-3.1 2.3.5a1 1 0 1 1-.2.8l-1.6-.4-.5 2.2a6.7 6.7 0 0 1 3.6 1 1.4 1.4 0 0 1 1.7 1.3zm-7.9.5a.9.9 0 1 0 .9.9.9.9 0 0 0-.9-.9zm4.2 0a.9.9 0 1 0 .9.9.9.9 0 0 0-.9-.9zm-4.1 2.5a3.5 3.5 0 0 0 4 0 .4.4 0 0 0-.5-.6 2.7 2.7 0 0 1-3 0 .4.4 0 0 0-.5.6z"/></svg>',
  tg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71L12.6 16.3l-1.99 1.93c-.23.23-.42.42-.83.42z"/></svg>',
  em: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z"/></svg>',
  cp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>',
};

function getSharePayload(key) {
  if (key === 'pareto_a') {
    return {
      label: 'Export & Share Chart',
      url: 'https://conformalbenchmark.org/#track-a-pareto',
      title: 'UCFB v1.5 Track A Pareto Frontier: CEP-C14 #1 across 336 datasets & 7 pillars',
      text: 'UCFB v1.5 Track A Pareto Frontier (336 datasets, 7 equal-weight pillars): CEP-C14 ranks #1 (0.5834 rel WIS, 95.6% coverage, 6/7 pillars, #1 sealed lockbox) and ConformalAuto* leads fast open-source at 0.19s-0.26s, beating all 9 academic conformal baselines.',
    };
  }
  if (key === 'pareto_b') {
    return {
      label: 'Export & Share Chart',
      url: 'https://conformalbenchmark.org/#track-b-pareto',
      title: 'UCFB v1.5 Track B Multi-Step Calibration (242 views / 2,534 windows)',
      text: 'UCFB v1.5 Track B Multi-Step Conformal Forecasting (242 views, 2,534 windows): CEP-C14 leads at 0.5969 rel CRPS (0.034s, MCS #1), alongside ConformalAutoETS (0.6483) and CSP v1.1.0 direct multi-step pools.',
    };
  }
  if (key === 'book') {
    return {
      label: 'Share Book',
      url: 'https://valeriy.ai/books/probabilistic-forecasting-with-conformal-prediction/',
      title: 'Probabilistic Forecasting with Conformal Prediction in Python by Valery Manokhin',
      text: 'Probabilistic Forecasting with Conformal Prediction in Python by Valery Manokhin — the companion book covering split/inductive conformal forecasting, Conformal ETS & ARIMA, EnbPI, ACI, CQR, and Conformal Seasonal Pools.',
    };
  }
  if (key === 'fm_dumbbell') {
    return {
      label: 'Export & Share Chart',
      url: 'https://conformalbenchmark.org/?track=fm#fm-conformal-charts',
      title: 'FM-ConformalBench v1.2: Conformal Prediction Slashes Foundation Model Miscalibration by 70%–86% Across 743 Datasets',
      text: 'Do Time-Series Foundation Models need conformal prediction? Across 743 datasets & 8 frontier TSFMs (TimesFM-3.0, Chronos-3, t0-gamma 256M, TiRex, Chronos-2, Chronos-Bolt, CTSFM-Large v6 / Base v5), raw 95% miscalibration hits 13.3%–62.0%. Strictly causal ACI-CQR slashes it by 70%–86% across every architecture.',
    };
  }
  if (key === 'fm_heatmap') {
    return {
      label: 'Export & Share Chart',
      url: 'https://conformalbenchmark.org/?track=fm#fm-pillar-section',
      title: 'FM-ConformalBench v1.2: 7-Pillar Relative WIS Across 8 Frontier Time-Series Foundation Models (N = 336 UCFB / 743 Total)',
      text: '7-Pillar Relative WIS across TimesFM-3.0, Chronos-3-Base (causal), t0-gamma (256M), TiRex-35M, Chronos-2, CTSFM-Large v6 / Base v5 (100% OOD), and Chronos-Bolt-Base — live interactive diagnostics on ConformalBenchmark.org.',
    };
  }
  if (key === 'leaderboard') {
    if (state.track === 'track_f') {
      return {
        label: 'Share Foundation Model Results',
        url: 'https://conformalbenchmark.org/?track=fm#leaderboards',
        title: 'FM-ConformalBench v1.2 (743 Datasets · 8 FMs): Conformal Prediction Slashes TSFM Miscalibration by 70%–86%',
        text: 'FM-ConformalBench v1.2 across 743 datasets (336 UCFB + 407 post-cutoff) & 8 strictly causal TSFMs: Raw FMs fail 95% calibration on 13.3%–62.0% of datasets; ACI-CQR cuts miscalibration by 70%–86%, and training-free CEP_C15 beats every raw FM on the 407 post-cutoff datasets (0.6080 WIS).',
      };
    }
    if (state.track === 'track_i') {
      return {
        label: 'Share Intermittent Results',
        url: 'https://conformalbenchmark.org/?track=intermittent#leaderboards',
        title: 'IntermittentBench v1.0 (23 Real Datasets · 7,273 Series): All 3 Amazon DeepRenewal Variants Trail 1972 Croston on Cumulative RMSSE',
        text: 'IntermittentBench v1.0 across 23 real datasets (7,273 series, 29,092 lead-time forecasts): All 3 Amazon DeepRenewal variants post negative FVA (-1.1% to -7.1%) vs 1972 Croston on cumulative RMSSE, while conformalforecasting sweeps #1-#8 on Track 2 (+21.6% to +28.6% FVA, 0 faults) and #1-#7 on Track 1.',
      };
    }
    const isB = state.track === 'track_b';
    return {
      label: isB ? 'Share Track B Results' : 'Share Track A Results',
      url: 'https://conformalbenchmark.org/#leaderboards',
      title: isB
        ? 'UCFB v1.5 Track B Leaderboard (242 multi-step views / 2,534 windows)'
        : 'UCFB v1.5 Track A Leaderboard: CEP-C14 + CSP + ConformalAuto* sweep Top 10 across 336 datasets',
      text: isB
        ? 'UCFB v1.5 Track B (H>1, 242 views / 2,534 windows): CEP-C14 #1 (0.5969 rel CRPS, 0.034s), followed by ConformalAutoETS, ConformalAutoARIMA, ConformalAutoForecast, and CSP v1.1.0.'
        : 'UCFB v1.5 Track A (H=1, 336 datasets, 7 pillars): CEP-C14 #1 (0.5834 rel WIS, 95.6% cov95, #1 sealed lockbox) + CSP + ConformalAuto* sweep the Top 10, beating all 9 academic conformal baselines (all MCS p <= 0.001).',
    };
  }
  return {
    label: 'Share Benchmark',
    url: 'https://conformalbenchmark.org/',
    title: 'ConformalBenchmark.org — Unified Conformal Forecasting Benchmark (UCFB v1.5)',
    text: 'Unified Conformal Forecasting Benchmark (UCFB v1.5): dual-horizon (336 Track A units + 242 Track B views / 2,534 windows), 7 equal-weight pillars, 95% MCS & 10,000-draw bootstrap CIs. CEP-C14 #1 on both tracks.',
  };
}

function renderShareBars() {
  document.querySelectorAll('.share-bar[data-share-key]').forEach(bar => {
    const key = bar.dataset.shareKey;
    const p = getSharePayload(key);
    const encUrl = encodeURIComponent(p.url);
    const encTitle = encodeURIComponent(p.title);
    const encText = encodeURIComponent(p.text);
    const encWa = encodeURIComponent(`${p.text} ${p.url}`);
    const encMailBody = encodeURIComponent(`${p.text}\n\n${p.url}`);
    const exportChartId = bar.dataset.exportChart || '';
    const exportFile = bar.dataset.exportName || 'ucfb_v1_3_chart';

    const pngBtn = exportChartId
      ? `<button type="button" class="share-btn sh-png" data-dl-chart="${exportChartId}" data-dl-name="${exportFile}" title="Download crisp dark-theme Retina PNG (2720×1440)">${SHARE_ICONS.png}Download HD PNG</button>`
      : '';

    bar.innerHTML = `
      <span class="share-label">${p.label}</span>
      ${pngBtn}
      <a class="share-btn sh-x" href="https://twitter.com/intent/tweet?text=${encText}&url=${encUrl}" target="_blank" rel="noopener noreferrer" data-sh-net="twitter">${SHARE_ICONS.x}X / Twitter</a>
      <a class="share-btn sh-li" href="https://www.linkedin.com/sharing/share-offsite/?url=${encUrl}" target="_blank" rel="noopener noreferrer" data-sh-net="linkedin">${SHARE_ICONS.li}LinkedIn</a>
      <a class="share-btn sh-wa" href="https://wa.me/?text=${encWa}" target="_blank" rel="noopener noreferrer" data-sh-net="whatsapp">${SHARE_ICONS.wa}WhatsApp</a>
      <a class="share-btn sh-hn" href="https://news.ycombinator.com/submitlink?u=${encUrl}&t=${encTitle}" target="_blank" rel="noopener noreferrer" data-sh-net="hackernews">${SHARE_ICONS.hn}Hacker News</a>
      <a class="share-btn sh-rd" href="https://www.reddit.com/submit?url=${encUrl}&title=${encTitle}" target="_blank" rel="noopener noreferrer" data-sh-net="reddit">${SHARE_ICONS.rd}Reddit</a>
      <a class="share-btn sh-tg" href="https://t.me/share/url?url=${encUrl}&text=${encText}" target="_blank" rel="noopener noreferrer" data-sh-net="telegram">${SHARE_ICONS.tg}Telegram</a>
      <a class="share-btn sh-em" href="mailto:?subject=${encTitle}&body=${encMailBody}" data-sh-net="email">${SHARE_ICONS.em}Email</a>
      <button type="button" class="share-btn sh-cp" data-copy-url="${p.url}" data-sh-net="copy_link">${SHARE_ICONS.cp}Copy Link</button>
    `;

    const dlBtn = bar.querySelector('[data-dl-chart]');
    if (dlBtn) {
      dlBtn.addEventListener('click', async () => {
        const target = document.getElementById(dlBtn.dataset.dlChart);
        if (!target) return;
        await ensureChartRendered(dlBtn.dataset.dlChart);
        if (window.Plotly) {
          Plotly.downloadImage(target, {
            format: 'png',
            width: 1360,
            height: 720,
            scale: 2,
            filename: dlBtn.dataset.dlName,
          });
          if (typeof window.ucfbTrack === 'function') window.ucfbTrack('chart_png_download', key);
        }
      });
    }

    const cpBtn = bar.querySelector('[data-copy-url]');
    if (cpBtn) {
      cpBtn.addEventListener('click', () => {
        navigator.clipboard.writeText(cpBtn.dataset.copyUrl);
        cpBtn.classList.add('copied');
        cpBtn.innerHTML = `${SHARE_ICONS.cp}Copied ✓`;
        if (typeof window.ucfbTrack === 'function') window.ucfbTrack('share_click', `${key}:copy_link`);
        setTimeout(() => {
          cpBtn.classList.remove('copied');
          cpBtn.innerHTML = `${SHARE_ICONS.cp}Copy Link`;
        }, 1600);
      });
    }

    bar.querySelectorAll('a[data-sh-net]').forEach(a => {
      a.addEventListener('click', () => {
        if (typeof window.ucfbTrack === 'function') window.ucfbTrack('share_click', `${key}:${a.dataset.shNet}`);
      });
    });
  });
}

let _plotlyLoadPromise = null;
const _renderedCharts = new Set();

function ensurePlotly() {
  if (window.Plotly) return Promise.resolve(window.Plotly);
  if (_plotlyLoadPromise) return _plotlyLoadPromise;
  _plotlyLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.plot.ly/plotly-2.35.2.min.js';
    s.charset = 'utf-8';
    s.async = true;
    s.onload = () => resolve(window.Plotly);
    s.onerror = () => {
      _plotlyLoadPromise = null;
      reject(new Error('Failed to load Plotly'));
    };
    document.head.appendChild(s);
  });
  return _plotlyLoadPromise;
}

const CHART_RENDERERS = {
  'pareto-a': () => renderParetoA(),
  'pareto-b': () => renderParetoB(),
  'fm-dumbbell-chart': () => renderFMDumbbell(),
  'fm-pillar-heatmap': () => renderFMPillarHeatmap(),
  'tfm-pareto-chart': () => renderTFMPareto(),
  'tfm-mcb-dsc-chart': () => renderTFMMcbDsc(),
  'tfm-stress-chart': () => renderTFMStress(),
};

async function ensureChartRendered(id, force) {
  const fn = CHART_RENDERERS[id];
  const el = document.getElementById(id);
  if (!fn || !el) return;
  if (!force && _renderedCharts.has(id)) return;
  try {
    await ensurePlotly();
    fn();
    _renderedCharts.add(id);
  } catch (err) {
    el.classList.add('chart-error');
  }
}

function scheduleLazyCharts() {
  const ids = Object.keys(CHART_RENDERERS);
  if (typeof IntersectionObserver !== 'function') {
    ids.forEach(id => ensureChartRendered(id));
    return;
  }
  const io = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        const id = entry.target.id;
        io.unobserve(entry.target);
        ensureChartRendered(id);
      }
    });
  }, { rootMargin: '500px 0px' });
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) io.observe(el);
  });
  // Ensure off-screen charts hydrate in idle background after Plotly loads so fast jumps/audits never see blank boxes
  ensurePlotly().then(() => {
    let delay = 80;
    ids.forEach(id => {
      if (!_renderedCharts.has(id)) {
        setTimeout(() => ensureChartRendered(id), delay);
        delay += 40;
      }
    });
  }).catch(() => {});
}

async function init() {
  ensurePlotly().catch(() => {});
  const [resp, fmResp, calResp, intResp, amResp, prResp, tbResp, tfmResp, mmResp] = await Promise.all([
    fetch('data/ucfb_v1_data.json?v=1.5'),
    fetch('data/fm_conformal_v1_data.json?v=1.3').catch(() => null),
    fetch('data/calib_bench_v1_data.json?v=1.2').catch(() => null),
    fetch('data/intermittent_v1_data.json').catch(() => null),
    fetch('data/automl_v1_data.json').catch(() => null),
    fetch('data/prophet_v1_data.json').catch(() => null),
    fetch('data/tabular_v1_data.json').catch(() => null),
    fetch('data/fm_tabular_v1_data.json?v=1.0').catch(() => null),
    fetch('data/mmview_conformal_v1_data.json?v=1.1').catch(() => null),
  ]);
  DATA = await resp.json();
  if (fmResp && fmResp.ok) {
    FM_DATA = await fmResp.json();
  }
  if (tfmResp && tfmResp.ok) {
    FM_TABULAR_DATA = await tfmResp.json();
  }
  if (mmResp && mmResp.ok) {
    MM_DATA = await mmResp.json();
  }
  if (calResp && calResp.ok) {
    CALIB_DATA = await calResp.json();
  }
  if (intResp && intResp.ok) {
    INT_DATA = await intResp.json();
  }
  if (amResp && amResp.ok) {
    AUTOML_DATA = await amResp.json();
  }
  if (prResp && prResp.ok) {
    PROPHET_DATA = await prResp.json();
  }
  if (tbResp && tbResp.ok) {
    TABULAR_DATA = await tbResp.json();
  }

  // Honor URL query parameters (?track=fm|foundation|intermittent|automl|prophet|tabular|track_f|track_i|track_m|track_p|track_t|track_b)
  const params = new URLSearchParams(window.location.search);
  const qTrack = (params.get('track') || '').toLowerCase();
  if (qTrack === 'fm' || qTrack === 'foundation' || qTrack === 'fm_conformal' || qTrack === 'track_f') {
    state.track = 'track_f';
  } else if (qTrack === 'tfm' || qTrack === 'fm_tabular' || qTrack === 'tabular_fm' || qTrack === 'track_tfm') {
    state.track = 'track_tfm';
  } else if (qTrack === 'mm' || qTrack === 'mmview' || qTrack === 'multimodal' || qTrack === 'track_mm') {
    state.track = 'track_mm';
  } else if (qTrack === 'calib' || qTrack === 'calibbench' || qTrack === 'calibration' || qTrack === 'track_c') {
    state.track = 'track_c';
  } else if (qTrack === 'intermittent' || qTrack === 'track_i' || qTrack === 'c') {
    state.track = 'track_i';
  } else if (qTrack === 'automl' || qTrack === 'autogluon' || qTrack === 'track_m' || qTrack === 'd') {
    state.track = 'track_m';
  } else if (qTrack === 'prophet' || qTrack === 'conformalprophet' || qTrack === 'track_p' || qTrack === 'e') {
    state.track = 'track_p';
  } else if (qTrack === 'tabular' || qTrack === 'tabularbench' || qTrack === 'track_t' || qTrack === 'f') {
    state.track = 'track_t';
  } else if (qTrack === 'b' || qTrack === 'track_b') {
    state.track = 'track_b';
  }
  const qSub = (params.get('sub') || '').toLowerCase();
  if (qSub === 'point' || qSub === 'prob') state.intSub = qSub;
  const qSplit = (params.get('split') || '').toLowerCase();
  if (qSplit === 'lockbox' || qSplit === 'sealed_lockbox') state.split = 'sealed_lockbox';
  else if (qSplit === 'dev' || qSplit === 'dev_confirm') state.split = 'dev_confirm';

  document.querySelectorAll('[data-track]').forEach(b => b.classList.toggle('active', b.dataset.track === state.track));
  document.querySelectorAll('[data-split]').forEach(b => b.classList.toggle('active', b.dataset.split === state.split));
  document.querySelectorAll('[data-int-sub]').forEach(b => b.classList.toggle('active', b.dataset.intSub === state.intSub));

  document.querySelectorAll('[data-track]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-track]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.track = btn.dataset.track;
      state.sortKey = null;
      renderLeaderboard();
      renderShareBars();
      if (typeof window.ucfbTrack === 'function') window.ucfbTrack('leaderboard_track', state.track);
    });
  });
  document.querySelectorAll('[data-fm-view]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-fm-view]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.fmView = btn.dataset.fmView;
      state.sortKey = null;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-fm-ood]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-fm-ood]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.fmOod = btn.dataset.fmOod;
      state.sortKey = null;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-calib-pil]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-calib-pil]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.calibPil = btn.dataset.calibPil;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-fm-chart]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-fm-chart]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.fmChartMetric = btn.dataset.fmChart;
      ensureChartRendered('fm-dumbbell-chart', true);
    });
  });
  document.querySelectorAll('[data-tfm-scope]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-tfm-scope]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.tfmScope = btn.dataset.tfmScope;
      state.sortKey = null;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-tfm-y]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-tfm-y]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.tfmY = btn.dataset.tfmY;
      ensureChartRendered('tfm-pareto-chart', true);
    });
  });
  document.querySelectorAll('[data-tfm-x]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-tfm-x]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.tfmX = btn.dataset.tfmX;
      ensureChartRendered('tfm-pareto-chart', true);
    });
  });
  document.querySelectorAll('[data-tfm-stress]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-tfm-stress]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.tfmStress = btn.dataset.tfmStress;
      ensureChartRendered('tfm-stress-chart', true);
    });
  });
  document.querySelectorAll('[data-int-sub]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-int-sub]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.intSub = btn.dataset.intSub;
      state.sortKey = null;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-sbc]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-sbc]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.intSbc = btn.dataset.sbc;
      state.sortKey = null;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-am-dom]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-am-dom]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.amDom = btn.dataset.amDom;
      state.sortKey = null;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-am-fam]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-am-fam]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.amFam = btn.dataset.amFam;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-pr-dom]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-pr-dom]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.prDom = btn.dataset.prDom;
      state.sortKey = null;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-tb-task]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-tb-task]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.tbTask = btn.dataset.tbTask;
      renderLeaderboard();
    });
  });
  document.querySelectorAll('[data-int-fam]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('[data-int-fam]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.intFam = btn.dataset.intFam;
      renderLeaderboard();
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
    document.getElementById('copy-bib').textContent = 'Copied ✓';
    if (typeof window.ucfbTrack === 'function') window.ucfbTrack('bibtex_copy', 'both_bottom');
    setTimeout(() => { document.getElementById('copy-bib').textContent = 'Copy Both BibTeX'; }, 1600);
  });

  // Prominent Hero BibTeX Citation Switcher & Copy/Download
  const HERO_BIB_ENTRIES = {
    ucfb: {
      href: '/paper/UCFB_v1.bib',
      filename: 'UCFB_v1.bib',
      code: `@article{manokhin2026ucfb,
  author  = {Manokhin, Valery},
  title   = {Unified Conformal Forecasting Benchmark (UCFB v1.5): A Dual-Horizon, Seven-Pillar, Canonical-Split Evaluation of Conformal and Statistical Probabilistic Forecasters},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/UCFB_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (UCFB v1.5: Track A 336 canonical bases / 19 methods; Track B 242 views / 2,534 windows / 11 methods)}
}`
    },
    fm: {
      href: '/paper/FM_ConformalBench_v1.bib',
      filename: 'FM_ConformalBench_v1.bib',
      code: `@article{manokhin2026fmconformalbench,
  author  = {Manokhin, Valery},
  title   = {Do Time-Series Foundation Models Hold Up After Cutoff? Out-of-Sample Degradation and a Training-Free Conformal Benchmark Across 1,008 Datasets},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/FM_ConformalBench_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (FM-ConformalBench v1.3: 1,008 unique canonical datasets — 336 pre-cutoff + 672 extended datasets across 3 provenance tiers / 671 fault-free across 6 public TSFMs, zero-leak CTSFM-Large v9, and training-free CEP)}
}`
    },
    intermittent: {
      href: '/paper/IntermittentBench_v1.bib',
      filename: 'IntermittentBench_v1.bib',
      code: `@article{manokhin2026intermittentbench,
  author  = {Manokhin, Valery},
  title   = {Conformal Intermittent and Renewal Demand Forecasting: A Suite of Distribution-Free Models and a Large-Scale Multi-Lead-Time Benchmark},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/IntermittentBench_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (IntermittentBench v1.0: 23 real-world datasets / 11 domains / 7,273 series / 29,092 cumulative lead-time forecasts per method; conformalforecasting v0.4.0)}
}`
    },
    automl: {
      href: '/paper/AutoMLBench_v1.bib',
      filename: 'AutoMLBench_v1.bib',
      code: `@article{manokhin2026automlbench,
  author  = {Manokhin, Valery},
  title   = {AutoMLBench v1.0: Conformal Probabilistic AutoML vs. Amazon AutoGluon-TimeSeries Across 24 Multi-Domain Forecasting Datasets},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/AutoMLBench_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (AutoMLBench v1.0: 24 datasets / 6 domain pillars / 2,090 series / 38,880 forecast points / 50-50 SHA-256 sealed lockbox)}
}`
    },
    prophet: {
      href: '/paper/ConformalProphet_v1.bib',
      filename: 'ConformalProphet_v1.bib',
      code: `@article{manokhin2026conformalprophet,
  author  = {Manokhin, Valery},
  title   = {ConformalProphet: Reengineering Structural Additive Forecasting with Closed-Form AR-Net Lags and Distribution-Free Conformal Prediction},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/ConformalProphet_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (ProphetBench v1.0: 175 held-out series / 6 domains / 4 calendar frequencies; ConformalProphet v0.2.0)}
}`
    },
    tabular: {
      href: '/paper/TabularBench_v1.bib',
      filename: 'TabularBench_v1.bib',
      code: `@article{manokhin2026tabularbench,
  author  = {Manokhin, Valery},
  title   = {TabularBench v1.0: Conformal Tabular AutoML with Venn-Abers Calibration and CQR vs. Amazon AutoGluon-Tabular 1.6.4},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/TabularBench_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (TabularBench v1.0: 20 real-world tabular datasets / 9 binary, 5 multiclass, 6 regression / 11 SHA-256 sealed lockbox datasets)}
}`
    },
    both: {
      href: '/conformalbenchmark.bib',
      filename: 'conformalbenchmark.bib',
      code: `@article{manokhin2026ucfb,
  author  = {Manokhin, Valery},
  title   = {Unified Conformal Forecasting Benchmark (UCFB v1.5): A Dual-Horizon, Seven-Pillar, Canonical-Split Evaluation of Conformal and Statistical Probabilistic Forecasters},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/UCFB_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (UCFB v1.5: Track A 336 canonical bases / 19 methods; Track B 242 views / 2,534 windows / 11 methods; Section 5 controlled ablations & 2,795-unit 5-collection confirmation)}
}

@article{manokhin2026intermittentbench,
  author  = {Manokhin, Valery},
  title   = {Conformal Intermittent and Renewal Demand Forecasting: A Suite of Distribution-Free Models and a Large-Scale Multi-Lead-Time Benchmark},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/IntermittentBench_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (IntermittentBench v1.0: 23 real-world datasets / 11 domains / 7,273 series / 29,092 cumulative lead-time forecasts per method; conformalforecasting v0.4.0)}
}

@article{manokhin2026automlbench,
  author  = {Manokhin, Valery},
  title   = {AutoMLBench v1.0: Conformal Probabilistic AutoML vs. Amazon AutoGluon-TimeSeries Across 24 Multi-Domain Forecasting Datasets},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/AutoMLBench_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (AutoMLBench v1.0: 24 datasets / 6 domain pillars / 2,090 series / 38,880 forecast points / 50-50 SHA-256 sealed lockbox)}
}

@article{manokhin2026conformalprophet,
  author  = {Manokhin, Valery},
  title   = {ConformalProphet: Reengineering Structural Additive Forecasting with Closed-Form AR-Net Lags and Distribution-Free Conformal Prediction},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/ConformalProphet_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (ProphetBench v1.0: 175 held-out series / 6 domains / 4 calendar frequencies; ConformalProphet v0.2.0)}
}

@article{manokhin2026tabularbench,
  author  = {Manokhin, Valery},
  title   = {TabularBench v1.0: Conformal Tabular AutoML with Venn-Abers Calibration and CQR vs. Amazon AutoGluon-Tabular 1.6.4},
  year    = {2026},
  url     = {https://conformalbenchmark.org/paper/TabularBench_v1_Preprint.pdf},
  note    = {ConformalBenchmark.org (TabularBench v1.0: 20 real-world tabular datasets / 9 binary, 5 multiclass, 6 regression / 11 SHA-256 sealed lockbox datasets)}
}`
    }
  };
  let activeCiteTab = state.track === 'track_f' ? 'fm' : (state.track === 'track_i' ? 'intermittent' : (state.track === 'track_m' ? 'automl' : (state.track === 'track_p' ? 'prophet' : (state.track === 'track_t' ? 'tabular' : 'ucfb'))));
  const setHeroCiteTab = (tab) => {
    if (!HERO_BIB_ENTRIES[tab]) return;
    activeCiteTab = tab;
    const block = document.getElementById('hero-bibtex-block');
    const dl = document.getElementById('dl-hero-bib');
    if (block) block.textContent = HERO_BIB_ENTRIES[tab].code;
    if (dl) {
      dl.setAttribute('href', HERO_BIB_ENTRIES[tab].href);
      dl.setAttribute('download', HERO_BIB_ENTRIES[tab].filename);
    }
    document.querySelectorAll('#hero-cite-tabs .seg-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.citeTab === tab);
    });
  };
  document.querySelectorAll('#hero-cite-tabs .seg-btn').forEach(btn => {
    btn.addEventListener('click', () => setHeroCiteTab(btn.dataset.citeTab));
  });
  document.querySelectorAll('[data-jump-cite]').forEach(el => {
    el.addEventListener('click', () => setHeroCiteTab(el.dataset.jumpCite));
  });
  document.querySelectorAll('[data-track]').forEach(btn => {
    btn.addEventListener('click', () => {
      if (btn.dataset.track === 'track_f') setHeroCiteTab('fm');
      else if (btn.dataset.track === 'track_i') setHeroCiteTab('intermittent');
      else if (btn.dataset.track === 'track_m') setHeroCiteTab('automl');
      else if (btn.dataset.track === 'track_p') setHeroCiteTab('prophet');
      else if (btn.dataset.track === 'track_t') setHeroCiteTab('tabular');
      else setHeroCiteTab('ucfb');
    });
  });
  const copyHeroBtn = document.getElementById('copy-hero-bib');
  if (copyHeroBtn) {
    copyHeroBtn.addEventListener('click', () => {
      const block = document.getElementById('hero-bibtex-block');
      if (block) navigator.clipboard.writeText(block.textContent.trim());
      copyHeroBtn.textContent = 'Copied ✓';
      if (typeof window.ucfbTrack === 'function') window.ucfbTrack('bibtex_copy', 'hero_' + activeCiteTab);
      setTimeout(() => { copyHeroBtn.textContent = 'Copy BibTeX'; }, 1600);
    });
  }
  setHeroCiteTab(activeCiteTab);

  renderLeaderboard();
  renderPillars();
  renderShareBars();
  scheduleLazyCharts();
  // Wire chart-jump links so jumping straight to a chart loads Plotly immediately
  document.querySelectorAll('a[href="#pareto"], a[href="#fm-conformal-charts"], a[href="#fm-pillar-section"], a[href="#tfm-pareto-section"]').forEach(a => {
    a.addEventListener('click', () => {
      ensurePlotly().then(() => {
        Object.keys(CHART_RENDERERS).forEach(id => ensureChartRendered(id));
      }).catch(() => {});
    });
  });
}

const TFM_FAM_STYLE = {
  tfm_cp: { color: '#10b981', symbol: 'star', cls: 'fam-cf', tag: 'TFM + CP' },
  tfm_ft: { color: '#38bdf8', symbol: 'diamond', cls: 'fam-csp', tag: 'TFM Proper-FT' },
  tfm_raw: { color: '#f43f5e', symbol: 'circle', cls: 'fam-lap', tag: 'TFM Raw' },
  gbdt_cp: { color: '#22d3ee', symbol: 'square', cls: 'fam-cf', tag: 'GBDT + CP' },
  gbdt_raw: { color: '#fb7185', symbol: 'x', cls: 'fam-lap', tag: 'GBDT Raw' },
  rf_cp: { color: '#a78bfa', symbol: 'triangle-up', cls: 'fam-cp', tag: 'RF + CP' },
  rf_raw: { color: '#f59e0b', symbol: 'triangle-down', cls: 'fam-amzn', tag: 'RF Raw' },
  crepes: { color: '#fbbf24', symbol: 'hexagon', cls: 'fam-sf', tag: 'crepes CPS' },
};

function renderFMTabularLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  if (!FM_TABULAR_DATA) {
    callout.innerHTML = 'Loading Tabular FM + Conformal 2D Pareto dataset…';
    return;
  }
  const mf = FM_TABULAR_DATA.manifest;
  const prov = mf.provenance || {};
  const isStress = state.tfmScope.startsWith('stress_');
  const thSort = (label, key) => {
    const active = state.sortKey === key;
    const arrow = active ? (state.sortDir === 'asc' ? ' ↑' : ' ↓') : '';
    return `<th class="sortable ${active ? 'sort-active' : ''}" data-sort="${key}">${label}${arrow}</th>`;
  };

  let rows;
  if (isStress) {
    const st = (FM_TABULAR_DATA.stress_regimes || {})[state.tfmScope];
    rows = (st ? st.rows : []).map((r, i) => ({ ...r, _origRank: i }));
    callout.innerHTML = `<strong>Tabular FM + Conformal Stress Regime · ${st ? st.name : state.tfmScope} (n = ${st ? st.n_rows : 1500}, 5-fold × 3 seeds):</strong> Tests distributional calibration where residual-exchangeability assumptions break. Compare <code>CRPS</code>, <code>Energy β=0.5</code>, <code>Fold AMCE</code>, <code>WSC90</code>, and <code>Width90</code>.`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('CRPS ↓', 'crps')}
      ${thSort('Energy β=0.5 ↓', 'energy_05')}
      ${thSort('WIS ↓', 'wis')}
      ${thSort('Log Score ↓', 'log_score')}
      ${thSort('Fold AMCE ↓', 'amce')}
      ${thSort('WSC90 ↑', 'wsc90')}
      ${thSort('Cov90', 'cov90')}
      ${thSort('Width90 ↓', 'width90')}
      ${thSort('MCB ↓', 'mcb')}
      ${thSort('DSC ↑', 'dsc')}
    </tr>`;
  } else {
    rows = (FM_TABULAR_DATA.leaderboard || []).map((r, i) => {
      const crpsUse = state.tfmScope === 'small' ? r.small_crps : (state.tfmScope === 'medium' ? r.medium_crps : r.crps);
      const amceUse = state.tfmScope === 'small' ? r.small_amce : (state.tfmScope === 'medium' ? r.medium_amce : r.amce);
      return { ...r, _crps: crpsUse, _amce: amceUse, _origRank: i };
    });
    const scopeTxt = state.tfmScope === 'small'
      ? `Small subset (n ≤ 1,000 · ${mf.n_small_datasets} OpenML datasets)`
      : (state.tfmScope === 'medium'
        ? `Medium subset (n &gt; 1,000 · ${mf.n_medium_datasets} OpenML datasets)`
        : `All ${mf.n_real_datasets} verified full-size OpenML regression datasets`);
    const fmStatus = prov.colab_included
      ? `Includes GPU Tabular Foundation Models (<code>${prov.tabpfn_version || 'TabPFN'}</code> &amp; <code>TabICLv2</code>) + tuned GBDTs/RF + <code>crepes</code> CPS.`
      : `Classical GBDT/RF + <code>pyconformal</code> CQR + <code>crepes</code> Diff/Mondrian CPS live (${mf.n_real_datasets} OpenML + ${mf.n_stress_regimes} stress); GPU Tabular FM run queued for merge.`;
    callout.innerHTML = `<strong>Tabular FM + Conformal 2D Pareto Track · ${scopeTxt} · OpenML 44963 Excluded · SHA-256 <code>${mf.manifest_sha256}</code>:</strong> ${fmStatus} Dataset-level paired Wilcoxon + Holm p-values vs. <code>CatBoost_MQ_Raw</code> (zero fold pseudoreplication). Click any row to highlight in the <strong>MCB vs. DSC</strong> chart below.`;
    thead.innerHTML = `<tr>
      <th>#</th><th>Method</th>
      ${thSort('CRPS ↓', '_crps')}
      ${thSort('Energy β=0.5 ↓', 'energy_05')}
      ${thSort('WIS ↓', 'wis')}
      ${thSort('Log Score ↓', 'log_score')}
      ${thSort('Fold AMCE ↓', '_amce')}
      ${thSort('WSC90 ↑', 'wsc90')}
      ${thSort('MCB ↓', 'mcb')}
      ${thSort('DSC ↑', 'dsc')}
      <th>2D Pareto</th>
      ${thSort('Time (s)', 'wall_sec')}
    </tr>`;
  }

  if (state.sortKey) {
    const k = state.sortKey;
    const dir = state.sortDir === 'asc' ? 1 : -1;
    rows.sort((a, b) => ((a[k] ?? 999) - (b[k] ?? 999)) * dir);
  } else if (!isStress) {
    rows.sort((a, b) => a._crps - b._crps);
  }

  const maxCrps = Math.max(...rows.map(r => (isStress ? r.crps : r._crps)), 0.01) * 1.05;
  tbody.innerHTML = rows.map((r, idx) => {
    const st = TFM_FAM_STYLE[r.family] || { color: '#94a3b8', cls: 'fam-cp', tag: r.paradigm || 'Model' };
    const isPareto = !isStress && r.pareto && r.pareto[`${state.tfmX}__${state.tfmY}`];
    const crpsVal = isStress ? r.crps : r._crps;
    const amceVal = isStress ? r.amce : r._amce;
    const selectedCls = state.tfmSelected === r.method ? 'row-mcs' : (isPareto ? 'row-mcs' : '');
    if (isStress) {
      return `<tr class="${selectedCls}" data-tfm-row="${r.method}" style="cursor:pointer">
        <td>${rankBadge(idx)}</td>
        <td><span class="method-cell"><strong>${r.label || r.method}</strong><span class="fam-tag ${st.cls}">${st.tag}</span></span></td>
        <td class="mono"><div class="score-cell"><strong>${crpsVal.toFixed(4)}</strong>${sparkBar(crpsVal, maxCrps, st.color)}</div></td>
        <td class="mono">${Number(r.energy_05).toFixed(4)}</td>
        <td class="mono">${Number(r.wis).toFixed(4)}</td>
        <td class="mono">${Number(r.log_score).toFixed(4)}</td>
        <td class="mono ${amceVal > 0.05 ? 'cov-bad' : 'cov-ok'}">${amceVal.toFixed(4)}</td>
        <td class="mono ${r.wsc90 < 0.72 ? 'cov-bad' : 'cov-ok'}">${(r.wsc90 * 100).toFixed(1)}%</td>
        <td class="mono">${(r.cov90 * 100).toFixed(1)}%</td>
        <td class="mono">${Number(r.width90).toFixed(3)}</td>
        <td class="mono">${Number(r.mcb).toFixed(4)}</td>
        <td class="mono">${Number(r.dsc).toFixed(4)}</td>
      </tr>`;
    }
    const paretoHtml = isPareto
      ? `<span class="mcs-badge mcs-star">★ Pareto</span>`
      : `<span class="mcs-badge mcs-out">p=${Number(r.p_amce_holm_vs_cbraw ?? 1).toFixed(3)}</span>`;
    return `<tr class="${selectedCls}" data-tfm-row="${r.method}" style="cursor:pointer">
      <td>${rankBadge(idx)}</td>
      <td><span class="method-cell"><strong>${r.label || r.method}</strong><span class="fam-tag ${st.cls}">${st.tag}</span></span></td>
      <td class="mono"><div class="score-cell"><strong>${crpsVal.toFixed(4)}</strong>${sparkBar(crpsVal, maxCrps, st.color)}</div></td>
      <td class="mono">${Number(r.energy_05).toFixed(4)}</td>
      <td class="mono">${Number(r.wis).toFixed(4)}</td>
      <td class="mono">${Number(r.log_score).toFixed(4)}</td>
      <td class="mono ${amceVal > 0.05 ? 'cov-bad' : 'cov-ok'}">${amceVal.toFixed(4)}</td>
      <td class="mono ${r.wsc90 < 0.72 ? 'cov-bad' : 'cov-ok'}">${(r.wsc90 * 100).toFixed(1)}%</td>
      <td class="mono">${Number(r.mcb).toFixed(4)}</td>
      <td class="mono">${Number(r.dsc).toFixed(4)}</td>
      <td>${paretoHtml}</td>
      <td class="mono">${Number(r.wall_sec).toFixed(1)}s</td>
    </tr>`;
  }).join('');

  thead.querySelectorAll('th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const k = th.dataset.sort;
      if (state.sortKey === k) {
        state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortKey = k;
        state.sortDir = (k === 'wsc90' || k === 'dsc' || k === 'cov90') ? 'desc' : 'asc';
      }
      renderFMTabularLeaderboard();
    });
  });
  tbody.querySelectorAll('tr[data-tfm-row]').forEach(tr => {
    tr.addEventListener('click', () => {
      state.tfmSelected = tr.dataset.tfmRow;
      renderFMTabularLeaderboard();
      renderTFMMcbDsc();
      renderTFMPareto();
    });
  });
}

function renderTFMPareto() {
  const el = document.getElementById('tfm-pareto-chart');
  if (!el || !FM_TABULAR_DATA || typeof Plotly === 'undefined') return;
  const rows = FM_TABULAR_DATA.leaderboard || [];
  const isMobT = (el.clientWidth || window.innerWidth) < 560;
  const yLabels = {
    crps: isMobT ? 'Mean CRPS ↓' : 'Mean CRPS ↓ (20 OpenML Datasets)',
    energy_05: isMobT ? 'Energy β=0.5 ↓' : 'Mean Energy Score β=0.5 ↓ (Heavy-Tail Sensitive)',
    wis: isMobT ? 'Mean WIS ↓' : 'Mean Weighted Interval Score (WIS) ↓',
    log_score: isMobT ? 'Neg Log Score ↓' : 'Mean Negative Log Score (NLL) ↓',
    cde: isMobT ? 'Mean CDE ↓' : 'Mean Conditional Density Error (CDE) ↓',
  };
  const xLabel = state.tfmX === 'wsc90'
    ? (isMobT ? 'WSC90 Gap ↓' : 'Worst-Slab Undercoverage Gap (max(0, 0.90 − WSC90)) ↓')
    : (isMobT ? 'Fold AMCE ↓' : 'Mean Fold-Level AMCE ↓ (Lower = Better Calibrated)');
  const getX = r => (state.tfmX === 'wsc90' ? Math.max(0, 0.90 - r.wsc90) : r.amce);
  const getY = r => r[state.tfmY];
  const pKey = `${state.tfmX}__${state.tfmY}`;

  // Group traces by paradigm for clean legend
  const byFam = {};
  rows.forEach(r => {
    const f = r.family || 'other';
    if (!byFam[f]) byFam[f] = [];
    byFam[f].push(r);
  });

  const traces = [];
  const pPts = rows.filter(r => r.pareto && r.pareto[pKey]).sort((a, b) => getX(a) - getX(b));
  if (pPts.length >= 2) {
    traces.push({
      x: pPts.map(getX),
      y: pPts.map(getY),
      mode: 'lines',
      name: '2D Pareto Frontier',
      line: { color: '#10b981', width: 2.2, dash: 'dash' },
      hoverinfo: 'skip',
    });
  }

  // Label Pareto frontier + selected point using non-overlapping leader-line annotations (ZERO text collisions!)
  const paretoIds = new Set(pPts.map(r => r.method));
  Object.entries(byFam).forEach(([fam, fRows]) => {
    const st = TFM_FAM_STYLE[fam] || { color: '#94a3b8', symbol: 'circle', tag: fam };
    traces.push({
      x: fRows.map(getX),
      y: fRows.map(getY),
      customdata: fRows.map(r => [r.method, r.crps, r.energy_05, r.wis, r.log_score, r.amce, (r.wsc90 * 100).toFixed(1), r.mcb, r.dsc, r.wall_sec, r.pareto && r.pareto[pKey] ? '★ PARETO' : 'Dominated', r.label || r.method]),
      mode: 'markers',
      name: st.tag,
      marker: {
        size: fRows.map(r => (r.method === state.tfmSelected ? 17 : (r.pareto && r.pareto[pKey] ? 13 : 10))),
        color: st.color,
        symbol: st.symbol,
        line: {
          color: fRows.map(r => (r.method === state.tfmSelected ? '#ffffff' : '#0f172a')),
          width: fRows.map(r => (r.method === state.tfmSelected ? 2.5 : 1.5)),
        },
      },
      hovertemplate:
        '<b>%{customdata[11]}</b> (%{customdata[10]})<br>' +
        'CRPS: %{customdata[1]:.4f} · Energy β=0.5: %{customdata[2]:.4f}<br>' +
        'WIS: %{customdata[3]:.4f} · Log Score: %{customdata[4]:.4f}<br>' +
        'Fold AMCE: %{customdata[5]:.4f} · WSC90: %{customdata[6]}%<br>' +
        'MCB: %{customdata[7]:.4f} · DSC: %{customdata[8]:.4f} · Time: %{customdata[9]:.1f}s' +
        '<extra></extra>',
    });
  });

  const allX = rows.map(getX).filter(Number.isFinite);
  const allY = rows.map(getY).filter(Number.isFinite);
  const xMax = allX.length ? Math.max(...allX) : 0.05;
  const yMin = allY.length ? Math.min(...allY) : 0;
  const yMax = allY.length ? Math.max(...allY) : 1;
  const yPad = (yMax - yMin) * 0.20 || 0.05;

  const tfmAnns = [{
    x: 0.02, y: 0.04, xref: 'paper', yref: 'paper',
    text: isMobT ? '↙ Ideal corner' : '↙ Ideal corner: Lower AMCE + Lower Proper Score',
    showarrow: false, font: { size: isMobT ? 9.5 : 11, color: '#10b981' },
    bgcolor: 'rgba(16,185,129,0.10)', bordercolor: 'rgba(16,185,129,0.35)', borderpad: 4,
  }];
  if (!isMobT) {
    // Stagger top Pareto points upward into open space with explicit non-overlapping offsets
    const offsets = [[95, -72], [115, -42], [105, -14], [-58, -38]];
    pPts.slice(0, 4).forEach((r, idx) => {
      const [ax, ay] = offsets[idx % offsets.length];
      tfmAnns.push({
        x: getX(r), y: getY(r), xref: 'x', yref: 'y',
        text: (r.label || r.method).replace('pyconformal ', '').replace(' (Zero-Shot)', ''),
        showarrow: true, arrowhead: 0, arrowwidth: 1, arrowcolor: 'rgba(148,163,184,0.65)',
        ax, ay,
        font: { size: 10, color: '#e2e8f0', family: 'Inter, sans-serif' },
        bgcolor: 'rgba(15,23,42,0.78)', borderpad: 2,
      });
    });
  }

  const layout = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(15,23,42,0.55)',
    font: { color: '#e2e8f0', family: 'Inter, sans-serif', size: isMobT ? 10.5 : 12 },
    margin: { t: isMobT ? 58 : 44, r: isMobT ? 16 : 28, b: 52, l: isMobT ? 50 : 68 },
    xaxis: { title: xLabel, range: [-xMax * 0.06, xMax * 1.18], gridcolor: 'rgba(148,163,184,0.14)', zeroline: false },
    yaxis: { title: yLabels[state.tfmY] || state.tfmY, range: [yMin - yPad, yMax + yPad], gridcolor: 'rgba(148,163,184,0.14)', zeroline: false },
    legend: { orientation: 'h', y: 1.03, yanchor: 'bottom', x: 0, xanchor: 'left', font: { size: isMobT ? 9.5 : 10.5 } },
    hovermode: 'closest',
    annotations: tfmAnns,
  };
  Plotly.newPlot(el, traces, layout, { responsive: true, displaylogo: false });
  if (el.on) {
    el.on('plotly_click', ev => {
      if (ev && ev.points && ev.points[0] && ev.points[0].customdata) {
        state.tfmSelected = ev.points[0].customdata[0];
        renderTFMPareto();
        renderTFMMcbDsc();
        if (state.track === 'track_tfm') renderFMTabularLeaderboard();
      }
    });
  }
}

function shortTfmLabel(r) {
  const map = {
    TabICLv2_ZeroShot: 'TabICL v2 (ZS)',
    TabICLv2_CQR: 'TabICL v2 + CQR',
    TabICLv2_DCP: 'TabICL v2 + DCP',
    TabPFNv2_DCP: 'TabPFN v2 + DCP',
    TabPFNv2_CQR: 'TabPFN v2 + CQR',
    TabPFNv2_ZeroShot: 'TabPFN v2 (ZS)',
    TabPFNv2_FT_Energy05: 'TabPFN FT Energy',
    TabPFNv2_FT_CRPS: 'TabPFN FT CRPS',
    TabPFNv2_FT_LogScore: 'TabPFN FT LogS',
    CatBoost_crepes_MondrianCPS: 'CatBoost Mondrian',
    CatBoost_crepes_DiffCPS: 'CatBoost Diff-CPS',
    CatBoost_MQ_CQR: 'CatBoost MQ + CQR',
    LightGBM_MQ_CQR: 'LightGBM MQ + CQR',
    CatBoost_MQ_Raw: 'CatBoost MQ Raw',
    LightGBM_MQ_Raw: 'LightGBM MQ Raw',
    QuantileForest_CQR: 'QRF + CQR',
    QuantileForest_Raw: 'QRF Raw',
  };
  return map[r.method] || (r.label || r.method).replace('pyconformal ', '').replace(' (Zero-Shot)', '').slice(0, 18);
}

function renderTFMMcbDsc() {
  const el = document.getElementById('tfm-mcb-dsc-chart');
  if (!el || !FM_TABULAR_DATA || typeof Plotly === 'undefined') return;
  const rows = [...(FM_TABULAR_DATA.leaderboard || [])].sort((a, b) => a.crps - b.crps);
  const isMobM = (el.clientWidth || window.innerWidth) < 560;
  const labels = rows.map(r => {
    const short = isMobM ? shortTfmLabel(r) : (r.label || r.method);
    return r.method === state.tfmSelected ? `★ ${short}` : short;
  });
  // Plot both MCB and DSC cleanly on ONE shared horizontal axis (grouped bars) so ZERO bars ever protrude outside .nsewdrag!
  const traces = [
    {
      y: labels,
      x: rows.map(r => r.mcb),
      name: isMobM ? 'MCB ↓' : 'MCB (Miscalibration Penalty ↓)',
      type: 'bar',
      orientation: 'h',
      cliponaxis: true,
      marker: { color: rows.map(r => (r.method === state.tfmSelected ? '#fb7185' : 'rgba(244,63,94,0.82)')) },
      hovertemplate: '<b>%{y}</b><br>MCB (lower = better): %{x:.5f}<extra></extra>',
    },
    {
      y: labels,
      x: rows.map(r => r.dsc),
      name: isMobM ? 'DSC ↑' : 'DSC (Discrimination Skill ↑)',
      type: 'bar',
      orientation: 'h',
      cliponaxis: true,
      marker: { color: rows.map(r => (r.method === state.tfmSelected ? '#34d399' : 'rgba(16,185,129,0.78)')) },
      hovertemplate: '<b>%{y}</b><br>DSC (higher = better): %{x:.5f}<extra></extra>',
    },
  ];
  const minMcbDsc = Math.min(0, ...rows.map(r => Math.min(r.mcb || 0, r.dsc || 0)));
  const maxVal = Math.max(...rows.map(r => Math.max(r.mcb || 0, r.dsc || 0)), 0.01);
  const layout = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(15,23,42,0.55)',
    font: { color: '#e2e8f0', family: 'Inter, sans-serif', size: isMobM ? 10 : 11 },
    barmode: 'group',
    margin: { t: isMobM ? 54 : 44, r: 16, b: 44, l: isMobM ? 132 : 195 },
    yaxis: { range: [labels.length - 0.35, -0.65], gridcolor: 'rgba(148,163,184,0.10)', tickfont: { size: isMobM ? 9.5 : 10.5 } },
    xaxis: { title: isMobM ? 'MCB ↓ / DSC ↑' : 'MCB ↓ (Coral) vs. DSC ↑ (Emerald)', range: [minMcbDsc < 0 ? minMcbDsc * 1.15 : 0, maxVal * 1.12], gridcolor: 'rgba(148,163,184,0.12)' },
    legend: { orientation: 'h', y: 1.03, yanchor: 'bottom', x: 0, xanchor: 'left', font: { size: isMobM ? 9.5 : 10.5 } },
  };
  Plotly.newPlot(el, traces, layout, { responsive: true, displaylogo: false });
}

function renderTFMStress() {
  const el = document.getElementById('tfm-stress-chart');
  const note = document.getElementById('tfm-stress-note');
  if (!el || !FM_TABULAR_DATA || typeof Plotly === 'undefined') return;
  const st = (FM_TABULAR_DATA.stress_regimes || {})[state.tfmStress];
  if (!st || !st.rows) return;
  const rows = [...st.rows].sort((a, b) => a.crps - b.crps);
  const isMobS = (el.clientWidth || window.innerWidth) < 560;
  const noteMap = {
    stress_bimodal_r_dep_x: '<strong>Bimodal R ⊥̸ X Stress Test:</strong> Residual-assumption <code>crepes</code> Diff-CPS inflates 90% width to <code>3.599</code> and collapses worst-slab coverage (<code>WSC90 = 59.1%</code>, <code>CRPS = 0.4919</code>), whereas <code>TabPFN v2 + pyconformal DCP</code> achieves <code>CRPS = 0.4287</code>, <code>AMCE = 0.0218</code>, <code>WSC90 = 80.9%</code>, and HPD-split multimodal sets with <strong>99.3% central-gap exclusion</strong> (length <code>1.225</code>, 2.94× sharper).',
    stress_heteroscedastic_t3: '<strong>Heavy-Tail Heteroscedastic t₃ Stress Test:</strong> Tests tail calibration under heavy-kurtosis student-t₃ shocks with logistic variance shift across all 17 models.',
    stress_localized_skew_var: '<strong>Localized Skew &amp; Variance Shift:</strong> Tests covariate-dependent sign-flipping exponential skew; residual CPS suffers large CRPS degradation compared to conformalized Tabular FMs and quantile conformalizers.',
  };
  if (note) note.innerHTML = noteMap[state.tfmStress] || st.name;

  // Horizontal layout eliminates ALL 80 rotated-x-label collisions across Phone/Tablet/Laptop/Desktop!
  const labels = rows.map(r => (isMobS ? shortTfmLabel(r) : (r.label || r.method)));
  const maxCrps = Math.max(...rows.map(r => r.crps || 0), 0.1);
  const traces = [
    {
      y: labels,
      x: rows.map(r => r.crps),
      name: 'CRPS ↓',
      type: 'bar',
      orientation: 'h',
      cliponaxis: true,
      marker: { color: rows.map(r => (TFM_FAM_STYLE[r.family] || { color: '#38bdf8' }).color) },
      hovertemplate: '<b>%{y}</b><br>CRPS: %{x:.4f}<extra></extra>',
    },
    {
      y: labels,
      x: rows.map(r => r.wsc90),
      name: 'WSC90 ↑ (Target 0.90)',
      type: 'scatter',
      mode: 'markers',
      xaxis: 'x2',
      marker: { size: 8, symbol: 'diamond', color: '#f8fafc', line: { color: '#0f172a', width: 1 } },
      hovertemplate: '<b>%{y}</b><br>WSC90: %{x:.3f}<extra></extra>',
    },
  ];
  const layout = {
    paper_bgcolor: 'rgba(0,0,0,0)',
    plot_bgcolor: 'rgba(15,23,42,0.55)',
    font: { color: '#e2e8f0', family: 'Inter, sans-serif', size: isMobS ? 10 : 11 },
    margin: { t: isMobS ? 72 : 64, r: 18, b: 44, l: isMobS ? 132 : 195 },
    yaxis: { range: [labels.length - 0.35, -0.65], gridcolor: 'rgba(148,163,184,0.10)', tickfont: { size: isMobS ? 9.5 : 10.5 } },
    xaxis: { title: 'CRPS ↓ (Bars)', range: [0, maxCrps * 1.12], gridcolor: 'rgba(148,163,184,0.12)' },
    xaxis2: { title: 'WSC90 ↑ (Diamonds)', overlaying: 'x', side: 'top', range: [0.42, 1.04], showgrid: false, tickfont: { size: 9.5, color: '#cbd5e1' }, titlefont: { size: 10, color: '#cbd5e1' } },
    legend: { orientation: 'h', y: isMobS ? 1.18 : 1.16, yanchor: 'bottom', x: 0, xanchor: 'left', font: { size: isMobS ? 9.5 : 10.5 } },
  };
  Plotly.newPlot(el, traces, layout, { responsive: true, displaylogo: false });
}

function renderMultimodalLeaderboard() {
  const thead = document.getElementById('lb-thead');
  const tbody = document.getElementById('lb-tbody');
  const callout = document.getElementById('track-callout');
  if (!MM_DATA || !thead || !tbody) {
    if (callout) callout.innerHTML = '<strong>Multimodal Tabular Conformal Track:</strong> Loading verified MulTaBench results…';
    return;
  }

  document.querySelectorAll('[data-mm-view]').forEach(btn => {
    if (!btn.dataset.mmBound) {
      btn.dataset.mmBound = '1';
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-mm-view]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        state.mmView = btn.dataset.mmView;
        renderMultimodalLeaderboard();
      });
    }
  });

  const v = state.mmView || 'gbdt_unseen';
  if (v === 'reg4') {
    const rows = MM_DATA.core_4model_regression || [];
    if (callout) {
      callout.innerHTML =
        `<strong>Multimodal Tabular Conformal — 4-Model FM + GBDT Regression (Phase-0 Subset: 3 Reg Datasets × 6 Folds · Full Track: ${MM_DATA.n_core40_datasets || 40} Datasets / ${MM_DATA.total_verified_runs.toLocaleString()} Runs):</strong> ` +
        `<code>pyconformal</code> <code>Multiview_Std</code> boosts worst-slab conditional coverage (<code>WSC90</code>) by <strong>+9.4 to +11.5 pp</strong> across all 4 model families (<code>TabICLv2</code>, <code>TabPFNv2</code>, <code>CatBoost</code>, <code>LightGBM</code>) while simultaneously cutting <code>NormCRPS</code>, <code>NormWIS</code>, and <code>AMCE</code>. ` +
        `Marginal embedding shift audits average <code>AUC = ${MM_DATA.shift_summary.mean_marginal_emb_auc.toFixed(4)}</code> (<code>${MM_DATA.shift_summary.flagged_marginal_count}/${MM_DATA.shift_summary.total_audits}</code> flagged) even as <code>MMView8 + SplitCP</code> undercovers to 86.5–87.2% — motivating score-memorization auditing.`;
    }
    thead.innerHTML = `<tr>
      <th>#</th><th>Model</th><th>View Regime</th><th>Conformal Wrapper</th>
      <th class="num">NormCRPS ↓</th><th class="num">NormWIS ↓</th><th class="num">Cov90 (90%)</th>
      <th class="num">Cov95 (95%)</th><th class="num">WSC90 ↑</th><th class="num">AMCE ↓</th><th class="num">NormWidth90</th>
    </tr>`;
    tbody.innerHTML = rows.map((r, i) => `
      <tr class="${i < 3 ? 'row-mcs' : ''}">
        <td class="num">${i + 1}</td>
        <td><strong>${r.model}</strong></td>
        <td><code>${r.regime}</code></td>
        <td><code>${r.wrapper}</code></td>
        <td class="num"><strong>${r.norm_crps.toFixed(4)}</strong></td>
        <td class="num">${r.norm_wis.toFixed(4)}</td>
        <td class="num">${(r.coverage_90 * 100).toFixed(2)}%</td>
        <td class="num">${(r.coverage_95 * 100).toFixed(2)}%</td>
        <td class="num"><strong>${(r.wsc_90 * 100).toFixed(2)}%</strong></td>
        <td class="num">${r.amce.toFixed(4)}</td>
        <td class="num">${r.norm_width_90.toFixed(3)}</td>
      </tr>`).join('');
  } else if (v === 'cls4') {
    const rows = MM_DATA.core_4model_classification || [];
    if (callout) {
      callout.innerHTML =
        `<strong>Multimodal Tabular Conformal — 4-Model Classification + Venn-Abers (Phase-0 Subset: 3 Cls Datasets × 6 Official Folds):</strong> ` +
        `<code>TabICLv2 + MMView4</code> achieves best accuracy (<code>83.92%</code>), LogLoss (<code>0.3868</code>), Brier (<code>0.2306</code>), and tightest 90% set size (<code>1.130</code> with LAC). ` +
        `<code>pyconformal</code> Venn-Abers slashes overconfident <code>LightGBM MMView4</code> LogLoss by <strong>−27.5%</strong> (<code>0.5659 → 0.4103</code>).`;
    }
    thead.innerHTML = `<tr>
      <th>#</th><th>Model</th><th>View Regime</th><th>Conformal Wrapper</th>
      <th class="num">LogLoss ↓</th><th class="num">Brier ↓</th><th class="num">Accuracy ↑</th>
      <th class="num">Cov90 (90%)</th><th class="num">Cov95 (95%)</th><th class="num">Avg Set Size90 ↓</th>
    </tr>`;
    tbody.innerHTML = rows.map((r, i) => `
      <tr class="${i < 3 ? 'row-mcs' : ''}">
        <td class="num">${i + 1}</td>
        <td><strong>${r.model}</strong></td>
        <td><code>${r.regime}</code></td>
        <td><code>${r.wrapper}</code></td>
        <td class="num"><strong>${r.log_loss.toFixed(4)}</strong></td>
        <td class="num">${r.brier.toFixed(4)}</td>
        <td class="num">${(r.accuracy * 100).toFixed(2)}%</td>
        <td class="num">${(r.coverage_90 * 100).toFixed(2)}%</td>
        <td class="num">${(r.coverage_95 * 100).toFixed(2)}%</td>
        <td class="num">${r.avg_set_size.toFixed(3)}</td>
      </tr>`).join('');
  } else if (v === 'causal') {
    const regRows = (MM_DATA.causal_regime_regression || []).map(r => ({ ...r, task: 'Regression (18 DS)' }));
    const clsRows = (MM_DATA.causal_regime_classification || []).map(r => ({ ...r, task: 'Classification (22 DS)' }));
    const rows = [...regRows, ...clsRows];
    const c40Sh = MM_DATA.core40_shift_summary || { mean_marginal_emb_auc: 0.5006, flagged_marginal_count: 18, total_unique_audits: 1440, spearman_rho_vs_shortfall: 0.0206 };
    if (callout) {
      callout.innerHTML =
        `<strong>Causal Calibration-Split Proof — Core-40 Complete (${MM_DATA.n_core40_datasets || 40}/40 Datasets: ${MM_DATA.n_core40_reg_datasets || 18} Reg + ${MM_DATA.n_core40_cls_datasets || 22} Cls × 6 Official Folds):</strong> ` +
        `Calibrating inside the LoRA-tuned training split (<code>cal_in_train</code>) causes monotonic coverage collapse as tuned views increase (Regression: <code>MMView0 90.0–90.1% → MMView4 89.3–89.4% → MMView8 88.2–88.3%</code>, Holm <code>p = 0.0016 / 0.00037</code>), while marginal embedding shift averages <code>AUC = ${c40Sh.mean_marginal_emb_auc.toFixed(4)}</code> (Spearman <code>ρ = ${c40Sh.spearman_rho_vs_shortfall.toFixed(4)}</code> vs shortfall). ` +
        `Holding calibration strictly outside encoder fine-tuning (<code>cal_unseen</code>) restores exact target coverage across every single arm.`;
    }
    thead.innerHTML = `<tr>
      <th>Task</th><th>Model</th><th>Arm</th><th>Calibration Split</th>
      <th class="num">Cov90 (Target 90%)</th><th class="num">Cov95 (Target 95%)</th><th class="num">90% Shortfall ↓</th><th class="num">Marginal Emb Shift AUC</th>
    </tr>`;
    tbody.innerHTML = rows.map(r => `
      <tr class="${r.cal_regime === 'cal_unseen' ? 'row-mcs' : ''}">
        <td>${r.task}</td>
        <td><strong>${r.model}</strong></td>
        <td><code>${r.arm}</code></td>
        <td><code>${r.cal_regime}</code></td>
        <td class="num"><strong>${(r.cov90 * 100).toFixed(2)}%</strong></td>
        <td class="num">${(r.cov95 * 100).toFixed(2)}%</td>
        <td class="num">${(r.shortfall90 * 100).toFixed(2)} pp</td>
        <td class="num">${r.shift_auc.toFixed(4)}</td>
      </tr>`).join('');
  } else if (v === 'stats') {
    const allTests = MM_DATA.wilcoxon_holm_tests || [];
    const famLabels = {
      RQ1_Causal_Split: 'RQ1 · Causal Split',
      RQ2_Difficulty_Scaler: 'RQ2 · Scaler',
      RQ3_Multiview_Arms: 'RQ3a · Arms',
      RQ3_Venn_Abers: 'RQ3b · Venn-Abers',
      RQ3_CatBoost_vs_LightGBM: 'RQ3c · CB vs LGB',
    };
    const keyTests = allTests.filter(t =>
      (t.family === 'RQ1_Causal_Split' && t.metric === 'cov90') ||
      (t.family === 'RQ2_Difficulty_Scaler' && (t.metric === 'wsc90' || t.metric === 'mcb' || t.metric === 'nwis')) ||
      (t.family === 'RQ3_Multiview_Arms' && ((t.task === 'reg' && t.wrapper === 'MVR_std' && t.metric === 'nwis') || (t.task === 'cls' && t.wrapper === 'VennAbers' && t.metric === 'log_loss'))) ||
      (t.family === 'RQ3_Venn_Abers' && t.metric === 'log_loss') ||
      (t.family === 'RQ3_CatBoost_vs_LightGBM' && (t.metric === 'nwis' || t.metric === 'log_loss'))
    );
    if (callout) {
      callout.innerHTML =
        `<strong>Dataset-Level Wilcoxon Signed-Rank + Holm–Bonferroni Audit (Core-40 · Zero Pseudoreplication · N = 18 Reg / N = 22 Cls):</strong> ` +
        `<code>MMView4</code> &amp; <code>MMView8</code> defeat frozen <code>MMView0</code> on <strong>16–18/18</strong> regression datasets (<code>p_holm ≤ 0.0013</code>) and <strong>22/22</strong> classification datasets (<code>p_holm = 3.4×10⁻⁵</code>); ` +
        `<code>MVR_std</code> cuts Miscalibration (<code>MCB</code>) on <strong>16–18/18</strong> datasets (<code>p_holm ≤ 0.0055</code>) and raises <code>WSC90</code> by <strong>+11.9 to +14.5 pp</strong>; ` +
        `<code>Venn-Abers</code> improves <code>LightGBM</code> LogLoss on <strong>22/22</strong> datasets (<code>p_holm = 5.7×10⁻⁶</code>).`;
    }
    thead.innerHTML = `<tr>
      <th>Hypothesis</th><th>Task</th><th>Model</th><th>Arm / Comparison</th><th>Wrapper</th><th>Metric</th>
      <th class="num">N</th><th class="num">Mean A</th><th class="num">Mean B</th><th class="num">Wins A</th><th class="num">p (Holm)</th>
    </tr>`;
    tbody.innerHTML = keyTests.map(t => `
      <tr class="${t.significant_05 ? 'row-mcs' : ''}">
        <td>${famLabels[t.family] || t.family}</td>
        <td>${t.task.toUpperCase()}</td>
        <td><strong>${t.model}</strong></td>
        <td><code>${t.arm}</code></td>
        <td><code>${t.wrapper}</code></td>
        <td><code>${t.metric}</code></td>
        <td class="num">${t.n_datasets}</td>
        <td class="num">${t.mean_a.toFixed(4)}</td>
        <td class="num">${t.mean_b.toFixed(4)}</td>
        <td class="num">${t.wins_a}/${t.n_datasets}</td>
        <td class="num"><strong>${t.p_holm < 0.001 ? t.p_holm.toExponential(2) : t.p_holm.toFixed(4)}</strong> ${t.significant_05 ? '✓' : ''}</td>
      </tr>`).join('');
  } else {
    const regRows = MM_DATA.unseen_gbdt_regression || [];
    const clsRows = MM_DATA.unseen_gbdt_classification || [];
    if (callout) {
      callout.innerHTML =
        `<strong>Core-40 Unseen-Calibration GBDT Multiview Benchmark (${MM_DATA.n_core40_datasets || 40}/40 Datasets: ${MM_DATA.n_core40_reg_datasets || 18} Reg + ${MM_DATA.n_core40_cls_datasets || 22} Cls × 6 Official Folds · ${(MM_DATA.core40_runs || 8304).toLocaleString()} Runs, <code>cal_unseen</code>):</strong> ` +
        `<code>MMView4</code> &amp; <code>MMView8</code> dominate <code>MMView0</code> on <strong>16–18/18</strong> regression and <strong>22/22</strong> classification datasets (Holm <code>p &lt; 0.001</code>). ` +
        `<code>LightGBM MMView8 + MVR_std</code> leads regression (<code>nWIS = 0.1955</code>, <code>WSC90 = 74.58%</code>, <code>+14.5 pp</code> vs unscaled); ` +
        `<code>CatBoost MMView4 + Venn-Abers</code> achieves lowest classification <code>LogLoss = 0.7004</code> &amp; highest <code>ROC AUC = 0.8837</code>, while <code>Venn-Abers</code> slashes <code>LightGBM MMView4</code> LogLoss by <strong>−22.4%</strong> (<code>0.9087 → 0.7051</code>, 22/22 wins).`;
    }
    thead.innerHTML = `<tr>
      <th>Task</th><th>Model</th><th>Arm</th><th>Wrapper</th>
      <th class="num">Primary Score ↓</th><th class="num">Secondary</th><th class="num">Cov90 (90%)</th><th class="num">WSC90 / SetSize90</th>
    </tr>`;
    const rHtml = regRows.map((r, i) => `
      <tr class="${i < 3 ? 'row-mcs' : ''}">
        <td>Reg (18 DS)</td><td><strong>${r.model}</strong></td><td><code>${r.arm}</code></td><td><code>${r.wrapper}</code></td>
        <td class="num">nWIS <strong>${r.nwis.toFixed(4)}</strong></td>
        <td class="num">nCRPS ${r.ncrps.toFixed(4)}</td>
        <td class="num">${(r.cov90 * 100).toFixed(2)}%</td>
        <td class="num">WSC ${(r.wsc90 * 100).toFixed(2)}%</td>
      </tr>`).join('');
    const cHtml = clsRows.map((r, i) => `
      <tr class="${i < 3 ? 'row-mcs' : ''}">
        <td>Cls (22 DS)</td><td><strong>${r.model}</strong></td><td><code>${r.arm}</code></td><td><code>${r.wrapper}</code></td>
        <td class="num">LL <strong>${r.log_loss.toFixed(4)}</strong></td>
        <td class="num">AUC ${r.roc_auc.toFixed(4)}</td>
        <td class="num">${(r.cov90 * 100).toFixed(2)}%</td>
        <td class="num">Size ${r.avg_set_size90.toFixed(2)}</td>
      </tr>`).join('');
    tbody.innerHTML = rHtml + cHtml;
  }
}

init();
if (!window.__ucfbResizeBound) {
  window.__ucfbResizeBound = true;
  let _ucfbRt = null;
  window.addEventListener('resize', () => {
    clearTimeout(_ucfbRt);
    _ucfbRt = setTimeout(() => {
      if (typeof renderParetoA === 'function' && document.getElementById('pareto-a')?.data) renderParetoA();
      if (typeof renderParetoB === 'function' && document.getElementById('pareto-b')?.data) renderParetoB();
      if (typeof renderFMDumbbell === 'function' && document.getElementById('fm-dumbbell-chart')?.data) renderFMDumbbell();
      if (typeof renderFMPillarHeatmap === 'function' && document.getElementById('fm-pillar-heatmap')?.data) renderFMPillarHeatmap();
      if (typeof renderTFMPareto === 'function' && document.getElementById('tfm-pareto-chart')?.data) renderTFMPareto();
      if (typeof renderTFMMcbDsc === 'function' && document.getElementById('tfm-mcb-dsc-chart')?.data) renderTFMMcbDsc();
      if (typeof renderTFMStress === 'function' && document.getElementById('tfm-stress-chart')?.data) renderTFMStress();
    }, 220);
  });
}
