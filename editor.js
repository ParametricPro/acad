/*
  Редактор Parametric Academy — работает прямо на сайте (index.html?edit) после входа через admin.html.

  • Тексты курсов (название, описание, срок, цена, направление) и объявление правятся кликом по ним.
  • Карточки курсов: замена фото, порядок, удаление; «Добавить курс».
  • Панель «Настройки»: все поля курсов, объявление, контакты, история версий.
  • «Сохранить» отправляет всё на сервер (api.php) — сайт меняется для всех посетителей сразу.
  • Несохранённые правки переживают перезагрузку вкладки (хранятся в этом браузере до сохранения).
*/
(() => {
  'use strict';

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const h = (tag, attrs = {}, ...children) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    el.append(...children.flat().filter(c => c != null && c !== false));
    return el;
  };
  const clone = v => structuredClone(v);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const DRAFT_KEY = 'pa-editor-draft';
  const LABELS = {
    title: 'Название курса', focus: 'Направление', description: 'Описание', duration: 'Длительность', price: 'Цена',
    oldPrice: 'Старая цена', discountLabel: 'Подпись скидки', imageAlt: 'Что на фото (для незрячих и поиска)',
    text: 'Текст объявления', promoCode: 'Промокод', linkText: 'Текст ссылки', linkHref: 'Куда ведёт ссылка',
    brand: 'Название', phoneDisplay: 'Телефон на сайте', whatsappNumber: 'Номер WhatsApp', instagramAcademy: 'Instagram Академии',
    instagramStudio: 'Instagram студии', location: 'Локация', format: 'Формат обучения'
  };
  const HINTS = {
    oldPrice: 'Зачёркнутая цена. Оставьте пустым, если скидки нет.', discountLabel: 'Например: «Скидка до 1 марта»',
    promoCode: 'Покажется рядом с объявлением. Можно оставить пустым.', whatsappNumber: '11 цифр, например 77078207161',
    phoneDisplay: 'Как номер выглядит на сайте', instagramAcademy: 'Ссылка, начинается с https://', instagramStudio: 'Ссылка, начинается с https://'
  };
  const LIMITS = { title: 80, focus: 120, description: 600, duration: 40, price: 40, oldPrice: 40, discountLabel: 60, imageAlt: 200, text: 200, promoCode: 40, linkText: 60, brand: 60, phoneDisplay: 30, whatsappNumber: 20, instagramAcademy: 300, instagramStudio: 300, location: 80, format: 40 };
  const ANCHORS = [['#courses', 'К курсам'], ['#pricing', 'К ценам'], ['#contact', 'К заявке'], ['#about', 'О нас'], ['#advantages', 'Преимущества'], ['#hero', 'Наверх']];

  let site, csrf = null, rev = null, saved, draft, busy = false;
  let bar, statusEl, saveBtn, undoBtn, panel, panelBody, fileInput, uploadTarget = null, toastTimer;

  /* ---------------- сервер ---------------- */
  async function api(action, { method = 'GET', body, form } = {}) {
    const headers = {};
    if (csrf) headers['X-CSRF-Token'] = csrf;
    if (body) headers['Content-Type'] = 'application/json';
    let r;
    try { r = await fetch(`api.php?action=${action}`, { method, credentials: 'same-origin', headers, body: form || (body && JSON.stringify(body)) }); }
    catch { throw Object.assign(new Error('Нет связи с сервером. Проверьте интернет — правки не потеряются, попробуйте ещё раз.'), { status: 0 }); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || `Сервер ответил ошибкой ${r.status}.`), { status: r.status });
    return data;
  }

  async function init() {
    for (let i = 0; i < 50 && !window.PARAMETRIC_SITE; i++) await new Promise(r => setTimeout(r, 40));
    site = window.PARAMETRIC_SITE;
    if (!site) return fatal('Сайт не загрузился. Обновите страницу.');
    let session;
    try { session = await api('session'); }
    catch { return fatal('Сервер редактора недоступен. Редактор работает только на хостинге с PHP 8.1+ (на Plesk — включён по умолчанию).'); }
    if (!session.authenticated) { location.replace('admin.html'); return; }
    csrf = session.csrf; rev = session.rev;
    await site.ready;
    saved = normalizeConfig(site.getConfig());
    draft = clone(saved);
    let restored = false;
    try {
      const stash = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (stash && stash.rev === rev && stash.config && !same(stash.config, saved)) { draft = normalizeConfig(stash.config); restored = true; }
      else localStorage.removeItem(DRAFT_KEY);
    } catch {}
    buildUI();
    document.addEventListener('parametric:render', decorate);
    site.render(clone(draft));
    sync();
    if (restored) toast('Восстановлены несохранённые правки из прошлого раза. Нажмите «Сохранить» или «Отменить правки».');
    else toast('Режим редактирования. Нажмите на цену или текст курса, чтобы изменить.');
  }

  function normalizeConfig(c) {
    c = c && typeof c === 'object' ? c : {};
    const str = v => typeof v === 'string' ? v : '';
    const b = c.topBanner || {}, k = c.contacts || {};
    return {
      topBanner: { enabled: b.enabled === true, text: str(b.text), promoCode: str(b.promoCode), linkText: str(b.linkText), linkHref: str(b.linkHref) || '#courses' },
      contacts: Object.fromEntries(['brand', 'phoneDisplay', 'whatsappNumber', 'instagramAcademy', 'instagramStudio', 'location', 'format'].map(key => [key, str(k[key])])),
      courses: (Array.isArray(c.courses) ? c.courses : []).map((x, i) => ({
        id: /^[a-z0-9-]{1,60}$/.test(str(x?.id)) ? x.id : 'course-' + Date.now().toString(36) + i,
        ...Object.fromEntries(['title', 'focus', 'description', 'duration', 'price', 'oldPrice', 'discountLabel', 'image', 'imageAlt'].map(key => [key, str(x?.[key])]))
      }))
    };
  }

  /* ---------------- общее состояние ---------------- */
  const get = path => path.split('.').reduce((o, k) => o?.[k], draft);
  function set(path, value) {
    const keys = path.split('.'), last = keys.pop();
    const target = keys.reduce((o, k) => o[k], draft);
    target[last] = value;
  }
  function changed(parts) {
    if (parts) site.render(clone(draft), parts);
    sync();
  }
  function sync() {
    const dirty = !same(draft, saved);
    document.documentElement.classList.toggle('ed-dirty', dirty);
    statusEl.textContent = busy ? 'Сохраняю…' : dirty ? 'Есть несохранённые правки' : 'Все правки сохранены';
    saveBtn.disabled = busy || !dirty;
    undoBtn.disabled = busy || !dirty;
    try { dirty ? localStorage.setItem(DRAFT_KEY, JSON.stringify({ rev, config: draft })) : localStorage.removeItem(DRAFT_KEY); } catch {}
    // Обновить поля панели, кроме того, в котором сейчас курсор.
    $$('[data-path]', panelBody).forEach(input => {
      if (input === document.activeElement) return;
      const v = get(input.dataset.path);
      if (input.type === 'checkbox') input.checked = v === true; else if (input.value !== (v ?? '')) input.value = v ?? '';
    });
  }

  /* ---------------- правка прямо на странице ---------------- */
  const plainOK = (() => { const d = document.createElement('div'); d.contentEditable = 'plaintext-only'; return d.contentEditable === 'plaintext-only'; })();
  function decorate() {
    $$('[data-edit]').forEach(el => {
      if (el.closest('.ed-ui')) return;
      el.contentEditable = plainOK ? 'plaintext-only' : 'true';
      el.spellcheck = true;
      el.classList.add('ed-editable');
      const key = el.dataset.edit.split('.').pop();
      el.dataset.placeholder = LABELS[key] || 'Текст';
      el.setAttribute('role', 'textbox');
      el.setAttribute('aria-label', (LABELS[key] || 'Текст') + ' — нажмите, чтобы изменить');
      if (el.dataset.multiline != null) el.setAttribute('aria-multiline', 'true');
    });
    $$('#course-grid .course-card').forEach((card, i) => {
      if ($('.ed-card-tools', card)) return;
      const total = draft.courses.length, title = draft.courses[i]?.title || `Курс ${i + 1}`;
      card.prepend(h('div', { class: 'ed-ui ed-card-tools', role: 'group', 'aria-label': `Действия: ${title}` },
        h('button', { type: 'button', class: 'ed-chip', onclick: () => pickPhoto(i) }, 'Сменить фото'),
        h('button', { type: 'button', class: 'ed-chip', onclick: () => openPanel('courses', i) }, 'Все поля'),
        h('button', { type: 'button', class: 'ed-chip ed-icon', 'aria-label': 'Переместить левее', disabled: i === 0, onclick: () => moveCourse(i, -1) }, '←'),
        h('button', { type: 'button', class: 'ed-chip ed-icon', 'aria-label': 'Переместить правее', disabled: i === total - 1, onclick: () => moveCourse(i, 1) }, '→'),
        h('button', { type: 'button', class: 'ed-chip ed-danger', disabled: total <= 1, onclick: () => removeCourse(i) }, 'Удалить')));
    });
    const grid = $('#course-grid');
    if (grid && !$('.ed-add', grid)) grid.append(h('button', { type: 'button', class: 'ed-ui ed-add', onclick: addCourse }, h('span', { 'aria-hidden': 'true' }, '+'), 'Добавить курс'));
  }
  document.addEventListener('input', event => {
    const el = event.target.closest?.('[data-edit]');
    if (!el || !draft) return;
    const path = el.dataset.edit;
    let value = (el.dataset.multiline != null ? el.innerText : el.textContent).replace(/ /g, ' ');
    if (el.dataset.multiline == null) value = value.replace(/\s*\n\s*/g, ' ');
    const max = LIMITS[path.split('.').pop()];
    if (max && value.length > max) { value = value.slice(0, max); el.textContent = value; toast(`Не длиннее ${max} символов.`); }
    set(path, value);
    // Не перерисовываем элемент, в котором печатают, — только зависимые места.
    changed(path.startsWith('courses.') ? (path.endsWith('.focus') ? [] : ['pricing', 'select']) : ['banner']);
  });
  document.addEventListener('keydown', event => {
    const el = event.target.closest?.('[data-edit]');
    if (el && (event.key === 'Escape' || (event.key === 'Enter' && el.dataset.multiline == null))) { event.preventDefault(); el.blur(); }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's' && draft) { event.preventDefault(); save(); }
  });
  document.addEventListener('paste', event => {
    const el = event.target.closest?.('[data-edit]');
    if (!el || plainOK) return;
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
  });
  document.addEventListener('focusout', event => {
    // После правки показать итог как увидит посетитель (пробелы по краям убраны).
    const el = event.target.closest?.('[data-edit]');
    if (!el || !draft) return;
    const path = el.dataset.edit, v = get(path);
    if (typeof v === 'string' && v !== v.trim()) { set(path, v.trim()); el.textContent = v.trim(); sync(); }
  });
  // В режиме редактирования ссылки на странице не уводят со страницы — чтобы случайно не потерять правки.
  document.addEventListener('click', event => {
    const a = event.target.closest?.('a[href]');
    if (!a || a.closest('.ed-ui') || !document.documentElement.classList.contains('is-editing')) return;
    if (a.getAttribute('href').startsWith('#') && !a.closest('[data-edit]')) return;
    event.preventDefault();
    if (!a.closest('[data-edit]') && !a.querySelector('[data-edit]')) toast('Ссылки в режиме редактирования отключены. Чтобы проверить их, нажмите «Выйти».');
  }, true);

  /* ---------------- курсы ---------------- */
  function addCourse() {
    draft.courses.push({ id: 'course-' + Date.now().toString(36), title: 'Новый курс', focus: 'Направление обучения', description: 'Коротко: чему посвящена программа.', duration: '4 недели', price: '100 000 ₸', oldPrice: '', discountLabel: '', image: 'public/images/parametric/course-ar.jpg', imageAlt: 'Проект из портфолио Parametric' });
    changed(['courses', 'pricing', 'select']);
    renderPanel();
    const card = $$('#course-grid .course-card').pop();
    card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const title = $('h3[data-edit]', card);
    if (title) { title.focus(); getSelection().selectAllChildren(title); }
    toast('Курс добавлен. Измените название, цену и срок прямо на карточке.');
  }
  function removeCourse(i) {
    if (draft.courses.length <= 1) return;
    const name = draft.courses[i].title || `Курс ${i + 1}`;
    if (!confirm(`Удалить курс «${name}»? Это можно отменить кнопкой «Отменить правки» до сохранения.`)) return;
    draft.courses.splice(i, 1);
    changed(['courses', 'pricing', 'select']);
    renderPanel();
    toast(`Курс «${name}» удалён из черновика.`);
  }
  function moveCourse(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= draft.courses.length) return;
    [draft.courses[i], draft.courses[j]] = [draft.courses[j], draft.courses[i]];
    changed(['courses', 'pricing', 'select']);
    renderPanel();
    $$('#course-grid .course-card')[j]?.querySelector(`.ed-icon[aria-label*="${dir < 0 ? 'левее' : 'правее'}"]:not(:disabled)`)?.focus();
  }
  function pickPhoto(i) { uploadTarget = i; fileInput.value = ''; fileInput.click(); }
  async function uploadPhoto(file) {
    const i = uploadTarget;
    if (i == null || !file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast('Нужна картинка JPG, PNG или WebP.', 'error');
    if (file.size > 8 * 1024 * 1024) return toast('Файл больше 8 МБ. Уменьшите фото и попробуйте снова.', 'error');
    const card = $$('#course-grid .course-card')[i];
    card?.classList.add('ed-uploading');
    toast('Загружаю фото…');
    try {
      const form = new FormData(); form.append('image', file);
      const { path } = await api('upload', { method: 'POST', form });
      draft.courses[i].image = path;
      changed(['courses']);
      renderPanel();
      toast('Фото загружено. Нажмите «Сохранить», чтобы оно появилось на сайте.');
    } catch (e) { handleError(e); }
    finally { card?.classList.remove('ed-uploading'); }
  }

  /* ---------------- сохранение ---------------- */
  function check() {
    for (const [i, c] of draft.courses.entries()) {
      for (const key of ['title', 'price', 'duration']) if (!c[key].trim()) return { message: `Курс ${i + 1}: заполните поле «${LABELS[key]}».`, path: `courses.${i}.${key}` };
    }
    let wa = draft.contacts.whatsappNumber.replace(/\D/g, '');
    if (wa.length === 11 && wa[0] === '8') wa = '7' + wa.slice(1);
    if (!/^7[67]\d{9}$/.test(wa)) return { message: 'Номер WhatsApp: 11 цифр, например 77078207161.', path: 'contacts.whatsappNumber' };
    for (const key of ['instagramAcademy', 'instagramStudio']) {
      const v = draft.contacts[key].trim();
      if (v && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(v)) return { message: `${LABELS[key]}: нужна ссылка, начинающаяся с https://`, path: `contacts.${key}` };
    }
    return null;
  }
  function showProblem({ message, path }) {
    toast(message, 'error');
    const onPage = $(`[data-edit="${path}"]`);
    if (onPage) { onPage.scrollIntoView({ behavior: 'smooth', block: 'center' }); onPage.focus(); onPage.classList.add('ed-invalid'); setTimeout(() => onPage.classList.remove('ed-invalid'), 2400); return; }
    const tab = path.split('.')[0];
    openPanel(tab === 'topBanner' ? 'banner' : tab, Number(path.split('.')[1]) || 0);
    const input = $(`[data-path="${path}"]`, panelBody);
    input?.setAttribute('aria-invalid', 'true'); input?.focus();
  }
  async function save() {
    if (busy || same(draft, saved)) return;
    const problem = check();
    if (problem) return showProblem(problem);
    busy = true; sync();
    try {
      const result = await api('save', { method: 'POST', body: { rev, config: draft } });
      rev = result.rev; saved = normalizeConfig(result.config); draft = clone(saved);
      site.render(clone(draft));
      toast('Сохранено. Сайт обновлён для всех посетителей.', 'success');
      if ($('.ed-tab[aria-selected=true]')?.dataset.tab === 'history') renderPanel();
    } catch (e) { handleError(e); }
    finally { busy = false; sync(); }
  }
  function handleError(e) {
    if (e.status === 401) { toast('Сессия истекла. Правки сохранены в этом браузере — войдите снова.', 'error'); setTimeout(() => location.assign('admin.html'), 2200); return; }
    if (e.status === 409) { toast(e.message, 'error', [h('button', { type: 'button', class: 'ed-chip', onclick: () => { try { localStorage.removeItem(DRAFT_KEY); } catch {} location.reload(); } }, 'Загрузить свежую версию')]); return; }
    toast(e.message, 'error');
  }
  function undo() {
    if (same(draft, saved) || !confirm('Отменить все несохранённые правки?')) return;
    draft = clone(saved);
    site.render(clone(draft));
    renderPanel(); sync();
    toast('Правки отменены.');
  }
  async function exit() {
    if (!same(draft, saved) && !confirm('Есть несохранённые правки. Выйти без сохранения? (Они останутся в этом браузере до следующего входа.)')) return;
    try { await api('logout', { method: 'POST', body: {} }); } catch {}
    location.assign('./');
  }

  /* ---------------- интерфейс ---------------- */
  function buildUI() {
    fileInput = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, class: 'ed-ui', onchange: () => uploadPhoto(fileInput.files[0]) });
    statusEl = h('span', { class: 'ed-status', role: 'status' });
    saveBtn = h('button', { type: 'button', class: 'ed-btn ed-primary', onclick: save }, 'Сохранить');
    undoBtn = h('button', { type: 'button', class: 'ed-btn', onclick: undo }, 'Отменить', h('span', { class: 'ed-long' }, ' правки'));
    bar = h('div', { class: 'ed-ui ed-bar', role: 'region', 'aria-label': 'Редактор сайта' },
      h('span', { class: 'ed-mark' }, h('span', { class: 'ed-dot', 'aria-hidden': 'true' }), 'Редактор'),
      statusEl,
      h('span', { class: 'ed-actions' },
        h('button', { type: 'button', class: 'ed-btn', 'aria-controls': 'ed-panel', onclick: () => panel.hidden ? openPanel() : closePanel() }, 'Настройки'),
        undoBtn, saveBtn,
        h('button', { type: 'button', class: 'ed-btn ed-quiet', onclick: exit }, 'Выйти')));
    panelBody = h('div', { class: 'ed-panel-body' });
    const tabs = [['courses', 'Курсы'], ['banner', 'Объявление'], ['contacts', 'Контакты'], ['history', 'История']];
    panel = h('aside', { class: 'ed-ui ed-panel', id: 'ed-panel', 'aria-label': 'Настройки сайта', hidden: true },
      h('div', { class: 'ed-panel-head' },
        h('h2', { text: 'Настройки' }),
        h('button', { type: 'button', class: 'ed-close', 'aria-label': 'Закрыть настройки', onclick: closePanel }, '×')),
      h('div', { class: 'ed-tabs', role: 'tablist' }, tabs.map(([id, name]) => h('button', { type: 'button', role: 'tab', class: 'ed-tab', 'data-tab': id, 'aria-selected': id === 'courses' ? 'true' : 'false', onclick: () => { selectTab(id); } }, name))),
      panelBody);
    const toastEl = h('div', { class: 'ed-ui ed-toast', role: 'status', 'aria-live': 'polite', hidden: true });
    document.body.append(bar, panel, toastEl, fileInput);
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') closePanel(); });
    addEventListener('beforeunload', e => { if (draft && !same(draft, saved)) { e.preventDefault(); e.returnValue = ''; } });
    renderPanel();
  }
  function openPanel(tab, courseIndex) {
    panel.hidden = false;
    document.documentElement.classList.add('ed-panel-open');
    if (tab) selectTab(tab);
    if (courseIndex != null) {
      const box = $$('.ed-course', panelBody)[courseIndex];
      if (box) { $$('.ed-course', panelBody).forEach(d => { d.open = d === box; }); box.scrollIntoView({ block: 'start' }); box.querySelector('input,textarea')?.focus({ preventScroll: true }); }
    } else $('.ed-tab[aria-selected=true]', panel)?.focus();
  }
  function closePanel() { panel.hidden = true; document.documentElement.classList.remove('ed-panel-open'); }
  function selectTab(id) { $$('.ed-tab', panel).forEach(t => t.setAttribute('aria-selected', String(t.dataset.tab === id))); renderPanel(); }

  function field(path, { multiline = false, type = 'text', options } = {}) {
    const key = path.split('.').pop(), id = 'ed-' + path.replace(/\./g, '-');
    let input;
    if (options) input = h('select', { id, 'data-path': path }, options.map(([v, label]) => h('option', { value: v }, label)));
    else if (multiline) input = h('textarea', { id, 'data-path': path, rows: 4, maxlength: LIMITS[key] });
    else input = h('input', { id, type, 'data-path': path, maxlength: LIMITS[key], inputmode: key === 'whatsappNumber' ? 'numeric' : null, autocomplete: 'off' });
    input.value = get(path) ?? '';
    input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid');
      set(path, input.value);
      changed(path.startsWith('contacts') ? ['contacts', 'pricing', 'courses'] : path.startsWith('topBanner') ? ['banner'] : ['courses', 'pricing', 'select']);
    });
    const hint = HINTS[key];
    return h('div', { class: 'ed-field' }, h('label', { for: id }, LABELS[key] || key), input, hint && h('p', { class: 'ed-hint' }, hint));
  }

  async function renderPanel() {
    const tab = $('.ed-tab[aria-selected=true]', panel)?.dataset.tab || 'courses';
    const openIndex = $$('.ed-course', panelBody).findIndex(d => d.open);
    panelBody.replaceChildren();
    if (tab === 'courses') {
      panelBody.append(h('p', { class: 'ed-note' }, 'Название, описание, срок и цену удобнее менять прямо на карточке. Здесь — все поля, включая скидку.'));
      draft.courses.forEach((c, i) => {
        const details = h('details', { class: 'ed-course', open: i === (openIndex < 0 ? 0 : openIndex) },
          h('summary', {}, h('span', {}, `${String(i + 1).padStart(2, '0')} · ${c.title || 'Без названия'}`), h('span', { class: 'ed-summary-price' }, c.price)),
          h('div', { class: 'ed-photo' },
            h('img', { src: c.image || 'public/images/parametric/course-ar.jpg', alt: '' }),
            h('button', { type: 'button', class: 'ed-chip', onclick: () => pickPhoto(i) }, 'Сменить фото')),
          ['title', 'focus', 'price', 'duration', 'oldPrice', 'discountLabel'].map(k => field(`courses.${i}.${k}`)),
          field(`courses.${i}.description`, { multiline: true }),
          field(`courses.${i}.imageAlt`),
          h('div', { class: 'ed-row' },
            h('button', { type: 'button', class: 'ed-chip', disabled: i === 0, onclick: () => moveCourse(i, -1) }, '↑ Выше'),
            h('button', { type: 'button', class: 'ed-chip', disabled: i === draft.courses.length - 1, onclick: () => moveCourse(i, 1) }, '↓ Ниже'),
            h('button', { type: 'button', class: 'ed-chip ed-danger', disabled: draft.courses.length <= 1, onclick: () => removeCourse(i) }, 'Удалить курс')));
        details.addEventListener('input', () => { details.querySelector('summary span').textContent = `${String(i + 1).padStart(2, '0')} · ${draft.courses[i].title || 'Без названия'}`; details.querySelector('.ed-summary-price').textContent = draft.courses[i].price; });
        panelBody.append(details);
      });
      panelBody.append(h('button', { type: 'button', class: 'ed-btn ed-wide', onclick: addCourse }, '+ Добавить курс'));
    } else if (tab === 'banner') {
      const toggle = h('input', { type: 'checkbox', id: 'ed-banner-on', 'data-path': 'topBanner.enabled' });
      toggle.checked = draft.topBanner.enabled;
      toggle.addEventListener('change', () => { draft.topBanner.enabled = toggle.checked; changed(['banner']); });
      panelBody.append(
        h('p', { class: 'ed-note' }, 'Полоса над шапкой сайта: набор, скидка, промокод.'),
        h('label', { class: 'ed-switch', for: 'ed-banner-on' }, toggle, h('span', {}, 'Показывать объявление')),
        field('topBanner.text', { multiline: true }), field('topBanner.promoCode'), field('topBanner.linkText'),
        field('topBanner.linkHref', { options: ANCHORS }));
    } else if (tab === 'contacts') {
      panelBody.append(h('p', { class: 'ed-note' }, 'Контакты обновятся в шапке, подвале, блоке заявки и во всех кнопках WhatsApp.'),
        ['phoneDisplay', 'whatsappNumber', 'instagramAcademy', 'instagramStudio', 'location', 'format', 'brand'].map(k => field('contacts.' + k, { type: k.startsWith('instagram') ? 'url' : 'text' })));
    } else if (tab === 'history') {
      panelBody.append(h('p', { class: 'ed-note' }, 'Перед каждым сохранением сервер делает копию. Если что-то пошло не так — верните прошлую версию.'));
      const list = h('div', { class: 'ed-history' }, h('p', { class: 'ed-hint' }, 'Загружаю…'));
      panelBody.append(list);
      try {
        const { items } = await api('history');
        list.replaceChildren(...(items.length ? items.map(item => h('div', { class: 'ed-version' },
          h('strong', {}, new Date(item.savedAt || Date.now()).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })),
          h('span', { class: 'ed-hint' }, item.titles.join(' · ')),
          h('button', { type: 'button', class: 'ed-chip', onclick: () => restore(item) }, 'Вернуть эту версию'))) : [h('p', { class: 'ed-hint' }, 'Пока нет сохранённых версий. Они появятся после первого сохранения.')]));
      } catch (e) { list.replaceChildren(h('p', { class: 'ed-hint' }, e.message)); }
    }
  }
  async function restore(item) {
    if (!same(draft, saved) && !confirm('Несохранённые правки пропадут. Продолжить?')) return;
    if (!confirm('Вернуть эту версию на сайт? Текущая версия тоже сохранится в истории.')) return;
    try {
      const result = await api('restore', { method: 'POST', body: { id: item.id } });
      rev = result.rev; saved = normalizeConfig(result.config); draft = clone(saved);
      site.render(clone(draft)); renderPanel(); sync();
      toast('Версия восстановлена и уже на сайте.', 'success');
    } catch (e) { handleError(e); }
  }

  function toast(message, kind = 'info', actions = []) {
    const el = $('.ed-toast');
    if (!el) return;
    el.replaceChildren(h('span', {}, message), ...actions);
    el.dataset.kind = kind;
    el.hidden = false;
    el.getAnimations?.().forEach(a => a.cancel());
    el.animate?.([{ opacity: 0, translate: '0 8px' }, { opacity: 1, translate: '0 0' }], { duration: 220, easing: 'cubic-bezier(.16,1,.3,1)' });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, kind === 'error' ? 9000 : 4500);
  }
  function fatal(message) {
    document.body.append(h('div', { class: 'ed-ui ed-bar ed-fatal', role: 'alert' }, h('span', {}, message), h('a', { class: 'ed-btn', href: './' }, 'На сайт')));
  }

  const start = () => init().catch(error => { console.error(error); fatal('Редактор не запустился. Обновите страницу.'); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
