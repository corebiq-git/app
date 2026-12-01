import { auth, db } from './firebase-config.js';
import { normalizeDateKey } from './date-utils.js';
import { sharedRead } from './firebase-reads.js';
import { collection, query, where, orderBy, documentId, startAfter, limit, getDocsFromServer } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

// Do not connect to financial totals until legacy migration is verified.
// A page is not a complete ledger or a closing balance.
export async function readTransactionPage({ from, to, branch = '', pageSize = 25, cursor = null } = {}) {
    const uid = auth.currentUser?.uid;
    const profile = window.currentUser;
    if (!uid || !profile || !profile.role || (profile.role !== 'admin' && (!profile.branch || profile.branch === 'Unknown'))) throw Error('Branch access unavailable.');
    const role = profile.role;
    const assignedBranch = profile.branch;
    const effectiveBranch = role === 'admin' ? branch : assignedBranch;
    if (role !== 'admin' && branch && branch !== assignedBranch) throw Error('Branch access denied.');
    const start = normalizeDateKey(from), end = normalizeDateKey(to);
    if (!start || !end || start > end) throw Error('Invalid transaction date range.');
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw Error('Invalid page size.');
    const scope = JSON.stringify([uid, role, assignedBranch, effectiveBranch, start, end, pageSize]);
    if (cursor && (cursor.scope !== scope || typeof cursor.id !== 'string' || !cursor.id || cursor.id.includes('/') || normalizeDateKey(cursor.dateKey) !== cursor.dateKey || cursor.dateKey < start || cursor.dateKey > end)) throw Error('Invalid transaction cursor.');
    const constraints = [
        ...(effectiveBranch ? [where('branch', '==', effectiveBranch)] : []),
        where('dateKey', '>=', start), where('dateKey', '<=', end),
        orderBy('dateKey', 'desc'), orderBy(documentId(), 'desc'),
        ...(cursor ? [startAfter(cursor.dateKey, cursor.id)] : []),
        limit(pageSize + 1)
    ];
    const snapshot = await sharedRead(['transaction-page', scope, cursor?.dateKey, cursor?.id], () => getDocsFromServer(query(collection(db, 'transactions'), ...constraints)));
    if (auth.currentUser?.uid !== uid || window.currentUser?.role !== role || window.currentUser?.branch !== assignedBranch) throw Error('Account scope changed.');
    const docs = snapshot.docs.slice(0, pageSize);
    const last = docs[docs.length - 1];
    const hasMore = snapshot.size > pageSize;
    return { records: docs.map(d => ({ ...d.data(), documentId: d.id })), hasMore,
        nextCursor: hasMore ? { scope, dateKey: last.data().dateKey, id: last.id } : null };
}
