const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore, FieldPath, FieldValue, Timestamp } = require('firebase-admin/firestore');
const { HttpsError, onCall, onRequest } = require('firebase-functions/v2/https');
const { logger } = require('firebase-functions');
const { GoogleAuth, OAuth2Client } = require('google-auth-library');
const crypto = require('node:crypto');
const { catalogFromBranches, classifyRecord, verifiedBranchUpdate } = require('./scripts/branch-audit.cjs');

const firebaseApp = initializeApp();

const monitoringAuth = new GoogleAuth({
  scopes: ['https://www.googleapis.com/auth/monitoring.read']
});
const projectId = process.env.GCLOUD_PROJECT;
const databaseId = 'cmdb-p0001-stracare';
const careFirestore = () => getFirestore(firebaseApp, databaseId);
const timezone = 'America/Los_Angeles';
const freeTier = {
  reads: 50000,
  writes: 20000,
  deletes: 20000,
  storageBytes: 1024 ** 3
};
const metrics = {
  reads: 'firestore.googleapis.com/document/read_ops_count',
  writes: 'firestore.googleapis.com/document/write_ops_count',
  deletes: 'firestore.googleapis.com/document/delete_ops_count',
  storageBytes: 'firestore.googleapis.com/storage/total_bytes'
};

function normalizeEmail(value) {
  if (typeof value !== 'string') {
    throw new HttpsError('invalid-argument', 'A valid email address is required.');
  }
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpsError('invalid-argument', 'A valid email address is required.');
  }
  return email;
}

function validateUserFields(data) {
  const role = data.role;
  const branch = role === 'admin' ? 'ALL' : role === 'developer' ? 'DEVELOPER' : typeof data.branch === 'string' ? data.branch : '';
  if (!['admin', 'developer', 'user'].includes(role)) {
    throw new HttpsError('invalid-argument', 'Select a supported role.');
  }
  if (!branch.trim()) {
    throw new HttpsError('invalid-argument', 'A branch assignment is required for standard users.');
  }
  return { role, branch };
}

function branchDisplayId(data = {}, documentId = '') {
  for (const candidate of [documentId, data.branchId, data.id]) {
    const match = String(candidate || '').trim().match(/^(?:BRN|BRA|B)[-_ ]*0*(\d+)$/i);
    if (match) return `B${Number(match[1])}`;
  }
  return '';
}

function careProfileKey(auth) {
  const email = auth.token.email;
  if (typeof email === 'string' && email.trim()) return email.trim().toLowerCase();
  return typeof auth.token.phone_number === 'string' ? `phone_${auth.uid}` : null;
}

async function careProfile(request) {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Sign in to Care first.');
  const key = careProfileKey(request.auth);
  if (!key) throw new HttpsError('permission-denied', 'An email or verified mobile number is required.');
  const db = careFirestore();
  const ref = db.doc(`users/${key}`);
  const uid = request.auth.uid;
  const snapshot = await ref.get();
  if (!snapshot.exists) return { db, key, profile: null };
  const data = snapshot.data();
  if (data.authUid === uid) return { db, key, profile: data };
  if (data.authUid || key.startsWith('phone_')) return { db, key, profile: null };

  // Only bind a legacy email profile to an Auth account that already existed at profile creation.
  const identity = await getAuth().getUser(uid);
  const createdAt = Date.parse(identity.metadata.creationTime);
  if (identity.disabled || identity.email?.trim().toLowerCase() !== key ||
      !Number.isFinite(createdAt) || !snapshot.createTime || createdAt > snapshot.createTime.toMillis()) {
    return { db, key, profile: null };
  }
  const profile = await db.runTransaction(async transaction => {
    const current = await transaction.get(ref);
    if (!current.exists || current.createTime.toMillis() !== snapshot.createTime.toMillis()) return null;
    const currentData = current.data();
    if (currentData.authUid && currentData.authUid !== uid) return null;
    if (!currentData.authUid) transaction.update(ref, { authUid: uid });
    return { ...currentData, authUid: uid };
  });
  return { db, key, profile };
}

const SUPER_ADMIN_EMAIL = 'corebiq@gmail.com';
const CARE_MODULE_KEYS = Object.freeze([
  'view-dashboard','view-patients','view-contacts','view-appointments','view-public-booking',
  'view-my-tasks','view-razorpay','view-voucher','view-transaction','view-cash-ledger',
  'view-bank-ledger','view-ledger-master','view-ledgers','view-branches','view-therapist',
  'view-calender','view-staff','view-attendance','view-payroll','view-users','view-developer',
  'view-company','view-letterhead','view-bank-card','view-report','view-payroll-template',
  'view-seal','view-qr','view-updates','view-licenceinfo','view-aboutapp','view-privacy',
  'view-backup','view-calc'
]);
const CARE_MODULE_ACTIONS = Object.freeze(['view','add','edit','delete']);
const DEFAULT_USER_VIEW_MODULES = new Set([
  'view-dashboard','view-patients','view-appointments','view-my-tasks','view-voucher',
  'view-transaction','view-cash-ledger','view-bank-ledger','view-branches','view-therapist',
  'view-calender','view-staff','view-attendance'
]);
const DEFAULT_USER_FULL_ACCESS_MODULES = new Set([
  'view-patients','view-appointments','view-public-booking','view-transaction',
  'view-ledgers','view-payroll','view-attendance'
]);
// Core branch operations are enabled for every assigned branch user.
const BRANCH_OPERATION_MODULES = new Set(['view-appointments','view-calender','view-attendance','view-transaction']);
const BRANCH_OPERATION_ACTIONS = new Set(['view','add','edit']);
function withBranchOperationPermissions(value) {
  const result = { ...value };
  for (const key of BRANCH_OPERATION_MODULES) {
    result[key] = { ...result[key], view: true, add: true, edit: true };
  }
  return result;
}
function hasBranchOperationPermissions(value) {
  return [...BRANCH_OPERATION_MODULES].every(key =>
    [...BRANCH_OPERATION_ACTIONS].every(action => value?.[key]?.[action] === true));
}
const LEGACY_DEFAULT_USER_MODULE_KEYS = CARE_MODULE_KEYS.filter(key => key !== 'view-public-booking');
function defaultUserModulePermissions() {
  return Object.fromEntries(CARE_MODULE_KEYS.map(moduleId => [moduleId, Object.fromEntries(
    CARE_MODULE_ACTIONS.map(action => [action, DEFAULT_USER_FULL_ACCESS_MODULES.has(moduleId)
      || (action === 'view' && DEFAULT_USER_VIEW_MODULES.has(moduleId))])
  )]));
}
function isLegacyDefaultUserModulePermissions(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (Object.keys(value).length !== LEGACY_DEFAULT_USER_MODULE_KEYS.length) return false;
  return LEGACY_DEFAULT_USER_MODULE_KEYS.every(key => CARE_MODULE_ACTIONS.every(action =>
    typeof value[key]?.[action] === 'boolean'
      && value[key][action] === (action === 'view' && DEFAULT_USER_VIEW_MODULES.has(key))));
}
async function migrateUserModulePermissions(db, key, uid, profile) {
  const hasPermissions = profile?.modulePermissions && typeof profile.modulePermissions === 'object' && !Array.isArray(profile.modulePermissions);
  if (profile?.role !== 'user' || !profile.branch || (hasPermissions && !isLegacyDefaultUserModulePermissions(profile.modulePermissions) && hasBranchOperationPermissions(profile.modulePermissions))) return profile;
  const ref = db.doc(`users/${key}`);
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists) throw new HttpsError('not-found', 'The Care user profile is unavailable.');
    const current = snapshot.data();
    if (current.authUid !== uid || current.role !== 'user') throw new HttpsError('permission-denied', 'The Care user profile is not linked to this account.');
    const currentHasPermissions = current.modulePermissions && typeof current.modulePermissions === 'object' && !Array.isArray(current.modulePermissions);
    if (!current.branch) return current;
    if (currentHasPermissions && !isLegacyDefaultUserModulePermissions(current.modulePermissions) && hasBranchOperationPermissions(current.modulePermissions)) return current;
    // Preserve existing grants (including delete flags) and unrelated modules.
    const base = currentHasPermissions ? current.modulePermissions : Object.fromEntries(CARE_MODULE_KEYS.map(moduleId =>
      [moduleId, Object.fromEntries(CARE_MODULE_ACTIONS.map(action => [action, action === 'view' && DEFAULT_USER_VIEW_MODULES.has(moduleId)]))]));
    const modulePermissions = withBranchOperationPermissions(base);
    transaction.update(ref, { modulePermissions, updatedAt: FieldValue.serverTimestamp() });
    return { ...current, modulePermissions };
  });
}
function isSuperAdminIdentity(auth) {
  const email = auth?.token?.email;
  return auth?.token?.email_verified === true
    && typeof email === 'string'
    && email.trim().toLowerCase() === SUPER_ADMIN_EMAIL;
}
function protectOwner(email) {
  if (email === SUPER_ADMIN_EMAIL) throw new HttpsError('permission-denied', 'The Super Admin account is protected.');
}
async function ensureSuperAdminProfile(request) {
  if (!isSuperAdminIdentity(request.auth)) return;
  const { uid, token } = request.auth;
  const key = careProfileKey(request.auth);
  if (key !== SUPER_ADMIN_EMAIL) throw new HttpsError('permission-denied', 'The Super Admin identity is invalid.');
  const db = careFirestore();
  const ref = db.doc(`users/${SUPER_ADMIN_EMAIL}`);
  await db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (snapshot.exists) {
      const profile = snapshot.data();
      if (profile.authUid && profile.authUid !== uid) {
        throw new HttpsError('failed-precondition', 'The Super Admin email is already linked to another sign-in.');
      }
      if (profile.role !== 'admin' || profile.branch !== 'ALL' || profile.authUid !== uid) {
        transaction.update(ref, { role: 'admin', branch: 'ALL', authUid: uid, updatedAt: new Date() });
      }
      return;
    }
    const name = typeof token.name === 'string' ? token.name.trim() : '';
    transaction.create(ref, {
      role: 'admin',
      branch: 'ALL',
      authUid: uid,
      name,
      createdAt: new Date(),
      updatedAt: new Date()
    });
  });
}
async function requireAdmin(request) {
  const { db, key, profile } = await careProfile(request);
  if (profile?.role !== 'admin') throw new HttpsError('permission-denied', 'Only administrators can manage users.');
  const isSuperAdmin = isSuperAdminIdentity(request.auth);
  if (!isSuperAdmin) await assertLicenceActive(db);
  return { db, callerEmail: key, isSuperAdmin };
}

function managedProfileKey(value) {
  return typeof value === 'string' && /^phone_[A-Za-z0-9_-]{1,128}$/.test(value) ? value : normalizeEmail(value);
}

function preventSelfManagement(targetEmail, callerEmail) {
  if (targetEmail === callerEmail) {
    throw new HttpsError('failed-precondition', 'You cannot modify or delete your own administrator account.');
  }
}

async function preventLastAdminRemoval(db, targetEmail) {
  const adminSnapshot = await db.collection('users').where('role', '==', 'admin').limit(2).get();
  if (adminSnapshot.size <= 1 && adminSnapshot.docs.some(snapshot => snapshot.id === targetEmail)) {
    throw new HttpsError('failed-precondition', 'The last administrator cannot be demoted or deleted.');
  }
}


