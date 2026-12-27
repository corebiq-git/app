import { auth, db } from './firebase-config.js';
import { normalizeDateKey } from './date-utils.js';
import { sharedRead } from './firebase-reads.js';
import { collection, query, where, orderBy, documentId, startAfter, limit, getDocsFromServer, getAggregateFromServer, sum, count, doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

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
    const migration = await getDoc(doc(db, 'migration_status', 'transaction_date_key_v2'));
    if (!migration.exists() || migration.data().status !== 'complete') throw Error('Transaction date migration is not complete. Run the administrator date migration, resolve all invalid/conflicting records, then retry.');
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

async function requireDateMigration() {
    const migration = await getDoc(doc(db, 'migration_status', 'transaction_date_key_v2'));
    if (!migration.exists() || migration.data().status !== 'complete')
        throw Error('Transaction date and amount migration is not complete. Run the administrator migration and resolve all invalid/conflicting records, then retry.');
}

function transactionScope({ from, to, branch = '', types, pageSize, excludeLinkedPayroll = false }) {
    const uid = auth.currentUser?.uid, profile = window.currentUser;
    if (!uid || !profile || !profile.role || (profile.role !== 'admin' && (!profile.branch || profile.branch === 'Unknown'))) throw Error('Branch access unavailable.');
    if (profile.role !== 'admin' && branch && branch !== profile.branch) throw Error('Branch access denied.');
    const start = normalizeDateKey(from), end = normalizeDateKey(to);
    if (!start || !end || start > end) throw Error('Invalid transaction date range.');
    if (!Array.isArray(types) || !types.length || types.some(type => typeof type !== 'string')) throw Error('Invalid transaction types.');
    const effectiveBranch = profile.role === 'admin' ? branch : profile.branch;
    const scope = JSON.stringify([uid, profile.role, profile.branch, effectiveBranch, start, end, [...types].sort(), pageSize, excludeLinkedPayroll]);
    return { uid, profile, effectiveBranch, start, end, scope };
}

export async function readTransactionTypePage({ from, to, branch = '', types, pageSize = 100, cursor = null } = {}) {
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw Error('Invalid transaction page size.');
    const { uid, profile, effectiveBranch, start, end, scope } = transactionScope({ from, to, branch, types, pageSize });
    await requireDateMigration();
    if (cursor && (cursor.scope !== scope || !cursor.snapshot)) throw Error('Invalid or expired transaction cursor.');
    const constraints = [
        ...(effectiveBranch ? [where('branch', '==', effectiveBranch)] : []),
        where('dateKey', '>=', start), where('dateKey', '<=', end),
        where('type', 'in', [...new Set(types)]),
        orderBy('dateKey', 'desc'), orderBy(documentId(), 'desc'),
        ...(cursor ? [startAfter(cursor.snapshot)] : []), limit(pageSize + 1)
    ];
    const snapshot = await getDocsFromServer(query(collection(db, 'transactions'), ...constraints));
    if (auth.currentUser?.uid !== uid || window.currentUser?.role !== profile.role || window.currentUser?.branch !== profile.branch)
        throw Error('Account scope changed.');
    const docs = snapshot.docs.slice(0, pageSize);
    const last = docs.at(-1), hasMore = snapshot.size > pageSize;
    return { docs, hasMore, nextCursor: hasMore && last ? { scope, snapshot: last } : null };
}

export async function readTransactionTypeTotals({ from, to, branch = '', types, excludeLinkedPayroll = false } = {}) {
    const { uid, profile, effectiveBranch, start, end } = transactionScope({ from, to, branch, types, pageSize: 1, excludeLinkedPayroll });
    await requireDateMigration();
    const base = collection(db, 'transactions');
    const totals = await Promise.all(types.map(async type => {
        const amountField = type === 'Receipt' ? 'cashIn' : 'cashOut';
        const common = [
            ...(effectiveBranch ? [where('branch', '==', effectiveBranch)] : []),
            where('dateKey', '>=', start), where('dateKey', '<=', end), where('type', '==', type)
        ];
        const overall = await getAggregateFromServer(query(base, ...common), { amount: sum(amountField), records: count() });
        const linked = excludeLinkedPayroll
            ? await getAggregateFromServer(query(base, ...common, where('linkedPayrollId', '>', '')), { amount: sum(amountField), records: count() })
            : null;
        const data = overall.data(), linkedData = linked?.data();
        return [type, {
            amount: Number(data.amount || 0) - Number(linkedData?.amount || 0),
            records: Number(data.records || 0) - Number(linkedData?.records || 0)
        }];
    }));
    if (auth.currentUser?.uid !== uid || window.currentUser?.role !== profile.role || window.currentUser?.branch !== profile.branch)
        throw Error('Account scope changed.');
    return Object.fromEntries(totals);
}
