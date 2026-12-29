/* Accessible mobile navigation drawer toggle for unified 64px topbar.
   Copyright (c) 2026 Valery Manokhin. */
(function () {
  var btn = document.querySelector('[data-nav-toggle]');
  var nav = document.getElementById('primary-nav');
  if (!btn || !nav) return;

  function setOpen(open) {
    nav.classList.toggle('nav-open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
  }

  btn.addEventListener('click', function (e) {
    e.stopPropagation();
    setOpen(!nav.classList.contains('nav-open'));
  });

  nav.addEventListener('click', function (e) {
    if (e.target && e.target.closest('a, button')) setOpen(false);
  });

  document.addEventListener('click', function (e) {
    if (nav.classList.contains('nav-open') && !nav.contains(e.target) && !btn.contains(e.target)) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('nav-open')) {
      setOpen(false);
      btn.focus();
    }
  });

  window.addEventListener('resize', function () {
    if (window.innerWidth > 920 && nav.classList.contains('nav-open')) setOpen(false);
  });
})();