// Licence limits count admin and user profiles, excluding Developer accounts and pending Auth identities.
const professionalLicence = Object.freeze({plan:'Professional', maxCompanies:1, maxAdmins:5, maxBranches:5, maxUsers:20, validUntil:''});
function licensedUsers(db) {
  return db.collection('users').where('role','in',['admin','user']);
}
async function licenceInTransaction(db, tx) {
  const ref = db.doc('settings/licence');
  const snap = await tx.get(ref);
  return {ref, limits: {...professionalLicence, ...snap.data()}};
}
function licenceExpiry(validUntil) {
  if (typeof validUntil !== 'string' || !validUntil) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(validUntil)) throw new HttpsError('failed-precondition','The licence validity date is invalid.');
  const [year, month, day] = validUntil.split('-').map(Number);
  const expiry = new Date(Date.UTC(year, month - 1, day, 18, 29, 59, 999));
  if (!Number.isFinite(expiry.getTime()) || expiry.toISOString().slice(0, 10) !== validUntil) {
    throw new HttpsError('failed-precondition','The licence validity date is invalid.');
  }
  return expiry;
}
async function assertLicenceActive(db) {
  const ref = db.doc('settings/licence');
  const snapshot = await ref.get();
  const expiry = licenceExpiry(snapshot.data()?.validUntil || '');
  if (expiry && Date.now() > expiry.getTime()) {
    throw new HttpsError('permission-denied','This Care licence has expired. Contact the Super Admin to renew it.');
  }

  // Legacy licence documents may have a validUntil string but no validUntilAt
  // timestamp. The callable used to approve login accepts that record, while
  // Firestore rules require the timestamp and deny all clinic reads. Repair
  // only the *active* legacy record with the server SDK, never in the browser.
  if (expiry && snapshot.data()?.validUntilAt?.toMillis?.() !== expiry.getTime()) {
    await db.runTransaction(async tx => {
      const current = await tx.get(ref);
      if (!current.exists || current.data()?.validUntil !== snapshot.data()?.validUntil) return;
      const currentExpiry = licenceExpiry(current.data()?.validUntil || '');
      if (!currentExpiry || Date.now() > currentExpiry.getTime()) {
        throw new HttpsError('permission-denied','This Care licence has expired. Contact the Super Admin to renew it.');
      }
      if (current.data()?.validUntilAt?.toMillis?.() !== currentExpiry.getTime()) {
        tx.update(ref, { validUntilAt: Timestamp.fromDate(currentExpiry) });
      }
    });
  }
}
function normalizeModulePermissions(value, role) {
  if (role === 'admin') return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new HttpsError('invalid-argument','Choose module permissions for this user.');
  }
  for (const key of Object.keys(value)) {
    if (!CARE_MODULE_KEYS.includes(key)) throw new HttpsError('invalid-argument','A module permission is not supported.');
  }
  const result = {};
  for (const key of CARE_MODULE_KEYS) {
    const submitted = value[key] || {};
    if (typeof submitted !== 'object' || Array.isArray(submitted) || Object.keys(submitted).some(action => !CARE_MODULE_ACTIONS.includes(action))) {
      throw new HttpsError('invalid-argument','A module permission setting is invalid.');
    }
    result[key] = Object.fromEntries(CARE_MODULE_ACTIONS.map(action => {
      if (submitted[action] !== undefined && typeof submitted[action] !== 'boolean') {
        throw new HttpsError('invalid-argument','Module permissions must be enabled or disabled.');
      }
      return [action, submitted[action] === true || (role === 'user' && BRANCH_OPERATION_MODULES.has(key) && BRANCH_OPERATION_ACTIONS.has(action))];
    }));
  }
  return result;
}
async function checkCapacity(db, tx, collectionName, limitKey, writeLock = true) {
  const {ref, limits} = await licenceInTransaction(db, tx);
  const limit = limits[limitKey];
  if (!Number.isSafeInteger(limit) || limit < 1) throw new HttpsError('failed-precondition','Invalid licence configuration.');
  const capacityQuery = limitKey === 'maxUsers'
    ? licensedUsers(db).limit(limit)
    : limitKey === 'maxAdmins'
      ? db.collection('users').where('role','==','admin').limit(limit)
      : db.collection(collectionName).limit(limit);
  const records = await tx.get(capacityQuery);
  if (records.size >= limit) throw new HttpsError('resource-exhausted', 'Licensed '+(limitKey === 'maxAdmins' ? 'administrator' : collectionName)+' limit reached ('+limit+').');
  // Shared write serializes concurrent provisioning and licence changes.
  if (writeLock) tx.set(ref, {...limits, capacityUpdatedAt:new Date()}, {merge:true});
}
exports.saveLicence = onCall({region:'us-central1', invoker:'public'}, async request => {
  const { profile } = await careProfile(request);
  if (!isSuperAdminIdentity(request.auth)) throw new HttpsError('permission-denied','Super Admin access required to change the licence.');
  const {maxAdmins,maxBranches,maxUsers,validUntil=''} = request.data || {};
  if (![maxAdmins,maxBranches,maxUsers].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=10000) || maxAdmins > maxUsers) throw new HttpsError('invalid-argument','Enter valid licence limits. Administrator seats cannot exceed total account seats.');
  if (validUntil !== '' && typeof validUntil !== 'string') throw new HttpsError('invalid-argument','Select a valid licence end date.');
  const expiry = licenceExpiry(validUntil);
  const db=careFirestore();
  return db.runTransaction(async tx=>{
    const {ref}=await licenceInTransaction(db,tx);
    const admins=await tx.get(db.collection('users').where('role','==','admin').limit(maxAdmins+1));
    const branches=await tx.get(db.collection('branches').limit(maxBranches+1));
    const users=await tx.get(licensedUsers(db).limit(maxUsers+1));
    if(admins.size>maxAdmins||branches.size>maxBranches||users.size>maxUsers) throw new HttpsError('failed-precondition','Existing accounts or branches exceed one or more requested limits.');
    const limits={...professionalLicence,maxAdmins,maxBranches,maxUsers,validUntil};
    tx.set(ref,{...limits,validUntilAt:expiry,updatedAt:new Date(),updatedBy:request.auth.uid},{merge:true});
    return limits;
  });
});

exports.createInitialAdmin = onCall({region:'us-central1', invoker:'public'}, async request=>{
  const {profile,db}=await careProfile(request);
  if(!isSuperAdminIdentity(request.auth)) throw new HttpsError('permission-denied','Super Admin access required.');
  const email=normalizeEmail(request.data?.email);
  protectOwner(email);
  const password=request.data?.password;
  if(typeof password !== 'string'||password.length<6) throw new HttpsError('invalid-argument','The initial admin password must be at least 6 characters.');
  let userRecord;
  try{
    userRecord=await getAuth().createUser({email,password});
    await db.runTransaction(async tx=>{
      const admins=await tx.get(db.collection('users').where('role','==','admin').limit(1));
      if(!admins.empty) throw new HttpsError('failed-precondition','An administrator already exists. Use User Access Management for additional users.');
      await checkCapacity(db,tx,'users','maxUsers',false);
      await checkCapacity(db,tx,'users','maxAdmins');
      tx.create(db.doc(`users/${email}`),{
        role:'admin',
        branch:'ALL',
        authUid:userRecord.uid,
        updatedAt:new Date()
      });
    });
  }catch(error){
    if(userRecord){
      try{await getAuth().deleteUser(userRecord.uid);}catch(rollbackError){logger.error('Unable to roll back initial admin account.',rollbackError);}
    }
    if(error instanceof HttpsError) throw error;
    if(error.code==='auth/email-already-exists'||error.code===6) throw new HttpsError('already-exists','An account already exists for this email.');
    logger.error('Unable to create initial administrator.',error);
    throw new HttpsError('internal','Unable to create the initial administrator.');
  }
  return {email};
});

async function initializeBranchCounter(db) {
  const counterRef=db.doc('id_counters/branches');
  const current=await counterRef.get();
  if(current.exists) return;
  let lastIssued=0;
  let cursor=null;
  while(true){
    let pageQuery=db.collection('branches').orderBy(FieldPath.documentId()).limit(200);
    if(cursor) pageQuery=pageQuery.startAfter(cursor);
    const page=await pageQuery.get();
    for(const branch of page.docs){
      const data=branch.data();
      const ids=[branch.id,data.id,data.branchId];
      for(const value of ids){
        const serial=String(value||'').match(/^(?:BRN|BRA)-(\d+)$/i)?.[1];
        if(!serial) continue;
        const number=Number(serial);
        if(!Number.isSafeInteger(number)) throw new HttpsError('failed-precondition','An existing branch ID is invalid.');
        lastIssued=Math.max(lastIssued,number);
      }
    }
    if(page.size<200) break;
    cursor=page.docs[page.docs.length-1];
  }
  await db.runTransaction(async tx=>{
    const snapshot=await tx.get(counterRef);
    if(!snapshot.exists) tx.create(counterRef,{lastIssued,updatedAt:new Date()});
  });
}

exports.createLicensedBranch = onCall({region:'us-central1', invoker:'public'}, async request=>{
  const {db}=await requireAdmin(request);
  const data=request.data||{};
  const fields={};
  for(const key of ['name','address','contact','email','mapLink']){
    if(typeof data[key]!=='string'||data[key].length>1000) throw new HttpsError('invalid-argument','Invalid branch details.');
    fields[key]=data[key].trim();
  }
  if(!fields.name||!fields.address|| (fields.mapLink && !/^https?:\/\//i.test(fields.mapLink))) throw new HttpsError('invalid-argument','Valid branch name, address and map link required.');
  await initializeBranchCounter(db);
  return db.runTransaction(async tx=>{
    const counter=db.doc('id_counters/branches');
    const snap=await tx.get(counter);
    const last=snap.data()?.lastIssued;
    if(!Number.isSafeInteger(last)||last<0) throw new HttpsError('failed-precondition','The branch ID counter is invalid.');
    const duplicate=await tx.get(db.collection('branches').where('name','==',fields.name).limit(1));
    if(!duplicate.empty) throw new HttpsError('already-exists','A branch with this name already exists.');
    const id='BRN-'+String(last+1).padStart(4,'0');
    const ref=db.doc('branches/'+id);
    if((await tx.get(ref)).exists) throw new HttpsError('already-exists','Branch ID collision.');
    await checkCapacity(db,tx,'branches','maxBranches');
    tx.update(counter,{lastIssued:last+1,updatedAt:new Date()});
    tx.create(ref,{...fields,createdAt:new Date(),updatedAt:new Date()});
    return {id};
  });
});

exports.createManagedUser = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  const { db } = await requireAdmin(request);
  const email = normalizeEmail(request.data?.email);
  protectOwner(email);
  const { role, branch } = validateUserFields(request.data || {});
  if (role === 'developer') throw new HttpsError('permission-denied','Developer accounts require trusted provisioning.');
  const modulePermissions = normalizeModulePermissions(request.data?.modulePermissions, role);
  let branchId = '';
  if (role === 'user') {
    const branchSnapshot = await db.collection('branches').where('name','==',branch).limit(1).get();
    if (branchSnapshot.empty) throw new HttpsError('failed-precondition','Select a registered clinic branch before creating this user.');
    branchId = branchSnapshot.docs[0].id;
    if (!/^BRN-\d{4,}$/.test(branchId)) throw new HttpsError('failed-precondition','The selected branch is missing a valid branch ID.');
  }
  if ((await db.doc(`users/${email}`).get()).exists) {
    throw new HttpsError('already-exists', 'A Care user profile already exists for this email.');
  }
  const password = request.data?.password;
  if (typeof password !== 'string' || password.length < 6) {
    throw new HttpsError('invalid-argument', 'Password must be at least 6 characters.');
  }

  let userRecord;
  try {
    userRecord = await getAuth().createUser({ email, password });
    await db.runTransaction(async tx => {
      await checkCapacity(db, tx, 'users', 'maxUsers', role !== 'admin');
      if (role === 'admin') await checkCapacity(db, tx, 'users', 'maxAdmins');
      tx.create(db.doc(`users/${email}`), {
      role,
      branch,
      ...(role === 'user' ? { branchId } : {}),
      ...(modulePermissions ? { modulePermissions } : {}),
      authUid: userRecord.uid,
      updatedAt: new Date()
      });
    });
  } catch (error) {
    if (userRecord) {
      try {
        await getAuth().deleteUser(userRecord.uid);
      } catch (rollbackError) {
        logger.error('Unable to roll back Auth account after user profile creation failed.', rollbackError);
      }
    }
    if (error instanceof HttpsError) throw error;
    if (error.code === 'auth/email-already-exists' || error.code === 6) {
      throw new HttpsError('already-exists', 'An account already exists for this email.');
    }
    logger.error('Unable to create managed user.', error);
    throw new HttpsError('internal', 'Unable to create the user account.');
  }
  return { email };
});

