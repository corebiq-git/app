import { auth, db } from './firebase-config.js';
import { normalizeDateKey } from './date-utils.js';
import { collection, query, where, orderBy, documentId, startAfter, limit, getDocsFromServer, getAggregateFromServer, sum, count, doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

const MIGRATION_ID = 'transaction_date_key_v2';
const PAGE_SIZE = 50;
const ACCOUNT_TYPES = ['Receipt', 'Payment', 'Expense'];
const ACCOUNT_MODES = ['Cash', 'cash', 'CASH', 'Bank/UPI', 'bank/upi', 'BANK/UPI'];
const EXCLUDED_MODES = [...ACCOUNT_MODES, 'Credit', 'credit', 'CREDIT', ''];

function requireScope(user, profile) {
    if (!user || auth.currentUser?.uid !== user.uid || !profile || !['admin', 'user'].includes(profile.role))
        throw new Error('Ledger access unavailable.');
    if (profile.role !== 'admin' && (!profile.branch || profile.branch === 'Unknown'))
        throw new Error('Your account has no assigned branch.');
}

function normalizeKind(kind) {
    if (!['cash', 'bank'].includes(kind)) throw new Error('Invalid ledger account.');
    return kind;
}

function typeNames(type) {
    if (!type) return ACCOUNT_TYPES;
    const match = ACCOUNT_TYPES.find(name => name.toLowerCase() === String(type).toLowerCase());
    if (!match) throw new Error('Invalid ledger transaction type.');
    return [match];
}

function modeValues(kind) {
    return kind === 'cash' ? ACCOUNT_MODES.slice(0, 3) : ACCOUNT_MODES.slice(3);
}

async function migrationComplete() {
    const snapshot = await getDoc(doc(db, 'migration_status', MIGRATION_ID));
    return snapshot.exists() && snapshot.data().status === 'complete';
}

function assertCurrent(uid, role, branch) {
    if (auth.currentUser?.uid !== uid || window.currentUser?.role !== role || window.currentUser?.branch !== branch)
        throw new Error('Account scope changed while loading the ledger.');
}

function financialConstraints(profile, branch, from, to, type) {
    const constraints = [];
    const effectiveBranch = profile.role === 'admin' ? branch : profile.branch;
    if (effectiveBranch) constraints.push(where('branch', '==', effectiveBranch));
    if (from) constraints.push(where('dateKey', '>=', from));
    if (to) constraints.push(where('dateKey', '<=', to));
    if (type) constraints.push(where('type', '==', type));
    return constraints;
}

export async function readLedgerPage({ user, profile, kind, from = '', to = '', type = '', branch = '', cursor = null, pageSize = PAGE_SIZE } = {}) {
    requireScope(user, profile);
    kind = normalizeKind(kind);
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new Error('Invalid page size.');
    if (profile.role !== 'admin' && branch && branch !== profile.branch) throw new Error('Branch access denied.');
    const start = from ? normalizeDateKey(from) : '';
    const end = to ? normalizeDateKey(to) : '';
    if ((from && !start) || (to && !end) || (start && end && start > end)) throw new Error('Invalid ledger date range.');
    if (Boolean(start) !== Boolean(end)) throw new Error('Choose both a start and end date, or clear both dates.');
    if ((start || end) && !(await migrationComplete())) throw new Error('Transaction date migration is not complete. Run the administrator date migration, resolve all invalid/conflicting records, then retry.');

    const scope = JSON.stringify([user.uid, profile.role, profile.branch || '', kind, branch, start, end, type, pageSize]);
    if (cursor && (cursor.scope !== scope || !cursor.snapshot)) throw new Error('Invalid or expired ledger cursor. Reload the ledger.');
    const base = collection(db, 'transactions');
    const constraints = [
        ...financialConstraints(profile, branch, start, end, ''),
        where('mode', 'in', modeValues(kind)),
        ...(type ? [where('type', '==', typeNames(type)[0])] : []),
        ...(start ? [orderBy('dateKey', 'desc'), orderBy(documentId(), 'desc')] : [orderBy(documentId(), 'desc')]),
        ...(cursor ? [startAfter(cursor.snapshot)] : []),
        limit(pageSize + 1)
    ];
    const snapshot = await getDocsFromServer(query(base, ...constraints));
    assertCurrent(user.uid, profile.role, profile.branch);
    const docs = snapshot.docs.slice(0, pageSize);
    const hasMore = snapshot.size > pageSize;
    const last = docs.at(-1);
    return {
        docs,
        hasMore,
        nextCursor: hasMore && last ? { scope, snapshot: last } : null,
        migrationReady: true
    };
}

export async function readLedgerTotals({ user, profile, kind, from = '', to = '', type = '', branch = '' } = {}) {
    requireScope(user, profile);
    kind = normalizeKind(kind);
    if (profile.role !== 'admin' && branch && branch !== profile.branch) throw new Error('Branch access denied.');
    const start = from ? normalizeDateKey(from) : '';
    const end = to ? normalizeDateKey(to) : '';
    if ((from && !start) || (to && !end) || (start && end && start > end)) throw new Error('Invalid ledger date range.');
    if (Boolean(start) !== Boolean(end)) throw new Error('Choose both a start and end date, or clear both dates.');
    if (!(await migrationComplete())) throw new Error('Transaction date/amount audit is not complete. Run the administrator migration, resolve all invalid/conflicting records, then retry for exact totals.');

    const base = collection(db, 'transactions');
    const selectedTypes = typeNames(type);
    const common = financialConstraints(profile, branch, start, end, '');
    const modes = modeValues(kind);
    const queries = selectedTypes.map(name => getAggregateFromServer(
        query(base, ...common, where('type', '==', name), where('mode', 'in', modes)),
        { amount: sum(name === 'Receipt' ? 'cashIn' : 'cashOut'), records: count() }
    ));
    // Unknown/non-canonical payment modes are excluded from the account totals and flagged.
    // Do not silently classify malformed data as cash or bank.
    const unknownModeQueries = selectedTypes.map(name => getAggregateFromServer(
        query(base, ...common, where('type', '==', name), where('mode', 'not-in', EXCLUDED_MODES)),
        { records: count() }
    ));
    const [totals, unknownModes] = await Promise.all([Promise.all(queries), Promise.all(unknownModeQueries)]);
    assertCurrent(user.uid, profile.role, profile.branch);
    let cashIn = 0, cashOut = 0, records = 0;
    totals.forEach((snapshot, index) => {
        const amount = Number(snapshot.data().amount || 0);
        if (selectedTypes[index] === 'Receipt') cashIn += amount;
        else cashOut += amount;
        records += Number(snapshot.data().records || 0);
    });
    const unsupportedModeRecords = unknownModes.reduce((sumValue, snapshot) => sumValue + Number(snapshot.data().records || 0), 0);
    return { cashIn, cashOut, balance: cashIn - cashOut, records, exact: unsupportedModeRecords === 0, unsupportedModeRecords };
}
