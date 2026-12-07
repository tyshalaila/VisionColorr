
document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)'
  ).matches;

  const finePointer = window.matchMedia(
    '(hover: hover) and (pointer: fine)'
  ).matches;

  const $ = (selector, parent = document) =>
    parent.querySelector(selector);

  const $$ = (selector, parent = document) =>
    [...parent.querySelectorAll(selector)];


  // =========================================================
  // 1. SCROLL PROGRESS + NAVBAR
  // =========================================================

  const progress = $('#scrollProgress');
  const navbar = $('#navbar');

  let scrollTicking = false;

  function updateScroll() {
    const scrollable =
      document.documentElement.scrollHeight - window.innerHeight;

    const percentage = scrollable > 0
      ? window.scrollY / scrollable
      : 0;

    if (progress) {
      progress.style.transform = `scaleX(${percentage})`;
    }

    navbar?.classList.toggle('scrolled', window.scrollY > 35);
    scrollTicking = false;
  }

  window.addEventListener('scroll', () => {
    if (!scrollTicking) {
      requestAnimationFrame(updateScroll);
      scrollTicking = true;
    }
  }, { passive: true });

  updateScroll();


  // =========================================================
  // 2. SCROLL REVEAL
  // =========================================================

  const revealElements = $$('.reveal');

  if ('IntersectionObserver' in window && !reduceMotion) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;

          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      {
        threshold: 0.12,
        rootMargin: '0px 0px -35px 0px'
      }
    );

    revealElements.forEach(element => {
      const siblings = element.parentElement
        ? $$('.reveal', element.parentElement)
        : [];

      const position = siblings.indexOf(element);

      if (position >= 0) {
        element.style.setProperty(
          '--reveal-delay',
          `${Math.min(position * 100, 350)}ms`
        );
      }

      revealObserver.observe(element);
    });
  } else {
    revealElements.forEach(element => {
      element.classList.add('is-visible');
    });
  }


  // =========================================================
  // 3. MOBILE NAVIGATION
  // =========================================================

  const menuToggle = $('#menuToggle');
  const navLinks = $('#navLinks');
  const navItems = $$('.nav-link');

  function closeMenu() {
    navLinks?.classList.remove('open');
    document.body.classList.remove('menu-open');
    menuToggle?.setAttribute('aria-expanded', 'false');
  }

  menuToggle?.addEventListener('click', () => {
    const isOpen = navLinks?.classList.toggle('open') ?? false;

    document.body.classList.toggle('menu-open', isOpen);
    menuToggle.setAttribute('aria-expanded', String(isOpen));
  });

  navItems.forEach(link => {
    link.addEventListener('click', closeMenu);
  });


  // =========================================================
  // 4. ACTIVE NAVIGATION
  // =========================================================

  const sections = $$('main section[id]');

  if ('IntersectionObserver' in window) {
    const sectionObserver = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;

          navItems.forEach(link => {
            const active =
              link.getAttribute('href') === `#${entry.target.id}`;

            link.classList.toggle('active', active);
          });
        });
      },
      {
        rootMargin: '-35% 0px -55% 0px'
      }
    );

    sections.forEach(section => sectionObserver.observe(section));
  }


  // =========================================================
  // 5. AMBIENT SUNBURST PARALLAX
  // =========================================================

  const ambient = $('.ambient-background');

  if (ambient && !reduceMotion && finePointer) {
    let pointerTicking = false;
    let pointerX = 0;
    let pointerY = 0;

    window.addEventListener('pointermove', event => {
      pointerX = event.clientX / window.innerWidth - 0.5;
      pointerY = event.clientY / window.innerHeight - 0.5;

      if (pointerTicking) return;

      requestAnimationFrame(() => {
        ambient.style.setProperty('--pointer-x', pointerX);
        ambient.style.setProperty('--pointer-y', pointerY);
        pointerTicking = false;
      });

      pointerTicking = true;
    }, { passive: true });

    window.addEventListener('pointerleave', () => {
      ambient.style.setProperty('--pointer-x', '0');
      ambient.style.setProperty('--pointer-y', '0');
    });
  }


  // =========================================================
  // 6. FLOATING LIGHT PARTICLES
  // =========================================================

  const particleContainer = $('.light-particles');

  if (particleContainer && !reduceMotion) {
    const particleCount = window.innerWidth < 600 ? 12 : 24;
    const fragment = document.createDocumentFragment();

    for (let i = 0; i < particleCount; i++) {
      const particle = document.createElement('span');

      particle.className = 'light-particle';

      particle.style.setProperty(
        '--particle-x',
        `${Math.random() * 100}%`
      );

      particle.style.setProperty(
        '--particle-y',
        `${Math.random() * 100}%`
      );

      particle.style.setProperty(
        '--particle-size',
        `${2 + Math.random() * 4}px`
      );

      particle.style.setProperty(
        '--particle-duration',
        `${10 + Math.random() * 12}s`
      );

      particle.style.setProperty(
        '--particle-delay',
        `${Math.random() * -15}s`
      );

      fragment.appendChild(particle);
    }

    particleContainer.appendChild(fragment);
  }


  // =========================================================
  // 7. HERO MOUSE PARALLAX
  // =========================================================

  const heroVisual = $('#heroVisual');
  const universe = $('#colorUniverse');

  if (heroVisual && universe && !reduceMotion && finePointer) {
    heroVisual.addEventListener('pointermove', event => {
      const rect = heroVisual.getBoundingClientRect();

      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;

      universe.style.transform = `
        translate3d(${x * 18}px, ${y * 18}px, 0)
        rotateX(${-y * 7}deg)
        rotateY(${x * 7}deg)
      `;
    });

    heroVisual.addEventListener('pointerleave', () => {
      universe.style.transform = '';
    });
  }


  // =========================================================
  // 8. EXPERIENCE CARD TILT
  // =========================================================

  const cards = $$('.experience-card');

  if (!reduceMotion && finePointer) {
    cards.forEach(card => {
      card.addEventListener('pointermove', event => {
        const rect = card.getBoundingClientRect();

        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;

        card.style.transform = `
          perspective(900px)
          translateY(-7px)
          rotateX(${(0.5 - y) * 5}deg)
          rotateY(${(x - 0.5) * 5}deg)
        `;
      });

      card.addEventListener('pointerleave', () => {
        card.style.transform = '';
      });
    });
  }


  // =========================================================
  // 9. FAQ
  // =========================================================

  const faqItems = $$('.faq-list details');

  faqItems.forEach(item => {
    item.addEventListener('toggle', () => {
      if (!item.open) return;

      faqItems.forEach(other => {
        if (other !== item) other.open = false;
      });
    });
  });


  // =========================================================
  // 10. VISIONCOLOR — INTERACTIVE COLOR SCREENING
  // =========================================================

  const startButton = $('#startTest');

  if (startButton) {
    const plates = [
      { answer: '12', options: ['17', '13'], file: 'Ishihara_12.png' },
      { answer: '27', options: ['25', '41'], file: 'Ishihara_27.png' },
      { answer: '6', options: ['8', '5'], file: 'Ishihara_6.png' },
      { answer: '96', options: ['98', '76'], file: 'Ishihara_96.png' },
      { answer: '74', options: ['21', '71'], file: 'Ishihara_74.png' },
      { answer: '42', options: ['43', '29'], file: 'Ishihara_42.png' }
    ];

    const HISTORY_KEY = 'visioncolor:test-history';

    let currentIndex = 0;
    let answers = [];
    let choices = [];
    let previousFocus = null;
    let isSubmitting = false;
    let submitted = false;

    const modal = document.createElement('div');
    modal.className = 'vc-modal';
    modal.setAttribute('aria-hidden', 'true');

    modal.innerHTML = `
      <div class="vc-modal-backdrop"></div>

      <div class="vc-modal-dialog vc-test-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vcModalTitle"
        tabindex="-1">

        <button class="vc-modal-close" type="button"
          aria-label="Tutup">×</button>

        <div class="vc-modal-content vc-test-content"
          id="vcTestContent"></div>
      </div>
    `;

    document.body.appendChild(modal);

    const dialog = $('.vc-modal-dialog', modal);
    const content = $('#vcTestContent', modal);
    const closeButton = $('.vc-modal-close', modal);
    const backdrop = $('.vc-modal-backdrop', modal);

    function shuffle(items) {
      const result = [...items];

      for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
      }

      return result;
    }

    function openModal() {
      previousFocus = document.activeElement;

      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.classList.add('modal-open');

      requestAnimationFrame(() => dialog.focus());
    }

    function closeModal() {
      modal.classList.remove('is-open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('modal-open');

      previousFocus?.focus();
    }

    function showIntro() {
      content.innerHTML = `
        <span class="vc-modal-eyebrow">
          <span class="status-dot"></span>
          VISIONCOLOR SCREENING
        </span>

        <div class="vc-modal-symbol">V.</div>

        <h2 id="vcModalTitle">
          Discover your<br><em>color perception.</em>
        </h2>

        <p>
          Kamu akan melihat enam pola titik berwarna.
          Amati setiap pola, lalu pilih angka yang menurutmu terlihat.
        </p>

        <div class="vc-test-instructions">
          <div><span>01</span> Amati pola dengan saksama.</div>
          <div><span>02</span> Pilih jawaban yang kamu lihat.</div>
          <div><span>03</span> Selesaikan seluruh enam pertanyaan.</div>
        </div>

        <p class="vc-test-notice">
          Gunakan layar dengan kecerahan yang nyaman.
          Hasil hanya bersifat edukatif dan bukan diagnosis medis.
        </p>

        <button class="vc-modal-action" type="button"
          data-action="start">
          Mulai tes <span>↗</span>
        </button>

        <button class="vc-test-history-link" type="button"
          data-action="history">
          Lihat riwayat hasil
        </button>
      `;
    }

    function startTest() {
      currentIndex = 0;
      answers = Array(plates.length).fill(null);
      submitted = false;
      isSubmitting = false;

      choices = plates.map(plate =>
        shuffle([
          ...plate.options,
          plate.answer,
          'Tidak melihat angka'
        ])
      );

      showQuestion();
    }

    function showQuestion() {
      const plate = plates[currentIndex];
      const selected = answers[currentIndex];
      const progress = ((currentIndex + 1) / plates.length) * 100;

      content.innerHTML = `
        <div class="vc-test-topline">
          <span class="vc-modal-eyebrow">COLOR PERCEPTION TEST</span>

          <span class="vc-test-counter">
            ${String(currentIndex + 1).padStart(2, '0')}
            <span>/ ${String(plates.length).padStart(2, '0')}</span>
          </span>
        </div>

        <div class="vc-test-progress">
          <span style="width:${progress}%"></span>
        </div>

        <h2 id="vcModalTitle" class="vc-test-heading">
          Angka apa yang<br><em>kamu lihat?</em>
        </h2>

        <p class="vc-test-subtitle">
          Amati pola berikut dan pilih satu jawaban.
        </p>

        <div class="vc-plate-frame">
          <img
            class="vc-test-plate"
            src="assets/plates/${plate.file}"
            alt="Pola titik warna pertanyaan ${currentIndex + 1}"
            draggable="false">
        </div>

        <div class="vc-answer-grid">
          ${choices[currentIndex].map(option => `
            <button
              type="button"
              class="vc-answer-option ${selected === option ? 'selected' : ''}"
              data-answer="${option}"
              aria-pressed="${selected === option}">
              ${option}
            </button>
          `).join('')}
        </div>

        <div class="vc-test-navigation">
          <button type="button" class="vc-test-back"
            data-action="previous"
            ${currentIndex === 0 ? 'disabled' : ''}>
            ← Sebelumnya
          </button>

          <button type="button" class="vc-modal-action"
            data-action="${currentIndex === plates.length - 1 ? 'finish' : 'next'}"
            ${selected === null ? 'disabled' : ''}>
            ${currentIndex === plates.length - 1 ? 'Lihat hasil' : 'Selanjutnya'}
            <span>↗</span>
          </button>
        </div>
      `;
    }


    // =======================================================
    // 11. LOCAL HISTORY
    // =======================================================

    function getHistory() {
      try {
        const stored = JSON.parse(localStorage.getItem(HISTORY_KEY));
        return Array.isArray(stored) ? stored : [];
      } catch {
        return [];
      }
    }

    function saveResult(score) {
      try {
        const history = getHistory();

        history.unshift({
          date: new Date().toISOString(),
          score,
          total: plates.length
        });

        localStorage.setItem(
          HISTORY_KEY,
          JSON.stringify(history.slice(0, 20))
        );

        return true;
      } catch (error) {
        console.warn('Riwayat hasil tidak dapat disimpan:', error);
        return false;
      }
    }


    // =======================================================
    // 12. RESULT SCREEN
    // =======================================================

    function showResult() {
      const score = answers.reduce((total, answer, index) => {
        return total + (answer === plates[index].answer ? 1 : 0);
      }, 0);

      saveResult(score);

      content.innerHTML = `
        <span class="vc-modal-eyebrow">YOUR SCREENING RESULT</span>

        <div class="vc-result-score">
          <strong>${score}</strong>
          <span> / ${plates.length}</span>
        </div>

        <h2 id="vcModalTitle">
          Your responses,<br><em>your perspective.</em>
        </h2>

        <p>
          ${score} dari ${plates.length} jawaban sesuai dengan
          kunci jawaban pada stimulus yang digunakan.
        </p>

        <div class="vc-result-list">
          ${plates.map((plate, index) => {
            const correct = answers[index] === plate.answer;

            return `
              <div class="vc-result-row">
                <span>PLATE ${String(index + 1).padStart(2, '0')}</span>
                <strong>${answers[index] || '—'}</strong>
                <span class="${correct ? 'result-match' : 'result-different'}">
                  ${correct ? 'Sesuai kunci' : 'Berbeda dari kunci'}
                </span>
              </div>
            `;
          }).join('')}
        </div>

        <div class="vc-result-disclaimer">
          <strong>Perlu diketahui</strong>
          Skor ini hanya menunjukkan kesesuaian jawaban terhadap
          kunci pada enam stimulus yang digunakan. Hasil ini tidak
          menentukan jenis maupun tingkat gangguan persepsi warna
          dan bukan diagnosis medis.
        </div>

        <div class="vc-result-actions">
          <button class="vc-modal-action" type="button"
            data-action="restart">
            Ulangi tes <span>↗</span>
          </button>

          <button class="vc-test-history-link" type="button"
            data-action="history">
            Riwayat hasil
          </button>

          <button class="vc-modal-action" type="button"
            data-action="submit">
            Kirim jawaban <span>↗</span>
          </button>
        </div>

        <p class="vc-test-notice" id="vcSubmitStatus" role="status">
          Pengiriman bersifat opsional. Jawaban dikirim tanpa nama
          atau email dan menggunakan ID acak.
        </p>
      `;
    }


    // =======================================================
    // 13. SUBMIT RESPONSES TO FLASK BACKEND
    // =======================================================

    async function submitResponses(button) {
      if (isSubmitting || submitted) return;

      const consent = window.confirm(
        'Apakah kamu setuju mengirim enam jawaban tes ke server VisionColor? ' +
        'Jawaban disimpan tanpa nama atau email dan digunakan untuk pengembangan penelitian.'
      );

      if (!consent) return;

      isSubmitting = true;
      button.disabled = true;
      button.textContent = 'Mengirim...';

      const status = $('#vcSubmitStatus', content);

      const payload = {
        consent: true,
        responses: plates.map((plate, index) => ({
          plate_id: plate.file.replace('.png', ''),
          answer: answers[index]
        }))
      };

      try {
        const response = await fetch(
          'http://127.0.0.1:5000/api/submit-test',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(payload)
          }
        );

        const result = await response.json();

        if (!response.ok) {
          throw new Error(
            result.message || 'Pengiriman gagal.'
          );
        }

        submitted = true;
        button.textContent = 'Jawaban terkirim ✓';

        if (status) {
          status.textContent =
            'Berhasil! Jawabanmu sudah tersimpan di database VisionColor.';
        }

      } catch (error) {
        console.error('Pengiriman gagal:', error);

        button.disabled = false;
        button.textContent = 'Coba kirim lagi';

        if (status) {
          status.textContent =
            'Pengiriman belum berhasil. Pastikan Flask masih berjalan.';
        }

      } finally {
        isSubmitting = false;
      }
    }


    // =======================================================
    // 14. HISTORY SCREEN
    // =======================================================

    function showHistory() {
      const history = getHistory();

      content.innerHTML = `
        <span class="vc-modal-eyebrow">YOUR JOURNEY</span>

        <h2 id="vcModalTitle">
          Screening<br><em>history.</em>
        </h2>

        <p>Riwayat hasil tes yang tersimpan pada perangkat ini.</p>

        <div class="vc-history-list">
          ${history.length ? history.map(item => `
            <div class="vc-history-row">
              <div>
                <strong>${new Date(item.date).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric'
                })}</strong>

                <span>${new Date(item.date).toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit'
                })}</span>
              </div>

              <strong>${item.score} / ${item.total}</strong>
            </div>
          `).join('') : `
            <p class="vc-history-empty">
              Belum ada riwayat tes. Mulai eksplorasi pertamamu!
            </p>
          `}
        </div>

        <button class="vc-modal-action" type="button"
          data-action="back-intro">
          Kembali <span>↗</span>
        </button>
      `;
    }


    // =======================================================
    // 15. MODAL EVENTS
    // =======================================================

    startButton.addEventListener('click', () => {
      showIntro();
      openModal();
    });

    closeButton.addEventListener('click', closeModal);
    backdrop.addEventListener('click', closeModal);

    modal.addEventListener('click', event => {
      const answerButton = event.target.closest('[data-answer]');

      if (answerButton) {
        answers[currentIndex] = answerButton.dataset.answer;
        showQuestion();
        return;
      }

      const actionButton = event.target.closest('[data-action]');

      if (!actionButton || actionButton.disabled) return;

      switch (actionButton.dataset.action) {
        case 'start':
          startTest();
          break;

        case 'next':
          if (answers[currentIndex] === null) return;
          currentIndex++;
          showQuestion();
          break;

        case 'previous':
          if (currentIndex > 0) {
            currentIndex--;
            showQuestion();
          }
          break;

        case 'finish':
          if (answers.some(answer => answer === null)) return;
          showResult();
          break;

        case 'restart':
          startTest();
          break;

        case 'submit':
          submitResponses(actionButton);
          break;

        case 'history':
          showHistory();
          break;

        case 'back-intro':
          showIntro();
          break;
      }
    });


    // =======================================================
    // 16. KEYBOARD ACCESSIBILITY
    // =======================================================

    modal.addEventListener('keydown', event => {
      if (event.key !== 'Tab') return;

      const focusable = $$(
        'button:not([disabled])',
        dialog
      );

      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (
        !event.shiftKey &&
        document.activeElement === last
      ) {
        event.preventDefault();
        first.focus();
      }
    });

    document.addEventListener('keydown', event => {
      if (
        event.key === 'Escape' &&
        modal.classList.contains('is-open')
      ) {
        closeModal();
      }
    });
  }


  // =========================================================
  // 17. SMOOTH ANCHOR NAVIGATION
  // =========================================================

  $$('a[href^="#"]').forEach(link => {
    link.addEventListener('click', event => {
      const targetId = link.getAttribute('href');

      if (!targetId || targetId === '#') return;

      const target = $(targetId);

      if (!target) return;

      event.preventDefault();
      closeMenu();

      target.scrollIntoView({
        behavior: reduceMotion ? 'auto' : 'smooth',
        block: 'start'
      });
    });
  });


  // =========================================================
  // 18. INITIALIZE
  // =========================================================

  document.documentElement.classList.add('js-ready');

  console.log(
    '%c VISIONCOLOR ',
    'background: linear-gradient(120deg,#e9a0bd,#a995df); color:#fff; padding:8px 14px; border-radius:8px; font-weight:bold;'
  );

  console.log('See beyond what you see. ✳');

});

