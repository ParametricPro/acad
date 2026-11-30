import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';
const scope={window:{},URL};
vm.runInNewContext(await readFile(new URL('../site-utils.js',import.meta.url),'utf8'),scope);
const {normalizePhone,formatPhone,validPhone,safeHttps}=scope.window.PARAMETRIC_UTILS;
test('KZ international, domestic and national input converge without losing digits',()=>{
 for(const value of ['+7 (707) 820-71-61','8 707 820 71 61','7078207161']){
  assert.equal(normalizePhone(value),'77078207161');
  assert.equal(formatPhone(value),'+7 (707) 820-71-61');
  assert.equal(validPhone(value),true);
 }
});
test('Overlong pasted numbers remain invalid after formatting and blur',()=>{
 for(const value of ['+7 707 820 71 612','870782071612','70782071612345']){
  assert.equal(formatPhone(value),value);
  assert.equal(validPhone(formatPhone(value)),false);
 }
});
test('Incomplete, foreign and invalid Kazakhstan ranges are rejected',()=>{
 for(const value of ['', '+7', '+7 707820716', '+44 7700 900123', '+7 1234567890'])assert.equal(validPhone(value),false);
 assert.equal(formatPhone('+7 (707) 820-71-6'),'+7 (707) 820-71-6');
});
test('Public contact links reject scripts, malformed and credential-bearing URLs',()=>{
 const fallback='https://www.instagram.com/parametric.pro/';
 for(const value of ['javascript:alert(1)','http://example.com','https://secret@example.com','wrong'])assert.equal(safeHttps(value,fallback),fallback);
 assert.equal(safeHttps(' https://www.instagram.com/parametric.pro/ ',fallback),fallback);
});
