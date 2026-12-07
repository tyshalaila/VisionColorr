/* VisionColor — navigasi, smooth scroll, transisi halaman, FAQ, dan motion.
 * Semua konten terlihat tanpa JS. GSAP/Lenis opsional: jika gagal dimuat, situs tetap berfungsi.
 */
(() => {
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const html = document.documentElement;
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const G = !rm && window.gsap ? window.gsap : null;
  const ST = G && window.ScrollTrigger;
  if (ST) G.registerPlugin(ST);
  const css = n => getComputedStyle(html).getPropertyValue(n).trim();
  const ms = n => parseFloat(css(n)) / 1000; // token "300ms" -> 0.3
  const T = { fast: ms('--motion-fast'), normal: ms('--motion-normal'), slow: ms('--motion-slow'), stagger: ms('--motion-stagger'), y: parseFloat(css('--motion-reveal-y')) };
  const EASE = 'power3.out';

  /* ---------- Smooth scroll (Lenis + satu loop: gsap.ticker) ---------- */
  let lenis = null;
  if (!rm && window.Lenis) {
    lenis = new Lenis({ autoRaf: !G, lerp: 0.09, anchors: false, syncTouch: false });
    if (G) {
      if (ST) lenis.on('scroll', ST.update);
      G.ticker.add(t => lenis.raf(t * 1000));
      G.ticker.lagSmoothing(0);
    }
  }
  const nav = $('.site-nav');
  window.csScrollTo = el => {
    // Offset navbar dipegang oleh scroll-margin-top di CSS (dibaca Lenis maupun scroll native).
    if (lenis) lenis.scrollTo(el);
    else el.scrollIntoView({ behavior: rm ? 'auto' : 'smooth' });
  };
  window.csRefresh = () => { ST && ST.refresh(); lenis && lenis.resize(); };

  /* ---------- Navbar: menu mobile, kondensasi, penanda aktif ---------- */
  const toggle = $('#nav-toggle'), menu = $('#nav-menu');
  const setOpen = open => {
    nav.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
  };
  if (toggle && menu) {
    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', e => e.target.closest('a') && setOpen(false));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener('click', e => nav.classList.contains('is-open') && !nav.contains(e.target) && setOpen(false));
    matchMedia('(min-width: 60em)').addEventListener('change', e => e.matches && setOpen(false));
  }

  const first = $('main > section');
  if (nav && first) new IntersectionObserver(([e]) => nav.classList.toggle('is-condensed', !e.isIntersecting),
    { rootMargin: '-120px 0px 0px 0px' }).observe(first);

  // Scrollspy di beranda: menandai Beranda / Tes / FAQ. Halaman informasi memakai aria-current="page" statis.
  const spy = $$('.nav-links a[data-spy]');
  if (spy.length) {
    const groups = { home: 'home', about: 'home', 'how-it-works': 'home', test: 'test', result: 'test', faq: 'faq' };
    const mark = key => spy.forEach(a => {
      const on = a.dataset.spy === key;
      a.classList.toggle('is-active', on);
      on ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current');
    });
    const io = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && mark(groups[e.target.id])),
      { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(groups).forEach(id => { const s = document.getElementById(id); s && io.observe(s); });
  }

  /* ---------- Link: jangkar halaman sama = smooth scroll; antarhalaman = transisi ---------- */
  const curtain = $('.page-curtain');
  const crossDocVT = false; // use identical CSS fade on local files and hosted pages // browser menangani transisi lewat @view-transition
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target && a.target !== '_self' || a.hasAttribute('download')) return;
    const u = new URL(a.href, location.href);
    if (u.origin !== location.origin || (location.protocol === 'file:' && u.protocol !== 'file:')) return;
    const samePage = u.pathname === location.pathname && u.search === location.search;
    if (samePage) {
      const t = u.hash && document.getElementById(decodeURIComponent(u.hash.slice(1)));
      if (!t) return;
      e.preventDefault();
      try { history.pushState(null, '', u.hash); } catch { /* local-file navigation */ }
      window.csScrollTo(t);
      t.focus({ preventScroll: true });
      return;
    }
    if (rm || crossDocVT || !curtain) return; // navigasi biasa; VT atau tanpa animasi
    e.preventDefault();
    if (html.classList.contains('cs-navigating')) return;
    try { sessionStorage.setItem('cs:curtain', '1'); } catch { /* abaikan */ }
    html.classList.add('is-leaving');
    html.classList.add('cs-navigating');
    setTimeout(() => { location.href = u.href; }, 320);
    setTimeout(() => { html.classList.remove('is-leaving', 'cs-navigating'); }, 3000);
  });
  addEventListener('pageshow', e => {
    if (!e.persisted) return; // kembali lewat Back/Forward (bfcache): bersihkan state transisi
    html.classList.remove('is-leaving', 'curtain-in', 'cs-navigating');
    curtain && G && G.set(curtain, { clearProps: 'all' });
  });

  // Overlay fallback masuk: tutup curtain, lalu jalankan entrance.
  const curtainOut = new Promise(done => {
    if (!html.classList.contains('curtain-in')) return done();
    if (!curtain) { html.classList.remove('curtain-in'); return done(); }
    requestAnimationFrame(() => requestAnimationFrame(() => {
      html.classList.remove('curtain-in');
      setTimeout(done, 440);
    }));
  });

  /* ---------- FAQ accordion ---------- */
  $$('.faq-trigger').forEach(b => b.addEventListener('click', () => {
    const open = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', String(open));
    const panel = document.getElementById(b.getAttribute('aria-controls'));
    panel.classList.toggle('is-open', open);
    panel.addEventListener('transitionend', window.csRefresh, { once: true });
  }));

  /* ---------- Motion: entrance + scroll reveal ---------- */
  const pending = $$('[data-hero], [data-reveal], [data-reveal-stagger] > *');
  if (!G) { html.classList.remove('reveal-pending', 'iris-await'); return; }

  // Area tes tidak pernah dianimasikan (plate maupun ancestornya).
  const safe = el => !el.closest('.test-shell, .simulator-container') && !el.querySelector('.test-plate, .sim-stage');

  const splitWords = el => {
    [...el.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        n.textContent.split(/(\s+)/).forEach(w => {
          if (!w) return;
          if (/^\s+$/.test(w)) return frag.append(w);
          const o = document.createElement('span'); o.className = 'word';
          const i = document.createElement('span'); i.textContent = w; o.append(i); frag.append(o);
        });
        n.replaceWith(frag);
      } else if (n.nodeType === 1) {
        const o = document.createElement('span'); o.className = 'word';
        n.replaceWith(o); o.append(n);
      }
    });
    return $$('.word > *', el);
  };

  const home = $('#home.hero');
  const iris = home && $('.hero-iris', home);
  if (iris) {
    home.classList.add('is-opening');
    G.set(iris, { opacity: 0, '--iris-reveal-inner': '0%', '--iris-reveal-outer': '0%' });
  }
  // Keadaan awal diset inline, lalu kelas CSS penyembunyi dilepas.
  const words = new Map();
  $$('[data-reveal="words"], [data-hero="words"]').forEach(h => words.set(h, splitWords(h)));
  pending.filter(el => safe(el) && el.hasAttribute('data-hero')).forEach(el => {
    if (words.has(el)) G.set(words.get(el), { yPercent: 110 });
    else if (el.dataset.reveal === 'scale-x') G.set(el, { scaleX: 0, transformOrigin: '0 50%' });
    else if (el.dataset.hero === 'visual') G.set(el, { opacity: 0, scale: 0.92, rotate: -24 });
    else G.set(el, { opacity: 0, y: T.y });
  });
  html.classList.remove('reveal-pending', 'iris-await');

  const show = (el, extra = {}) => {
    if (words.has(el)) return G.to(words.get(el), { yPercent: 0, duration: T.slow, stagger: T.stagger, ease: EASE, ...extra });
    if (el.dataset.reveal === 'scale-x') return G.to(el, { scaleX: 1, duration: T.slow * 1.4, ease: 'power2.inOut', ...extra });
    return G.to(el, { opacity: 1, y: 0, duration: T.slow, ease: EASE, clearProps: 'transform', ...extra });
  };

  // Hero: timeline masuk setelah view transition / curtain selesai.
  const start = () => {
    $('.hero')?.classList.add('hero-enter');
    const tl = G.timeline({ defaults: { ease: EASE } });
    if (nav && !html.classList.contains('via-vt')) tl.from(nav, { y: -24, opacity: 0, duration: T.slow, clearProps: "transform,opacity" }, 0);
    if (iris) {
      tl.to(iris, { opacity: 1, duration: .55 }, .15);
      tl.to(iris, { '--iris-reveal-inner': '105%', '--iris-reveal-outer': '145%', duration: 2.2, ease: 'power2.inOut' }, .15);
      tl.call(() => { home.classList.add('is-rotating'); }, [], 2.35);
    }
    const copyStart = iris ? 2.95 : .12;
    $$('[data-hero]').forEach((el, k) => {
      if (el.dataset.hero === 'visual') tl.to(el, { opacity: 1, scale: 1, rotate: 0, duration: T.slow * 2, ease: 'expo.out' }, 0.1);
      else tl.add(show(el), copyStart + (iris ? [0, .65, 1.05][k] ?? k * .3 : k * T.stagger * 1.5));
    });
    if (iris) tl.call(() => { home.classList.remove('is-opening', 'is-rotating'); G.set(iris, { clearProps: 'opacity,--iris-reveal-inner,--iris-reveal-outer' }); });
  };
  Promise.all([window.csReveal || Promise.resolve(), curtainOut]).then(start);

  // Replay on re-entry from either direction; reset only after leaving the viewport.
  if (ST) {
    const replay = (el, targets, from, to) => {
      if (!targets || (Array.isArray(targets) && !targets.length)) return;
      const tween = G.fromTo(targets, from, { ...to, paused: true, immediateRender: false, overwrite: 'auto' });
      ST.create({ trigger: el, start: 'top 98%', end: 'bottom 2%',
        onEnter: () => tween.restart(), onEnterBack: () => tween.restart() });
    };
    $$('[data-reveal]').filter(safe).forEach(el => {
      if (words.has(el)) replay(el, words.get(el), { yPercent: 110 }, { yPercent: 0, duration: .85, stagger: .035, ease: EASE });
      else if (el.dataset.reveal === 'scale-x') replay(el, el, { scaleX: 0 }, { scaleX: 1, duration: T.slow, ease: EASE });
      else replay(el, el, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: .85, ease: EASE, clearProps: 'transform,opacity' });
    });
    $$('[data-reveal-stagger]').filter(safe).forEach(box => {
      replay(box, [...box.children].filter(safe), { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .8, stagger: .055, ease: EASE, clearProps: 'transform,opacity' });
    });
  } else {
    pending.filter(safe).forEach(el => show(el));
  }
})();