(() => {
  const container = document.getElementById('colorUniverse') || document.querySelector('.color-universe');
  if (!container) return;

  let canvas = container.querySelector('.glass-orb-canvas');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.className = 'glass-orb-canvas';
    container.prepend(canvas);
  }

  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  let pointerX = 0;
  let pointerY = 0;
  let smoothX = 0;
  let smoothY = 0;

  function resize() {
    const rect = container.getBoundingClientRect();
    width = Math.max(rect.width, 280);
    height = Math.max(rect.height, 280);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pointermove', (e) => {
    const nx = (e.clientX / window.innerWidth - 0.5) * 2;
    const ny = (e.clientY / window.innerHeight - 0.5) * 2;
    pointerX = nx;
    pointerY = ny;
  }, { passive: true });

  resize();

  function drawEllipseArc(cx, cy, rx, ry, rot, startAngle, endAngle, color, lineWidth, blur) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, startAngle, endAngle);
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    if (blur > 0) {
      ctx.shadowColor = color;
      ctx.shadowBlur = blur;
    }
    ctx.stroke();
    ctx.restore();
  }

  function render(time) {
    const t = time * 0.001;
    smoothX += (pointerX - smoothX) * 0.06;
    smoothY += (pointerY - smoothY) * 0.06;

    ctx.clearRect(0, 0, width, height);

    const cx = width * 0.5 + smoothX * 12;
    const cy = height * 0.5 + smoothY * 12;
    const radius = Math.min(width, height) * 0.31;

    // 1. Lingkaran aura besar samar di belakang bola
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx + 18, cy - 26, radius * 1.48, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(245, 224, 255, 0.28)';
    ctx.fill();
    ctx.restore();

    // 2. Orbit belakang (bagian atas/belakang bola)
    drawEllipseArc(cx, cy, radius * 1.72, radius * 0.44, -0.16 + Math.sin(t * 0.4) * 0.03, Math.PI, Math.PI * 2, 'rgba(255, 245, 255, 0.78)', 2.2, 10);
    drawEllipseArc(cx + 8, cy + 6, radius * 1.62, radius * 0.52, -0.06 + Math.cos(t * 0.35) * 0.03, Math.PI, Math.PI * 2, 'rgba(225, 210, 255, 0.65)', 1.5, 8);
    drawEllipseArc(cx + 12, cy - 10, radius * 1.38, radius * 1.05, 0.24, Math.PI * 1.05, Math.PI * 1.95, 'rgba(255, 250, 255, 0.55)', 1.4, 8);

    // 3. Badan bola kaca 3D iridescent
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    // Dasar gradien pastel ungu - biru - pink - peach
    const baseGrad = ctx.createRadialGradient(
      cx - radius * 0.35 + smoothX * 14,
      cy - radius * 0.38 + smoothY * 14,
      radius * 0.08,
      cx,
      cy,
      radius * 1.15
    );
    baseGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    baseGrad.addColorStop(0.26, 'rgba(182, 228, 255, 0.85)');
    baseGrad.addColorStop(0.55, 'rgba(216, 174, 252, 0.82)');
    baseGrad.addColorStop(0.82, 'rgba(252, 152, 214, 0.86)');
    baseGrad.addColorStop(1, 'rgba(248, 194, 176, 0.9)');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Awan warna cair berputar di dalam bola
    const swirlAngle = t * 0.35 + smoothX * 0.5;
    const pinkBlobX = cx + Math.cos(swirlAngle) * radius * 0.25;
    const pinkBlobY = cy + Math.sin(swirlAngle) * radius * 0.25;
    const pinkGrad = ctx.createRadialGradient(pinkBlobX, pinkBlobY, radius * 0.05, pinkBlobX, pinkBlobY, radius * 0.75);
    pinkGrad.addColorStop(0, 'rgba(255, 128, 208, 0.65)');
    pinkGrad.addColorStop(1, 'rgba(255, 128, 208, 0)');
    ctx.fillStyle = pinkGrad;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    const cyanBlobX = cx - Math.cos(swirlAngle * 0.8) * radius * 0.32;
    const cyanBlobY = cy - Math.sin(swirlAngle * 0.8) * radius * 0.28;
    const cyanGrad = ctx.createRadialGradient(cyanBlobX, cyanBlobY, radius * 0.05, cyanBlobX, cyanBlobY, radius * 0.72);
    cyanGrad.addColorStop(0, 'rgba(128, 224, 255, 0.62)');
    cyanGrad.addColorStop(1, 'rgba(128, 224, 255, 0)');
    ctx.fillStyle = cyanGrad;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Lensa kaca dalam & caustics melengkung
    ctx.save();
    ctx.translate(cx - radius * 0.05 + smoothX * 8, cy + radius * 0.02 + smoothY * 8);
    ctx.rotate(-0.35 + Math.sin(t * 0.5) * 0.08);
    ctx.beginPath();
    ctx.ellipse(0, 0, radius * 0.76, radius * 0.72, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const innerShine = ctx.createRadialGradient(-radius * 0.2, -radius * 0.22, radius * 0.05, 0, 0, radius * 0.74);
    innerShine.addColorStop(0, 'rgba(255, 255, 255, 0.45)');
    innerShine.addColorStop(0.65, 'rgba(255, 255, 255, 0.05)');
    innerShine.addColorStop(1, 'rgba(170, 130, 235, 0.25)');
    ctx.fillStyle = innerShine;
    ctx.fill();
    ctx.restore();

    // Kilau specular tajam di atas bola
    const specGrad = ctx.createRadialGradient(
      cx - radius * 0.34,
      cy - radius * 0.42,
      radius * 0.02,
      cx - radius * 0.28,
      cy - radius * 0.36,
      radius * 0.46
    );
    specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    specGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.32)');
    specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = specGrad;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    // Rim shadow tebal di tepi bola agar berasa 3D
    const rimGrad = ctx.createRadialGradient(cx, cy, radius * 0.72, cx, cy, radius);
    rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    rimGrad.addColorStop(0.84, 'rgba(255, 255, 255, 0.35)');
    rimGrad.addColorStop(0.95, 'rgba(128, 92, 198, 0.38)');
    rimGrad.addColorStop(1, 'rgba(255, 255, 255, 0.85)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);

    ctx.restore();

    // Tepi luar bola kaca
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    // 4. Orbit depan (bagian bawah/depan yang menyilang bola)
    drawEllipseArc(cx, cy, radius * 1.72, radius * 0.44, -0.16 + Math.sin(t * 0.4) * 0.03, 0, Math.PI, 'rgba(255, 248, 255, 0.92)', 2.4, 12);
    drawEllipseArc(cx + 8, cy + 6, radius * 1.62, radius * 0.52, -0.06 + Math.cos(t * 0.35) * 0.03, 0, Math.PI, 'rgba(232, 214, 255, 0.78)', 1.6, 10);
    drawEllipseArc(cx + 12, cy - 10, radius * 1.38, radius * 1.05, 0.24, Math.PI * 0.05, Math.PI * 0.95, 'rgba(255, 250, 255, 0.68)', 1.5, 9);

    requestAnimationFrame(render);
  }

  requestAnimationFrame(render);
})();