exports.updateManagedUser = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  const { db, callerEmail } = await requireAdmin(request);
  const currentEmail = managedProfileKey(request.data?.currentEmail);
  const phoneOnly = currentEmail.startsWith('phone_') && !currentEmail.includes('@');
  const email = phoneOnly ? currentEmail : normalizeEmail(request.data?.email);
  preventSelfManagement(currentEmail, callerEmail);
  protectOwner(currentEmail);
  protectOwner(email);
  const { role, branch } = validateUserFields(request.data || {});
  const modulePermissions = normalizeModulePermissions(request.data?.modulePermissions, role);
  let branchId = '';
  if (role === 'user') {
    const branchSnapshot = await db.collection('branches').where('name','==',branch).limit(1).get();
    if (branchSnapshot.empty) throw new HttpsError('failed-precondition','Select a registered clinic branch before saving this user.');
    branchId = branchSnapshot.docs[0].id;
    if (!/^BRN-\d{4,}$/.test(branchId)) throw new HttpsError('failed-precondition','The selected branch is missing a valid branch ID.');
  }
  const password = request.data?.password;
  if (password !== undefined && password !== '' && (typeof password !== 'string' || password.length < 6)) {
    throw new HttpsError('invalid-argument', 'Password must be at least 6 characters.');
  }

  const profileRef = db.doc(`users/${currentEmail}`);
  const profileSnapshot = await profileRef.get();
  if (!profileSnapshot.exists) {
    throw new HttpsError('not-found', 'The user profile no longer exists.');
  }
  if (email !== currentEmail && (await db.doc(`users/${email}`).get()).exists) {
    throw new HttpsError('already-exists', 'A user profile already exists for this email.');
  }
  const existingData = profileSnapshot.data();
  protectOwner(currentEmail);
  if (role === 'developer' || existingData.role === 'developer') throw new HttpsError('permission-denied','Developer accounts require trusted provisioning.');
  if (phoneOnly) {
    if (role !== 'user' || password) {
      throw new HttpsError('invalid-argument', 'Mobile sign-in accounts can only be assigned a standard user branch here.');
    }
    await profileRef.update({ branch, branchId, modulePermissions, updatedAt: new Date() });
    return { email };
  }
  if (existingData.role === 'admin' && role !== 'admin') {
    await preventLastAdminRemoval(db, currentEmail);
  }

  let userRecord;
  try {
    userRecord = await getAuth().getUserByEmail(currentEmail);
  } catch (error) {
    if (error.code === 'auth/user-not-found') {
      throw new HttpsError('not-found', 'The Firebase Authentication account was not found.');
    }
    throw error;
  }

  protectOwner(currentEmail);
  const authUpdate = {};
  if (email !== currentEmail) authUpdate.email = email;
  if (typeof password === 'string' && password) authUpdate.password = password;

  let authEmailChanged = false;
  try {
    if (Object.keys(authUpdate).length) {
      await getAuth().updateUser(userRecord.uid, authUpdate);
      authEmailChanged = email !== currentEmail;
    }
    const newProfileRef = db.doc(`users/${email}`);
    await db.runTransaction(async tx => {
      const current = await tx.get(profileRef);
      if (!current.exists || current.data().authUid !== userRecord.uid) throw new HttpsError('not-found','The user profile changed. Refresh and try again.');
      if (email !== currentEmail && (await tx.get(newProfileRef)).exists) throw new HttpsError('already-exists','A user profile already exists for this email.');
      if (existingData.role !== 'admin' && role === 'admin') await checkCapacity(db, tx, 'users', 'maxAdmins');
      const nextProfile = { ...existingData, role, branch, authUid: userRecord.uid, updatedAt: new Date() };
      if (role === 'user') nextProfile.branchId = branchId;
      else delete nextProfile.branchId;
      if (modulePermissions) nextProfile.modulePermissions = modulePermissions;
      else delete nextProfile.modulePermissions;
      tx.set(newProfileRef, nextProfile);
      if (email !== currentEmail) tx.delete(profileRef);
    });
  } catch (error) {
    logger.error('Unable to update managed user.', error);
    if (authEmailChanged) {
      try {
        await getAuth().updateUser(userRecord.uid, { email: currentEmail });
      } catch (rollbackError) {
        logger.error('Unable to roll back Auth email after user profile update failed.', rollbackError);
      }
    }
    if (error.code === 'auth/email-already-exists') {
      throw new HttpsError('already-exists', 'An account already exists for this email.');
    }
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('internal', 'Unable to update the user account.');
  }
  return { email };
});

exports.deleteManagedUser = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  const { db, callerEmail } = await requireAdmin(request);
  const email = managedProfileKey(request.data?.email);
  preventSelfManagement(email, callerEmail);
  protectOwner(email);
  const profileRef = db.doc(`users/${email}`);
  const profileSnapshot = await profileRef.get();
  if (!profileSnapshot.exists) {
    throw new HttpsError('not-found', 'The user profile no longer exists.');
  }
  protectOwner(email);
  if (profileSnapshot.data().role === 'developer') throw new HttpsError('permission-denied','Developer accounts require trusted provisioning.');
  if (profileSnapshot.data().role === 'admin') {
    await preventLastAdminRemoval(db, email);
  }

  let userRecord;
  try {
    userRecord = email.startsWith('phone_') && !email.includes('@')
      ? await getAuth().getUser(profileSnapshot.data().authUid)
      : await getAuth().getUserByEmail(email);
  } catch (error) {
    if (error.code === 'auth/user-not-found') {
      throw new HttpsError('not-found', 'The Firebase Authentication account was not found.');
    }
    throw error;
  }

  protectOwner(email);
  try {
    await getAuth().deleteUser(userRecord.uid);
    await profileRef.delete();
  } catch (error) {
    logger.error('Unable to delete managed user.', error);
    throw new HttpsError('internal', 'Unable to delete the user account.');
  }
  return { email };
});

function pacificDateKey(value) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(value);
  const part = type => parts.find(item => item.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function getLastDateKeys(count, lastDateKey) {
  const [year, month, day] = lastDateKey.split('-').map(Number);
  const keys = [];
  for (let offset = count - 1; offset >= 0; offset -= 1) {
    keys.push(new Date(Date.UTC(year, month - 1, day - offset)).toISOString().slice(0, 10));
  }
  return keys;
}

function numberValue(value) {
  const numeric = Number(value?.int64Value ?? value?.doubleValue ?? value?.intValue ?? 0);
  return Number.isFinite(numeric) ? numeric : 0;
}

async function queryMetric(metricType, aligner, reducer, startTime, endTime) {
  const client = await monitoringAuth.getClient();
  const filter = [
    `metric.type = "${metricType}"`,
    'resource.type = "firestore_instance"',
    `resource.labels.database_id = "${databaseId}"`
  ].join(' AND ');
  const url = new URL(
    `https://monitoring.googleapis.com/v3/projects/${encodeURIComponent(projectId)}/timeSeries`
  );
  url.searchParams.set('filter', filter);
  url.searchParams.set('interval.startTime', startTime.toISOString());
  url.searchParams.set('interval.endTime', endTime.toISOString());
  url.searchParams.set('aggregation.alignmentPeriod', '3600s');
  url.searchParams.set('aggregation.perSeriesAligner', aligner);
  url.searchParams.set('aggregation.crossSeriesReducer', reducer);

  const response = await client.request({ url: url.toString() });
  return response.data.timeSeries || [];
}

function aggregateDailyValues(series, days, mode) {
  const values = Object.fromEntries(days.map(day => [day, 0]));
  let latest = { time: 0, value: 0 };

  for (const timeSeries of series) {
    for (const point of timeSeries.points || []) {
      const endTime = new Date(point.interval?.endTime || point.interval?.startTime || 0);
      if (!Number.isFinite(endTime.getTime())) continue;
      const day = pacificDateKey(endTime);
      if (!(day in values)) continue;
      const value = numberValue(point.value);

      if (mode === 'max') values[day] = Math.max(values[day], value);
      else values[day] += value;

      if (endTime.getTime() > latest.time) latest = { time: endTime.getTime(), value };
    }
  }

  return { values, latest: latest.value };
}

exports.getFirestoreUsage = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  if (!isSuperAdminIdentity(request.auth)) throw new HttpsError('permission-denied','Super Admin access required.');
  return fetchFirestoreUsage();
});

async function fetchFirestoreUsage() {
  if (!projectId) {
    throw new HttpsError('failed-precondition', 'The Cloud Functions project is not configured.');
  }

  const now = new Date();
  const today = pacificDateKey(now);
  const days = getLastDateKeys(14, today);
  const startTime = new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000);

  try {
    const [readSeries, writeSeries, deleteSeries, storageSeries] = await Promise.all([
      queryMetric(metrics.reads, 'ALIGN_SUM', 'REDUCE_SUM', startTime, now),
      queryMetric(metrics.writes, 'ALIGN_SUM', 'REDUCE_SUM', startTime, now),
      queryMetric(metrics.deletes, 'ALIGN_SUM', 'REDUCE_SUM', startTime, now),
      queryMetric(metrics.storageBytes, 'ALIGN_MAX', 'REDUCE_MAX', startTime, now)
    ]);
    const reads = aggregateDailyValues(readSeries, days, 'sum');
    const writes = aggregateDailyValues(writeSeries, days, 'sum');
    const deletes = aggregateDailyValues(deleteSeries, days, 'sum');
    const storage = aggregateDailyValues(storageSeries, days, 'max');
    const daily = days.map(date => ({
      date,
      reads: reads.values[date],
      writes: writes.values[date],
      deletes: deletes.values[date],
      storageBytes: storage.values[date]
    }));
    const todayUsage = daily.find(day => day.date === today);

    return {
      databaseId,
      timezone,
      lastUpdated: now.toISOString(),
      quotas: freeTier,
      current: {
        ...todayUsage,
        storageBytes: storage.latest || todayUsage.storageBytes
      },
      daily
    };
  } catch (error) {
    logger.error('Unable to retrieve Firestore usage from Cloud Monitoring.', error);
    const status = error?.response?.status;
    const message = status === 403
      ? 'Cloud Monitoring access is not configured. Enable the Cloud Monitoring API and grant the function service account Monitoring Viewer.'
      : 'Cloud Monitoring usage metrics could not be loaded. Confirm the Monitoring API is enabled and try again.';
    throw new HttpsError('failed-precondition', message);
  }
}

const workspaceRef = () => careFirestore().doc('settings/developer_workspace');
const adminDefaults = Object.freeze({ subscription: true, info: true, policies: true, alerts: true, usage: true, billing: false });
const billingAuth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
let billingCache;
let billingRequest;

