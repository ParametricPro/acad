(() => {
  'use strict';
  const { clean, object, normalizePhone, formatPhone, validPhone, safeHttps: external } = window.PARAMETRIC_UTILS;
  const root = document.documentElement;
  const editing = root.classList.contains('is-editing');
  const defaults = [
    {id:'revit-ar',title:'Revit AR',focus:'Архитектурное проектирование',description:'Архитектурная модель и работа с проектом в Autodesk Revit. Инструменты для архитектурных задач.',duration:'4 недели',price:'120 000 ₸',image:'public/images/parametric/course-ar.jpg',imageAlt:'ЖК Almura — проект из портфолио Parametric'},
    {id:'revit-bim',title:'Revit BIM',focus:'Информационное моделирование',description:'Информационное моделирование в Autodesk Revit. BIM-подход к организации проектной работы.',duration:'3 недели',price:'120 000 ₸',image:'public/images/parametric/course-bim.jpg',imageAlt:'БЦ Rozybakiev — проект из портфолио Parametric'},
    {id:'revit-claude',title:'Revit + Claude',focus:'Проектирование и искусственный интеллект',description:'Autodesk Revit и Claude в одном рабочем процессе. Искусственный интеллект в архитектурных задачах.',duration:'3 недели',price:'80 000 ₸',image:'public/images/parametric/course-ai.jpg',imageAlt:'Almaty Arena / Comfort-11 — проект из портфолио Parametric'}
  ];
  const $ = selector => document.querySelector(selector);
  const $$ = selector => document.querySelectorAll(selector);
  const escape = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const newTab = 'target="_blank" rel="noopener noreferrer"';
  const imagePath = (value, fallback) => /^(public\/images\/parametric|data\/uploads)\/[a-z0-9_-]+\.(jpe?g|png|webp)$/i.test(clean(value)) ? value.trim() : fallback;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- настройки → модель ---------- */
  let rawConfig = structuredClone(object(window.PARAMETRIC_CONFIG));
  let model;
  function normalize(raw) {
    const contacts = object(raw.contacts);
    const number = clean(contacts.whatsappNumber).replace(/\D/g, '');
    const whatsappNumber = /^7[67]\d{9}$/.test(number) ? number : '77078207161';
    const list = Array.isArray(raw.courses) ? raw.courses.filter(c => clean(object(c).title)) : [];
    const courses = (editing ? (Array.isArray(raw.courses) ? raw.courses : []) : list.length ? list : defaults).map((value, i) => {
      const c = object(value), d = defaults[i % defaults.length];
      const pick = (key, fallback) => editing ? (typeof c[key] === 'string' ? c[key] : '') : clean(c[key], fallback);
      return {id:`course-${i}`,index:i,title:pick('title',d.title),focus:pick('focus',d.focus),description:pick('description',d.description),duration:pick('duration',d.duration),price:pick('price',d.price),oldPrice:clean(c.oldPrice),discountLabel:clean(c.discountLabel),image:imagePath(c.image,d.image),imageAlt:clean(c.imageAlt,d.imageAlt)};
    });
    return {
      contacts, courses, whatsappNumber,
      brand: clean(contacts.brand, 'PARAMETRIC ACADEMY'),
      phoneDisplay: clean(contacts.phoneDisplay, '+7 707 820 71 61'),
      format: clean(contacts.format, 'Онлайн'),
      banner: object(raw.topBanner)
    };
  }
  const wa = text => `https://wa.me/${model.whatsappNumber}${text ? '?text=' + encodeURIComponent(text) : ''}`;
  const courseMessage = c => `Здравствуйте! Хочу записаться на курс «${c.title}».\nСтоимость: ${c.price}\nДлительность: ${c.duration}\nПодскажите, пожалуйста, подробности обучения.`;
  const price = c => `${c.oldPrice ? `<del class="old-price">${escape(c.oldPrice)}</del>` : ''}<span class="price" data-edit="courses.${c.index}.price">${escape(c.price)}</span>${c.discountLabel ? `<span class="discount">${escape(c.discountLabel)}</span>` : ''}`;

  /* ---------- отрисовка ---------- */
  function renderCourses() {
    $('#course-grid').innerHTML = model.courses.map((c,i) => `<article class="course-card" data-course="${i}"><div class="course-top"><span>${String(i+1).padStart(2,'0')} / COURSE</span><span class="online">ONLINE</span></div><div class="course-copy"><h3 data-edit="courses.${i}.title">${escape(c.title)}</h3><p class="course-description" data-edit="courses.${i}.description" data-multiline>${escape(c.description)}</p></div><div class="course-image"><img src="${escape(c.image)}" alt="${escape(c.imageAlt)}" width="700" height="400" loading="lazy"></div><div class="course-details"><div class="course-price-row"><span class="duration" data-edit="courses.${i}.duration">${escape(c.duration)}</span><div>${price(c)}</div></div></div><div class="course-actions"><a class="button button-primary" href="${escape(wa(courseMessage(c)))}" ${newTab}>Записаться в WhatsApp <span aria-hidden="true">↗</span><span class="sr-only">на ${escape(c.title)}</span></a><a class="text-link" href="#contact" data-select-course="${c.id}">Заполнить заявку на сайте<span class="sr-only">: ${escape(c.title)}</span></a></div></article>`).join('');
    $$('.course-image img').forEach(img => img.addEventListener('error', () => { if (!img.dataset.fallback) { img.dataset.fallback = 'true'; img.src = defaults[0].image; } }));
  }
  function renderPricing() {
    $('#pricing-rows').innerHTML = model.courses.map(c => `<div class="pricing-row" role="row"><div class="pricing-title" role="rowheader"><span class="pricing-name">${escape(c.title)}</span><span class="pricing-focus" data-edit="courses.${c.index}.focus">${escape(c.focus)}</span></div><div class="pricing-format" role="cell"><span class="pricing-label">Формат</span>${escape(model.format)}</div><div class="pricing-duration" role="cell"><span class="pricing-label">Длительность</span>${escape(c.duration)}</div><div class="pricing-cost" role="cell"><span class="pricing-label">Стоимость</span>${price(c).replace(/ data-edit="[^"]*"/, '')}</div><div role="cell" class="pricing-action"><a class="button button-outline" href="${escape(wa(courseMessage(c)))}" ${newTab}>Записаться в WhatsApp ↗<span class="sr-only">: ${escape(c.title)}</span></a></div></div>`).join('');
  }
  function renderSelect() {
    const select = $('#course'), current = select.value;
    select.replaceChildren(new Option('Выбери программу', ''), ...model.courses.map(c => new Option(c.title || 'Без названия', c.id)));
    if (model.courses.some(c => c.id === current)) select.value = current;
  }
  function renderContacts() {
    const c = model.contacts;
    $$('[data-phone]').forEach(el => { el.textContent = model.phoneDisplay; el.href = `tel:+${model.whatsappNumber}`; });
    $$('[data-whatsapp]').forEach(el => { el.href = wa(); });
    $$('[data-brand]').forEach(el => { el.textContent = model.brand; });
    $$('[data-location]').forEach(el => { el.textContent = clean(c.location,'Алматы, Казахстан'); });
    $$('[data-format]').forEach(el => { el.textContent = model.format; });
    $$('[data-academy]').forEach(el => { el.href = external(c.instagramAcademy,'https://www.instagram.com/parametric_acad?cnvx=dGtjcTRiY3phcnJ0'); });
    $$('[data-studio]').forEach(el => { el.href = external(c.instagramStudio,'https://www.instagram.com/parametric.pro/'); });
  }
  let dismissed = false;
  try { dismissed = sessionStorage.getItem('pa-banner-dismissed') === 'yes'; } catch { /* Private/file browsers may disable session storage. */ }
  function renderBanner() {
    const banner = model.banner, bannerText = clean(banner.text), promoCode = clean(banner.promoCode);
    const show = banner.enabled === true && (editing || ((bannerText || promoCode) && !dismissed));
    $('#announcement').hidden = !show;
    if (!show) return;
    if (document.activeElement !== $('#banner-text')) $('#banner-text').textContent = editing ? (typeof banner.text === 'string' ? banner.text : '') : bannerText;
    $('#banner-promo').textContent = promoCode ? `Промокод: ${promoCode}` : '';
    $('#banner-promo').hidden = !promoCode;
    const linkText = clean(banner.linkText);
    $('#banner-link').textContent = linkText;
    $('#banner-link').hidden = !linkText;
    $('#banner-link').href = /^#(hero|courses|about|advantages|pricing|contact)$/.test(clean(banner.linkHref)) ? banner.linkHref.trim() : '#courses';
  }
  /* Микроразметка для поисковиков: курсы и цены берутся из актуальных настроек редактора. */
  function renderStructuredData() {
    const script = $('#structured-data');
    if (!script) return;
    try {
      const data = JSON.parse(script.textContent), list = data['@graph'].find(node => node['@type'] === 'ItemList');
      const org = data['@graph'].find(node => node['@type'] === 'EducationalOrganization');
      if (org) org.telephone = '+' + model.whatsappNumber;
      list.itemListElement = model.courses.map((c, i) => {
        const amount = c.price.replace(/[^\d]/g, ''), weeks = (c.duration.match(/\d+/) || [])[0];
        return { '@type': 'ListItem', position: i + 1, item: { '@type': 'Course', name: c.title, description: c.description || c.focus, inLanguage: 'ru', provider: { '@id': 'https://acad.parametricpro.kz/#org' },
          ...(amount ? { offers: { '@type': 'Offer', price: amount, priceCurrency: 'KZT', availability: 'https://schema.org/InStock', url: 'https://acad.parametricpro.kz/#pricing', category: 'Paid' } } : {}),
          hasCourseInstance: { '@type': 'CourseInstance', courseMode: 'Online', ...(weeks && /недел/i.test(c.duration) ? { courseWorkload: `P${weeks}W` } : {}) } } };
      });
      script.textContent = JSON.stringify(data);
    } catch { /* Разметка не должна ломать страницу. */ }
  }
  /** Перерисовать сайт по настройкам. parts — какие области (по умолчанию все). */
  function render(nextConfig, parts = ['courses','pricing','select','contacts','banner']) {
    if (nextConfig) rawConfig = nextConfig;
    model = normalize(rawConfig);
    if (parts.includes('courses')) renderCourses();
    if (parts.includes('pricing')) renderPricing();
    if (parts.includes('select')) renderSelect();
    if (parts.includes('contacts')) renderContacts();
    if (parts.includes('banner')) renderBanner();
    if (parts.includes('courses') && !editing) renderStructuredData();
    document.dispatchEvent(new CustomEvent('parametric:render', { detail: { parts } }));
  }

  /* Живые настройки из редактора (data/live-config.json) важнее site-config.js.
     Если файла нет или сервер не ответил за 2.5 с — остаются значения по умолчанию. */
  let liveDoc = null;
  const live = Promise.race([
    fetch('data/live-config.json', { cache: 'no-cache', credentials: 'same-origin' }).then(r => r.ok ? r.json() : null).catch(() => null),
    new Promise(resolve => setTimeout(() => resolve(null), 2500))
  ]).then(doc => {
    if (doc && object(doc.config).courses) { liveDoc = doc; rawConfig = structuredClone(doc.config); }
  });
  const ready = live.then(() => { render(); return true; });
  window.PARAMETRIC_SITE = Object.freeze({
    ready, render, defaults,
    getConfig: () => structuredClone(rawConfig),
    getLive: () => liveDoc
  });

  /* ---------- интерфейс ---------- */
  function enter(element, kind = 'panel') {
    if (!element.animate) return;
    element.getAnimations().forEach(animation => animation.cancel());
    const frames = reducedMotion.matches
      ? [{ opacity: .85 }, { opacity: 1 }]
      : kind === 'field'
        ? [{ outlineColor: '#8e93ff', outlineOffset: '5px' }, { outlineColor: 'transparent', outlineOffset: '9px' }]
        : [{ opacity: .65, transform: kind === 'feedback' ? 'translateY(6px)' : 'translateY(-8px)' }, { opacity: 1, transform: 'none' }];
    element.animate(frames, { duration: reducedMotion.matches ? 100 : kind === 'field' ? 650 : 250, easing: 'cubic-bezier(.16,1,.3,1)' });
  }
  $('#dismiss-banner').addEventListener('click', async () => {
    if (editing) return;
    const strip = $('#announcement');
    $('#dismiss-banner').disabled = true;
    // Move focus before removing the button that currently owns it.
    $('.site-header .brand').focus({ preventScroll: true });
    if (!reducedMotion.matches && strip.animate) {
      const height = strip.offsetHeight;
      try { await strip.animate([{ height: height + 'px', opacity: 1 }, { height: '0px', opacity: 0 }], { duration: 180, easing: 'ease-out' }).finished; } catch {}
    }
    strip.hidden = true; dismissed = true;
    try { sessionStorage.setItem('pa-banner-dismissed','yes'); } catch {}
  });
  const toggle = $('#menu-toggle'), navigation = $('#navigation');
  let menuExit;
  function closeMenu(restoreFocus = false) {
    if (toggle.getAttribute('aria-expanded') !== 'true') return;
    toggle.setAttribute('aria-expanded', 'false');
    navigation.inert = true;
    const finish = () => { if (toggle.getAttribute('aria-expanded') !== 'true') navigation.classList.remove('is-open'); };
    if (!reducedMotion.matches && navigation.animate) {
      navigation.getAnimations().forEach(animation => animation.cancel());
      menuExit = navigation.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 140, easing: 'ease-out' });
      menuExit.finished.then(finish, finish);
    } else finish();
    if (restoreFocus) toggle.focus({ preventScroll: true });
  }
  function syncNavigation() {
    if (matchMedia('(min-width:960px)').matches) { menuExit?.cancel(); navigation.classList.remove('is-open'); navigation.inert = false; toggle.setAttribute('aria-expanded','false'); }
    else navigation.inert = toggle.getAttribute('aria-expanded') !== 'true';
  }
  toggle.addEventListener('click', () => {
    if (toggle.getAttribute('aria-expanded') === 'true') { closeMenu(true); return; }
    menuExit?.cancel(); navigation.classList.add('is-open'); navigation.inert = false;
    toggle.setAttribute('aria-expanded','true'); enter(navigation); navigation.querySelector('a').focus({ preventScroll:true });
  });
  navigation.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { event.preventDefault(); closeMenu(true); } });
  document.addEventListener('click', event => { if (!event.target.closest('.site-header')) closeMenu(); });
  matchMedia('(min-width:960px)').addEventListener('change', syncNavigation); syncNavigation();
  // One moving rule preserves the relationship between sections and desktop navigation.
  const navRule = document.createElement('span');
  navRule.className = 'nav-rule'; navRule.setAttribute('aria-hidden', 'true');
  navigation.append(navRule);
  function syncNavRule() {
    const active = navigation.querySelector('a[aria-current]');
    if (!active || !matchMedia('(min-width:960px)').matches) { navRule.hidden = true; return; }
    const previous = navRule.getBoundingClientRect();
    navRule.hidden = false;
    navRule.style.left = active.offsetLeft + 'px';
    navRule.style.width = active.offsetWidth + 'px';
    const next = navRule.getBoundingClientRect();
    navRule.getAnimations().forEach(animation => animation.cancel());
    if (!reducedMotion.matches && previous.width && navRule.animate) {
      navRule.animate([
        {transform:`translateX(${previous.left-next.left}px) scaleX(${previous.width/next.width})`},
        {transform:'none'}
      ], {duration:300,easing:'cubic-bezier(.16,1,.3,1)'});
    }
    navigation.classList.add('has-nav-rule');
  }
  window.addEventListener('resize', syncNavRule, {passive:true});
  document.fonts?.ready.then(syncNavRule);
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const id = ['advantages','team'].includes(entry.target.id) ? 'about' : entry.target.id;
      $$('.navigation a[href^="#"]').forEach(a => { if (a.hash === '#' + id) a.setAttribute('aria-current','location'); else a.removeAttribute('aria-current'); });
      syncNavRule();
    }), { rootMargin:'-18% 0px -55% 0px', threshold:0 });
    $$('main section[id]').forEach(section => observer.observe(section));
  }
  const dialog = $('#privacy-dialog');
  let dialogExit, dialogTrigger;
  function closeDialog() {
    if (!dialog.open || dialogExit) return;
    const finish = () => { dialogExit = null; dialog.close(); dialogTrigger?.focus({ preventScroll:true }); };
    if (!reducedMotion.matches && dialog.animate) {
      dialog.getAnimations().forEach(animation => animation.cancel());
      dialogExit = dialog.animate([{ opacity:1, transform:'none' }, { opacity:0, transform:'translateY(6px)' }], { duration:140, easing:'ease-out' });
      dialogExit.finished.then(finish, finish);
    } else finish();
  }
  [$('#privacy-open'),...$$('[data-privacy]')].forEach(btn => btn.addEventListener('click', () => {
    if (dialog.open) return;
    dialogTrigger = btn; dialog.showModal(); enter(dialog);
  }));
  [$('#privacy-close'),$('#privacy-done')].forEach(btn => btn.addEventListener('click', closeDialog));
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) { const r=dialog.getBoundingClientRect(); if (event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) closeDialog(); } });
  // Delegated: course cards are re-rendered by the editor.
  document.addEventListener('click', event => {
    const a = event.target.closest('[data-select-course]');
    if (!a || editing) return;
    event.preventDefault(); $('#course').value = a.dataset.selectCourse; clearError('course'); $('#form-success').hidden=true;
    $('#contact').scrollIntoView({ behavior:reducedMotion.matches ? 'auto' : 'smooth', block:'start' });
    $('#course').focus({ preventScroll:true }); enter($('#course'), 'field');
  });
  $('#phone').addEventListener('input', event => {
    // Preserve ordinary editing in the middle; format when typing at the end or on blur.
    const el=event.target, atEnd=el.selectionStart===el.value.length;
    if(atEnd && !event.isComposing && !String(event.inputType).startsWith('delete')) el.value=formatPhone(el.value);
    clearError('phone');
  });
  $('#phone').addEventListener('blur', () => { $('#phone').value=formatPhone($('#phone').value); });
  function clearError(id) { $('#'+id).removeAttribute('aria-invalid'); $('#'+id+'-error').textContent=''; $('#form-errors').textContent=''; }
  ['name','course','consent'].forEach(id => $('#'+id).addEventListener(id==='name'?'input':'change', () => clearError(id)));
  $('#application-form').addEventListener('input',()=>{$('#form-success').hidden=true;});
  $('#application-form').addEventListener('submit', event => {
    event.preventDefault();
    const name=$('#name').value.trim(), phone=normalizePhone($('#phone').value), course=model.courses.find(c=>c.id===$('#course').value), comment=$('#comment').value.trim();
    const errors = {};
    if (Array.from(name).length < 2) errors.name='Введи имя: не менее 2 символов.';
    if (!validPhone($('#phone').value)) errors.phone='Введи номер Казахстана: +7 и 10 цифр, начиная с 6 или 7.';
    if (!course) errors.course='Выбери курс из списка.';
    if (!$('#consent').checked) errors.consent='Подтверди согласие, чтобы подготовить заявку.';
    ['name','phone','course','consent'].forEach(id => { clearError(id); if(errors[id]) { $('#'+id).setAttribute('aria-invalid','true'); $('#'+id+'-error').textContent=errors[id]; } });
    $('#form-errors').textContent = Object.keys(errors).length ? 'Проверь выделенные поля: ' + Object.values(errors).join(' ') : '';
    if(Object.keys(errors).length) { $('#form-success').hidden=true; $('#'+Object.keys(errors)[0]).focus(); return; }
    const message=`Здравствуйте! Хочу оставить заявку в ${model.brand}.\n\nИмя: ${name}\nТелефон: +${phone}\nКурс: ${course.title}\nСтоимость: ${course.price}\nДлительность: ${course.duration}${comment?'\nКомментарий: '+comment:''}`;
    const url=wa(message);
    $('#whatsapp-fallback').href=url;
    try { window.open(url,'_blank','noopener,noreferrer'); } catch { /* The visible fallback works even when opening a window is forbidden. */ }
    $('#form-success').hidden=false;
    enter($('#form-success'), 'feedback');
    $('#form-success').focus({preventScroll:true});
    $('#form-success').scrollIntoView({behavior:reducedMotion.matches?'instant':'smooth',block:'nearest'});
  });
  ready.then(() => { $('#form-fields').disabled = false; $('#form-fallback').hidden = true; });
})();
