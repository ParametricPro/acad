/*
  Движение сайта Parametric Academy.

  1. Заставка (один раз за сессию): чертёжный лист со счётчиком 0→100, который идёт по реальной
     загрузке (шрифты, фото hero, настройки), затем лист поднимается и открывает hero.
  2. Вход hero: строки заголовка выезжают из масок, фото оседает из лёгкого приближения.
  3. При прокрутке: заголовки разделов поднимаются по словам из масок, фото открываются шторкой
     снизу, линии таблиц прочерчиваются слева направо, цены отсчитываются до своего значения.
  4. Параллакс фото hero и About, тонкая линия прогресса прокрутки, шапка прячется при прокрутке вниз.

  Всё видно и без скрипта: скрывается только то, что этот файл сам взялся показать.
  prefers-reduced-motion и режим редактирования — без движения.
*/
(() => {
  'use strict';
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const editing = root.classList.contains('is-editing');
  const fine = matchMedia('(min-width: 640px)').matches;
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const site = window.PARAMETRIC_SITE;
  const timeout = ms => new Promise(r => setTimeout(r, ms));

  if (reduced || editing) {
    root.classList.remove('is-intro', 'm-enter');
    $('#intro')?.remove();
    return;
  }

  /* ---------------- 1–2. Заставка и вход hero ---------------- */
  const intro = $('#intro');
  const heroImg = $('.hero-image img');
  const heroLoaded = heroImg && !heroImg.complete ? new Promise(r => { heroImg.addEventListener('load', r, { once: true }); heroImg.addEventListener('error', r, { once: true }); }) : Promise.resolve();
  const tasks = [document.fonts?.ready ?? Promise.resolve(), heroLoaded, site?.ready ?? Promise.resolve()];

  function playHero() { root.classList.add('m-go'); }

  if (intro && root.classList.contains('is-intro')) {
    const counter = intro.querySelector('.intro-count');
    const bar = intro.querySelector('.intro-bar');
    let done = 0, shown = 0, finished = false;
    tasks.forEach(t => Promise.resolve(t).finally(() => { done++; }));
    const started = performance.now(), MIN = 1100, MAX = 3200;
    function frame(now) {
      const elapsed = now - started;
      const target = elapsed > MAX ? 100 : Math.min(done / tasks.length * 100, elapsed / MIN * 100);
      shown += (target - shown) * .14;
      if (target - shown < .4) shown = target;
      const n = Math.round(shown);
      counter.textContent = String(n).padStart(3, '0');
      bar.style.transform = `scaleX(${shown / 100})`;
      if (n >= 100 && !finished) { finished = true; leave(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    function leave() {
      intro.classList.add('is-leaving');
      setTimeout(playHero, 380);
      setTimeout(() => { intro.remove(); root.classList.remove('is-intro'); }, 1400);
      try { sessionStorage.setItem('pa-intro', '1'); } catch {}
    }
  } else {
    intro?.remove();
    root.classList.remove('is-intro');
    if (root.classList.contains('m-enter')) Promise.race([document.fonts?.ready, timeout(600)]).then(() => requestAnimationFrame(playHero));
  }

  /* ---------------- 3. Появление при прокрутке ---------------- */
  const KINDS = [
    ['words', '.section-heading h2, .about-copy h2'],
    ['up', '.section-intro, .about-copy > p, .about-copy .text-link, .team-note, .portfolio-note, .contact-info, #application-form, .team-person h3, .team-person p, .team-person .text-link'],
    ['up', '.course-card'],
    ['rule', '.advantage-list > div, .pricing-row, .pricing-header'],
    ['media', '.course-image, .about-media, .team-image']
  ];

  function maskWords(heading) {
    const words = [];
    const walk = node => [...node.childNodes].forEach(n => {
      if (n.nodeType === 1) return walk(n);
      if (n.nodeType !== 3) return;
      const frag = document.createDocumentFragment();
      for (const part of n.textContent.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) { frag.append(part); continue; }
        const mask = document.createElement('span'), word = document.createElement('span');
        mask.className = 'rm'; word.className = 'rm-in'; word.textContent = part;
        mask.append(word); frag.append(mask); words.push(mask);
      }
      n.replaceWith(frag);
    });
    walk(heading);
    let top = null, line = -1;
    for (const w of words) { const t = w.offsetTop; if (t !== top) { top = t; line++; } w.style.setProperty('--ln', line); }
  }

  const io = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    let batch = 0;
    for (const { isIntersecting, target } of entries) {
      if (!isIntersecting) continue;
      io.unobserve(target);
      target.style.setProperty('--rv-delay', Math.min(batch++, 6) * 110 + 'ms');
      target.classList.add('is-revealed');
      // Когда движение закончилось, снимаем служебные состояния: маски не должны обрезать фокус и hover.
      if (target.dataset.rv !== 'words') setTimeout(() => { target.classList.remove('is-pending', 'is-revealed'); delete target.dataset.rv; target.style.removeProperty('--rv-delay'); }, 2400);
    }
  }, { threshold: .14, rootMargin: '0px 0px -8% 0px' }) : null;

  function watch(el, kind) {
    if (!io || el.dataset.rv || el.dataset.rvDone) return;
    el.dataset.rvDone = '1';
    if (el.getBoundingClientRect().top < innerHeight * .92) return; // уже на экране — не прячем
    el.dataset.rv = kind;
    if (kind === 'words') maskWords(el);
    el.classList.add('is-pending');
    io.observe(el);
  }
  function scan() { for (const [kind, selector] of KINDS) $$(selector).forEach(el => watch(el, kind)); }

  /* Цены отсчитываются до своего значения, когда показываются на экране. */
  const priceIO = 'IntersectionObserver' in window ? new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    priceIO.unobserve(target);
    countUp(target);
  }), { threshold: .6 }) : null;
  function countUp(el) {
    const m = el.textContent.match(/^(\D*?)(\d[\d\s  ]*\d|\d)(\D*)$/);
    if (!m) return;
    const sep = (m[2].match(/[\s  ]/) || [' '])[0];
    const value = Number(m[2].replace(/\D/g, ''));
    if (!value || value < 100) return;
    const final = el.textContent, start = performance.now(), D = 1300;
    const fmt = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    el.classList.add('is-counting');
    (function tick(now) {
      if (el.textContent !== final && !el.classList.contains('is-counting')) return;
      const p = Math.min(1, (now - start) / D), e = 1 - Math.pow(2, -10 * p);
      const n = p >= 1 ? value : Math.round(value * e / 1000) * 1000;
      el.textContent = m[1] + fmt(n) + m[3];
      if (p < 1) requestAnimationFrame(tick); else { el.textContent = final; el.classList.remove('is-counting'); }
    })(start);
  }
  function scanPrices() {
    if (!priceIO) return;
    $$('.price').forEach(el => { if (el.dataset.counted) return; el.dataset.counted = '1'; if (el.getBoundingClientRect().top > innerHeight * .9) priceIO.observe(el); });
  }

  // Ждём, пока заголовки получат свой шрифт (иначе строки масок посчитаются неверно) и пока отрисуются курсы.
  Promise.race([Promise.all([document.fonts?.ready, site?.ready]), timeout(1500)]).then(() => { scan(); scanPrices(); });
  document.addEventListener('parametric:render', () => { scan(); scanPrices(); });

  /* ---------------- 4. Прокрутка: параллакс, прогресс, шапка ---------------- */
  const header = $('.site-header');
  const progress = document.createElement('span');
  progress.className = 'scroll-progress'; progress.setAttribute('aria-hidden', 'true');
  header?.append(progress);
  const heroMedia = $('.hero-image');
  const aboutMedia = $('.about-media img');
  let lastY = scrollY, ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const y = scrollY, h = document.documentElement.scrollHeight - innerHeight;
      progress.style.transform = `scaleX(${h > 0 ? Math.min(1, y / h) : 0})`;
      if (fine && heroMedia && y < innerHeight * 1.2) heroMedia.style.transform = `translate3d(0, ${y * .28}px, 0)`;
      if (fine && aboutMedia) {
        const r = aboutMedia.parentElement.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight) {
          const p = (r.top + r.height / 2 - innerHeight / 2) / innerHeight; // −1…1
          aboutMedia.style.transform = `translate3d(0, ${p * -7}%, 0) scale(1.14)`;
        }
      }
      const menuOpen = $('#menu-toggle')?.getAttribute('aria-expanded') === 'true';
      const hide = y > 420 && y > lastY + 4 && !menuOpen && !header.contains(document.activeElement);
      if (hide) header.classList.add('is-tucked');
      else if (y < lastY - 4 || y < 420) header.classList.remove('is-tucked');
      header.classList.toggle('is-scrolled', y > 8);
      lastY = y;
    });
  }
  addEventListener('scroll', onScroll, { passive: true });
  header?.addEventListener('focusin', () => header.classList.remove('is-tucked'));
  onScroll();
})();
