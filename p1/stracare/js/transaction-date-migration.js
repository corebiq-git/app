import { auth, db } from './firebase-config.js';
import { normalizeDateKey } from './date-utils.js';
import { collection, query, orderBy, documentId, startAfter, limit, getDocsFromServer, runTransaction } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

// Explicit maintenance invocation only. Never run on application startup.
// Run a complete dry run and review invalid/conflicting dates before applying.
export async function migrateTransactionDates({ apply = false, after = null, pageSize = 100 } = {}) {
    const uid = auth.currentUser?.uid;
    const assertAdmin = () => {
        if (!uid || auth.currentUser?.uid !== uid || window.currentUser?.role !== 'admin')
            throw new Error('Administrator session required.');
    };
    assertAdmin();
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 200)
        throw new Error('Page size must be between 1 and 200.');
    if (after !== null && (typeof after !== 'string' || !after || after.includes('/')))
        throw new Error('Invalid resume cursor.');
    if (typeof apply !== 'boolean') throw new Error('Invalid apply option.');
    const snapshot = await getDocsFromServer(query(collection(db, 'transactions'),
        orderBy(documentId()), ...(after ? [startAfter(after)] : []), limit(pageSize)));
    const report = { apply, scanned: 0, correct: 0, missing: 0, updated: 0,
        invalid: [], conflicts: [], errors: [], nextCursor: after, done: false };
    for (const item of snapshot.docs) {
        assertAdmin();
        report.scanned++;
        try {
            const inspect = data => {
                const expected = normalizeDateKey(data.date);
                if (!expected) return 'invalid';
                if (data.dateKey === expected) return 'correct';
                if (data.dateKey !== undefined && data.dateKey !== null && data.dateKey !== '')
                    return 'conflicts';
                return 'missing';
            };
            let result = inspect(item.data());
            if (apply && result === 'missing') {
                result = await runTransaction(db, async tx => {
                    assertAdmin();
                    const latest = await tx.get(item.ref);
                    if (!latest.exists()) return 'deleted';
                    const data = latest.data();
                    const state = inspect(data);
                    if (state !== 'missing') return state;
                    tx.update(item.ref, { dateKey: normalizeDateKey(data.date) });
                    return 'updated';
                });
            }
            if (result === 'invalid' || result === 'conflicts') report[result].push(item.id);
            else if (result === 'deleted') report.errors.push({ id: item.id, message: 'Record deleted during migration.' });
            else report[result]++;
            report.nextCursor = item.id;
        } catch (error) {
            report.errors.push({ id: item.id, message: String(error.message || error) });
            return report; // Resume from last successfully inspected document.
        }
    }
    report.done = snapshot.size < pageSize;
    if (report.updated) window.dispatchEvent(new Event('care:transactions-changed'));
    return report;
}
