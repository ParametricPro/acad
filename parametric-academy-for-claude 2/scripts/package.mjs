import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
const root=new URL('../',import.meta.url), name='parametric-academy-for-claude';
const files=['index.html','styles.css','app.js','site-utils.js','site-config.js','admin.html','package.json','package-lock.json','README.md','DISCOVERY.md','QA.md','PRODUCT.md','DESIGN.md','ИНСТРУКЦИЯ_ДЛЯ_АДМИНИСТРАТОРА.md','public','scripts','tests','dist'];
await rm(new URL(name+'/',root),{recursive:true,force:true});
await mkdir(new URL(name+'/',root),{recursive:true});
for(const f of files){try{await stat(new URL(f,root));}catch{if(f==='package-lock.json')continue;throw new Error(`Missing required deliverable ${f}`);}await cp(new URL(f,root),new URL(name+'/'+f,root),{recursive:true});}
for(const f of ['config.json','design.json','surfaces']){await mkdir(new URL(name+'/.impeccable/',root),{recursive:true});await cp(new URL('.impeccable/'+f,root),new URL(name+'/.impeccable/'+f,root),{recursive:true});}
await rm(new URL(name+'.zip',root),{force:true});
execFileSync('python3',['-c', `import pathlib, zipfile
folder=pathlib.Path('${name}')
with zipfile.ZipFile('${name}.zip','w',zipfile.ZIP_DEFLATED) as archive:
 for file in sorted(folder.rglob('*')):
  if file.is_file(): archive.write(file,file.as_posix())
`],{cwd:root});
console.log(`${name}/ and ${name}.zip ready (${((await stat(new URL(name+'.zip',root))).size/1024/1024).toFixed(2)} MB).`);
