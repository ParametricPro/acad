import { cp, mkdir, rm, readFile, stat } from 'node:fs/promises';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
const root = new URL('../', import.meta.url);
for (const file of ['app.js', 'site-utils.js', 'site-config.js']) execFileSync(process.execPath, ['--check', new URL(file, root).pathname]);
const context = { window: {} };
vm.runInNewContext(await readFile(new URL('site-config.js', root), 'utf8'), context);
if (!Array.isArray(context.window.PARAMETRIC_CONFIG?.courses)) throw new Error('В настройках не найден список courses. Восстановите файл из резервной копии.');
await rm(new URL('dist/', root), { recursive: true, force: true });
await mkdir(new URL('dist/', root), { recursive: true });
for (const name of ['index.html', 'styles.css', 'app.js', 'site-utils.js', 'site-config.js', 'admin.html', 'public']) {
  try { await stat(new URL(name, root)); } catch { if (name === 'admin.html') continue; throw new Error(`Missing ${name}`); }
  await cp(new URL(name, root), new URL(`dist/${name}`, root), { recursive: true });
}
console.log('Production build complete → dist/ (static HTML/CSS/JS; no dependencies).');
