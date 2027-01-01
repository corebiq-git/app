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

test('8px cards are centralized independently of 4px buttons and fields',()=>{
 const theme=read('css/care-theme.css'),core=read('css/corebiq.css'),dash=read('modules/dashboard/dashboard.css'),week=read('css/week-calendar.css');
 assert.match(theme,/--radius-card:\s*8px;/);
 assert.match(theme,/--radius-button:\s*4px;/);
 assert.match(theme,/--radius-input:\s*4px;/);
 assert.ok(core.includes('border-radius: var(--radius-card) !important'));
 assert.ok(core.includes('.dashboard-quick-tool')&&core.includes('.summary-card'));
 assert.match(dash,/\.dashboard-quick-tool\s*\{[^}]*border-radius:\s*var\(--radius-card\)/);
 assert.match(week,/\.dashboard-week-card\s*\{[^}]*border-radius:\s*var\(--radius-card\)/);
 assert.ok(read('sw.js').includes('./css/corebiq.css'));
});

test('saved appointment grid stays compact with non-wrapping horizontal actions',()=>{
 const css=read('modules/crm/appointments/appointments.css');
 const compact=css.slice(css.indexOf('/* Compact saved-appointment grid.'));
 assert.ok(compact.includes('@media screen'));
 assert.match(compact,/\[data-saved-view="grid"\] \.therapist-report-table \.actions\s*\{[^}]*flex-direction:row!important;[^}]*flex-wrap:nowrap!important;/);
 assert.match(compact,/\.therapist-report-table \.actions \.act\s*\{[^}]*height:40px!important;/);
 assert.match(compact,/\.therapist-report-table :is\(th,td\)\s*\{[^}]*padding:5px 8px!important;/);
 assert.ok(compact.includes('min-width:104px'));
 assert.ok(read('sw.js').includes('./css/corebiq.css'));
});

test('appointment list uses cumulative batches of fifteen and retains normal paging elsewhere',async()=>{
 const m=await import('../js/module-page.mjs');
 assert.equal(m.pageSize,10);
 assert.equal(m.appointmentBatchSize,15);
 assert.equal(m.appointmentVisibleCount(37,1),15);
 assert.equal(m.appointmentVisibleCount(37,2),30);
 assert.equal(m.appointmentVisibleCount(37,3),37);
 assert.equal(m.appointmentVisibleCount(4,1),4);
 assert.equal(m.appointmentVisibleCount(0,1),0);
 const js=read('js/module-page.mjs');
 assert.ok(js.includes("if (progressiveAppointment)")&&js.includes("buttons.append(more)")&&js.includes("else buttons.append(previous, next)"));
 assert.ok(js.includes('remaining >= appointmentBatchSize'));
 assert.ok(read('css/module-page.css').includes('.care-load-appointment-more[hidden]'));
});