async function requireDeveloperWorkspaceRole(request) {
  if (!isSuperAdminIdentity(request.auth)) throw new HttpsError('permission-denied','Super Admin access required.');
  const { db, profile } = await careProfile(request);
  const role = profile?.role;
  if (role !== 'admin' && role !== 'developer') {
    throw new HttpsError('permission-denied', 'Developer Workspace requires the Developer or Admin role.');
  }
  const isSuperAdmin = isSuperAdminIdentity(request.auth);
  if (role === 'admin' && !isSuperAdmin) await assertLicenceActive(db);
  return { role, isSuperAdmin };
}

// Developer audit is restricted to an explicitly linked Developer profile or the
// verified Super Admin. This is deliberately separate from privileged account
// provisioning, registration approval and licence mutation permissions.
async function requireDeveloperAuditRole(request) {
  const { profile } = await careProfile(request);
  if (profile?.role === 'developer' ||
      (isSuperAdminIdentity(request.auth) && profile?.role === 'admin')) {
    return { role: profile.role, isSuperAdmin: isSuperAdminIdentity(request.auth) };
  }
  throw new HttpsError('permission-denied', 'Developer audit access required.');
}

function workspaceSections(role, settings) {
  return Object.fromEntries(Object.entries(adminDefaults).map(([key, fallback]) => [
    key, role === 'developer' || (typeof settings.adminSections?.[key] === 'boolean'
      ? settings.adminSections[key]
      : fallback)
  ]));
}

exports.getDeveloperWorkspace = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  const { role, isSuperAdmin } = await requireDeveloperAuditRole(request);
  const settings = (await workspaceRef().get()).data() || {};
  const sections = workspaceSections(role, settings);
  const db = careFirestore();
  const counts = role === 'developer' || isSuperAdmin
    ? await Promise.all([
      db.collection('users').where('role','==','user').count().get(),
      db.collection('users').where('role','==','admin').count().get(),
      licensedUsers(db).count().get(),
      db.collection('branches').count().get()
    ])
    : null;
  const showLicence = role === 'developer' || isSuperAdmin || sections.subscription;
  const licenceSnapshot = showLicence ? await db.doc('settings/licence').get() : null;
  const savedLicence = licenceSnapshot?.data() || {};
  const subscription = showLicence ? {
    plan: typeof savedLicence.plan === 'string' ? savedLicence.plan : professionalLicence.plan,
    purchaseDate: typeof savedLicence.purchaseDate === 'string' ? savedLicence.purchaseDate : '',
    validUntil: typeof savedLicence.validUntil === 'string' ? savedLicence.validUntil : '',
    maxCompanies: Number.isSafeInteger(savedLicence.maxCompanies) ? savedLicence.maxCompanies : professionalLicence.maxCompanies,
    maxAdmins: Number.isSafeInteger(savedLicence.maxAdmins) ? savedLicence.maxAdmins : professionalLicence.maxAdmins,
    maxBranches: Number.isSafeInteger(savedLicence.maxBranches) ? savedLicence.maxBranches : professionalLicence.maxBranches,
    maxUsers: Number.isSafeInteger(savedLicence.maxUsers) ? savedLicence.maxUsers : professionalLicence.maxUsers
  } : null;
  return {
    role,
    isSuperAdmin,
    canAudit: role === 'developer' || isSuperAdmin,
    sections,
    projectId: projectId || '',
    ...(counts ? {
      userCount: counts[0].data().count,
      adminCount: counts[1].data().count,
      licensedUserCount: counts[2].data().count,
      branchCount: counts[3].data().count
    } : {}),
    ...(showLicence ? { subscription } : {}),
    ...(sections.alerts ? { notice: typeof settings.notice === 'string' ? settings.notice : '' } : {}),
    ...(role === 'admin' ? { adminNotice: typeof settings.notice === 'string' ? settings.notice : '' } : {})
  };
});

exports.saveDeveloperWorkspaceSettings = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  if (!isSuperAdminIdentity(request.auth)) throw new HttpsError('permission-denied','Super Admin access required.');
  const submitted = request.data?.adminSections;
  if (!submitted || Object.keys(adminDefaults).some(key => typeof submitted[key] !== 'boolean')) {
    throw new HttpsError('invalid-argument', 'Choose an access setting for each section.');
  }
  const adminSections = Object.fromEntries(Object.keys(adminDefaults).map(key => [key, submitted[key]]));
  const notice = request.data?.notice;
  if (typeof notice !== 'string' || notice.length > 500) {
    throw new HttpsError('invalid-argument', 'Workspace notices can contain up to 500 characters.');
  }
  await workspaceRef().set({ adminSections, notice: notice.trim() }, { merge: true });
  return { adminSections };
});

async function queryWorkspaceBilling() {
  const table = process.env.CARE_BILLING_EXPORT_TABLE?.trim();
  if (!table) return { status: 'not-configured' };
  const validTable = /^([a-z][a-z0-9-]{4,62})\.[A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*$/;
  if (!validTable.test(table) || !projectId) {
    throw new Error('Invalid billing export configuration');
  }

  const client = await billingAuth.getClient();
  const response = await client.request({
    url: `https://bigquery.googleapis.com/bigquery/v2/projects/${encodeURIComponent(projectId)}/queries`,
    method: 'POST',
    data: {
      query: [
        'SELECT currency, CAST(SUM(cost) AS STRING) AS gross,',
        'CAST(SUM(COALESCE((SELECT SUM(credit.amount) FROM UNNEST(credits) AS credit), 0)) AS STRING) AS credits,',
        'CAST(MAX(export_time) AS STRING) AS latest_export',
        `FROM \`${table}\``,
        'WHERE project.id = @careProject',
        "AND usage_start_time >= TIMESTAMP(DATE_TRUNC(CURRENT_DATE('America/Los_Angeles'), MONTH), 'America/Los_Angeles')",
        'AND usage_start_time <= CURRENT_TIMESTAMP() GROUP BY currency'
      ].join(' '),
      useLegacySql: false,
      timeoutMs: 10000,
      maximumBytesBilled: '1073741824',
      ...(process.env.CARE_BILLING_EXPORT_LOCATION ? { location: process.env.CARE_BILLING_EXPORT_LOCATION } : {}),
      parameterMode: 'NAMED',
      queryParameters: [{
        name: 'careProject',
        parameterType: { type: 'STRING' },
        parameterValue: { value: projectId }
      }]
    }
  });
  if (!response.data.jobComplete || response.data.errors?.length) throw new Error('Billing query incomplete');
  return {
    status: 'available',
    totals: (response.data.rows || []).map(row => {
      const [currency, gross, credits, latestExport] = row.f.map(cell => cell.v);
      return { currency, gross: Number(gross), credits: Number(credits), latestExport };
    })
  };
}

async function fetchWorkspaceBilling() {
  if (billingCache && Date.now() < billingCache.expires) return billingCache.value;
  if (!billingRequest) {
    billingRequest = queryWorkspaceBilling().then(value => {
      if (value.status === 'available') billingCache = { value, expires: Date.now() + 5 * 60 * 1000 };
      return value;
    }).finally(() => { billingRequest = null; });
  }
  return billingRequest;
}

exports.getDeveloperWorkspaceMetrics = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  const { role } = await requireDeveloperAuditRole(request);
  const settings = (await workspaceRef().get()).data() || {};
  const sections = workspaceSections(role, settings);
  const result = {};
  await Promise.all([
    sections.usage && request.data?.usage === true ? fetchFirestoreUsage().then(value => {
      result.usage = value;
    }).catch(() => { result.usage = { error: 'Cloud Monitoring metrics are unavailable. Check the Monitoring API and service account access.' }; }) : null,
    sections.billing && request.data?.billing === true ? fetchWorkspaceBilling().then(value => {
      result.billing = value;
    }).catch(error => {
      logger.warn('Care billing export unavailable', { status: error?.response?.status, code: error?.code });
      result.billing = { status: 'unavailable' };
    }) : null
  ]);
  return result;
});

function registrationRef(db, uid) {
  return db.collection('registration_requests').doc(uid);
}

const PUBLIC_BOOKING_WINDOW_MS = 60 * 60 * 1000;
function bookingRateRef(db, scope, identity, bucket) {
  const digest = crypto.createHash('sha256').update(`${scope}:${bucket}:${identity}`).digest('hex');
  return db.doc(`public_booking_rate_limits/${scope}_${digest}`);
}
function indiaDateAndTime(now = new Date()) {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
  const time = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).format(now);
  return { date, time };
}
function validBookingDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

exports.getPublicBranches = onCall({ region: 'us-central1', invoker: 'public', cors: ['https://app.corebiq.com'] }, async () => {
  const snapshot = await careFirestore().collection('branches').select('name').orderBy('name').limit(100).get();
  return {
    branches: [...new Set(snapshot.docs.map(doc => String(doc.get('name') || '')).filter(name => name.trim()))]
  };
});

exports.createPublicBooking = onCall({ region: 'us-central1', invoker: 'public', cors: ['https://app.corebiq.com'] }, async request => {
  const data = request.data || {};
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const mobile = typeof data.mobile === 'string' ? data.mobile.trim() : '';
  const branch = typeof data.branch === 'string' ? data.branch : '';
  const date = typeof data.date === 'string' ? data.date.trim() : '';
  const time = typeof data.time === 'string' ? data.time.trim() : '';
  const notes = typeof data.notes === 'string' ? data.notes.trim() : '';
  const homeCareAddress = typeof data.homeCareAddress === 'string' ? data.homeCareAddress.trim() : '';
  const isHomeCare = branch.trim() === 'Home Care';
  const requestNotes = [notes, homeCareAddress ? `Home visit address: ${homeCareAddress}` : ''].filter(Boolean).join('\n\n');
  const { date: today, time: currentTime } = indiaDateAndTime();
  if (name.length < 2 || name.length > 100 || !/^[0-9]{10}$/.test(mobile) || !branch.trim() || branch.length > 100 ||
      !validBookingDate(date) || date < today || (date === today && time <= currentTime) ||
      !/^(09:[3-5][0-9]|1[0-7]:[0-5][0-9]|18:00)$/.test(time) ||
      (isHomeCare && (homeCareAddress.length < 5 || homeCareAddress.length > 300)) ||
      (!isHomeCare && homeCareAddress) || requestNotes.length > 500) {
    throw new HttpsError('invalid-argument', 'Check the name, mobile, branch, date, time, message, and Home Care address fields.');
  }

  const db = careFirestore();
  const branchSnapshot = await db.collection('branches').where('name', '==', branch).limit(1).get();
  if (branchSnapshot.empty) throw new HttpsError('failed-precondition', 'That clinic branch is unavailable.');
  const branchId = branchSnapshot.docs[0].id;
  if (!/^BRN-\d{4,}$/.test(branchId)) throw new HttpsError('failed-precondition', 'The selected branch is missing a permanent ID.');

  const rawIp = request.rawRequest?.ip || request.rawRequest?.socket?.remoteAddress || '';
  const ip = rawIp.replace(/^::ffff:/i, '').trim();
  if (!ip) throw new HttpsError('failed-precondition', 'Booking protection could not verify this request. Please try again.');
  const now = Date.now();
  const bucket = Math.floor(now / PUBLIC_BOOKING_WINDOW_MS);
  const ipRef = bookingRateRef(db, 'ip', ip, bucket);
  const mobileRef = bookingRateRef(db, 'mobile', mobile, bucket);
  const bookingRef = db.collection('booking_requests').doc();
  const expiresAt = Timestamp.fromMillis((bucket + 2) * PUBLIC_BOOKING_WINDOW_MS);
  const createdAt = Timestamp.fromMillis(now);

  await db.runTransaction(async transaction => {
    const [ipSnapshot, mobileSnapshot] = await Promise.all([transaction.get(ipRef), transaction.get(mobileRef)]);
    const ipCount = Number(ipSnapshot.data()?.count || 0);
    const mobileCount = Number(mobileSnapshot.data()?.count || 0);
    if (ipCount >= 10 || mobileCount >= 3) {
      throw new HttpsError('resource-exhausted', 'Too many booking requests. Please try again later.');
    }
    transaction.set(ipRef, { count: ipCount + 1, expiresAt });
    transaction.set(mobileRef, { count: mobileCount + 1, expiresAt });
    transaction.create(bookingRef, { name, mobile, branch, branchId, date, time, notes: requestNotes, status: 'pending', createdAt });
  });
  return { id: bookingRef.id, status: 'pending' };
});

