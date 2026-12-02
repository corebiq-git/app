import { auth, db } from './firebase-config.js';
import { normalizeDateKey, normalizeMobileKey } from './date-utils.js';
import { collection, query, orderBy, documentId, startAfter, limit, getDocsFromServer, runTransaction, doc, getDoc, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

const MIGRATION_ID = 'transaction_date_key_v2';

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
    if (apply && !after) {
        await setDoc(doc(db, 'migration_status', MIGRATION_ID), {
            status: 'running', cursor: '', scanned: 0, invalid: 0, conflicts: 0, errors: 0,
            startedAt: serverTimestamp(), completedAt: null
        });
    }
    const statusRef = doc(db, 'migration_status', MIGRATION_ID);
    const previousStatus = apply && after ? await getDoc(statusRef) : null;
    const previous = previousStatus?.exists() ? previousStatus.data() : null;
    if (apply && after && (!previous || previous.status !== 'running' || previous.cursor !== after))
        throw new Error('Migration cursor does not match the saved checkpoint. Start the migration again from the beginning.');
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
                const canonicalType = ['Sales','Receipt','Payment','Expense'].find(type => type.toLowerCase() === String(data.type || '').trim().toLowerCase());
                if (!canonicalType) return 'invalid';
                const canonicalMode = ['Cash', 'Bank/UPI'].find(mode => mode.toLowerCase() === String(data.mode || '').trim().toLowerCase());
                if (['cashIn','cashOut'].some(field => typeof data[field] !== 'number' || !Number.isFinite(data[field]) || data[field] < 0)) return 'invalid';
                if (['Payment', 'Expense', 'Receipt'].includes(canonicalType) && !canonicalMode) return 'invalid';
                const mobileKey = normalizeMobileKey(data.mobile);
                const modeIsCanonical = !['Payment', 'Expense', 'Receipt'].includes(canonicalType) || data.mode === canonicalMode;
                if (data.dateKey === expected && data.date === expected && data.mobileKey === mobileKey && (!canonicalType || data.type === canonicalType) && modeIsCanonical) return 'correct';
                if (data.dateKey !== undefined && data.dateKey !== null && data.dateKey !== '')
                    return data.dateKey === expected ? 'missing' : 'conflicts';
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
                    const dateKey = normalizeDateKey(data.date);
                    const canonicalType = ['Sales','Receipt','Payment','Expense'].find(type => type.toLowerCase() === String(data.type || '').trim().toLowerCase());
                    const canonicalMode = ['Cash', 'Bank/UPI'].find(mode => mode.toLowerCase() === String(data.mode || '').trim().toLowerCase());
                    tx.update(item.ref, { date: dateKey, dateKey, mobileKey: normalizeMobileKey(data.mobile), ...(canonicalType ? { type: canonicalType } : {}), ...(['Payment', 'Expense', 'Receipt'].includes(canonicalType) ? { mode: canonicalMode } : {}) });
                    return 'updated';
                });
            }
            if (result === 'invalid' || result === 'conflicts') report[result].push(item.id);
            else if (result === 'deleted') report.errors.push({ id: item.id, message: 'Record deleted during migration.' });
            else report[result]++;
            report.nextCursor = item.id;
        } catch (error) {
            report.errors.push({ id: item.id, message: String(error.message || error) });
            report.nextCursor = after;
            return report; // Resume from last successfully inspected document.
        }
    }
    report.done = snapshot.size < pageSize;
    if (apply) {
        const cumulative = {
            scanned: Number(previous?.scanned || 0) + report.scanned,
            invalid: Number(previous?.invalid || 0) + report.invalid.length,
            conflicts: Number(previous?.conflicts || 0) + report.conflicts.length,
            errors: Number(previous?.errors || 0) + report.errors.length
        };
        const clean = report.done && cumulative.invalid === 0 && cumulative.conflicts === 0 && cumulative.errors === 0;
        await setDoc(statusRef, {
            status: clean ? 'complete' : report.done ? 'needs_review' : 'running',
            cursor: report.nextCursor || '', ...cumulative,
            completedAt: clean ? serverTimestamp() : null,
            updatedAt: serverTimestamp()
        });
        report.migrationStatus = clean ? 'complete' : report.done ? 'needs_review' : 'running';
    }
    if (report.updated) window.dispatchEvent(new Event('care:transactions-changed'));
    return report;
}
