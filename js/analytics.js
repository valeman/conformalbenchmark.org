/* ============================================================================
 * ConformalBenchmark.org (UCFB) — Unified Analytics, Cross-Domain Stitching & Telemetry
 * Aligned with Strand 7 (dailymath.academy + russianmathbooks.com + hiddensovietai.com + valeriy.ai):
 *   1. Idle-deferred GA4 (G-9ZS3XPCKTK) + PostHog EU (eu.i.posthog.com) + Microsoft Clarity (zepexc3vjz)
 *      tagged site='conformalbenchmark' for unified funnel visibility with valeriy.ai
 *   2. Bidirectional first-party /api/dv cross-domain visitor token (?dv=) + MutationObserver
 *      stitching conformalbenchmark.org <-> valeriy.ai <-> sister domains
 *   3. First-party /api/track Edge Geo/ASN + interaction + About Author + Model Submission telemetry
 * ============================================================================ */
(function () {
  'use strict';

  var GA4_ID = 'G-9ZS3XPCKTK';
  var POSTHOG_KEY = '';
  var POSTHOG_HOST = 'https://eu.i.posthog.com';
  var CLARITY_ID = 'zepexc3vjz';
  var SITE_TAG = 'conformalbenchmark';

  var PROD_HOSTS = {
    'conformalbenchmark.org': true,
    'www.conformalbenchmark.org': true,
    'conformalbench.org': true,
    'www.conformalbench.org': true,
    'conformalforecasting.org': true,
    'www.conformalforecasting.org': true,
    'openconformal.org': true,
    'www.openconformal.org': true,
  };
  var IS_PROD = !!PROD_HOSTS[location.hostname];
  var IS_WEBDRIVER = !!(navigator.webdriver || /HeadlessChrome|PhantomJS|Playwright|Puppeteer/i.test(navigator.userAgent || ''));

  var SISTER_DOMAINS = [
    'valeriy.ai',
    'conformalprediction.com',
    'moderntimeseriesforecastingbook.com',
    'russianmathbooks.com',
    'dailymath.academy',
    'hiddensovietai.com',
    'sovietaihistory.com',
    'zeroerrata.com',
  ];

  // 1. Capture inbound cross-domain token (?dv= / ?rv= / ?cbv=) + UTM, then clean address bar
  var q = new URLSearchParams(location.search);
  var inboundDv = q.get('dv') || q.get('rv') || q.get('cbv') || null;
  var utm = {
    source: q.get('utm_source') || null,
    medium: q.get('utm_medium') || null,
    campaign: q.get('utm_campaign') || null,
  };
  if (inboundDv) {
    try { localStorage.setItem('ucfb_cross_dv', inboundDv); } catch (e) {}
    try {
      q.delete('dv'); q.delete('rv'); q.delete('cbv');
      history.replaceState(history.state, '', location.pathname + (q.toString() ? '?' + q.toString() : '') + location.hash);
    } catch (e) {}
  } else {
    try { inboundDv = localStorage.getItem('ucfb_cross_dv') || null; } catch (e) {}
  }

  // 2. First-party /api/track beacon helper (strictly consent-gated)
  function consentAllowed() {
    return !window.EmpireConsent || window.EmpireConsent.isAllowed();
  }

  function sendTrack(kind, extra, useBeacon) {
    if (IS_WEBDRIVER || !consentAllowed()) return;
    try {
      var phDid = (window.posthog && typeof window.posthog.get_distinct_id === 'function')
        ? window.posthog.get_distinct_id() : null;
      var payload = JSON.stringify(Object.assign({
        kind: kind,
        path: location.pathname,
        dv: inboundDv || undefined,
        ph_did: phDid || undefined,
      }, extra || {}));
      if (useBeacon && navigator.sendBeacon) {
        if (navigator.sendBeacon('/api/track', new Blob([payload], { type: 'application/json' }))) return;
      }
      fetch('/api/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
        credentials: 'same-origin',
      }).catch(function () {});
    } catch (e) {}
  }

  var posthogPending = [];
  function capturePostHog(name, props) {
    if (!consentAllowed()) return;
    if (window.posthog && typeof window.posthog.capture === 'function') {
      window.posthog.capture(name, props);
    } else if (posthogPending.length < 40) {
      posthogPending.push([name, props]);
    }
  }

  window.ucfbTrack = function (kind, value) {
    if (IS_WEBDRIVER || !consentAllowed()) return;
    sendTrack(kind, { value: value ? String(value).slice(0, 200) : undefined }, false);
    var props = { site: SITE_TAG, path: location.pathname, value: value || '' };
    if (typeof window.gtag === 'function') window.gtag('event', kind, props);
    capturePostHog(kind, props);
    if (typeof window.clarity === 'function') window.clarity('event', kind);
  };

  // 3. Cross-domain outbound link decorator via /api/dv + MutationObserver
  var myDv = null;
  var myVid = null;
  function decorateLinks() {
    if (!myDv) return;
    var anchors = document.querySelectorAll('a[href^="https://"]');
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      try {
        var u = new URL(a.href);
        if (u.hostname === location.hostname) continue;
        var isSister = SISTER_DOMAINS.some(function (d) {
          return u.hostname === d || u.hostname.endsWith('.' + d);
        });
        if (isSister) {
          var isDailyMath = u.hostname === 'dailymath.academy' || u.hostname.endsWith('.dailymath.academy');
          if (isDailyMath) {
            if (!u.searchParams.has('rv')) u.searchParams.set('rv', myDv);
          } else {
            if (!u.searchParams.has('dv')) u.searchParams.set('dv', myDv);
          }
          if (!u.searchParams.has('utm_source')) u.searchParams.set('utm_source', SITE_TAG);
          if (!u.searchParams.has('utm_medium')) u.searchParams.set('utm_medium', 'cross_site');
          a.href = u.toString();
        }
      } catch (e) {}
    }
  }

  // 4. Idle-deferred GA4 + PostHog EU + Microsoft Clarity + Ahrefs loader (strictly consent-gated)
  var vendorQueue = [];
  var vendorsLoaded = false;
  var started = false;
  var VENDOR_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
  function whenIdle(fn) {
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(fn, { timeout: 600 });
    else setTimeout(fn, 50);
  }
  function loadVendors() {
    if (vendorsLoaded || IS_WEBDRIVER || !IS_PROD || !consentAllowed()) return;
    vendorsLoaded = true;
    VENDOR_EVENTS.forEach(function (ev) { window.removeEventListener(ev, loadVendors, { passive: true, capture: true }); });
    var qList = vendorQueue; vendorQueue = [];
    var idx = 0;
    function next() {
      if (idx >= qList.length) return;
      try { qList[idx++](); } catch (e) {}
      setTimeout(function () { whenIdle(next); }, 500);
    }
    setTimeout(function () { whenIdle(next); }, 120);
  }
  function afterLoad(fn) {
    if (vendorsLoaded) setTimeout(fn, 0);
    else vendorQueue.push(fn);
  }
  function scheduleIdle() { setTimeout(loadVendors, 2800); }

  function loadScript(src, attrs) {
    var s = document.createElement('script'); s.async = true; s.src = src;
    if (attrs) {
      for (var k in attrs) {
        if (Object.prototype.hasOwnProperty.call(attrs, k)) s.setAttribute(k, attrs[k]);
      }
    }
    document.head.appendChild(s);
  }

  function startAnalytics() {
    if (started || IS_WEBDRIVER || !consentAllowed()) return;
    started = true;

    // Fire initial first-party page_view
    var refHost = null;
    try {
      var ru = document.referrer ? new URL(document.referrer) : null;
      if (ru && ru.host !== location.host) refHost = ru.host;
    } catch (e) {}
    sendTrack('page_view', { referrer: refHost, utm: utm }, false);

    fetch('/api/dv', { credentials: 'same-origin' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        if (!j || typeof j.dv !== 'string') return;
        myDv = j.dv;
        myVid = j.vid || null;
        if (j.posthogKey) POSTHOG_KEY = j.posthogKey;
        decorateLinks();
        if (POSTHOG_KEY && vendorsLoaded && window.posthog && !window.__ucfbPhInit) {
          initPostHog();
        }
        var timer = 0;
        try {
          new MutationObserver(function () {
            if (timer) return;
            timer = setTimeout(function () { timer = 0; decorateLinks(); }, 180);
          }).observe(document.body, { childList: true, subtree: true });
        } catch (e) {}
        if (window.posthog && typeof window.posthog.register === 'function') {
          window.posthog.register({ ucfb_vid: myVid, cross_domain_dv: inboundDv || myDv });
        }
        if (typeof window.clarity === 'function' && myVid) {
          window.clarity('set', 'vid', myVid);
          if (inboundDv) window.clarity('set', 'cross_dv', inboundDv);
        }
      })
      .catch(function () {});

    if (!IS_PROD) return;

    VENDOR_EVENTS.forEach(function (ev) { window.addEventListener(ev, loadVendors, { passive: true, capture: true }); });
    if (window.EmpireConsent && window.EmpireConsent.getState().decided) {
      whenIdle(loadVendors);
    } else if (document.readyState === 'complete') {
      scheduleIdle();
    } else {
      window.addEventListener('load', scheduleIdle);
    }

    // GA4 with cross-domain linker across benchmark + author + sister sites
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('set', 'linker', {
      domains: [
        'conformalbenchmark.org', 'conformalbench.org', 'conformalforecasting.org', 'openconformal.org',
        'conformalprediction.com', 'valeriy.ai', 'moderntimeseriesforecastingbook.com', 'hiddensovietai.com', 'russianmathbooks.com', 'dailymath.academy', 'zeroerrata.com',
      ],
    });
    window.gtag('config', GA4_ID, { site_tag: SITE_TAG, anonymize_ip: true, send_page_view: true });
    afterLoad(function () { loadScript('https://www.googletagmanager.com/gtag/js?id=' + GA4_ID); });

    // Ahrefs Web Analytics (strictly deferred until consent granted)
    afterLoad(function () { loadScript('https://analytics.ahrefs.com/analytics.js', { 'data-key': 'RLlsmONsYtM85WxbvZ0bbg' }); });

    // PostHog EU (shared ML/Research project, tagged site='conformalbenchmark')
    !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once register_for_session unregister unregister_for_session getFeatureFlag getFeatureFlagPayload isFeatureEnabled reloadFeatureFlags on onFeatureFlags onSessionId identify setPersonProperties group reset get_distinct_id get_session_id alias set_config startSessionRecording stopSessionRecording captureException opt_in_capturing opt_out_capturing has_opted_in_capturing has_opted_out_capturing".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
    function initPostHog() {
      if (!POSTHOG_KEY || window.__ucfbPhInit) return;
      window.__ucfbPhInit = true;
      window.posthog.init(POSTHOG_KEY, { api_host: POSTHOG_HOST, person_profiles: 'identified_only' });
      window.posthog.register({
        site: SITE_TAG,
        ucfb_vid: myVid || undefined,
        cross_domain_dv: inboundDv || myDv || undefined,
      });
      if (posthogPending.length) {
        var pend = posthogPending; posthogPending = [];
        for (var pi = 0; pi < pend.length; pi++) window.posthog.capture(pend[pi][0], pend[pi][1]);
      }
    }
    afterLoad(initPostHog);

    // Microsoft Clarity
    window.clarity = window.clarity || function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    afterLoad(function () {
      (function (c, l, a, r, i, t, y) {
        c[a] = c[a] || function () { (c[a].q = c[a].q || []).push(arguments); };
        t = l.createElement(r); t.async = 1; t.src = 'https://www.clarity.ms/tag/' + i;
        y = l.getElementsByTagName(r)[0]; y.parentNode.insertBefore(t, y);
      })(window, document, 'clarity', 'script', CLARITY_ID);
      window.clarity('set', 'site', SITE_TAG);
      if (myVid) window.clarity('set', 'vid', myVid);
      if (inboundDv) window.clarity('set', 'cross_dv', inboundDv);
    });
  }

  if (window.EmpireConsent && typeof window.EmpireConsent.onGranted === 'function') {
    window.EmpireConsent.onGranted(startAnalytics);
  } else {
    startAnalytics();
  }

  // 5. Outbound, Author Bridge & Preprint Click Tracking
  document.addEventListener('click', function (e) {
    if (IS_WEBDRIVER || !consentAllowed()) return;
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var u;
    try { u = new URL(a.href, location.href); } catch (err) { return; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return;

    // Preprint PDF download
    if (u.pathname.indexOf('.pdf') > -1) {
      window.ucfbTrack('preprint_download', u.pathname);
      return;
    }
    if (u.hostname === location.hostname) return;

    var h = u.hostname.toLowerCase();
    var target = h.indexOf('valeriy.ai') > -1 ? 'valeriy_ai'
      : h.indexOf('github.com') > -1 ? 'github'
      : h.indexOf('gumroad') > -1 ? 'gumroad'
      : h.indexOf('amazon.') > -1 ? 'amazon'
      : h.indexOf('moderntimeseriesforecastingbook.com') > -1 ? 'mmtsf'
      : h.indexOf('russianmathbooks.com') > -1 ? 'russianmathbooks'
      : h.indexOf('dailymath.academy') > -1 ? 'dailymath' : 'other';

    var bookAd = a.getAttribute('data-book-ad');
    var kind = bookAd ? ('book_advert_' + bookAd) : (target === 'valeriy_ai' ? 'about_author_click' : 'out_' + target);
    sendTrack(kind, { value: (u.origin + u.pathname).slice(0, 220) }, true);
    var props = {
      site: SITE_TAG,
      target: target,
      book_ad: bookAd || undefined,
      destination: h,
      link_text: (a.textContent || '').trim().slice(0, 80),
      page: location.pathname,
    };
    if (typeof window.gtag === 'function') window.gtag('event', kind, props);
    capturePostHog(kind, props);
    if (typeof window.clarity === 'function') window.clarity('event', kind);
  }, true);
})();
