import {initializeApp} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {createHash} from 'node:crypto';
initializeApp();const db=getFirestore();
const cleanId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
export const createService=onCall({region:'asia-south1',enforceAppCheck:true},async req=>{
 if(!req.auth)throw new HttpsError('unauthenticated','Sign in required');
 const {branchId,requestId,name,pricePaise}=req.data||{};
 if(!cleanId(branchId)||!cleanId(requestId)||typeof name!=='string'||!name.trim()||name.length>120||!Number.isSafeInteger(pricePaise)||pricePaise<0)throw new HttpsError('invalid-argument','Invalid service');
 const uid=req.auth.uid;const year=new Intl.DateTimeFormat('en-GB',{year:'numeric',timeZone:'Asia/Kolkata'}).format(new Date());
 const fingerprint=createHash('sha256').update(JSON.stringify([branchId,name.trim(),pricePaise])).digest('hex');
 return db.runTransaction(async tx=>{
 const profile=(await tx.get(db.doc('users/'+uid))).data();
 if(!profile?.active||!['super-admin','admin','branch-manager'].includes(profile.role)||!cleanId(profile.organizationId)||!profile.branchIds?.includes(branchId))throw new HttpsError('permission-denied','Access restricted');
 const org=profile.organizationId;const branch=(await tx.get(db.doc('branches/'+branchId))).data();
 if(!branch||branch.organizationId!==org||branch.active!==true)throw new HttpsError('permission-denied','Branch unavailable');
 const key=createHash('sha256').update(JSON.stringify([org,uid,'createService',requestId])).digest('hex');
 const op=db.doc('operationRequests/'+key);const prior=(await tx.get(op)).data();
 if(prior){if(prior.fingerprint!==fingerprint)throw new HttpsError('already-exists','Request ID reused with different data');return prior.result;}
 const counter=db.doc('counters/'+org+'_SRV_'+year);const last=(await tx.get(counter)).data()?.last??0;
 if(!Number.isSafeInteger(last)||last<0||last>=9999)throw new HttpsError('resource-exhausted','Counter unavailable');
 const next=last+1;const businessId='SRV'+year.slice(-2)+'-'+String(next).padStart(4,'0');const ref=db.collection('services').doc();const result={documentId:ref.id,businessId};
 tx.set(counter,{last:next,organizationId:org,year},{merge:true});
 tx.create(ref,{...result,organizationId:org,branchId,name:name.trim(),pricePaise,active:true,createdBy:uid,createdAt:FieldValue.serverTimestamp()});
 tx.create(op,{fingerprint,result,organizationId:org,createdAt:FieldValue.serverTimestamp()});
 tx.create(db.collection('auditLogs').doc(),{organizationId:org,branchId,actorUid:uid,action:'service.create',targetId:ref.id,createdAt:FieldValue.serverTimestamp()});return result;
 });
});
export {createMaster} from './master-data.js';

export {updateMaster} from './master-update.js';
export {createPatient} from './patients.js';
export {updatePatientProfile} from './patient-profile.js';
export {createAppointment} from './appointments.js';
export {changeAppointment} from './appointment-lifecycle.js';
export {createAssessment} from './clinical.js';

export {createClinicalPlan} from './clinical-plans.js';

export {recordTreatmentSession} from './treatment-sessions.js';

export {dischargePatient} from './discharge.js';

export {documentTemplate} from './document-templates.js';

export {financialSettings} from './financial-settings.js';

export {postJournal} from './journal.js';

export {ledgerReport} from './ledger-reports.js';

export {accountingPeriod} from './accounting-periods.js';

export {reverseJournal} from './journal-reversal.js';

export {createInvoice} from './invoices.js';

export {configureServiceTax} from './service-tax.js';

export {collectPayment} from './payments.js';

export {outstandingReport} from './outstanding.js';

export {recordRefund} from './refunds.js';

export {createCreditNote} from './credit-notes.js';

export {razorpayStatus} from './razorpay-config.js';

export {createPaymentOrder} from './razorpay-orders.js';

export {verifyPayment} from './razorpay-verify.js';

export {razorpayWebhook} from './razorpay-webhook.js';

export {createPaymentLink} from './payment-links.js';

export {createPaymentQr} from './payment-qr.js';

export {postVerifiedTestPayment} from './gateway-test-posting.js';

export {gatewayReconciliation} from './gateway-reconciliation.js';

export {recoverPaymentRequest} from './gateway-recovery.js';

export {postExpense} from './expenses.js';

export {expenseHistory} from './expense-history.js';

export {reverseExpense} from './expense-reversal.js';

export {expenseApproval} from './expense-approvals.js';

export {expenseReport} from './expense-reports.js';

export {packageMaster} from './packages.js';

export {packageSubscription} from './subscriptions.js';

export {createPackageInvoice} from './package-invoices.js';

export {clinicalPackageOptions} from './package-options.js';

export {packageStatement} from './package-statement.js';

export {expirePackages} from './package-expiry.js';

export {cancelUnbilledPackage} from './package-cancellation.js';
