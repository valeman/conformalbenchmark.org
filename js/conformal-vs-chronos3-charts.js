/* Interactive Plotly Charts: Training-Free Conformal Model vs Amazon Chronos-3-Base
   Strictly verified benchmark outputs across 407 post-cutoff and 743 unified datasets.
   Copyright (c) 2026 Valery Manokhin. */
(function () {
  function getTheme() {
    var html = document.documentElement;
    var isLight = html.getAttribute('data-theme') === 'light' || document.body.classList.contains('theme-light');
    return isLight
      ? {
          bg: 'rgba(0,0,0,0)',
          paper: 'rgba(0,0,0,0)',
          font: '#0f172a',
          muted: '#475569',
          grid: 'rgba(15,23,42,0.10)',
          actual: '#0f172a',
          cepLine: '#059669',
          cepFill: 'rgba(16,185,129,0.22)',
          c3Line: '#dc2626',
          c3Fill: 'rgba(239,68,68,0.16)',
          tfmLine: '#2563eb'
        }
      : {
          bg: 'rgba(0,0,0,0)',
          paper: 'rgba(0,0,0,0)',
          font: '#e2e8f0',
          muted: '#94a3b8',
          grid: 'rgba(148,163,184,0.14)',
          actual: '#f8fafc',
          cepLine: '#10b981',
          cepFill: 'rgba(16,185,129,0.24)',
          c3Line: '#f87171',
          c3Fill: 'rgba(248,113,113,0.18)',
          tfmLine: '#60a5fa'
        };
  }

  function renderAll(data) {
    if (!window.Plotly || !data) return;
    var T = getTheme();
    var cfg = { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['lasso2d', 'select2d'] };
    var pc = data.benchmark_summary.postcutoff_407;

    // 1. Sealed Post-Cutoff 407 Overall Leaderboard
    var el1 = document.getElementById('chart-pc407-overall');
    if (el1) {
      var models = [
        'Chronos-2 +ScaledCQR',
        'TiRex-35M +ScaledCQR',
        'TimesFM-3.0 +ScaledCQR',
        't0-gamma +ScaledCQR',
        'Chronos-3-Base (Raw)',
        'Chronos-3-Base +ScaledCQR',
        'Training-Free Conformal Model'
      ];
      var scores = [
        pc.c2_scqr_rel_wis,
        pc.tirex_scqr_rel_wis,
        pc.tfm3_scqr_rel_wis,
        pc.t0_scqr_rel_wis,
        pc.c3_raw_rel_wis,
        pc.c3_scqr_rel_wis,
        pc.cep_rel_wis
      ];
      var colors = ['#64748b', '#64748b', '#60a5fa', '#818cf8', '#ef4444', '#f97316', '#10b981'];
      var labels = [
        '0.7159',
        '0.6638',
        '0.6433',
        '0.6362',
        '0.6225 (63.9% off >5pp · 1 NaN fault)',
        '0.6072 (16.2% off >5pp)',
        '0.5953  #1 OVERALL (8.4% off · 0 faults · 0 GPU)'
      ];
      window.Plotly.newPlot(el1, [{
        type: 'bar',
        orientation: 'h',
        y: models,
        x: scores,
        marker: { color: colors, line: { width: 0 } },
        text: labels,
        textposition: 'outside',
        cliponaxis: false,
        textfont: { size: 12, color: T.font }
      }], {
        paper_bgcolor: T.paper,
        plot_bgcolor: T.bg,
        font: { color: T.font, family: 'Inter, system-ui, sans-serif', size: 12 },
        margin: { l: 215, r: 230, t: 18, b: 48 },
        xaxis: {
          title: '7-Pillar Relative WIS (Lower Is Better · 407 Post-Cutoff Datasets)',
          range: [0.50, 0.78],
          gridcolor: T.grid,
          zeroline: false
        },
        yaxis: { automargin: true, gridcolor: 'rgba(0,0,0,0)' }
      }, cfg);
    }

    // 2. 7-Pillar Post-Cutoff 407 Breakdown
    var el2 = document.getElementById('chart-pc407-pillars');
    if (el2) {
      var pNames = pc.pillars.map(function (p) { return p.pillar + ' (n=' + p.n + ')'; });
      window.Plotly.newPlot(el2, [
        {
          name: 'Training-Free Conformal Model (#1 Overall)',
          type: 'bar',
          x: pNames,
          y: pc.pillars.map(function (p) { return p.cep; }),
          marker: { color: '#10b981' },
          text: pc.pillars.map(function (p) { return p.cep.toFixed(3); }),
          textposition: 'outside',
          textfont: { size: 11, color: T.font }
        },
        {
          name: 'Amazon Chronos-3-Base +ScaledCQR',
          type: 'bar',
          x: pNames,
          y: pc.pillars.map(function (p) { return p.c3_scqr; }),
          marker: { color: '#f97316' },
          text: pc.pillars.map(function (p) { return p.c3_scqr.toFixed(3); }),
          textposition: 'outside',
          textfont: { size: 11, color: T.font }
        },
        {
          name: 'Google TimesFM-3.0 +ScaledCQR',
          type: 'bar',
          x: pNames,
          y: pc.pillars.map(function (p) { return p.tfm3_scqr; }),
          marker: { color: '#60a5fa' },
          text: pc.pillars.map(function (p) { return p.tfm3_scqr.toFixed(3); }),
          textposition: 'outside',
          textfont: { size: 11, color: T.font }
        }
      ], {
        barmode: 'group',
        paper_bgcolor: T.paper,
        plot_bgcolor: T.bg,
        font: { color: T.font, family: 'Inter, system-ui, sans-serif', size: 12 },
        margin: { l: 55, r: 20, t: 36, b: 92 },
        legend: { orientation: 'h', y: 1.12, x: 0 },
        yaxis: { title: 'Relative WIS (Lower Is Better)', gridcolor: T.grid, range: [0, 1.08] },
        xaxis: { tickangle: -18 }
      }, cfg);
    }

    // 3. Interactive Real-World Forecast Trace Explorer (Dropdown across verified FRED Finance & Macro series)
    var el3 = document.getElementById('chart-trace-explorer');
    var sel = document.getElementById('trace-case-select');
    var kpiEl = document.getElementById('trace-case-kpis');
    if (el3 && data.cases && data.cases.length) {
      if (sel && sel.options.length === 0) {
        data.cases.forEach(function (c, i) {
          var opt = document.createElement('option');
          opt.value = String(i);
          opt.textContent = c.title + ' — Chronos-3 ' + c.metrics.wis_ratio_c3_over_cep.toFixed(2) + '× worse WIS';
          sel.appendChild(opt);
        });
      }

      function plotCase(idx) {
        var c = data.cases[idx] || data.cases[0];
        var m = c.metrics;
        if (kpiEl) {
          kpiEl.innerHTML =
            '<span><strong>Domain:</strong> ' + c.domain + ' (' + c.split + ')</span>' +
            '<span><strong>Conformal WIS:</strong> <strong style="color:#10b981">' + m.cep_rel_wis.toFixed(3) + '</strong> vs Chronos-3 Raw <strong style="color:#f87171">' + m.c3_raw_rel_wis.toFixed(3) + '</strong> (' + m.wis_ratio_c3_over_cep.toFixed(2) + '× worse)</span>' +
            '<span><strong>95% Coverage:</strong> Conformal ' + m.cep_cov95.toFixed(1) + '% vs Chronos-3 Raw ' + m.c3_raw_cov95.toFixed(1) + '%</span>' +
            '<span><strong>Mean 95% Width:</strong> Chronos-3 is <strong>' + m.width_ratio_c3_over_cep.toFixed(2) + '× wider</strong></span>';
        }
        var x = c.steps;
        var traces = [
          {
            name: 'Chronos-3-Base Raw 95% Upper',
            x: x, y: c.c3_hi95, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip'
          },
          {
            name: 'Chronos-3-Base Raw 95% Band (' + m.c3_raw_cov95.toFixed(0) + '% cov · ' + m.width_ratio_c3_over_cep.toFixed(2) + '× width)',
            x: x, y: c.c3_lo95, mode: 'lines', line: { width: 0 },
            fill: 'tonexty', fillcolor: T.c3Fill
          },
          {
            name: 'Chronos-3-Base Raw Median (MASE ' + m.c3_raw_mase.toFixed(2) + ')',
            x: x, y: c.c3_med, mode: 'lines',
            line: { color: T.c3Line, width: 1.8, dash: 'dot' }
          },
          {
            name: 'Training-Free Conformal 95% Upper',
            x: x, y: c.cep_hi95, mode: 'lines', line: { width: 0 }, showlegend: false, hoverinfo: 'skip'
          },
          {
            name: 'Training-Free Conformal 95% Band (' + m.cep_cov95.toFixed(1) + '% cov)',
            x: x, y: c.cep_lo95, mode: 'lines', line: { width: 0 },
            fill: 'tonexty', fillcolor: T.cepFill
          },
          {
            name: 'Training-Free Conformal Median (MASE ' + m.cep_mase.toFixed(2) + ')',
            x: x, y: c.cep_med, mode: 'lines',
            line: { color: T.cepLine, width: 2.2 }
          },
          {
            name: 'Actual Realized Series',
            x: x, y: c.y_true, mode: 'lines+markers',
            line: { color: T.actual, width: 1.8 },
            marker: { size: 3.5, color: T.actual }
          }
        ];
        window.Plotly.newPlot(el3, traces, {
          paper_bgcolor: T.paper,
          plot_bgcolor: T.bg,
          font: { color: T.font, family: 'Inter, system-ui, sans-serif', size: 12 },
          margin: { l: 64, r: 22, t: 36, b: 48 },
          legend: { orientation: 'h', y: 1.15, x: 0 },
          xaxis: { title: 'Out-of-Sample Rolling Test Origin (Strictly Causal 1-Step Ahead)', gridcolor: T.grid },
          yaxis: { title: c.title, gridcolor: T.grid }
        }, cfg);
      }

      plotCase(sel ? parseInt(sel.value || '0', 10) : 0);
      if (sel && !sel._bound) {
        sel._bound = true;
        sel.addEventListener('change', function () {
          plotCase(parseInt(sel.value || '0', 10));
        });
      }
    }

    // 4. Financial Markets Multi-Asset Bar Chart (Commodities, G10 FX, Crypto)
    var el4 = document.getElementById('chart-finance-assets');
    if (el4 && data.benchmark_summary.finance_highlights_ucfb336) {
      var fin = data.benchmark_summary.finance_highlights_ucfb336;
      window.Plotly.newPlot(el4, [
        {
          name: 'Training-Free Conformal Model (WIS)',
          type: 'bar',
          x: fin.map(function (r) { return r.asset; }),
          y: fin.map(function (r) { return r.cep_wis; }),
          marker: { color: '#10b981' },
          text: fin.map(function (r) { return r.cep_wis.toFixed(3) + ' (' + r.gain_pct.toFixed(1) + '%)'; }),
          textposition: 'outside',
          textfont: { size: 11, color: T.font }
        },
        {
          name: 'Amazon Chronos-3-Base +ScaledCQR (WIS)',
          type: 'bar',
          x: fin.map(function (r) { return r.asset; }),
          y: fin.map(function (r) { return r.c3_scqr_wis; }),
          marker: { color: '#f97316' },
          text: fin.map(function (r) { return r.c3_scqr_wis.toFixed(3); }),
          textposition: 'outside',
          textfont: { size: 11, color: T.font }
        }
      ], {
        barmode: 'group',
        paper_bgcolor: T.paper,
        plot_bgcolor: T.bg,
        font: { color: T.font, family: 'Inter, system-ui, sans-serif', size: 12 },
        margin: { l: 55, r: 20, t: 36, b: 96 },
        legend: { orientation: 'h', y: 1.12, x: 0 },
        yaxis: { title: 'Scaled WIS (Lower Is Better)', gridcolor: T.grid },
        xaxis: { tickangle: -20 }
      }, cfg);
    }
  }

  function boot() {
    var root = document.getElementById('chronos3-audit-root');
    var url = (root && root.getAttribute('data-json-url')) || '/data/conformal_vs_chronos3_traces.json';
    fetch(url)
      .then(function (r) { return r.json(); })
      .then(function (data) {
        function waitPlotly() {
          if (window.Plotly) {
            renderAll(data);
            var obs = new MutationObserver(function () { renderAll(data); });
            obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
          } else {
            setTimeout(waitPlotly, 120);
          }
        }
        waitPlotly();
      })
      .catch(function (err) {
        console.error('Failed to load benchmark trace JSON:', err);
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
