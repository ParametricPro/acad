/* Shared, dependency-free validation for the public form and settings editor. */
(() => {
  'use strict';
  const clean = (value, fallback = '') => typeof value === 'string' && value.trim() ? value.trim() : fallback;
  const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  function normalizePhone(value) {
    const text = String(value || '');
    let digits = text.replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('8')) digits = '7' + digits.slice(1);
    if (digits.length === 10 && /^[67]/.test(digits) && !/^\s*\+7/.test(text)) digits = '7' + digits;
    return digits;
  }
  function formatPhone(value) {
    const text = String(value || '');
    const d = normalizePhone(text);
    if (!d) return '';
    // Never discard significant digits. Invalid input must remain available for correction.
    if (d[0] !== '7' || d.length > 11) return text;
    let result = '+7';
    if (d.length > 1) result += ' (' + d.slice(1, 4);
    if (d.length >= 4) result += ')';
    if (d.length > 4) result += ' ' + d.slice(4, 7);
    if (d.length > 7) result += '-' + d.slice(7, 9);
    if (d.length > 9) result += '-' + d.slice(9, 11);
    return result;
  }
  const validPhone = value => /^7[67]\d{9}$/.test(normalizePhone(value));
  const safeHttps = (value, fallback) => {
    try {
      const url = new URL(clean(value));
      return url.protocol === 'https:' && !url.username && !url.password ? url.href : fallback;
    } catch { return fallback; }
  };
  window.PARAMETRIC_UTILS = Object.freeze({ clean, object, normalizePhone, formatPhone, validPhone, safeHttps });
})();
