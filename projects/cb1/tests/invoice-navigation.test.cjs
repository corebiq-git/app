const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
test('Invoice sidebar handler and payload dispatcher are available from the application shell',()=>{
 const app=read('js/index.js');
 assert.match(read('components/sidebar.html'),/window\.openBlankInvoiceTemplate\(this\)/);
 assert.match(app,/window\.openBlankInvoiceTemplate = function/);
 assert.match(app,/window\.dispatchInvoicePayload = function/);
 assert.match(app,/sessionStorage\.removeItem\('bizodit\.invoicePayload'\)/);
 assert.match(app,/event\.origin !== location\.origin/);
 assert.match(app,/window\.switchView\('view-invoice',navElement\)/);
});
