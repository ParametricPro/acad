import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=fileURLToPath(new URL('../',import.meta.url)).replace(/\/$/,'');
await fs.mkdir(root+'/.impeccable/review',{recursive:true});
const localChrome='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH || (existsSync(localChrome)?localChrome:undefined)});
const page=await browser.newPage(); const errors=[];const results=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
async function load(width){await page.setViewportSize({width,height:900});await page.goto('http://127.0.0.1:4173');await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(950);}
async function readyImages(){await page.evaluate(async()=>{await Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode().catch(()=>{})}));window.scrollTo({top:0,behavior:'instant'});});}
const matrix=[];
for(const width of [1440,1280,1024,960,959,820,768,640,639,390,360]){
 await load(width);await readyImages();
 const r=await page.evaluate(()=>({scrollWidth:document.documentElement.scrollWidth,width:innerWidth,brokenImages:[...document.images].filter(i=>!i.naturalWidth).map(i=>i.src),overflows:[...document.querySelectorAll('main *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1 && !(e.closest('.pricing-header') && getComputedStyle(e.closest('.pricing-header')).clipPath==='inset(50%)')).map(e=>e.className).slice(0,12)}));
 assert.equal(r.scrollWidth,width);assert.deepEqual(r.brokenImages,[]);assert.deepEqual(r.overflows,[]);matrix.push(r);
 if([1440,390].includes(width))await page.screenshot({path:root+'/.impeccable/review/'+(width===1440?'desktop':'mobile')+'.png',fullPage:true});
}
results.push('11 viewport widths: no overflow or failed images');
await load(390);
await page.locator('#menu-toggle').click();assert.equal(await page.locator('#menu-toggle').getAttribute('aria-expanded'),'true');await page.locator('#navigation a[href="#courses"]').click();assert.equal(await page.locator('#menu-toggle').getAttribute('aria-expanded'),'false');
await page.locator('#menu-toggle').click();await page.keyboard.press('Escape');assert.equal(await page.locator('#menu-toggle').getAttribute('aria-expanded'),'false');
results.push('Mobile menu opens, closes on anchor and Escape');
await page.locator('#dismiss-banner').click();await page.locator('#announcement').waitFor({state:'hidden'});await page.reload();assert.equal(await page.locator('#announcement').isVisible(),false);results.push('Banner dismissal persists in visitor session');
await page.locator('[data-select-course]').nth(2).click();assert.equal(await page.locator('#course option:checked').textContent(),'Revit + Claude');
await page.locator('.submit-button').click();assert.equal(await page.locator('#name').getAttribute('aria-invalid'),'true');assert.equal(await page.locator('#phone').getAttribute('aria-invalid'),'true');assert.equal(await page.locator('#consent').getAttribute('aria-invalid'),'true');
results.push('Course preselection and required-field errors');
await page.locator('#name').fill('Алия');await page.locator('#phone').pressSequentially('77078207161');assert.equal(await page.locator('#phone').inputValue(),'+7 (707) 820-71-61');
await page.locator('#phone').press('Backspace');assert.equal((await page.locator('#phone').inputValue()).endsWith('6'),true);await page.locator('#phone').pressSequentially('1');
await page.locator('#comment').fill('Хочу уточнить расписание');await page.locator('#consent').check();
await page.evaluate(()=>{window.__opened=[];window.open=(...args)=>{window.__opened.push(args);return null;}});
await page.locator('.submit-button').click();assert.equal(await page.locator('#form-success').isVisible(),true);
const call=await page.evaluate(()=>window.__opened[0]);const url=new URL(call[0]);const text=url.searchParams.get('text');assert.equal(url.hostname,'wa.me');assert.equal(url.pathname,'/77078207161');for(const s of ['Алия','+77078207161','Revit + Claude','80 000 ₸','3 недели','Хочу уточнить расписание'])assert.ok(text.includes(s));assert.equal(await page.locator('#whatsapp-fallback').getAttribute('href'),call[0]);
await page.screenshot({path:root+'/.impeccable/review/form-success.png',fullPage:false});results.push('Phone typing/deletion, WhatsApp payload, blocked-popup fallback; no real message sent');
await page.locator('#privacy-open').click();assert.equal(await page.locator('#privacy-dialog').evaluate(e=>e.open),true);await page.screenshot({path:root+'/.impeccable/review/privacy-mobile.png'});await page.keyboard.press('Escape');await page.locator('#privacy-dialog').waitFor({state:'hidden'});assert.equal(await page.locator('#privacy-dialog').evaluate(e=>e.open),false);results.push('Privacy modal opens, closes with Escape');
// Runtime configuration: blanks, malformed values, hostile text, and a fourth course.
await page.route('**/site-config.js',route=>route.fulfill({contentType:'text/javascript',body:`window.PARAMETRIC_CONFIG={topBanner:{enabled:true,text:'   ',promoCode:'   '},contacts:{whatsappNumber:'bad',instagramStudio:'javascript:alert(1)'},courses:[null,{title:' <img src=x onerror=alert(1)> ',price:'  90 000 ₸ ',duration:' 5 недель ',description:'  ',oldPrice:'120 000 ₸',discountLabel:' Акция '}, {title:'Новый курс',price:'50 000 ₸',duration:'2 недели'}, {title:'Третий',price:'50 000 ₸',duration:'2 недели'}, {title:'Четвёртый',price:'50 000 ₸',duration:'2 недели'}]};`}));
await load(390);assert.equal(await page.locator('.course-card').count(),4);assert.equal(await page.locator('.course-copy h3 img').count(),0);assert.equal(await page.locator('.course-copy h3').first().textContent(),'<img src=x onerror=alert(1)>');assert.equal(await page.locator('.discount').first().textContent(),'Акция');assert.equal(await page.locator('#announcement').isVisible(),false);assert.match(await page.locator('[data-studio]').getAttribute('href'),/^https:/);assert.ok((await page.locator('.course-actions a').first().getAttribute('href')).startsWith('https://wa.me/77078207161'));assert.equal(await page.locator('#course option').count(),5);results.push('Config trims whitespace, defaults malformed values, escapes HTML, supports promos and fourth course');
await page.unroute('**/site-config.js');
await page.goto('http://127.0.0.1:4173/admin.html');const download=page.waitForEvent('download');await page.locator('button[type=submit]').click();const dl=await download;assert.equal(dl.suggestedFilename(),'site-config.js');await dl.saveAs(tmpdir()+'/academy-downloaded-config.js');results.push('Admin downloads working configuration');
// File protocol: no server-dependent config or JS module imports.
await page.goto('file://'+root+'/dist/index.html');assert.equal(await page.locator('.course-card').count(),3);results.push('Compiled index.html works directly via file://');
assert.deepEqual(errors,[]);
await fs.writeFile(root+'/.impeccable/review/browser-report.json',JSON.stringify({results,matrix,consoleErrors:errors},null,2));console.log(JSON.stringify({results,consoleErrors:errors},null,2));await browser.close();
