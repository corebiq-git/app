import test from 'node:test';
import assert from 'node:assert/strict';
import {moneyPaise,makeReport,proposePatientPosting} from '../js/accounting-engine.mjs';
test('integer paise and rejects sub-paise',()=>{assert.equal(moneyPaise('12.34'),1234);assert.throws(()=>moneyPaise('1.001'));assert.throws(()=>moneyPaise(-1));});
test('opening, earlier postings and period totals reconcile',()=>{const r=makeReport([{id:'A',opening:10000},{id:'B',opening:-10000}],[{id:'VCH-0001',date:'2026-11-01',debitId:'A',creditId:'B',amountPaise:5000},{id:'VCH-0002',date:'2026-12-01',debitId:'B',creditId:'A',amountPaise:2000}],'2026-12-01','2026-12-31');assert.equal(r.rows[0].opening,15000);assert.equal(r.rows[0].closing,13000);assert.equal(r.totals.closing,0);assert.equal(r.totals.debit,r.totals.credit);});
test('missing ledger is flagged, not silently omitted',()=>{const r=makeReport([{id:'A'}],[{id:'VCH-0001',date:'2026-12-01',debitId:'A',creditId:'missing',amountPaise:100}],'2026-12-01','2026-12-31');assert.equal(r.issues.length,1);assert.equal(r.totals.closing,0);});

test('patient posting requires verified identity, branch, period and explicit account mapping',()=>{
 const accounts=[{id:'LDM-0001',sourceCollection:'patients',sourceId:'PAT-0001'},{id:'LDR-0001',group:'Income',subgroup:'Sales'},{id:'LDR-0002',group:'Assets',subgroup:'Cash in Hand'},{id:'LDR-0003',group:'Assets',subgroup:'Bank Account'}];
 const map={branch:'A',income:'LDR-0001',cash:'LDR-0002',bank:'LDR-0003'};
 const t={id:'TRA-0001',type:'Sales',dateKey:'2026-12-01',branch:'A',patientId:'PAT-0001',masterId:'LDM-0001',cashOut:100.25,cashIn:0};
 const propose=(v,m=map)=>proposePatientPosting(v,accounts,m,'2026-12-01','2026-12-31');
 assert.deepEqual([propose(t).debitId,propose(t).creditId,propose(t).amountPaise],['LDM-0001','LDR-0001',10025]);
 const r=propose({...t,type:'Receipt',mode:'Bank/UPI',cashOut:0,cashIn:25});
 assert.deepEqual([r.debitId,r.creditId],['LDR-0003','LDM-0001']);
 for(const change of [{patientId:'wrong'},{branch:'B'},{dateKey:'2026-11-30'},{cashIn:1},{type:'Payment'},{linkedPayrollId:'PAY-0001'},{cashOut:0},{masterId:''}])assert.equal(propose({...t,...change}),null);
 assert.equal(propose(t,{...map,income:'LDR-0002'}),null);
 assert.equal(propose({...t,type:'Receipt',mode:'Other',cashIn:25,cashOut:0}),null);
});
