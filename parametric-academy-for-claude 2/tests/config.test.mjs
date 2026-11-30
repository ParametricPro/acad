import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile, stat } from 'node:fs/promises';
const root=new URL('../',import.meta.url);
const sandbox={window:{}};
vm.runInNewContext(await readFile(new URL('site-config.js',root),'utf8'),sandbox);
const c=sandbox.window.PARAMETRIC_CONFIG;
test('Required course content is present with actual image files',async()=>{
 assert.ok(Array.isArray(c.courses) && c.courses.length > 0);
 for(const course of c.courses){assert.ok(course.title.trim());assert.ok(course.description.trim());assert.match(course.price.trim(),/₸$/);assert.match(course.duration.trim(),/недел/);assert.ok((await stat(new URL(course.image.trim(),root))).size>0);}
});
test('Production assets and runtime configuration are shipped intact',async()=>{
 for(const file of ['index.html','app.js','site-utils.js','styles.css','site-config.js','admin.html'])assert.equal(await readFile(new URL(file,root),'utf8'),await readFile(new URL('dist/'+file,root),'utf8'));
 const html=await readFile(new URL('dist/index.html',root),'utf8');
 for(const id of ['hero','courses','about','advantages','pricing','contact'])assert.ok(html.includes('id="'+id+'"'));
 assert.ok(html.includes('lang="ru"'));assert.ok(html.includes('name="description"'));
});
test('Contact configuration uses the approved Kazakhstan destination',()=>{
 assert.match(c.contacts.whatsappNumber,/^7[67]\d{9}$/);
 assert.match(c.contacts.instagramAcademy,/^https:\/\/www\.instagram\.com\/parametric_acad/);
 assert.match(c.contacts.instagramStudio,/^https:\/\/www\.instagram\.com\/parametric\.pro\//);
});

test('Public application cannot submit before JavaScript attaches its handler',async()=>{
 const html=await readFile(new URL('index.html',root),'utf8');
 assert.match(html,/<fieldset id="form-fields" disabled>/);
 assert.match(html,/id="form-fallback"/);
 assert.ok(html.indexOf('src="site-utils.js"')<html.indexOf('src="app.js"'));
});
