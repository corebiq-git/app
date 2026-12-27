import test from 'node:test';
import assert from 'node:assert/strict';
import {moneyPaise,makeReport} from '../js/accounting-engine.mjs';
test('integer paise and rejects sub-paise',()=>{assert.equal(moneyPaise('12.34'),1234);assert.throws(()=>moneyPaise('1.001'));assert.throws(()=>moneyPaise(-1));});
test('opening, earlier postings and period totals reconcile',()=>{const r=makeReport([{id:'A',opening:10000},{id:'B',opening:-10000}],[{id:'VCH-0001',date:'2026-11-01',debitId:'A',creditId:'B',amountPaise:5000},{id:'VCH-0002',date:'2026-12-01',debitId:'B',creditId:'A',amountPaise:2000}],'2026-12-01','2026-12-31');assert.equal(r.rows[0].opening,15000);assert.equal(r.rows[0].closing,13000);assert.equal(r.totals.closing,0);assert.equal(r.totals.debit,r.totals.credit);});
test('missing ledger is flagged, not silently omitted',()=>{const r=makeReport([{id:'A'}],[{id:'VCH-0001',date:'2026-12-01',debitId:'A',creditId:'missing',amountPaise:100}],'2026-12-01','2026-12-31');assert.equal(r.issues.length,1);assert.equal(r.totals.closing,0);});