// Authenticated administrator-only preview/repair. No branch is guessed:
// a correction requires one unique normalized registered name and a
// consistent stored branch ID (when one exists).
const CARE_BRANCH_COLLECTIONS = Object.freeze([
  'users', 'staff', 'therapists', 'daily_attendance', 'leave_requests',
  'patients', 'appointments', 'booking_requests', 'transactions',
  'payroll', 'payroll_keys', 'ledgers', 'estimates', 'tasks'
]);
async function inspectBranchConsistency(db) {
  const branchDocs = await db.collection('branches').select('name').get();
  const branches = branchDocs.docs.map(doc => ({ id: doc.id, name: doc.get('name') }));
  if (branches.some(item => typeof item.name !== 'string' || !item.name.trim())) {
    throw new HttpsError('failed-precondition', 'Branch master contains invalid names. Resolve those manually.');
  }
  const catalog = catalogFromBranches(branches);
  const duplicateNames = [...catalog.names.entries()]
    .filter(([, matches]) => matches.length > 1).map(([,matches]) => matches.map(item => item.id));
  const collections = {};
  const mismatches = new Map();
  const candidates = [];
  const PAGE_SIZE = 200;
  const MAX_DOCS = 2000;
  for (const name of CARE_BRANCH_COLLECTIONS) {
    const counts = { scanned: 0, exact: 0, missing: 0, 'safe-candidate': 0, unknown: 0, ambiguous: 0, 'id-conflict': 0, safeIdUpdates: 0, safeNameUpdates: 0, truncated: false };
    let last = null;
    while (counts.scanned < MAX_DOCS) {
      let q = db.collection(name).select('branch','branchId','role')
        .orderBy(FieldPath.documentId()).limit(Math.min(PAGE_SIZE,MAX_DOCS-counts.scanned));
      if (last) q = q.startAfter(last);
      const page = await q.get();
      if (page.empty) break;
      for (const item of page.docs) {
        const value = item.data();
        if (name === 'users' && value.role !== 'user') continue;
        const result = classifyRecord(value, catalog);
        counts[result.status]++;
        const verified = verifiedBranchUpdate(value, catalog);
        if (verified) {
          if (verified.updates.branchId) counts.safeIdUpdates++;
          if (verified.updates.branch) counts.safeNameUpdates++;
          candidates.push({ref: item.ref, updateTime: item.updateTime, updates: verified.updates});
        }
        if (!['exact','missing'].includes(result.status)) {
          const key = JSON.stringify({collection:name,status:result.status,from:result.from||'',to:result.to||'',expectedId:result.expectedId||'',storedId:result.storedId||''});
          mismatches.set(key,(mismatches.get(key)||0)+1);
        }
      }
      counts.scanned += page.size;
      last = page.docs[page.docs.length-1];
      if (page.size < PAGE_SIZE) break;
    }
    if (counts.scanned >= MAX_DOCS) {
      const next = await db.collection(name).orderBy(FieldPath.documentId()).startAfter(last).limit(1).get();
      counts.truncated = !next.empty;
    }
    collections[name]=counts;
  }
  const details = [...mismatches.entries()].map(([key,count])=>({...JSON.parse(key),count}))
    .sort((a,b)=>b.count-a.count||a.collection.localeCompare(b.collection));
  const digest = crypto.createHash('sha256');
  for (const item of candidates.sort((a,b)=>a.ref.path.localeCompare(b.ref.path))) {
    digest.update(JSON.stringify([item.ref.path,item.updates,item.updateTime.seconds,item.updateTime.nanoseconds])+'\n');
  }
  // A scan token is bound to the exact candidate snapshots, not client input.
  const previewToken = digest.digest('hex');
  return { branches, collections, details, candidates, previewToken, duplicateNames };
}

exports.auditCareBranchConsistency = onCall({region:'us-central1', invoker:'public', timeoutSeconds:180, memory:'512MiB'}, async request => {
  const {db}=await requireAdmin(request);
  const mode=request.data?.mode === 'apply' ? 'apply' : 'audit';
  const scanned=await inspectBranchConsistency(db);
  const scannedCount=Object.values(scanned.collections).reduce((sum,c)=>sum+c.scanned,0);
  const safeCount=scanned.candidates.length;
  const result = {
    branches:scanned.branches,
    collections:scanned.collections,
    mismatches:scanned.details,
    duplicateNames:scanned.duplicateNames,
    scannedCount,
    safeCount,
    safeIdCount:Object.values(scanned.collections).reduce((sum,c)=>sum+c.safeIdUpdates,0),
    safeNameCount:Object.values(scanned.collections).reduce((sum,c)=>sum+c.safeNameUpdates,0),
    previewToken:scanned.previewToken
  };
  if (mode !== 'apply') return {...result,mode:'audit'};
  if(recoveryIsActive((await db.doc('settings/patient_recovery').get()).data()))
    throw new HttpsError('failed-precondition','Branch repairs are paused during patient recovery maintenance.');
  if (!request.data || typeof request.data.previewToken !== 'string'
      || request.data.previewToken !== scanned.previewToken) {
    throw new HttpsError('failed-precondition', 'Records changed since the preview. Scan again before repairing.');
  }
  if (scanned.duplicateNames.length || Object.values(scanned.collections).some(c=>c.truncated)) {
    throw new HttpsError('failed-precondition','Audit contains duplicate branches or incomplete collections. Automatic repairs are blocked.');
  }
  if (safeCount > 1000) {
    throw new HttpsError('failed-precondition','More than 1,000 records require correction. Review this migration before applying.');
  }
  let updated=0;
  for (let i=0;i<scanned.candidates.length;i+=200) {
    const batch=db.batch();
    const group=scanned.candidates.slice(i,i+200);
    for (const item of group) {
      batch.update(item.ref,item.updates,{lastUpdateTime:item.updateTime});
    }
    await batch.commit();
    updated+=group.length;
  }
  logger.info('Administrator-approved verified branch name and ID repair',{updated,collections:Object.keys(scanned.collections)});
  return {...result,mode:'apply',updated};
});

// Preserve the exact registered branch spelling for legacy profiles only when
// their existing branch ID and visible name BOTH identify the same branch.
// This never changes a user's branch entitlement or touches clinic records.
async function reconcileVerifiedBranchName(db, key, uid, profile) {
  if (profile?.role !== 'user' || typeof profile.branchId !== 'string' || typeof profile.branch !== 'string') return profile;
  const match = profile.branchId.trim().match(/^(?:BRN|BRA|B)[-_ ]*0*(\d+)$/i);
  if (!match) return profile;
  const number = Number(match[1]);
  if (!Number.isSafeInteger(number) || number < 1 || number > 9999) return profile;
  const canonicalId = 'BRN-' + String(number).padStart(4, '0');
  const registered = await db.doc('branches/' + canonicalId).get();
  const exactName = registered.exists ? registered.data()?.name : null;
  if (typeof exactName !== 'string' || !exactName.trim() || profile.branch.trim() !== exactName.trim() || profile.branch === exactName) return profile;
  const ref = db.doc('users/' + key);
  return db.runTransaction(async tx => {
    const current = await tx.get(ref);
    if (!current.exists) return profile;
    const data = current.data();
    if (data.authUid !== uid || data.role !== 'user' || data.branchId !== profile.branchId || data.branch !== profile.branch) return data;
    tx.update(ref, { branch: exactName });
    return { ...data, branch: exactName };
  });
}

exports.getCareAccess = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  await ensureSuperAdminProfile(request);
  const { db, key, profile: loadedProfile } = await careProfile(request);
  const permissionProfile = await migrateUserModulePermissions(db, key, request.auth.uid, loadedProfile);
  const profile = await reconcileVerifiedBranchName(db, key, request.auth.uid, permissionProfile);
  if (profile) {
    if (!isSuperAdminIdentity(request.auth)) {
      try { await assertLicenceActive(db); }
      catch (error) {
        if (error instanceof HttpsError && error.code === 'permission-denied') return { status: 'expired' };
        throw error;
      }
    }
    return {
      status: 'approved',
      isSuperAdmin: isSuperAdminIdentity(request.auth),
      profile: {
        role: profile.role || 'user',
        branch: profile.branch || '',
        branchId: typeof profile.branchId === 'string' ? profile.branchId : '',
        name: typeof profile.name === 'string' ? profile.name : '',
        fullName: typeof profile.fullName === 'string' ? profile.fullName : '',
        modulePermissions: profile.modulePermissions && typeof profile.modulePermissions === 'object' ? profile.modulePermissions : null
      }
    };
  }
  const registration = await registrationRef(db, request.auth.uid).get();
  const status = registration.data()?.status;
  return { status: status === 'approved' ? 'unavailable' : status || 'unregistered' };
});

exports.requestCareAccess = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  const { db, key, profile } = await careProfile(request);
  if (profile) {
    if (!isSuperAdminIdentity(request.auth)) {
      try { await assertLicenceActive(db); }
      catch (error) {
        if (error instanceof HttpsError && error.code === 'permission-denied') return { status: 'expired' };
        throw error;
      }
    }
    return { status: 'approved' };
  }
  const { token, uid } = request.auth;
  const isEmail = typeof token.email === 'string';
  if (isEmail && token.email_verified !== true) {
    throw new HttpsError('failed-precondition', 'Verify your email address before requesting access.');
  }
  if (!isEmail && !/^\+91[6-9]\d{9}$/.test(token.phone_number || '')) {
    throw new HttpsError('failed-precondition', 'Verify your Indian mobile number before requesting access.');
  }
  const name = typeof request.data?.name === 'string' ? request.data.name.trim() : '';
  if (name.length < 2 || name.length > 100) throw new HttpsError('invalid-argument', 'Enter your full name (2–100 characters).');
  const ref = registrationRef(db, uid);
  return db.runTransaction(async transaction => {
    const existing = await transaction.get(ref);
    if (existing.exists) return { status: existing.data().status };
    transaction.create(ref, {
      key, uid, name,
      email: isEmail ? key : '',
      phone: /^\+91[6-9]\d{9}$/.test(token.phone_number || '') ? token.phone_number : '',
      status: 'pending',
      requestedAt: new Date()
    });
    return { status: 'pending' };
  });
});

exports.listCareAccessRequests = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  await requireDeveloperWorkspaceRole(request);
  const db = careFirestore();
  const [registration, branches] = await Promise.all([
    db.collection('registration_requests').where('status', '==', 'pending').limit(50).get(),
    db.collection('branches').get()
  ]);
  return {
    requests: registration.docs.map(item => {
      const { name, email, phone, requestedAt } = item.data();
      return { id: item.id, name, email, phone, requestedAt: requestedAt.toDate().toISOString() };
    }).sort((a, b) => a.requestedAt.localeCompare(b.requestedAt)),
    branches: [...new Set(branches.docs.map(item => item.data().name).filter(name => typeof name === 'string' && name.trim()))].sort()
  };
});

