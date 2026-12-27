import { auth, db } from './firebase-config.js';
import { collection, query, getDocsFromServer, limit, startAfter } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

// Explicit administrator operation only. Never invoke on application startup.
// Reads all appointments in pages; incurs Firestore read charges.
// Does not write records or return patient identifiers.
export async function auditAppointmentBalances({ signal, onProgress } = {}) {
    const uid = auth.currentUser?.uid;
    const profile = window.currentUser;
    const checkAccess = () => {
        if (signal?.aborted) throw new Error('Audit cancelled.');
        if (!uid || auth.currentUser?.uid !== uid || window.currentUser !== profile || profile?.role !== 'admin') {
            throw new Error('Administrator access required.');
        }
    };
    const createStats = () => ({ records: 0, numeric: 0, numericStrings: 0, missing: 0, invalid: 0, parserMismatch: 0, numericSum: 0, legacyQrSum: 0, legacyAssistantSum: 0 });
    const total = createStats();
    const branches = new Map();
    function add(stats, value) {
        stats.records++;
        if (typeof value === 'number' && Number.isFinite(value)) {
            stats.numeric++;
            stats.numericSum += value;
        } else if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
            stats.numericStrings++;
        } else if (value == null || value === '') {
            stats.missing++;
        } else {
            stats.invalid++;
        }
        const qr = parseFloat(value) || 0;
        const assistant = Number(value) || 0;
        if (!Number.isFinite(qr) || !Number.isFinite(assistant) || qr !== assistant) stats.parserMismatch++;
        if (Number.isFinite(qr)) stats.legacyQrSum += qr;
        if (Number.isFinite(assistant)) stats.legacyAssistantSum += assistant;
    }
    let cursor = null;
    while (true) {
        checkAccess();
        const page = await getDocsFromServer(query(collection(db, 'appointments'), ...(cursor ? [startAfter(cursor)] : []), limit(200)));
        checkAccess();
        for (const snapshot of page.docs) {
            const data = snapshot.data();
            const branch = String(data.branch || '(missing branch)');
            if (!branches.has(branch)) branches.set(branch, createStats());
            add(total, data.balance);
            add(branches.get(branch), data.balance);
        }
        onProgress?.({ records: total.records });
        if (page.size < 200) break;
        cursor = page.docs[page.docs.length - 1];
    }
    const summarize = stats => ({
        ...stats,
        qrDifference: stats.legacyQrSum - stats.numericSum,
        assistantDifference: stats.legacyAssistantSum - stats.numericSum,
        numericOnly: stats.records === stats.numeric
    });
    return {
        total: summarize(total),
        branches: Array.from(branches, ([branch, stats]) => ({ branch, ...summarize(stats) })),
        // This is not a consistent snapshot across pages or ledger reconciliation.
        requiresReconciliation: true
    };
}
