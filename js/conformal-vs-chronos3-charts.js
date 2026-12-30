/* Interactive Plotly Charts: Training-Free Conformal Model vs Amazon Chronos-3-Base
   4-Device Responsive Engine (Phone 390px, Tablet 768px, Laptop 1280px, Desktop 1920px).
   Zero overlapping labels, zero protruding bars, synchronized 2-panel high-resolution trace explorer.
   Copyright (c) 2026 Valery Manokhin. */
(function () {
  var _cachedData = null;
  var _activeCaseIdx = 0;

  var ICONS = {
    png: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z"/></svg>',
    cimg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
    li: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z"/></svg>',
    hn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm7.2 10.6V18h1.6v-4.4L16.5 7h-1.8L12 12.1 9.3 7H7.5l3.7 6.6z"/></svg>',
    rd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm5.8 11.4a1.4 1.4 0 0 1 .2.7c0 2.4-2.7 4.4-6 4.4s-6-2-6-4.4a1.4 1.4 0 0 1 .2-.7 1.3 1.3 0 0 1-.8-1.2 1.3 1.3 0 0 1 2.2-.9 7.2 7.2 0 0 1 3.9-1.2l.7-3.4a.4.4 0 0 1 .5-.3l2.4.5a1 1 0 1 1-.2.8l-2-.4-.6 2.8a7.1 7.1 0 0 1 3.9 1.2 1.3 1.3 0 0 1 2.2.9 1.3 1.3 0 0 1-.6 1.2zM9.5 13a1 1 0 1 0 1 1 1 1 0 0 0-1-1zm5 0a1 1 0 1 0 1 1 1 1 0 0 0-1-1zm-4.7 3.1a.4.4 0 0 0 0 .6 3.5 3.5 0 0 0 4.4 0 .4.4 0 1 0-.5-.6 2.7 2.7 0 0 1-3.4 0 .4.4 0 0 0-.5 0z"/></svg>',
    cp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 1H4a2 2 0 0 0-2 2v14h2V3h12V1zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11v14z"/></svg>'
  };

  function getBaseUrl() {
    return 'https://conformalbenchmark.org/conformal-vs-chronos3';
  }

  function getActiveCase() {
    if (!_cachedData || !_cachedData.cases || !_cachedData.cases.length) return null;
    return _cachedData.cases[_activeCaseIdx] || _cachedData.cases[0];
  }

  function getSharePayload(key) {
    var base = getBaseUrl();
    var c = getActiveCase();
    if (key === 'pc407_overall') {
      return {
        label: 'Share Chart',
        title: '407 Post-Cutoff Scoreboard: Training-Free Conformal (#1: 0.5947) vs Amazon Chronos-3 & Google TimesFM-3.0',
        text: 'A training-free conformal model (0 GPU, 0 pretraining, 0 faults) ranks #1 across 407 post-cutoff datasets (0.5947 Rel-WIS vs Amazon Chronos-3 0.6225 Raw / 0.6072 +ScaledCQR & TimesFM-3.0 0.6433). Live chart:',
        url: base + '#chart-pc407-overall-card',
        exportTitle: 'Sealed Post-Cutoff 407 Scoreboard (7 Equal-Weight Domains · Lower Is Better)'
      };
    }
    if (key === 'trace_explorer') {
      var slug = c && c.slug ? c.slug : 'fred_nfci';
      var cTitle = c ? c.title : 'FRED Financial Conditions (NFCI)';
      var wr = c && c.metrics ? c.metrics.width_ratio_c3_over_cep.toFixed(1) : '12.0';
      var wisr = c && c.metrics ? c.metrics.wis_ratio_c3_over_cep.toFixed(2) : '2.09';
      return {
        label: 'Share Trace',
        title: 'Chronos-3 vs Training-Free Conformal on ' + cTitle + ' (' + wr + 'x wider bands)',
        text: 'On live post-cutoff ' + cTitle + ', Amazon Chronos-3 emits ' + wr + 'x wider 95% intervals (' + wisr + 'x worse WIS, 100% bloated coverage) while training-free conformal tracks the series cleanly near 95%:',
        url: base + '?series=' + encodeURIComponent(slug) + '#chart-trace-explorer-card',
        exportTitle: 'Live Forecast Trace: ' + cTitle + ' (Chronos-3 ' + wr + '× Wider 95% Bands)'
      };
    }
    if (key === 'pc407_pillars') {
      return {
        label: 'Share Chart',
        title: '7-Domain Post-Cutoff Breakdown: Training-Free Conformal Wins 5/7 vs Chronos-3 & 6/7 vs TimesFM-3.0',
        text: 'Across 7 real-world domains on 407 post-cutoff datasets, training-free conformal wins 5/7 domains vs Amazon Chronos-3 (Finance, Macro, Retail, Energy, High-Freq) and 6/7 vs Google TimesFM-3.0:',
        url: base + '#chart-pc407-pillars-card',
        exportTitle: 'Seven-Pillar Post-Cutoff Breakdown (Training-Free Conformal vs. Chronos-3 & TimesFM-3.0)'
      };
    }
    if (key === 'finance_assets') {
      return {
        label: 'Share Chart',
        title: 'Live Financial Markets: 14.0% to 25.4% Lower Probabilistic Error vs Amazon Chronos-3',
        text: 'Across Bitcoin, Natural Gas, Silver, Gold & all 5 major G10 FX pairs, training-free conformal cuts out-of-sample probabilistic error (WIS) by 14.0% to 25.4% vs Amazon Chronos-3:',
        url: base + '#chart-finance-assets-card',
        exportTitle: 'Live Financial Markets Head-to-Head (Probabilistic Error Reduction vs. Chronos-3)'
      };
    }
    return {
      label: 'Share Audit',
      title: 'A Training-Free Conformal Model Surpassed Amazon Chronos-3 Across 407 Post-Cutoff Datasets',
      text: 'Zero pretraining. Zero GPU. Zero NaN faults. A training-free conformal model ranks #1 across 407 post-cutoff datasets (0.5947 vs Amazon Chronos-3 0.6225 Raw / 0.6072 +ScCQR & TimesFM-3.0 0.6433) with exact 95.0% coverage:',
      url: base,
      exportTitle: 'Training-Free Conformal vs Amazon Chronos-3 (407 Post-Cutoff Datasets)'
    };
  }

  function withUtm(rawUrl, source, medium) {
    try {
      var u = new URL(rawUrl);
      u.searchParams.set('utm_source', source);
      u.searchParams.set('utm_medium', medium);
      u.searchParams.set('utm_campaign', 'conformal_vs_chronos3');
      return u.toString();
    } catch (e) {
      return rawUrl;
    }
  }

  function renderBrandedPngBlob(chartEl, titleText) {
    return new Promise(function (resolve, reject) {
      if (!window.Plotly || !chartEl) return reject(new Error('Chart unavailable'));
      var w = 1280;
      var h = chartEl.id === 'chart-trace-explorer' ? 740 : 620;
      window.Plotly.toImage(chartEl, { format: 'png', width: w, height: h, scale: 2 })
        .then(function (dataUrl) {
          var img = new Image();
          img.onload = function () {
            var padX = 56;
            var headerH = 112;
            var footerH = 74;
            var cw = img.width + padX * 2;
            var ch = img.height + headerH + footerH;
            var canvas = document.createElement('canvas');
            canvas.width = cw;
            canvas.height = ch;
            var ctx = canvas.getContext('2d');

            // Dark editorial backdrop
            ctx.fillStyle = '#070c18';
            ctx.fillRect(0, 0, cw, ch);

            // Top accent hairline
            var grad = ctx.createLinearGradient(0, 0, cw, 0);
            grad.addColorStop(0, '#10b981');
            grad.addColorStop(1, '#2563eb');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, cw, 10);

            // Header title
            ctx.fillStyle = '#f8fafc';
            ctx.font = '700 34px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillText(titleText, padX, 66, cw - padX * 2);

            // Chart body
            ctx.drawImage(img, padX, headerH);

            // Footer separator & viral source watermark
            ctx.strokeStyle = 'rgba(148,163,184,0.22)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(padX, ch - footerH + 10);
            ctx.lineTo(cw - padX, ch - footerH + 10);
            ctx.stroke();

            ctx.fillStyle = '#94a3b8';
            ctx.font = '500 24px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.fillText('Strictly causal rolling-origin evaluation (cross_learning=False)  ·  Copyright © 2026 Valery Manokhin', padX, ch - 26);

            ctx.fillStyle = '#38bdf8';
            ctx.font = '700 26px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
            ctx.textAlign = 'right';
            ctx.fillText('conformalbenchmark.org/conformal-vs-chronos3', cw - padX, ch - 26);

            canvas.toBlob(function (blob) {
              if (blob) resolve(blob);
              else reject(new Error('toBlob failed'));
            }, 'image/png');
          };
          img.onerror = reject;
          img.src = dataUrl;
        })
        .catch(reject);
    });
  }

  function renderShareBars() {
    var bars = document.querySelectorAll('[data-c3-share]');
    bars.forEach(function (bar) {
      var key = bar.getAttribute('data-c3-share');
      var isHero = key === 'hero';
      var p = getSharePayload(key);
      var medium = isHero ? 'page_share' : 'chart_share';
      var xUrl = withUtm(p.url, 'x', medium);
      var liUrl = withUtm(p.url, 'linkedin', medium);
      var hnUrl = withUtm(p.url, 'hackernews', medium);
      var rdUrl = withUtm(p.url, 'reddit', medium);
      var exportChartId = bar.getAttribute('data-export-chart') || '';
      var exportName = bar.getAttribute('data-export-name') || 'conformal_vs_chronos3_chart';
      if (key === 'trace_explorer') {
        var ac = getActiveCase();
        if (ac && ac.slug) exportName = 'conformal_vs_chronos3_' + ac.slug;
      }

      var html = '';
      if (isHero) {
        html += '<span class="share-label">' + p.label + '</span>';
        html += '<a class="share-btn sh-x" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(p.text) + '&url=' + encodeURIComponent(xUrl) + '" target="_blank" rel="noopener noreferrer" data-sh-net="x">' + ICONS.x + 'Share on X</a>';
        html += '<a class="share-btn sh-li" href="https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(liUrl) + '" target="_blank" rel="noopener noreferrer" data-sh-net="linkedin">' + ICONS.li + 'LinkedIn</a>';
        html += '<a class="share-btn sh-hn" href="https://news.ycombinator.com/submitlink?u=' + encodeURIComponent(hnUrl) + '&t=' + encodeURIComponent(p.title) + '" target="_blank" rel="noopener noreferrer" data-sh-net="hackernews">' + ICONS.hn + 'Hacker News</a>';
        html += '<a class="share-btn sh-rd" href="https://www.reddit.com/submit?url=' + encodeURIComponent(rdUrl) + '&title=' + encodeURIComponent(p.title) + '" target="_blank" rel="noopener noreferrer" data-sh-net="reddit">' + ICONS.rd + 'Reddit</a>';
        html += '<button type="button" class="share-btn sh-cp" data-copy-url="' + p.url + '" data-sh-net="copy_link">' + ICONS.cp + 'Copy Link</button>';
      } else {
        html += '<button type="button" class="share-btn sh-png" data-dl-chart="' + exportChartId + '" data-dl-name="' + exportName + '" title="Download branded Retina @2x PNG with source watermark">' + ICONS.png + 'PNG</button>';
        html += '<button type="button" class="share-btn sh-cimg" data-copy-chart="' + exportChartId + '" data-dl-name="' + exportName + '" title="Copy branded chart image straight to clipboard for X/LinkedIn/slides">' + ICONS.cimg + 'Copy Image</button>';
        html += '<a class="share-btn sh-x" href="https://twitter.com/intent/tweet?text=' + encodeURIComponent(p.text) + '&url=' + encodeURIComponent(xUrl) + '" target="_blank" rel="noopener noreferrer" data-sh-net="x" title="Share this chart on X">' + ICONS.x + 'X</a>';
        html += '<a class="share-btn sh-li" href="https://www.linkedin.com/sharing/share-offsite/?url=' + encodeURIComponent(liUrl) + '" target="_blank" rel="noopener noreferrer" data-sh-net="linkedin" title="Share this chart on LinkedIn">' + ICONS.li + 'LinkedIn</a>';
        html += '<button type="button" class="share-btn sh-cp" data-copy-url="' + p.url + '" data-sh-net="copy_link" title="Copy direct link to this chart">' + ICONS.cp + 'Link</button>';
      }
      bar.innerHTML = html;

      var dlBtn = bar.querySelector('[data-dl-chart]');
      if (dlBtn) {
        dlBtn.addEventListener('click', function () {
          var el = document.getElementById(dlBtn.getAttribute('data-dl-chart'));
          var fname = dlBtn.getAttribute('data-dl-name') + '.png';
          var orig = dlBtn.innerHTML;
          dlBtn.innerHTML = ICONS.png + 'Exporting...';
          renderBrandedPngBlob(el, p.exportTitle)
            .then(function (blob) {
              var objUrl = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = objUrl;
              a.download = fname;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(function () { URL.revokeObjectURL(objUrl); }, 2000);
              dlBtn.innerHTML = ICONS.png + 'Saved ✓';
              if (typeof window.ucfbTrack === 'function') window.ucfbTrack('chart_png_download', 'chronos3:' + key);
              setTimeout(function () { dlBtn.innerHTML = orig; }, 1600);
            })
            .catch(function () {
              dlBtn.innerHTML = orig;
            });
        });
      }

      var cimgBtn = bar.querySelector('[data-copy-chart]');
      if (cimgBtn) {
        cimgBtn.addEventListener('click', function () {
          var el = document.getElementById(cimgBtn.getAttribute('data-copy-chart'));
          var fname = cimgBtn.getAttribute('data-dl-name') + '.png';
          var orig = cimgBtn.innerHTML;
          cimgBtn.innerHTML = ICONS.cimg + 'Copying...';
          renderBrandedPngBlob(el, p.exportTitle)
            .then(function (blob) {
              if (navigator.clipboard && window.ClipboardItem) {
                return navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]).then(function () {
                  cimgBtn.classList.add('copied');
                  cimgBtn.innerHTML = ICONS.cimg + 'Copied ✓';
                  if (typeof window.ucfbTrack === 'function') window.ucfbTrack('chart_png_copy', 'chronos3:' + key);
                  setTimeout(function () {
                    cimgBtn.classList.remove('copied');
                    cimgBtn.innerHTML = orig;
                  }, 1800);
                });
              }
              // Graceful fallback to PNG download
              var objUrl = URL.createObjectURL(blob);
              var a = document.createElement('a');
              a.href = objUrl;
              a.download = fname;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
              setTimeout(function () { URL.revokeObjectURL(objUrl); }, 2000);
              cimgBtn.innerHTML = ICONS.cimg + 'Saved ✓';
              setTimeout(function () { cimgBtn.innerHTML = orig; }, 1600);
            })
            .catch(function () {
              cimgBtn.innerHTML = orig;
            });
        });
      }

      var cpBtn = bar.querySelector('[data-copy-url]');
      if (cpBtn) {
        cpBtn.addEventListener('click', function () {
          var copyTarget = cpBtn.getAttribute('data-copy-url');
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(copyTarget);
          }
          var orig = cpBtn.innerHTML;
          cpBtn.classList.add('copied');
          cpBtn.innerHTML = ICONS.cp + 'Copied ✓';
          if (typeof window.ucfbTrack === 'function') window.ucfbTrack('share_click', 'chronos3:' + key + ':copy_link');
          setTimeout(function () {
            cpBtn.classList.remove('copied');
            cpBtn.innerHTML = orig;
          }, 1600);
        });
      }

      bar.querySelectorAll('a[data-sh-net]').forEach(function (a) {
        a.addEventListener('click', function () {
          if (typeof window.ucfbTrack === 'function') window.ucfbTrack('share_click', 'chronos3:' + key + ':' + a.getAttribute('data-sh-net'));
        });
      });
    });
  }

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
          cepFill: 'rgba(16,185,129,0.28)',
          c3Line: '#dc2626',
          c3Fill: 'rgba(239,68,68,0.18)',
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
          cepFill: 'rgba(16,185,129,0.32)',
          c3Line: '#f87171',
          c3Fill: 'rgba(248,113,113,0.18)',
          tfmLine: '#60a5fa'
        };
  }

  function shortPillar(name, isMob) {
    var mapFull = {
      'P1 Energy & Weather': 'P1 Energy & Weather',
      'P2 Mobility & Traffic': 'P2 Mobility & Traffic',
      'P3 Macro & Classic': 'P3 Macro & Classic',
      'P4 Retail & Health': 'P4 Retail & Health',
      'P5 Cloud & IoT': 'P5 Cloud & IoT',
      'P6 High-Freq Telemetry': 'P6 High-Freq',
      'P7 Multi-Asset Finance': 'P7 Finance'
    };
    var mapMob = {
      'P1 Energy & Weather': 'P1 Energy',
      'P2 Mobility & Traffic': 'P2 Mobility',
      'P3 Macro & Classic': 'P3 Macro',
      'P4 Retail & Health': 'P4 Retail',
      'P5 Cloud & IoT': 'P5 Cloud',
      'P6 High-Freq Telemetry': 'P6 High-Freq',
      'P7 Multi-Asset Finance': 'P7 Finance'
    };
    return (isMob ? mapMob[name] : mapFull[name]) || name;
  }

  function shortAsset(name, isMob) {
    if (!isMob) return name;
    return name
      .replace('US Natural Gas ETF (UNG)', 'Nat Gas (UNG)')
      .replace('iShares Silver Trust (SLV)', 'Silver (SLV)')
      .replace('SPDR Gold Shares (GLD)', 'Gold (GLD)')
      .replace('Bitcoin Daily (BTC)', 'Bitcoin (BTC)')
      .replace(' Spot FX', '');
  }

  function renderAll(data) {
    if (!window.Plotly || !data) return;
    _cachedData = data;
    var T = getTheme();
    var vw = window.innerWidth || 1280;
    var isMob = vw < 620;
    var isTab = vw >= 620 && vw < 1024;
    var cfg = { responsive: true, displaylogo: false, modeBarButtonsToRemove: ['lasso2d', 'select2d', 'autoScale2d'] };
    var pc = data.benchmark_summary.postcutoff_407;

    // -----------------------------------------------------------------------
    // 1. Sealed Post-Cutoff 407 Overall Leaderboard (Horizontal Bar, base=0.50 -> ZERO bar protrusion!)
    // -----------------------------------------------------------------------
    var el1 = document.getElementById('chart-pc407-overall');
    if (el1) {
      el1.style.height = isMob ? '360px' : '380px';
      var baseX = 0.50;
      var models = isMob
        ? [
            'Chronos-2 +SCQR',
            'TiRex-35M +SCQR',
            'TimesFM-3.0 +SCQR',
            't0-gamma +SCQR',
            'Chronos-3 (Raw)',
            'Chronos-3 +SCQR',
            'Conformal (#1)'
          ]
        : [
            'Chronos-2 +ScaledCQR',
            'TiRex-35M +ScaledCQR',
            'TimesFM-3.0 +ScaledCQR',
            't0-gamma +ScaledCQR',
            'Chronos-3-Base (Raw)',
            'Chronos-3-Base +ScaledCQR',
            'Training-Free Conformal'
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
      var labels = isMob
        ? scores.map(function (v, i) { return i === 6 ? v.toFixed(4) + ' ★' : v.toFixed(4); })
        : [
            pc.c2_scqr_rel_wis.toFixed(4),
            pc.tirex_scqr_rel_wis.toFixed(4),
            pc.tfm3_scqr_rel_wis.toFixed(4),
            pc.t0_scqr_rel_wis.toFixed(4),
            pc.c3_raw_rel_wis.toFixed(4) + ' (63.9% off)',
            pc.c3_scqr_rel_wis.toFixed(4) + ' (16.2% off)',
            pc.cep_rel_wis.toFixed(4) + ' ★ #1 (' + pc.cep_off5pp.toFixed(1) + '% off · 0 GPU)'
          ];
      var hoverInfo = [
        'Chronos-2 +ScaledCQR: ' + pc.c2_scqr_rel_wis.toFixed(4) + ' rel WIS',
        'TiRex-35M +ScaledCQR: ' + pc.tirex_scqr_rel_wis.toFixed(4) + ' rel WIS',
        'Google TimesFM-3.0 +ScaledCQR: ' + pc.tfm3_scqr_rel_wis.toFixed(4) + ' rel WIS',
        't0-gamma 256M +ScaledCQR: ' + pc.t0_scqr_rel_wis.toFixed(4) + ' rel WIS',
        'Amazon Chronos-3-Base (Raw): ' + pc.c3_raw_rel_wis.toFixed(4) + ' rel WIS · 63.9% off >5pp · 1 NaN fault',
        'Amazon Chronos-3-Base +ScaledCQR: ' + pc.c3_scqr_rel_wis.toFixed(4) + ' rel WIS · 16.2% off >5pp · 1 NaN fault',
        'Training-Free Conformal Model (#1 Overall): ' + pc.cep_rel_wis.toFixed(4) + ' rel WIS · 95.0% cov · ' + pc.cep_off5pp.toFixed(1) + '% off · 0 faults · 0 GPU'
      ];
      window.Plotly.newPlot(el1, [{
        type: 'bar',
        orientation: 'h',
        y: models,
        base: scores.map(function () { return baseX; }),
        x: scores.map(function (v) { return Math.max(0.005, v - baseX); }),
        marker: { color: colors, line: { width: 0 } },
        text: labels,
        textposition: 'outside',
        cliponaxis: true,
        textfont: { size: isMob ? 10.5 : 11.5, color: T.font },
        customdata: hoverInfo,
        hovertemplate: '<b>%{customdata}</b><extra></extra>'
      }], {
        paper_bgcolor: T.paper,
        plot_bgcolor: T.bg,
        font: { color: T.font, family: 'Inter, system-ui, sans-serif', size: isMob ? 10.5 : 12 },
        margin: { l: isMob ? 128 : 196, r: isMob ? 16 : 24, t: 16, b: 48 },
        xaxis: {
          title: { text: isMob ? '7-Pillar Rel WIS (Lower = Better)' : '7-Pillar Relative WIS (Lower Is Better · 407 Post-Cutoff Datasets)', font: { size: isMob ? 10.5 : 12 } },
          range: [baseX, isMob ? 0.785 : 0.855],
          tickvals: isMob ? [0.50, 0.60, 0.70] : [0.50, 0.55, 0.60, 0.65, 0.70, 0.75, 0.80],
          gridcolor: T.grid,
          zeroline: false
        },
        yaxis: { automargin: false, gridcolor: 'rgba(0,0,0,0)', tickfont: { size: isMob ? 10 : 11.5 } }
      }, cfg);
    }

    // -----------------------------------------------------------------------
    // 2. 7-Pillar Post-Cutoff 407 Breakdown (Clean Horizontal Grouped Bars — ZERO overlap!)
    // -----------------------------------------------------------------------
    var el2 = document.getElementById('chart-pc407-pillars');
    if (el2) {
      el2.style.height = isMob ? '450px' : '460px';
      var pillarsRev = pc.pillars.slice().reverse();
      var pNames = pillarsRev.map(function (p) { return shortPillar(p.pillar, isMob); });
      var showBarText = !isMob && !isTab;
      window.Plotly.newPlot(el2, [
        {
          name: isMob ? 'TimesFM-3.0' : 'Google TimesFM-3.0 +ScaledCQR',
          type: 'bar',
          orientation: 'h',
          y: pNames,
          x: pillarsRev.map(function (p) { return p.tfm3_scqr; }),
          marker: { color: '#60a5fa' },
          text: showBarText ? pillarsRev.map(function (p) { return p.tfm3_scqr.toFixed(3); }) : undefined,
          textposition: showBarText ? 'outside' : 'none',
          cliponaxis: true,
          textfont: { size: 10, color: T.muted },
          hovertemplate: '<b>%{y}</b><br>TimesFM-3.0 +ScaledCQR: <b>%{x:.4f}</b><extra></extra>'
        },
        {
          name: isMob ? 'Chronos-3' : 'Amazon Chronos-3-Base +ScaledCQR',
          type: 'bar',
          orientation: 'h',
          y: pNames,
          x: pillarsRev.map(function (p) { return p.c3_scqr; }),
          marker: { color: '#f97316' },
          text: showBarText ? pillarsRev.map(function (p) { return p.c3_scqr.toFixed(3); }) : undefined,
          textposition: showBarText ? 'outside' : 'none',
          cliponaxis: true,
          textfont: { size: 10, color: T.muted },
          hovertemplate: '<b>%{y}</b><br>Chronos-3-Base +ScaledCQR: <b>%{x:.4f}</b><extra></extra>'
        },
        {
          name: isMob ? 'Conformal (#1)' : 'Training-Free Conformal (#1 Overall)',
          type: 'bar',
          orientation: 'h',
          y: pNames,
          x: pillarsRev.map(function (p) { return p.cep; }),
          marker: { color: '#10b981' },
          text: showBarText ? pillarsRev.map(function (p) { return p.cep.toFixed(3); }) : undefined,
          textposition: showBarText ? 'outside' : 'none',
          cliponaxis: true,
          textfont: { size: 10.5, color: '#34d399' },
          hovertemplate: '<b>%{y}</b><br>Training-Free Conformal: <b>%{x:.4f}</b><extra></extra>'
        }
      ], {
        barmode: 'group',
        bargap: 0.22,
        bargroupgap: 0.08,
        paper_bgcolor: T.paper,
        plot_bgcolor: T.bg,
        font: { color: T.font, family: 'Inter, system-ui, sans-serif', size: isMob ? 10.5 : 12 },
        margin: { l: isMob ? 94 : 158, r: isMob ? 16 : 24, t: isMob ? 64 : 52, b: 48 },
        legend: {
          orientation: 'h',
          x: 0, xanchor: 'left',
          y: 1.03, yanchor: 'bottom',
          traceorder: 'reversed',
          font: { size: isMob ? 10 : 11.5 }
        },
        xaxis: {
          title: { text: isMob ? 'Rel WIS (Lower = Better)' : 'Relative WIS (Lower Is Better · 407 Post-Cutoff Datasets)', font: { size: isMob ? 10.5 : 12 } },
          range: [0, 1.12],
          tickvals: [0, 0.2, 0.4, 0.6, 0.8, 1.0],
          gridcolor: T.grid,
          zeroline: false
        },
        yaxis: { gridcolor: 'rgba(0,0,0,0)', tickfont: { size: isMob ? 10 : 11.5 } }
      }, cfg);
    }

    // -----------------------------------------------------------------------
    // 3. High-Resolution 2-Panel Synchronized Forecast Trace Explorer
    //    Top Panel: Forecast Trajectory + 95% Bands (Zoomed tight to data)
    //    Bottom Panel: Step-by-Step 95% Interval Width (Makes 5x–12x Chronos-3 bloat unmistakable!)
    // -----------------------------------------------------------------------
    var el3 = document.getElementById('chart-trace-explorer');
    var sel = document.getElementById('trace-case-select');
    var kpiEl = document.getElementById('trace-case-kpis');
    if (el3 && data.cases && data.cases.length) {
      el3.style.height = isMob ? '540px' : '540px';
      if (sel && sel.options.length === 0) {
        data.cases.forEach(function (c, i) {
          var opt = document.createElement('option');
          opt.value = String(i);
          opt.textContent = c.title + ' — Chronos-3 ' + c.metrics.width_ratio_c3_over_cep.toFixed(1) + '× wider bands · ' + c.metrics.wis_ratio_c3_over_cep.toFixed(2) + '× worse WIS';
          sel.appendChild(opt);
        });
        // Deep-link restoration: honor ?series=<slug> if shared directly
        try {
          var params = new URLSearchParams(window.location.search);
          var reqSlug = params.get('series');
          if (reqSlug) {
            for (var si = 0; si < data.cases.length; si++) {
              if (data.cases[si].slug === reqSlug) {
                sel.value = String(si);
                _activeCaseIdx = si;
                break;
              }
            }
          }
        } catch (e) {}
      }

      function plotCase(idx) {
        _activeCaseIdx = idx;
        var c = data.cases[idx] || data.cases[0];
        renderShareBars();
        var m = c.metrics;
        if (kpiEl) {
          kpiEl.innerHTML =
            '<span><strong>Domain:</strong> ' + c.domain + '</span>' +
            '<span><strong>Conformal WIS:</strong> <strong style="color:#10b981">' + m.cep_rel_wis.toFixed(3) + '</strong> vs Chronos-3 <strong style="color:#f87171">' + m.c3_raw_rel_wis.toFixed(3) + '</strong> (' + m.wis_ratio_c3_over_cep.toFixed(2) + '× worse)</span>' +
            '<span><strong>95% Coverage:</strong> Conformal <strong>' + m.cep_cov95.toFixed(1) + '%</strong> vs Chronos-3 <strong>' + m.c3_raw_cov95.toFixed(1) + '%</strong></span>' +
            '<span><strong>95% Band Width:</strong> Chronos-3 is <strong style="color:#f87171">' + m.width_ratio_c3_over_cep.toFixed(1) + '× wider</strong></span>';
        }
        var x = c.steps;
        var c3Width = c.c3_hi95.map(function (hi, i) { return Math.max(0, hi - c.c3_lo95[i]); });
        var cepWidth = c.cep_hi95.map(function (hi, i) { return Math.max(0, hi - c.cep_lo95[i]); });
        var maxW = Math.max.apply(null, c3Width.concat(cepWidth)) || 1;
        var titleKey = c.title || '';
        var shortYTitle = titleKey.indexOf('DGS3MO') >= 0 ? '3M Treasury (%)'
          : titleKey.indexOf('NFCI') >= 0 ? 'Chicago Fed NFCI'
          : titleKey.indexOf('T10Y2Y') >= 0 ? '10Y–2Y Spread (%)'
          : titleKey.indexOf('CPIAUCSL') >= 0 ? 'US CPI Index'
          : titleKey.indexOf('CSUSHPINSA') >= 0 ? 'Case-Shiller Index'
          : titleKey.replace(/\s*\([^)]*\)/g, '').slice(0, 20);

        var traces = [
          // Top panel: 95% bands + medians + actual
          {
            name: 'Chronos-3 Upper',
            x: x, y: c.c3_hi95, mode: 'lines', line: { width: 0 },
            showlegend: false, hoverinfo: 'skip', xaxis: 'x', yaxis: 'y'
          },
          {
            name: isMob ? 'Chronos-3 95%' : 'Chronos-3 Raw 95% Band (' + m.width_ratio_c3_over_cep.toFixed(1) + '× width)',
            x: x, y: c.c3_lo95, mode: 'lines', line: { color: 'rgba(248,113,113,0.45)', width: 1 },
            fill: 'tonexty', fillcolor: T.c3Fill, xaxis: 'x', yaxis: 'y',
            hovertemplate: 'Origin %{x}<br>Chronos-3 95% Lo: %{y:.4g}<extra></extra>'
          },
          {
            name: 'Conformal Upper',
            x: x, y: c.cep_hi95, mode: 'lines', line: { width: 0 },
            showlegend: false, hoverinfo: 'skip', xaxis: 'x', yaxis: 'y'
          },
          {
            name: isMob ? 'Conformal 95%' : 'Conformal 95% Band (' + m.cep_cov95.toFixed(1) + '% cov)',
            x: x, y: c.cep_lo95, mode: 'lines', line: { color: 'rgba(16,185,129,0.65)', width: 1 },
            fill: 'tonexty', fillcolor: T.cepFill, xaxis: 'x', yaxis: 'y',
            hovertemplate: 'Origin %{x}<br>Conformal 95% Lo: %{y:.4g}<extra></extra>'
          },
          {
            name: isMob ? 'Chronos-3 Med' : 'Chronos-3 Median',
            x: x, y: c.c3_med, mode: 'lines',
            line: { color: T.c3Line, width: 1.8, dash: 'dot' }, xaxis: 'x', yaxis: 'y',
            hovertemplate: 'Origin %{x}<br>Chronos-3 Median: %{y:.4g}<extra></extra>'
          },
          {
            name: isMob ? 'Conformal Med' : 'Conformal Median',
            x: x, y: c.cep_med, mode: 'lines',
            line: { color: T.cepLine, width: 2.2 }, xaxis: 'x', yaxis: 'y',
            hovertemplate: 'Origin %{x}<br>Conformal Median: %{y:.4g}<extra></extra>'
          },
          {
            name: 'Actual',
            x: x, y: c.y_true, mode: 'lines+markers',
            line: { color: T.actual, width: 1.8 },
            marker: { size: 3.5, color: T.actual }, xaxis: 'x', yaxis: 'y',
            hovertemplate: 'Origin %{x}<br>Actual: %{y:.4g}<extra></extra>'
          },
          // Bottom panel: Direct 95% Interval Width Comparison (makes bloat crystal clear!)
          {
            name: 'Chronos-3 Width',
            x: x, y: c3Width, mode: 'lines',
            line: { color: T.c3Line, width: 2 },
            fill: 'tozeroy', fillcolor: T.c3Fill,
            showlegend: false, xaxis: 'x2', yaxis: 'y2',
            hovertemplate: 'Origin %{x}<br>Chronos-3 95% Width: <b>%{y:.4g}</b><extra></extra>'
          },
          {
            name: 'Conformal Width',
            x: x, y: cepWidth, mode: 'lines',
            line: { color: T.cepLine, width: 2.2 },
            fill: 'tozeroy', fillcolor: T.cepFill,
            showlegend: false, xaxis: 'x2', yaxis: 'y2',
            hovertemplate: 'Origin %{x}<br>Conformal 95% Width: <b>%{y:.4g}</b><extra></extra>'
          }
        ];

        window.Plotly.newPlot(el3, traces, {
          paper_bgcolor: T.paper,
          plot_bgcolor: T.bg,
          font: { color: T.font, family: 'Inter, system-ui, sans-serif', size: isMob ? 10.5 : 12 },
          margin: { l: isMob ? 52 : 68, r: isMob ? 14 : 22, t: isMob ? 92 : 68, b: 48 },
          legend: {
            orientation: 'h',
            x: 0, xanchor: 'left',
            y: 1.03, yanchor: 'bottom',
            font: { size: isMob ? 9.5 : 11 }
          },
          xaxis: {
            anchor: 'y',
            showticklabels: false,
            gridcolor: T.grid,
            zeroline: false
          },
          yaxis: {
            domain: [0.39, 1.0],
            title: { text: shortYTitle, font: { size: isMob ? 10 : 11.5 } },
            gridcolor: T.grid,
            zeroline: false
          },
          xaxis2: {
            anchor: 'y2',
            matches: 'x',
            title: { text: isMob ? 'Rolling Test Origin (Causal 1-Step)' : 'Out-of-Sample Rolling Test Origin (Strictly Causal 1-Step Ahead)', font: { size: isMob ? 10 : 11.5 } },
            gridcolor: T.grid,
            zeroline: false
          },
          yaxis2: {
            domain: [0.0, 0.27],
            title: { text: isMob ? '95% Width' : '95% Band Width', font: { size: isMob ? 10 : 11 } },
            range: [0, maxW * 1.16],
            gridcolor: T.grid,
            zeroline: false
          },
          annotations: [
            {
              xref: 'paper', yref: 'paper',
              x: 0.01, y: 0.305, xanchor: 'left', yanchor: 'bottom',
              text: isMob
                ? '95% Width: Chronos-3 ' + m.width_ratio_c3_over_cep.toFixed(1) + '× wider'
                : 'Step-by-Step 95% Interval Width (Lower = Sharper) — Chronos-3 Is ' + m.width_ratio_c3_over_cep.toFixed(1) + '× Wider',
              showarrow: false,
              font: { size: isMob ? 9.5 : 11, color: T.muted }
            }
          ]
        }, cfg);
      }

      plotCase(sel ? parseInt(sel.value || '0', 10) : 0);
      if (sel && !sel._bound) {
        sel._bound = true;
        sel.addEventListener('change', function () {
          var nextIdx = parseInt(sel.value || '0', 10);
          plotCase(nextIdx);
          try {
            var nextCase = data.cases[nextIdx];
            if (nextCase && nextCase.slug && window.history && window.history.replaceState) {
              var u = new URL(window.location.href);
              u.searchParams.set('series', nextCase.slug);
              window.history.replaceState(null, '', u.toString());
            }
          } catch (e) {}
        });
      }
    }
    renderShareBars();

    // -----------------------------------------------------------------------
    // 4. Financial Markets Multi-Asset Horizontal % Error Reduction Chart
    //    Eliminates Bitcoin (3.714) vs FX (0.346) 10x vertical scale crushing & ZERO overlaps!
    // -----------------------------------------------------------------------
    var el4 = document.getElementById('chart-finance-assets');
    if (el4 && data.benchmark_summary.finance_highlights_ucfb336) {
      el4.style.height = isMob ? '390px' : '420px';
      var fin = data.benchmark_summary.finance_highlights_ucfb336.slice().sort(function (a, b) {
        return Math.abs(a.gain_pct) - Math.abs(b.gain_pct);
      });
      var yAssets = fin.map(function (r) { return shortAsset(r.asset, isMob); });
      var gains = fin.map(function (r) { return Math.abs(r.gain_pct); });
      var barLabels = fin.map(function (r) {
        if (isMob) return '−' + Math.abs(r.gain_pct).toFixed(1) + '%';
        return '−' + Math.abs(r.gain_pct).toFixed(1) + '%  (' + r.cep_wis.toFixed(3) + ' vs ' + r.c3_scqr_wis.toFixed(3) + ')';
      });
      var finHover = fin.map(function (r) {
        return r.asset + '<br>Conformal WIS: <b>' + r.cep_wis.toFixed(3) + '</b> (' + r.cep_cov95.toFixed(0) + '% cov)' +
          '<br>Chronos-3 +ScaledCQR WIS: <b>' + r.c3_scqr_wis.toFixed(3) + '</b> (' + r.c3_raw_cov95.toFixed(0) + '% raw cov)' +
          '<br>Improvement: <b>' + r.gain_pct.toFixed(1) + '% lower WIS</b>';
      });

      window.Plotly.newPlot(el4, [{
        type: 'bar',
        orientation: 'h',
        y: yAssets,
        x: gains,
        marker: {
          color: gains.map(function (g) { return g >= 20 ? '#10b981' : '#34d399'; }),
          line: { width: 0 }
        },
        text: barLabels,
        textposition: 'outside',
        cliponaxis: true,
        textfont: { size: isMob ? 10.5 : 11.5, color: T.font },
        customdata: finHover,
        hovertemplate: '%{customdata}<extra></extra>'
      }], {
        paper_bgcolor: T.paper,
        plot_bgcolor: T.bg,
        font: { color: T.font, family: 'Inter, system-ui, sans-serif', size: isMob ? 10.5 : 12 },
        margin: { l: isMob ? 104 : 185, r: isMob ? 16 : 24, t: 18, b: 48 },
        xaxis: {
          title: { text: isMob ? 'WIS Reduction vs Chronos-3 (%)' : 'Probabilistic Error (WIS) Reduction vs Amazon Chronos-3 +ScaledCQR (%)', font: { size: isMob ? 10.5 : 12 } },
          range: [0, isMob ? 33 : 41],
          ticksuffix: '%',
          gridcolor: T.grid,
          zeroline: false
        },
        yaxis: { gridcolor: 'rgba(0,0,0,0)', tickfont: { size: isMob ? 10 : 11.5 } }
      }, cfg);
    }
  }

  var _resizeTimer = null;
  window.addEventListener('resize', function () {
    if (!_cachedData) return;
    clearTimeout(_resizeTimer);
    _resizeTimer = setTimeout(function () { renderAll(_cachedData); }, 180);
  });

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