exports.reviewCareAccess = onCall({ region: 'us-central1', invoker: 'public' }, async request => {
  await requireDeveloperWorkspaceRole(request);
  const { id, decision, branch } = request.data || {};
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id) || !['approved', 'rejected'].includes(decision)) {
    throw new HttpsError('invalid-argument', 'Select a valid registration and decision.');
  }
  const db = careFirestore();
  const ref = registrationRef(db, id);
  let branchRef;
  let identity;
  if (decision === 'approved') {
    if (typeof branch !== 'string' || !branch.trim()) throw new HttpsError('invalid-argument', 'Choose a clinic branch.');
    const branches = await db.collection('branches').where('name', '==', branch).limit(1).get();
    if (branches.empty) throw new HttpsError('failed-precondition', 'That clinic branch is unavailable.');
    branchRef = branches.docs[0].ref;
    identity = await getAuth().getUser(id);
  }
  return db.runTransaction(async transaction => {
    const snapshot = await transaction.get(ref);
    if (!snapshot.exists || snapshot.data().status !== 'pending') {
      throw new HttpsError('failed-precondition', 'This request has already been reviewed or is unavailable.');
    }
    const data = snapshot.data();
    if (decision === 'approved') {
      const validIdentity = !identity.disabled && (data.email
        ? identity.emailVerified && identity.email?.toLowerCase() === data.email
        : identity.phoneNumber === data.phone && /^\+91[6-9]\d{9}$/.test(data.phone));
      if (!validIdentity) throw new HttpsError('failed-precondition', 'The verified sign-in identity changed. Contact the applicant.');
      const branchSnapshot = await transaction.get(branchRef);
      if (branchSnapshot.data()?.name !== branch) throw new HttpsError('failed-precondition', 'The clinic branch changed. Refresh the list.');
      const branchId = branchSnapshot.id;
      if (!/^BRN-\d{4,}$/.test(branchId)) throw new HttpsError('failed-precondition', 'The clinic branch is missing a valid branch ID.');
      const profileRef = db.doc(`users/${data.email || `phone_${id}`}`);
      if ((await transaction.get(profileRef)).exists) {
        throw new HttpsError('already-exists', 'A Care profile already exists. An admin must resolve the conflict.');
      }
      await checkCapacity(db, transaction, 'users', 'maxUsers');
      transaction.create(profileRef, {
        authUid: id, role: 'user', branch, branchId, name: data.name, ...(data.phone ? { phone: data.phone } : {}), updatedAt: new Date()
      });
    }
    transaction.update(ref, { status: decision, reviewedAt: new Date(), reviewedBy: request.auth.uid });
    return { status: decision };
  });
});

const { defineSecret } = require('firebase-functions/params');
const razorpayKeyId = defineSecret('RAZORPAY_KEY_ID');
const razorpayKeySecret = defineSecret('RAZORPAY_KEY_SECRET');

exports.manageRazorpayPayments = onCall({
  region: 'us-central1',
  invoker: 'public',
  secrets: [razorpayKeyId, razorpayKeySecret]
}, async request => {
  await requireAdmin(request);
  const { kind, action, amount, description, id, skip = 0 } = request.data || {};
  if (!['link', 'qr'].includes(kind)) throw new HttpsError('invalid-argument', 'Choose a payment link or UPI QR.');
  const isLink = kind === 'link';
  const collectionPath = isLink ? 'payment_links' : 'payments/qr_codes';
  let path = collectionPath;
  let payload;

  if (action === 'create') {
    if (!Number.isSafeInteger(amount) || amount < 100) {
      throw new HttpsError('invalid-argument', 'Enter a valid amount of at least ₹1.');
    }
    const label = typeof description === 'string' ? description.trim() : '';
    if (!label || label.length > 80) throw new HttpsError('invalid-argument', 'Enter a description of up to 80 characters.');
    payload = isLink
      ? { amount, currency: 'INR', description: label, accept_partial: false, notify: { sms: false, email: false }, reminder_enable: false }
      : { type: 'upi_qr', name: 'STRA CARE', usage: 'single_use', fixed_amount: true, payment_amount: amount, description: label };
  } else if (action === 'close') {
    const validId = isLink ? /^plink_[a-zA-Z0-9]+$/ : /^qr_[a-zA-Z0-9]+$/;
    if (typeof id !== 'string' || !validId.test(id)) throw new HttpsError('invalid-argument', 'Invalid payment reference.');
    path += `/${id}/${isLink ? 'cancel' : 'close'}`;
  } else if (action === 'list') {
    if (!Number.isSafeInteger(skip) || skip < 0) throw new HttpsError('invalid-argument', 'Invalid page.');
    path += `?count=20&skip=${skip}`;
  } else {
    throw new HttpsError('invalid-argument', 'Unsupported payment operation.');
  }

  const keyId = razorpayKeyId.value().trim();
  const keySecret = razorpayKeySecret.value().trim();
  if (!keyId || !keySecret) throw new HttpsError('failed-precondition', 'Razorpay credentials are missing.');
  let response;
  let data;
  try {
    response = await fetch(`https://api.razorpay.com/v1/${path}`, {
      method: action === 'list' ? 'GET' : 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json'
      },
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(12000)
    });
    data = await response.json();
  } catch {
    throw new HttpsError('unavailable', action === 'list' ? 'Razorpay is unavailable. Try refreshing.' :
      'Razorpay did not confirm the result. Refresh the list before retrying.');
  }
  if (!response.ok) {
    logger.warn('Razorpay API rejected request', { action, kind, status: response.status, code: data.error?.code });
    throw new HttpsError('failed-precondition', response.status === 401
      ? 'Razorpay rejected the configured credentials.'
      : String(data.error?.description || 'Razorpay rejected the request.').slice(0, 240));
  }

  const summarize = item => ({
    id: item.id,
    description: item.description || '',
    amount: isLink ? item.amount : item.payment_amount,
    received: isLink ? item.amount_paid : item.payments_amount_received,
    status: item.status,
    url: isLink ? item.short_url : item.image_url,
    created: item.created_at
  });
  return {
    mode: keyId.startsWith('rzp_test_') ? 'Test' : 'Live',
    items: (action === 'list' ? (data.payment_links || data.items || []) : [data]).map(summarize)
  };
});


/** Explicit administrator-only demo load. Existing branch; no licence capacity bypass. */
exports.loadCareDemoData = onCall({region:'us-central1', invoker:'public'}, async request => {
  const {db} = await requireAdmin(request);
  if (request.data?.confirm !== true) throw new HttpsError('invalid-argument','Confirm demo records first.');
  const branchId = String(request.data?.branchId || '');
  if (!branchId || branchId.includes('/')) throw new HttpsError('invalid-argument','Select an existing branch.');
  const branchRef = db.collection('branches').doc(branchId);
  const suffix = crypto.createHash('sha256').update(branchId).digest('hex').slice(0,16);
  const id = prefix => prefix + '-DEMO-' + suffix;
  const date = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const mobile = '0000000000';
  const name = '[DEMO] Fictional Patient';
  const therapist = '[DEMO] Therapist';
  const employee = '[DEMO] Staff';
  return db.runTransaction(async tx => {
    const [branchDoc,recoveryLock] = await Promise.all([
      tx.get(branchRef),tx.get(db.doc('settings/patient_recovery'))
    ]);
    if(recoveryIsActive(recoveryLock.data()))
      throw new HttpsError('failed-precondition','Demo data changes are paused during patient recovery.');
    const branch = branchDoc.data()?.name;
    if (!branchDoc.exists || typeof branch !== 'string' || !branch.trim()) throw new HttpsError('failed-precondition','Registered branch not found.');
    const common = {branch,isDemo:true,demoBatch:suffix,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()};
    const rows = [
      ['patients',id('PAT'),{patientId:id('PAT'),name,nameSearch:name.toLowerCase(),mobile,age:30,gender:'Female',category:'Normal',location:'Demo',notes:'Fictional test record'}],
      ['therapists',id('THE'),{therapistId:id('THE'),name:therapist,mobile,contact:mobile,specialisation:'Physiotherapy',status:'Active'}],
      ['staff',id('STA'),{empId:id('STA'),name:employee,mobile,contact:mobile,role:'Reception',status:'Active'}],
      ['appointments',id('APT'),{name,mobile,age:30,gender:'Female',category:'Normal',date,time:'09:00',duration:'30',sessionsPerDay:'1',therapist,status:'Pending',statusKey:'pending',fee:0,advance:0,balance:0,prevDues:0,notes:'[DEMO] No actual appointment',paymentMode:'Cash'}],
      ['daily_attendance',id('ATT'),{date,empId:id('STA'),empName:employee,empType:'staff',status:'Present',notes:'[DEMO]'}],
      ['estimates',id('EST'),{name,mobile,date,description:'[DEMO] Sample estimate',fee:0,advance:0,balance:0}],
      ['leave_requests',id('LEV'),{leaveId:id('LEV'),date,empId:id('STA'),empName:employee,empType:'staff',reason:'[DEMO] Fictional leave request',status:'Pending'}],
      ['daily_attendance',id('ATT-THE'),{date,empId:id('THE'),empName:therapist,empType:'therapists',status:'Present',notes:'[DEMO]'}],
      ['ledgers',id('LDG'),{ledgerNo:id('LDG'),name:'[DEMO] Ledger',group:'Current Assets',opType:'Debit',opAmt:0,otherInfo:'Fictional'}]
    ];
    const refs = rows.map(([col,key])=>db.collection(col).doc(key));
    const existing = await tx.getAll(...refs);
    if (request.data?.action === 'remove') {
      // Conservative cleanup: refuse if any other record in the branch (or shared
      // financial collections) references a demo identifier, name or mobile.
      const owned = existing.filter(d => d.exists && d.data().isDemo === true && d.data().demoBatch === suffix && d.data().branch === branch);
      const keys = new Set(owned.map(d => d.ref.path));
      const tokens = new Set(owned.map(d => d.id));
      for (const d of owned) for (const field of ['name','empName','mobile']) {
        const v = d.data()[field]; if (typeof v === 'string' && v) tokens.add(v);
      }
      const contains = v => typeof v === 'string' ? [...tokens].some(t => v.includes(t)) : Array.isArray(v) ? v.some(contains) : v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? Object.values(v).some(contains) : false;
      for (const col of ['patients','appointments','staff','therapists','daily_attendance','leave_requests','estimates','transactions','payroll','payroll_keys','ledger_masters','ledger_master_links','ledgers','booking_requests','tasks']) {
        const snap = await tx.get(db.collection(col).limit(1001));
        if (snap.size > 1000) throw new HttpsError('failed-precondition','Cleanup requires manual review: collection exceeds safe scan limit.');
        if (snap.docs.some(d => !keys.has(d.ref.path) && contains(d.data()))) throw new HttpsError('failed-precondition','Related records found in '+col+'. Review them before removing demo data.');
      }
      for (const d of owned) tx.delete(d.ref);
      return {removed:owned.length,branch};
    }
    let created=0, skipped=0;
    rows.forEach(([col,key,data],i)=>{
      if(existing[i].exists){skipped++;return;}
      tx.create(refs[i],{...common,id:key,...data});created++;
    });
    return {created,skipped,branch};
  });
});

 
// Bounded read-only integrity scan. No record contents leave the server.
exports.getCareDataIntegrityAudit = onCall({region:'us-central1',invoker:'public',timeoutSeconds:120,maxInstances:2},async request=>{
  await requireDeveloperAuditRole(request);
  const db=careFirestore();
  const {LIMIT,FIELDS,inspect}=require('./scripts/data-integrity.cjs');
  const pages={};
  // Project only the required fields; cap reads and clearly report incomplete scans.
  for(const [name,fields] of Object.entries(FIELDS)){
    const snap=await db.collection(name).orderBy(FieldPath.documentId()).select(...fields).limit(LIMIT+1).get();
    pages[name]={complete:snap.size<=LIMIT,docs:snap.docs.slice(0,LIMIT).map(d=>({id:d.id,data:d.data()}))};
  }
  return {...inspect(pages),at:new Date().toISOString(),database:'cmdb-p0001-stracare'};
});

