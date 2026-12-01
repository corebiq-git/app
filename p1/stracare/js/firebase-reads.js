import { auth, db } from './firebase-config.js';
import { collection, getDocs, query, where, orderBy } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

// Coalesce concurrent identical reads only; never cache completed snapshots.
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
        if (Array.isArray(readKey) && ['ledger-transactions', 'transaction-page', 'dashboard'].includes(readKey[0])) pending.delete(key);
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
    if (cached) return Promise.resolve(cached.snapshot);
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
    if (pending.has(scoped)) return pending.get(scoped);
    const request = Promise.resolve().then(loader);
    pending.set(scoped, request);
    const release = () => { if (pending.get(scoped) === request) pending.delete(scoped); };
    request.then(release, release);
    return request;
}
export function readBranches(ordered = false) {
    return directoryRead(ordered ? 'branches:name' : 'branches:unordered', () => getDocs(ordered
        ? query(collection(db, 'branches'), orderBy('name'))
        : collection(db, 'branches')));
}

export function readEmployees(kind, isAdmin, branch) {
    if (!['staff', 'therapists'].includes(kind)) throw new Error('Invalid employee collection');
    return directoryRead([kind, isAdmin, branch], () => getDocs(isAdmin
        ? collection(db, kind)
        : query(collection(db, kind), where('branch', '==', branch))));
}
