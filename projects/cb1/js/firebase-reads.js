import { auth, db } from './firebase-config.js';
import { collection, doc, getDoc, getDocs, query, where, orderBy, limit, startAfter, documentId } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

// Keep individual Firestore reads bounded while allowing callers that need
// exact historical totals to walk every matching document with a cursor.
export async function forEachQueryPage(collectionRef, constraints, orderFields, visitPage, pageSize = 200) {
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 500) throw new Error('Invalid Firestore page size.');
    const ordering = orderFields.length
        ? [...orderFields.map(([field, direction = 'asc']) => orderBy(field, direction)), orderBy(documentId())]
        : [orderBy(documentId())];
    let cursor = null;
    while (true) {
        const pageQuery = query(collectionRef, ...constraints, ...ordering, limit(pageSize), ...(cursor ? [startAfter(cursor)] : []));
        const started=performance.now(), generation=directoryGeneration;
        let snapshot;
        try{snapshot=await getDocs(pageQuery);if(generation===directoryGeneration){auditMetrics.pages++;auditMetrics.documentsReturned+=snapshot.size;auditMetrics.pageDurationMs+=Math.round(performance.now()-started);}}catch(e){if(generation===directoryGeneration)auditMetrics.pageFailures++;throw e;}
        if (snapshot.empty) break;
        await visitPage(snapshot.docs);
        if (snapshot.size < pageSize) break;
        cursor = snapshot.docs[snapshot.docs.length - 1];
    }
}

export async function getDocsPaged(collectionRef, constraints = [], orderFields = [], pageSize = 200) {
    const docs = [];
    await forEachQueryPage(collectionRef, constraints, orderFields, page => docs.push(...page), pageSize);
    return { docs };
}

// Coalesce concurrent identical reads only; never cache completed snapshots.
const auditMetrics={requests:0,coalesced:0,completed:0,failed:0,totalDurationMs:0,pages:0,documentsReturned:0,pageDurationMs:0,pageFailures:0,cacheHits:0};
export function readAuditMetrics(){return {...auditMetrics};}
const pending = new Map();
const directoryCache = new Map();
const DIRECTORY_TTL = 30000;
let directoryGeneration = 0;
function invalidateDirectory() {
    directoryGeneration++;
    directoryCache.clear();
}
auth.onAuthStateChanged(() => {
    pending.clear();
    Object.keys(auditMetrics).forEach(k=>auditMetrics[k]=0);
    invalidateDirectory();
});
window.addEventListener('care:directory-changed', () => {
    invalidateDirectory();
    pending.clear();
});
window.addEventListener('care:transactions-changed', () => {
    // Do not reuse a pre-mutation in-flight snapshot for a post-mutation refresh.
    for (const key of pending.keys()) {
        const scope = JSON.parse(key);
        const readKey = scope[3];
        if (Array.isArray(readKey) && ['ledger-transactions', 'transaction-page', 'dashboard', 'fee-reconcile'].includes(readKey[0])) pending.delete(key);
    }
});
function directoryRead(key, loader) {
    const uid = auth.currentUser?.uid;
    const profile = window.currentUser;
    if (!uid || !profile) return sharedRead(key, loader);
    const scoped = JSON.stringify([uid, profile.role, profile.branch, key]);
    const now = Date.now();
    for (const [k, entry] of directoryCache) if (entry.expires <= now) directoryCache.delete(k);
    const cached = directoryCache.get(scoped);
    if (cached) {auditMetrics.cacheHits++;return Promise.resolve(cached.snapshot);}
    const generation = directoryGeneration;
    return sharedRead(key, loader).then(snapshot => {
        if (generation === directoryGeneration && auth.currentUser?.uid === uid && window.currentUser === profile) directoryCache.set(scoped, { snapshot, expires: Date.now() + DIRECTORY_TTL });
        return snapshot;
    });
}
export function sharedRead(key, loader) {
    const uid = auth.currentUser?.uid;
    const profile = window.currentUser;
    if (!uid || !profile) return Promise.resolve().then(loader);
    const scoped = JSON.stringify([uid, profile.role, profile.branch, key]);
    if (pending.has(scoped)) {auditMetrics.coalesced++;return pending.get(scoped);}
    auditMetrics.requests++;
    const started=performance.now(), generation=directoryGeneration;
    const request = Promise.resolve().then(loader);
    pending.set(scoped, request);
    const release = () => { if (pending.get(scoped) === request) pending.delete(scoped); };
    request.then(()=>{if(generation===directoryGeneration){auditMetrics.completed++;auditMetrics.totalDurationMs+=Math.round(performance.now()-started);}release();},()=>{if(generation===directoryGeneration)auditMetrics.failed++;release();});
    return request;
}
export function readBranches(ordered = false) {
    const user = window.currentUser;
    const branch = (typeof user?.branch === 'string' ? user.branch : '');
    if (user?.role !== 'admin' && (user?.role !== 'user' || !branch.trim())) {
        return Promise.reject(new Error('An active administrator or branch profile is required to read branches.'));
    }
    const constraints = user.role === 'admin' ? [] : [where('name', '==', branch)];
    if (ordered) constraints.push(orderBy('name'));
    const key = JSON.stringify(['branches', user.role, branch, ordered]);
    return directoryRead(key, () => getDocs(query(collection(db, 'branches'), ...constraints)));
}

export function readEmployees(kind, isAdmin, branch) {
    if (!['staff', 'therapists'].includes(kind)) throw new Error('Invalid employee collection');
    const scopedBranch = typeof branch === 'string' ? branch : '';
    const profile = window.currentUser;
    if (!profile || !['admin', 'user'].includes(profile.role)) return Promise.reject(new Error('Employee directory requires an active profile.'));
    if (profile.role === 'user' && (!profile.branch?.trim() || scopedBranch !== profile.branch)) return Promise.reject(new Error('Employee directory branch does not match assigned branch.'));
    return directoryRead([kind, isAdmin, scopedBranch], () => getDocs(scopedBranch
        ? query(collection(db, kind), where('branch', '==', scopedBranch))
        : isAdmin ? collection(db, kind) : query(collection(db, kind), where('branch', '==', scopedBranch))));
}

// Resolve IDs from the registered Firestore branch master, never a display order.
export async function resolveRegisteredBranchId(name) {
    if (typeof name !== 'string' || !name.trim()) throw new Error('Select a registered clinic branch.');
    const profile = window.currentUser;
    if (profile?.role === 'user' && profile.branch !== name) throw Error('Select your assigned branch.');
    let snapshot;
    try {
        snapshot = await readBranches();
    } catch (error) {
        // A restricted directory query may still permit a single verified branch read.
        if (error.code !== 'permission-denied' || profile?.role !== 'user'
            || !/^BRN-\d{4,}$/.test(profile.branchId || '')) throw error;
        const branch = await getDoc(doc(db, 'branches', profile.branchId));
        if (!branch.exists() || branch.data().name !== name || window.currentUser !== profile) throw error;
        return branch.id;
    }
    const matches = snapshot.docs.filter(branchDoc => branchDoc.data().name === name);
    if (matches.length !== 1 || !/^BRN-\d{4,}$/.test(matches[0].id)) {
        throw new Error('The branch ID could not be verified. Contact an administrator before saving.');
    }
    return matches[0].id;
}