// Read-only, bounded collection audit. No document contents are returned.
exports.getDeveloperSystemAudit = onCall({region:'us-central1',invoker:'public'},async request=>{
 await requireDeveloperAuditRole(request);
 const db=careFirestore();
 const names=['users','branches','patients','appointments','staff','therapists','daily_attendance','payroll','transactions','tasks','registration_requests','booking_requests','leave_requests','estimates','ledger_categories','ledger_masters','ledgers','accounting_vouchers'];
 const counts=[];
 // Aggregate counts return numbers, never documents; small batches avoid a burst of concurrent reads.
 for(let i=0;i<names.length;i+=4){
  const group=await Promise.all(names.slice(i,i+4).map(async collection=>{
   try{
    const result=await db.collection(collection).count().get();
    return {collection,count:result.data().count};
   }catch(error){
    logger.warn('Developer audit collection count unavailable',{collection,code:error?.code});
    return {collection,count:null};
   }
  }));
  counts.push(...group);
 }
 return {at:new Date().toISOString(),database:'cmdb-p0001-stracare',counts};
});

exports.getDeveloperAuditHistory = onCall({region:'us-central1',invoker:'public'},async request=>{
 await requireDeveloperAuditRole(request);
 const db=careFirestore();
 const snap=await db.collection('developer_audit_reports').orderBy('at','desc').limit(20).get();
 const reports=snap.docs.map(d=>d.data());
 const latest=reports[0]||null;
 const issues=latest?await db.collection('developer_audit_issues').where('commit','==',latest.commit).limit(300).get():null;
 return {latest,history:reports.map(r=>({at:r.at,commit:r.commit,total:r.total})),issues:issues?issues.docs.map(d=>d.data()):[]};
});
exports.setDeveloperAuditIssue = onCall({region:'us-central1',invoker:'public'},async request=>{
 await requireDeveloperAuditRole(request);
 const {commit,id,status}=request.data||{};
 if(typeof commit!=='string'||!/^[a-f0-9]{40}$/.test(commit)||typeof id!=='string'||!/^[a-f0-9]{24}$/.test(id)||!['open','reviewed','resolved'].includes(status))throw new HttpsError('invalid-argument','Invalid issue.');
 const db=careFirestore();
 const report=await db.collection('developer_audit_reports').doc(commit).get();
 if(!report.exists||!report.data().findings.some(x=>x.id===id))throw new HttpsError('not-found','Issue not found.');
 await db.collection('developer_audit_issues').doc(commit+'_'+id).set({commit,id,status,at:new Date().toISOString()});
 return {status};
});

const { validateAuditReport } = require('./scripts/developer-audit-validator.cjs');
const AUDIT_PUBLISH_URL = 'https://us-central1-cmp0001-stracare.cloudfunctions.net/publishDeveloperAudit';
const AUDIT_WRITER_EMAIL = 'github-firebase-deploy@cmp0001-stracare.iam.gserviceaccount.com';
const auditTokenVerifier = new OAuth2Client();

// CI publishes only bounded repository diagnostic metadata. GitHub Actions must
// present an audience-bound Google service-account identity token, verified here.
// App accounts cannot call this endpoint with a Firebase login token.
exports.publishDeveloperAudit = onRequest({
  region:'us-central1', invoker:'public', timeoutSeconds:30, maxInstances:2
}, async (request,response)=>{
  response.set('Cache-Control','no-store');
  if(request.method!=='POST'){response.set('Allow','POST').status(405).end();return;}
  if(!String(request.get('content-type')||'').startsWith('application/json') ||
     Buffer.byteLength(request.rawBody||'')>250000){response.status(413).json({error:'Invalid audit body'});return;}
  const match=/^Bearer ([A-Za-z0-9._-]+)$/.exec(request.get('authorization')||'');
  if(!match){response.status(401).json({error:'CI identity required'});return;}
  try {
    const ticket=await auditTokenVerifier.verifyIdToken({idToken:match[1],audience:AUDIT_PUBLISH_URL});
    if(ticket.getPayload()?.email!==AUDIT_WRITER_EMAIL){
      response.status(403).json({error:'Untrusted publisher'});return;
    }
  }catch{
    response.status(401).json({error:'Invalid CI identity'});return;
  }
  let report;
  try{report=validateAuditReport(request.body);}catch{
    response.status(400).json({error:'Invalid audit report'});return;
  }
  try{
    await careFirestore().collection('developer_audit_reports').doc(report.commit).set(report);
    response.status(200).json({ok:true,commit:report.commit,received:report.findings.length});
  }catch(error){
    logger.error('Developer audit sync failed',{code:error?.code});
    response.status(503).json({error:'Audit storage unavailable'});
  }
});

// Guarded historical recovery. No financial data is ever written by these endpoints.
const {evaluateGroup, planGroups} = require('./scripts/patient-recovery-core.cjs');
const RECOVERY_LOCK_PATH = 'settings/patient_recovery';
const RECOVERY_LOCK_MS = 15 * 60 * 1000;
const recoveryIsActive = (data, at=Date.now()) =>
  data?.active === true && typeof data.expiresAt?.toMillis === 'function' && data.expiresAt.toMillis() > at;

exports.previewHistoricalPatientRecovery = onCall({region:'us-central1',invoker:'public',timeoutSeconds:120},async request=>{
  const {db}=await requireAdmin(request);
  const [appointments,patients]=await Promise.all([
    db.collection('appointments').limit(5001).get(),
    db.collection('patients').limit(5001).get()
  ]);
  if(appointments.size>5000||patients.size>5000)
    throw new HttpsError('resource-exhausted','Recovery requires a paginated audit.');
  const rows=appointments.docs.map(d=>({...d.data(),id:d.id}));
  const existing=patients.docs.map(d=>({...d.data(),id:d.id}));
  const plan=planGroups(rows,existing);
  return {readOnly:true,appointments:rows.length,patients:existing.length,
    missing:plan.candidates.filter(c=>c.action==='create_patient').length,
    linked:plan.candidates.filter(c=>c.action==='link_existing').length,
    conflicts:plan.review.length};
});

/** Temporarily freezes client patient, appointment and relevant ID counter writes via Firestore rules. */
exports.patientRecoveryMaintenance = onCall({region:'us-central1',invoker:'public'},async request=>{
  const {db}=await requireAdmin(request),uid=request.auth.uid,action=request.data?.action;
  if(!['start','stop','status'].includes(action))throw new HttpsError('invalid-argument','Invalid recovery maintenance action.');
  const ref=db.doc(RECOVERY_LOCK_PATH);
  if(action==='status'){
    const snap=await ref.get(),data=snap.data();
    return {active:recoveryIsActive(data),expiresAt:data?.expiresAt?.toDate?.().toISOString()||null,
      owner:recoveryIsActive(data)&&data.startedBy===uid};
  }
  return db.runTransaction(async tx=>{
    const snap=await tx.get(ref),data=snap.data(),active=recoveryIsActive(data);
    if(action==='start'){
      if(request.data?.maintenanceConfirmed!==true)
        throw new HttpsError('failed-precondition','Confirm temporary suspension of patient and appointment entry.');
      if(active){
        if(data.startedBy!==uid)throw new HttpsError('failed-precondition','Another administrator has an active recovery session.');
        return {active:true,sessionId:data.sessionId,expiresAt:data.expiresAt.toDate().toISOString()};
      }
      const sessionId=crypto.randomUUID(),expiry=Timestamp.fromMillis(Date.now()+RECOVERY_LOCK_MS);
      tx.set(ref,{active:true,startedBy:uid,sessionId,expiresAt:expiry,startedAt:FieldValue.serverTimestamp()});
      return {active:true,sessionId,expiresAt:expiry.toDate().toISOString()};
    }
    if(!snap.exists||!active)return {active:false};
    if(data.startedBy!==uid||data.sessionId!==request.data?.sessionId)
      throw new HttpsError('permission-denied','Only the active recovery administrator can end this session.');
    tx.update(ref,{active:false,stoppedAt:FieldValue.serverTimestamp(),stoppedBy:uid});
    return {active:false};
  });
});

