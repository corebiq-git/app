'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('responsive foundation is imported and cached',()=>{
 assert.match(read('css/corebiq.css'),/@import url\("\.\/care-responsive\.css"\)/);
 assert.ok(read('sw.js').includes('./css/care-responsive.css'));
});
test('shared palette aliases resolve to canonical tokens',()=>{
 const theme=read('css/care-theme.css'),ui=read('css/care-ui-standards.css');
 for(const token of ['brand-primary','care-success','radius-button','care-white']){
  assert.ok(theme.includes('--'+token+':'));
  assert.ok(ui.includes('var(--'+token+')'));
 }
});
test('extracted module styles are registered with SPA loader and offline cache',()=>{
 for(const module of ['modules/hr/payroll/payroll','modules/settings/users/users']){
  const name=module.split('/').pop();
  assert.ok(read(module+'.html').includes('href="./'+name+'.css" data-module-style'));
  assert.ok(read(module+'.css').length>100);
  assert.ok(read('sw.js').includes('./'+module+'.css'));
 }
});
test('responsive rules do not introduce print overrides',()=>{
 const css=read('css/care-responsive.css');
 assert.ok(!/@page|@media\s+print/.test(css));
 assert.match(css,/prefers-reduced-motion/);
 assert.match(css,/focus-visible/);
});
