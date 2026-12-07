/* VisionColor — perilaku bersama semua halaman.
   Memuat: layout (nav, latar, footer) untuk halaman dalam, scroll progress,
   reveal, partikel, parallax, FAQ, navigasi mobile, helper API. */
(() => {
  'use strict';

  const NAV = [
    ['index.html', 'Beranda', 'home'],
    ['tes.html', 'Tes Ishihara', 'tes'],
    ['hue.html', 'Hue', 'hue'],
    ['edukasi.html', 'Edukasi', 'edukasi'],
    ['alat-warna.html', 'Alat warna', 'alat'],
    ['cv-lab.html', 'CV Lab', 'lab'],
    ['dashboard-user.html', 'Dashboard Saya', 'dashboard']
  ];

  /* ---------- helper global ---------- */
  const isLocalFlask = ['127.0.0.1', 'localhost'].includes(location.hostname) && location.port === '5000';
  const API_BASE = isLocalFlask ? '' : 'http://127.0.0.1:5000';

  async function api(path, { method = 'GET', json, form, headers = {} } = {}) {
    const opts = { method, headers: { ...headers } };
    if (json !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(json);
    } else if (form) {
      opts.body = form;
    }
    let res;
    try {
      res = await fetch(API_BASE + path, opts);
    } catch (e) {
      const err = new Error('Server VisionColor belum berjalan. Jalankan "python backend/app.py" lalu buka http://127.0.0.1:5000.');
      err.offline = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (_) { /* bukan JSON */ }
    if (!res.ok) {
      const err = new Error((data && data.message) || `Permintaan gagal (${res.status}).`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  const PID_KEY = 'visioncolor:participant-id';
  function participantId() {
    try {
      let id = localStorage.getItem(PID_KEY);
      if (!id) {
        id = (crypto.randomUUID && crypto.randomUUID()) ||
          'p-' + Math.random().toString(36).slice(2) + Date.now().toString(36);
        localStorage.setItem(PID_KEY, id);
      }
      return id;
    } catch (_) {
      return 'p-' + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
    }
  }

  const esc = s => String(s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const PALETTE = {
    burgundy: '#7b2d48', blush: '#e59ab5', lavender: '#a998d6',
    peach: '#f2b392', champagne: '#e3cba3', sage: '#9dbfa3', ink: '#4a3350'
  };

  function chartDefaults() {
    if (!window.Chart) return;
    Chart.defaults.font.family = "'Plus Jakarta Sans', system-ui, sans-serif";
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#68566f';
    Chart.defaults.borderColor = 'rgba(76,48,83,.09)';
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
  }

  window.VC = { api, API_BASE, participantId, esc, PALETTE, chartDefaults,
    // diganti versi ber-observer saat DOM siap; sebelum itu langsung tampilkan
    observeReveal: (root = document) => root.querySelectorAll('.reveal').forEach(e => e.classList.add('is-visible')) };

  /* ---------- layout halaman dalam ---------- */
  const page = document.body.dataset.page;
  if (document.body.dataset.layout === 'inner') {
    const links = NAV.map(([href, label, key]) =>
      `<a href="${href}" class="nav-link${key === page ? ' active' : ''}">${label}</a>`).join('');
    document.body.insertAdjacentHTML('afterbegin', `
      <a class="skip-link" href="#main">Langsung ke konten</a>
      <div class="ambient-background" aria-hidden="true">
        <div class="sunburst"></div><div class="sunburst-inner"></div>
        <div class="aurora aurora-one"></div><div class="aurora aurora-two"></div>
        <div class="ambient-glow glow-one"></div><div class="ambient-glow glow-two"></div>
        <div class="ambient-glow glow-three"></div>
        <div class="light-particles"></div><div class="noise"></div>
      </div>
      <div class="scroll-progress" id="scrollProgress"></div>
      <header class="navbar" id="navbar">
        <a href="index.html" class="brand"><span class="brand-symbol">V</span>
          <span>vision<span class="brand-light">color</span><sup>®</sup></span></a>
        <nav class="nav-links" id="navLinks" aria-label="Navigasi utama">${links}</nav>
        <a href="tes.html" class="nav-button">Mulai tes <span>↗</span></a>
        <button class="menu-toggle" id="menuToggle" aria-label="Buka navigasi" aria-expanded="false"
          aria-controls="navLinks" type="button"><span></span><span></span></button>
      </header>`);
    document.body.insertAdjacentHTML('beforeend', `
      <footer class="footer">
        <div class="footer-main">
          <a href="index.html" class="brand footer-brand"><span class="brand-symbol">V</span>
            <span>vision<span class="brand-light">color</span><sup>®</sup></span></a>
          <p>Skrining edukatif, bukan diagnosis medis.</p>
          <a href="#top" class="back-top">Kembali ke atas ↑</a>
        </div>
        <div class="footer-bottom">
          <span>© 2026 VisionColor</span>
        </div>
      </footer>`);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
    const $ = (s, p = document) => p.querySelector(s);
    const $$ = (s, p = document) => [...p.querySelectorAll(s)];

    chartDefaults();

    // scroll progress + navbar
    const progress = $('#scrollProgress'), navbar = $('#navbar');
    let ticking = false;
    const update = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      if (progress) progress.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
      navbar?.classList.toggle('scrolled', scrollY > 35);
      ticking = false;
    };
    addEventListener('scroll', () => { if (!ticking) { requestAnimationFrame(update); ticking = true; } }, { passive: true });
    update();

    // reveal (diamati ulang untuk elemen yang ditambahkan dinamis)
    const io = ('IntersectionObserver' in window && !reduceMotion) ? new IntersectionObserver((es, o) => {
      es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('is-visible'); o.unobserve(e.target); } });
    }, { threshold: .1, rootMargin: '0px 0px -30px 0px' }) : null;
    const observeReveal = (root = document) => $$('.reveal:not(.is-visible)', root).forEach(el => {
      if (io) io.observe(el); else el.classList.add('is-visible');
    });
    observeReveal();
    window.VC.observeReveal = observeReveal;

    // menu mobile
    const toggle = $('#menuToggle'), nav = $('#navLinks');
    const closeMenu = () => { nav?.classList.remove('open'); document.body.classList.remove('menu-open'); toggle?.setAttribute('aria-expanded', 'false'); };
    toggle?.addEventListener('click', () => {
      const open = nav?.classList.toggle('open') ?? false;
      document.body.classList.toggle('menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    });
    $$('.nav-link').forEach(l => l.addEventListener('click', closeMenu));

    // parallax latar
    const ambient = $('.ambient-background');
    if (ambient && !reduceMotion && finePointer) {
      let t = false, px = 0, py = 0;
      addEventListener('pointermove', e => {
        px = e.clientX / innerWidth - .5; py = e.clientY / innerHeight - .5;
        if (t) return; t = true;
        requestAnimationFrame(() => { ambient.style.setProperty('--pointer-x', px); ambient.style.setProperty('--pointer-y', py); t = false; });
      }, { passive: true });
    }

    // partikel
    const pc = $('.light-particles');
    if (pc && !reduceMotion) {
      const n = innerWidth < 600 ? 10 : 20, frag = document.createDocumentFragment();
      for (let i = 0; i < n; i++) {
        const p = document.createElement('span');
        p.className = 'light-particle';
        p.style.setProperty('--particle-x', Math.random() * 100 + '%');
        p.style.setProperty('--particle-y', Math.random() * 100 + '%');
        p.style.setProperty('--particle-size', (2 + Math.random() * 4) + 'px');
        p.style.setProperty('--particle-duration', (10 + Math.random() * 12) + 's');
        p.style.setProperty('--particle-delay', (Math.random() * -15) + 's');
        frag.appendChild(p);
      }
      pc.appendChild(frag);
    }

    // parallax hero + tilt kartu (landing)
    const hv = $('#heroVisual'), uni = $('#colorUniverse');
    if (hv && uni && !reduceMotion && finePointer) {
      hv.addEventListener('pointermove', e => {
        const r = hv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        uni.style.transform = `translate3d(${x * 18}px,${y * 18}px,0) rotateX(${-y * 7}deg) rotateY(${x * 7}deg)`;
      });
      hv.addEventListener('pointerleave', () => { uni.style.transform = ''; });
    }
    if (!reduceMotion && finePointer) {
      $$('.experience-card').forEach(c => {
        c.addEventListener('pointermove', e => {
          const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
          c.style.transform = `perspective(900px) translateY(-7px) rotateX(${(.5 - y) * 5}deg) rotateY(${(x - .5) * 5}deg)`;
        });
        c.addEventListener('pointerleave', () => { c.style.transform = ''; });
      });
    }

    // FAQ akordeon
    const faq = $$('.faq-list details');
    faq.forEach(d => d.addEventListener('toggle', () => { if (d.open) faq.forEach(o => { if (o !== d) o.open = false; }); }));

    // anchor halus
    $$('a[href^="#"]').forEach(l => l.addEventListener('click', e => {
      const id = l.getAttribute('href');
      if (!id || id === '#') return;
      const t = $(id) || (id === '#top' ? document.body : null);
      if (!t) return;
      e.preventDefault(); closeMenu();
      (id === '#top' ? scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
        : t.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }));
    }));

    // tab generik: [data-tabs] > [role=tab] , panel [data-panel]
    $$('[data-tabs]').forEach(group => {
      const tabs = $$('[role="tab"]', group);
      const panels = $$('[data-panel]', group.parentElement);
      const select = key => {
        tabs.forEach(t => { const on = t.dataset.tab === key; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
        panels.forEach(p => { p.hidden = p.dataset.panel !== key; });
        group.dispatchEvent(new CustomEvent('tabchange', { detail: key }));
      };
      tabs.forEach(t => t.addEventListener('click', () => select(t.dataset.tab)));
      group.addEventListener('keydown', e => {
        const i = tabs.findIndex(t => t.getAttribute('aria-selected') === 'true');
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
          n.focus(); n.click();
        }
      });
      select((tabs.find(t => t.getAttribute('aria-selected') === 'true') || tabs[0]).dataset.tab);
    });

    document.documentElement.classList.add('js-ready');
  });
})();


/* ==========================================
   VISIONCOLOR — LENS MAGNETIC INTERACTION
   ========================================== */

(() => {
    const universe = document.querySelector("#colorUniverse");
    const lens = universe?.querySelector(".universe-core");

    if (!universe || !lens) return;

    let targetX = 0;
    let targetY = 0;
    let targetRotateX = 0;
    let targetRotateY = 0;

    let currentX = 0;
    let currentY = 0;
    let currentRotateX = 0;
    let currentRotateY = 0;

    let animationFrame;

    function animateLens() {
        currentX += (targetX - currentX) * 0.075;
        currentY += (targetY - currentY) * 0.075;

        currentRotateX +=
            (targetRotateX - currentRotateX) * 0.075;

        currentRotateY +=
            (targetRotateY - currentRotateY) * 0.075;

        lens.style.setProperty("--lens-x", `${currentX}px`);
        lens.style.setProperty("--lens-y", `${currentY}px`);

        lens.style.setProperty(
            "--lens-rotate-x",
            `${currentRotateX}deg`
        );

        lens.style.setProperty(
            "--lens-rotate-y",
            `${currentRotateY}deg`
        );

        animationFrame = requestAnimationFrame(animateLens);
    }

    universe.addEventListener("pointermove", (event) => {
        const rect = universe.getBoundingClientRect();

        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;

        targetX = (x - 0.5) * 18;
        targetY = (y - 0.5) * 18;

        targetRotateY = (x - 0.5) * 14;
        targetRotateX = (0.5 - y) * 14;
    });

    universe.addEventListener("pointerleave", () => {
        targetX = 0;
        targetY = 0;
        targetRotateX = 0;
        targetRotateY = 0;
    });

    animateLens();

    /* Ripple ketika lensa diklik */
    universe.addEventListener("click", (event) => {
        const rect = lens.getBoundingClientRect();

        const ripple = document.createElement("span");
        ripple.className = "lens-ripple";

        ripple.style.left =
            `${event.clientX - rect.left}px`;

        ripple.style.top =
            `${event.clientY - rect.top}px`;

        lens.appendChild(ripple);

        ripple.addEventListener("animationend", () => {
            ripple.remove();
        });
    });

    window.addEventListener("pagehide", () => {
        cancelAnimationFrame(animationFrame);
    });
})();