/** Atomically recover a patient, verified ledger mapping, and appointments under the maintenance lock. */
exports.recoverHistoricalPatientGroup = onCall({region:'us-central1',invoker:'public',timeoutSeconds:120},async request=>{
  const {db}=await requireAdmin(request),uid=request.auth.uid;
  const appointmentId=request.data?.appointmentId,sessionId=request.data?.sessionId;
  if(typeof appointmentId!=='string'||!/^APT-\d{4,}$/.test(appointmentId)||
     typeof sessionId!=='string'||!/^[a-f0-9-]{36}$/i.test(sessionId))
    throw new HttpsError('invalid-argument','Valid appointment and active recovery session required.');
  const lockRef=db.doc(RECOVERY_LOCK_PATH);
  return db.runTransaction(async tx=>{
    const [lock,profile,appointments,patients,counter,masters,masterCounter,branches,transactions]=await Promise.all([
      tx.get(lockRef),tx.get(db.doc('users/'+careProfileKey(request.auth))),
      tx.get(db.collection('appointments').limit(5001)),
      tx.get(db.collection('patients').limit(5001)),
      tx.get(db.doc('id_counters/patients')),
      tx.get(db.collection('ledger_masters').limit(5001)),
      tx.get(db.doc('id_counters/ledger_masters')),
      tx.get(db.collection('branches').limit(501)),
      tx.get(db.collection('transactions').limit(5001))
    ]);
    const guard=lock.data();
    if(!recoveryIsActive(guard,Date.now()+10000)||guard.startedBy!==uid||guard.sessionId!==sessionId)
      throw new HttpsError('failed-precondition','Recovery maintenance lock is absent or expiring; start a new session.');
    if(profile.data()?.authUid!==uid||profile.data()?.role!=='admin')
      throw new HttpsError('permission-denied','Administrator role changed.');
    if([appointments,patients,masters,transactions].some(s=>s.size>5000)||branches.size>500)
      throw new HttpsError('resource-exhausted','Recovery collection size exceeds safe transaction limit.');
    const rows=appointments.docs.map(d=>({...d.data(),id:d.id}));
    const existing=patients.docs.map(d=>({...d.data(),id:d.id}));
    const candidate=evaluateGroup(rows,existing,appointmentId);
    if(!candidate.ready)
      throw new HttpsError('failed-precondition','Identity requires review: '+candidate.reason);
    const norm=v=>String(v??'').trim().toLowerCase().replace(/\s+/g,' ');
    const branchMatches=branches.docs.filter(d=>norm(d.data().name)===norm(candidate.patient.branch));
    if(branchMatches.length!==1||candidate.patient.branchId && candidate.patient.branchId!==branchMatches[0].id)
      throw new HttpsError('failed-precondition','Branch registration is ambiguous; review before recovery.');
    candidate.patient.branchId=branchMatches[0].id;
    let patientId=candidate.patientId,patientCreated=false;
    if(!patientId){
      let highest=Number(counter.data()?.lastIssued??0);
      if(!Number.isSafeInteger(highest)||highest<0)
        throw new HttpsError('failed-precondition','Invalid PAT ID counter.');
      for(const d of patients.docs){
        const match=/^PAT-(\d{4,})$/.exec(d.id);
        if(match)highest=Math.max(highest,Number(match[1]));
      }
      if(!Number.isSafeInteger(highest+1))
        throw new HttpsError('failed-precondition','Patient ID counter exhausted.');
      patientId='PAT-'+String(highest+1).padStart(4,'0');
      patientCreated=true;
    }
    // Validate the dedicated patients:* ledger link and reuse a matching master when it exists.
    const ledgerLinkRef=db.doc('ledger_master_links/'+encodeURIComponent('patients:'+patientId));
    const ledgerLink=await tx.get(ledgerLinkRef);
    const sourceMasters=masters.docs.filter(d=>
      d.data().sourceCollection==='patients'&&d.data().sourceId===patientId);
    if(sourceMasters.length>1)
      throw new HttpsError('failed-precondition','Multiple patient ledger masters require manual review.');
    let masterId=ledgerLink.data()?.masterId,masterCreated=false,linkCreated=false;
    if(ledgerLink.exists){
      const match=sourceMasters.find(d=>d.id===masterId);
      if(!match||ledgerLink.data().sourceCollection!=='patients'||ledgerLink.data().sourceId!==patientId)
        throw new HttpsError('failed-precondition','Existing ledger link is inconsistent; manual review required.');
    }else if(sourceMasters.length===1){
      masterId=sourceMasters[0].id;linkCreated=true;
    }else{
      let highest=Number(masterCounter.data()?.lastIssued??0);
      if(!Number.isSafeInteger(highest)||highest<0)
        throw new HttpsError('failed-precondition','Invalid LDM ID counter.');
      for(const d of masters.docs){
        const match=/^LDM-(\d{4,})$/.exec(d.id);
        if(match)highest=Math.max(highest,Number(match[1]));
      }
      if(!Number.isSafeInteger(highest+1))
        throw new HttpsError('failed-precondition','Ledger master ID counter exhausted.');
      masterId='LDM-'+String(highest+1).padStart(4,'0');
      masterCreated=true;linkCreated=true;
    }
    const relevant=new Set(candidate.appointmentIds);
    if(rows.filter(row=>relevant.has(row.id)).some(row=>row.masterId && row.masterId!==masterId))
      throw new HttpsError('failed-precondition','An appointment has a different ledger master; manual review required.');
    for(const t of transactions.docs){
      const record=t.data();
      if(!relevant.has(record.linkedAptId))continue;
      if(record.patientId && record.patientId!==patientId ||
         record.masterId && record.masterId!==masterId ||
         record.branch && norm(record.branch)!==norm(candidate.patient.branch))
        throw new HttpsError('failed-precondition','Linked financial records have a different patient or ledger. Manual review required.');
    }
    const appointmentUpdates=rows.filter(row=>relevant.has(row.id) &&
      (row.patientId!==patientId||row.masterId!==masterId));
    // All transaction reads are finished before the first write.
    if(patientCreated){
      const source=rows.find(row=>row.id===appointmentId);
      tx.create(db.doc('patients/'+patientId),{
        ...candidate.patient,id:patientId,patientId,
        address:source?.address || candidate.patient.location || '',
        notes:source?.patientNotes || '',
        createdAt:FieldValue.serverTimestamp(),
        recoveredAt:FieldValue.serverTimestamp(),recoveredBy:uid
      });
      const lastIssued=Number(patientId.slice(4));
      tx.set(counter.ref,{lastIssued,updatedAt:FieldValue.serverTimestamp()},{merge:true});
    }
    if(masterCreated){
      tx.create(db.doc('ledger_masters/'+masterId),{
        name:candidate.patient.name.slice(0,150),sourceCollection:'patients',sourceId:patientId,
        createdAt:FieldValue.serverTimestamp()
      });
      tx.set(masterCounter.ref,{lastIssued:Number(masterId.slice(4)),
        updatedAt:FieldValue.serverTimestamp()},{merge:true});
    }
    if(linkCreated)tx.create(ledgerLinkRef,{masterId,sourceCollection:'patients',sourceId:patientId});
    for(const row of appointmentUpdates){
      tx.update(db.doc('appointments/'+row.id),{
        patientId,masterId,patientRecoveryAt:FieldValue.serverTimestamp(),patientRecoveryBy:uid
      });
    }
    if(patientCreated||masterCreated||linkCreated||appointmentUpdates.length){
      tx.create(db.collection('patient_recovery_audits').doc(),{
        patientId,masterId,appointmentIds:candidate.appointmentIds,
        linkedAppointments:appointmentUpdates.length,patientCreated,masterCreated,linkCreated,
        recoveredAt:FieldValue.serverTimestamp(),recoveredBy:uid,sessionId
      });
    }
    return {patientId,masterId,created:patientCreated,masterCreated,
      linked:appointmentUpdates.length,appointmentIds:candidate.appointmentIds,
      ledgerStatus:'verified'};
  });
});

/** Reserve one patient ID without exposing cross-branch patient documents. */
exports.reserveCarePatientId = onCall({region:'us-central1',invoker:'public'}, async request => {
  if (!request.auth?.uid) throw new HttpsError('unauthenticated','Sign in to Care first.');
  const key = careProfileKey(request.auth);
  if (!key) throw new HttpsError('permission-denied','Profile required.');
  const db = careFirestore();
  return db.runTransaction(async tx => {
    const [user, licence, lock, counter] = await Promise.all([
      tx.get(db.doc('users/'+key)), tx.get(db.doc('settings/licence')),
      tx.get(db.doc('settings/patient_recovery')), tx.get(db.doc('id_counters/patients'))
    ]);
    const p = user.data();
    const m = p?.modulePermissions || {};
    if (!p || p.authUid !== request.auth.uid || p.role !== 'user' ||
        !p.branch || p.branch !== request.data?.branch ||
        !(m['view-patients']?.add === true || m['view-appointments']?.add === true || m['view-calender']?.add === true))
      throw new HttpsError('permission-denied','Patient intake is not authorized.');
    const expiry = licence.data()?.validUntilAt?.toMillis?.();
    if (!licence.exists || !Number.isFinite(expiry) || expiry <= Date.now())
      throw new HttpsError('permission-denied','Active licence required.');
    if (lock.data()?.active === true && lock.data()?.expiresAt?.toMillis?.() > Date.now())
      throw new HttpsError('failed-precondition','Patient maintenance is active.');
    const last = counter.data()?.lastIssued;
    if (!Number.isSafeInteger(last) || last < 0)
      throw new HttpsError('failed-precondition','Patient counter requires administrator reconciliation.');
    for (let offset=1; offset<=64; offset++) {
      const next=last+offset;
      if (!Number.isSafeInteger(next)) break;
      const id='PAT-'+String(next).padStart(4,'0');
      if (!(await tx.get(db.doc('patients/'+id))).exists) {
        tx.update(counter.ref,{lastIssued:next,updatedAt:FieldValue.serverTimestamp()});
        return {id};
      }
    }
    throw new HttpsError('failed-precondition','Patient counter requires administrator reconciliation.');
  });
});

/** Resolve or create a verified patient-only ledger mapping. No payments are posted here. */
exports.ensureCarePatientLedger = onCall({region:'us-central1',invoker:'public'}, async request=>{
  const key=request.auth?.uid && careProfileKey(request.auth);
  if(!key)throw new HttpsError('unauthenticated','Sign in to Care first.');
  const patientId=request.data?.patientId, appointmentId=request.data?.appointmentId;
  if(typeof patientId!=='string'||!patientId||patientId.length>150||patientId.includes('/')||
     (appointmentId!=null&&(typeof appointmentId!=='string'||!appointmentId||appointmentId.length>150||appointmentId.includes('/'))))
    throw new HttpsError('invalid-argument','Invalid patient or appointment reference.');
  const db=careFirestore(), linkRef=db.doc('ledger_master_links/'+encodeURIComponent('patients:'+patientId));
  return db.runTransaction(async tx=>{
    const [user,licence,lock,patient,link,counter,masters]=await Promise.all([
      tx.get(db.doc('users/'+key)),tx.get(db.doc('settings/licence')),
      tx.get(db.doc('settings/patient_recovery')),tx.get(db.doc('patients/'+patientId)),
      tx.get(linkRef),tx.get(db.doc('id_counters/ledger_masters')),
      tx.get(db.collection('ledger_masters').where('sourceId','==',patientId))
    ]);
    const p=user.data(),data=patient.data(),modules=p?.modulePermissions||{},admin=p?.role==='admin';
    const right=(action)=>modules['view-appointments']?.[action]===true||modules['view-calender']?.[action]===true;
    if(!p||p.authUid!==request.auth.uid||!data||(!admin&&(p.role!=='user'||!p.branch||data.branch!==p.branch||
      (appointmentId ? !right('edit') : !(right('add')||modules['view-patients']?.add===true)))))
      throw new HttpsError('permission-denied','Patient ledger access is not authorized.');
    const l=licence.data();
    if(!isSuperAdminIdentity(request.auth)&&l?.validUntil&&!(l.validUntilAt?.toMillis?.()>=Date.now()))
      throw new HttpsError('permission-denied','Active licence required.');
    if(lock.data()?.active===true&&lock.data()?.expiresAt?.toMillis?.()>Date.now())
      throw new HttpsError('failed-precondition','Patient maintenance is active.');
    let appointment=null, linked=[];
    if(appointmentId){
      const a=await tx.get(db.doc('appointments/'+appointmentId));
      appointment=a.data();
      if(!appointment||appointment.patientId!==patientId||appointment.branch!==data.branch)
        throw new HttpsError('permission-denied','Appointment patient or branch mismatch.');
      linked=(await tx.get(db.collection('transactions').where('linkedAptId','==',appointmentId))).docs;
    }
    const candidates=masters.docs.filter(d=>d.data().sourceCollection==='patients');
    if(candidates.length>1)throw new HttpsError('failed-precondition','Multiple patient ledger masters require administrator review.');
    let masterId=candidates[0]?.id, createMaster=false;
    if(link.exists && (link.data().sourceCollection!=='patients'||link.data().sourceId!==patientId||!masterId||link.data().masterId!==masterId))
      throw new HttpsError('failed-precondition','Patient ledger mapping is inconsistent; administrator review required.');
    if(!masterId){
      const last=counter.data()?.lastIssued;
      if(!Number.isSafeInteger(last)||last<0)throw new HttpsError('failed-precondition','Ledger ID counter requires administrator review.');
      for(let i=1;i<=64;i++){
        const n=last+i;if(!Number.isSafeInteger(n))break;
        const id='LDM-'+String(n).padStart(4,'0');
        if(!(await tx.get(db.doc('ledger_masters/'+id))).exists){masterId=id;createMaster=true;break;}
      }
      if(!masterId)throw new HttpsError('failed-precondition','Ledger ID counter requires administrator review.');
    }
    const historical=await tx.get(db.collection('transactions').where('patientId','==',patientId));
    const historicalAppointments=await tx.get(db.collection('appointments').where('patientId','==',patientId));
    if((appointment?.masterId&&appointment.masterId!==masterId)||
      historicalAppointments.docs.some(a=>a.data().branch!==data.branch||(a.data().masterId&&a.data().masterId!==masterId))||
      [...linked,...historical.docs].some(t=>t.data().branch!==data.branch||(t.data().patientId&&t.data().patientId!==patientId)||(t.data().masterId&&t.data().masterId!==masterId)))
      throw new HttpsError('failed-precondition','Existing appointment or financial ledger conflicts require administrator review.');
    if(createMaster){
      tx.create(db.doc('ledger_masters/'+masterId),{name:String(data.name||patientId).trim().slice(0,150),sourceCollection:'patients',sourceId:patientId,createdAt:FieldValue.serverTimestamp()});
      tx.update(counter.ref,{lastIssued:Number(masterId.slice(4)),updatedAt:FieldValue.serverTimestamp()});
    }
    if(!link.exists)tx.create(linkRef,{masterId,sourceCollection:'patients',sourceId:patientId});
    return {masterId};
  });
});
