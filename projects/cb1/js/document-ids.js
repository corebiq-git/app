import {
    collection,
    query,
    doc,
    getDoc,
    getDocsFromServer,
    limit,
    startAfter,
    runTransaction,
    serverTimestamp,
    where
} from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

export const DOCUMENT_ID_CONFIG = Object.freeze([
    { collection: 'appointments', prefix: 'APT' },
    { collection: 'branches', prefix: 'BRN' },
    { collection: 'daily_attendance', prefix: 'ATT' },
    { collection: 'estimates', prefix: 'EST' },
    { collection: 'leave_requests', prefix: 'LEV' },
    { collection: 'ledger_categories', prefix: 'LDC', sourceField: 'categoryId' },
    { collection: 'ledger_masters', prefix: 'LDM' },
    { collection: 'ledgers', prefix: 'LDR', sourceField: 'ledgerNo' },
    { collection: 'payroll', prefix: 'PAY' },
    { collection: 'patients', prefix: 'PAT' },
    { collection: 'staff', prefix: 'STF' },
    { collection: 'therapists', prefix: 'THE' },
    { collection: 'transactions', prefix: 'TRA' },
    { collection: 'accounting_vouchers', prefix: 'VCH' }
]);

function getDocumentIdFormat(collectionName) {
    const config = DOCUMENT_ID_CONFIG.find(item => item.collection === collectionName);
    return {
        separator: config?.separator || '-',
        minDigits: config?.minDigits || 4,
        sourceField: config?.sourceField || null
    };
}

function parseDocumentId(id, prefix, separator, minDigits) {
    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedSeparator = separator.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = String(id || '').match(new RegExp(`^${escapedPrefix}${escapedSeparator}(\\d{${minDigits},})$`));
    return match ? Number(match[1]) : null;
}

async function initializeCounter(db, collectionName, prefix) {
    const counterRef = doc(db, 'id_counters', collectionName);
    const { separator, minDigits, sourceField } = getDocumentIdFormat(collectionName);
    const currentCounter = await getDoc(counterRef);
    if (currentCounter.exists()) return;

    let lastIssued = 0;
    let cursor = null;
    const legacy = {branches:['BRA','-',4],staff:['STA','-',4],ledgers:['LD/COREBIQ','/',3]}[collectionName];
    while (true) {
        const page = await getDocsFromServer(query(collection(db, collectionName), ...(cursor ? [startAfter(cursor)] : []), limit(200)));
        for (const snapshot of page.docs) {
            const source = sourceField ? snapshot.data()[sourceField] : snapshot.id;
            const number = parseDocumentId(source, prefix, separator, minDigits) ?? (legacy ? parseDocumentId(source, ...legacy) : null);
            if (number !== null) {
                if (!Number.isSafeInteger(number)) throw new Error('Unsafe existing document ID.');
                lastIssued = Math.max(lastIssued, number);
            }
        }
        if (page.size < 200) break;
        cursor = page.docs[page.docs.length - 1];
    }

    await runTransaction(db, async transaction => {
        const counter = await transaction.get(counterRef);
        if (!counter.exists()) {
            transaction.set(counterRef, { lastIssued, updatedAt: serverTimestamp() });
        } else if (sourceField) {
            const currentLastIssued = Number(counter.data().lastIssued);
            if (!Number.isSafeInteger(currentLastIssued) || currentLastIssued < 0) {
                throw new Error(`The ${collectionName} ID counter is invalid.`);
            }
            if (lastIssued > currentLastIssued) {
                transaction.update(counterRef, { lastIssued, updatedAt: serverTimestamp() });
            }
        }
    });
}

// Explicit maintenance entry point: initialize one missing counter at a time.
// Run with authorized administrator credentials and pause legacy imports/writes.
export async function initializeMissingDocumentIdCounter(db, collectionName) {
    const config = DOCUMENT_ID_CONFIG.find(item => item.collection === collectionName);
    if (!config) throw new Error('Unknown document ID collection.');
    await initializeCounter(db, config.collection, config.prefix);
}

const counterInitialization = new WeakMap();

export function initializeDocumentIdCounters(db) {
    const existing = counterInitialization.get(db);
    if (existing) return existing;
    const pending = initializeAllCounters(db).catch(error => {
        counterInitialization.delete(db);
        throw error;
    });
    counterInitialization.set(db, pending);
    return pending;
}

async function initializeAllCounters(db) {
    const failures = [];
    for (const { collection: collectionName, prefix } of DOCUMENT_ID_CONFIG) {
        try { await initializeCounter(db, collectionName, prefix); }
        catch (error) { failures.push(collectionName); console.error('Counter initialization failed:', collectionName, error); }
    }
    if (failures.length) throw new Error('Unable to initialize counters: ' + failures.join(', '));
}

export async function reserveNextDocumentIds(db, collectionName, prefix, count = 1, canInitialize = false) {
    prefix = DOCUMENT_ID_CONFIG.find(item => item.collection === collectionName)?.prefix || prefix;
    if (!Number.isInteger(count) || count < 1 || count > 500) {
        throw new Error('Document ID reservation count must be between 1 and 500.');
    }

    const counterRef = doc(db, 'id_counters', collectionName);
    // Normal reservations need only the transaction read below. Only the
    // explicit administrator path does a preflight read to decide whether it
    // must scan legacy records and create the counter first.
    if (canInitialize && !(await getDoc(counterRef)).exists()) {
        await initializeCounter(db, collectionName, prefix);
    }

    const { separator, minDigits } = getDocumentIdFormat(collectionName);
    // Counters can lag after manual console edits or old imports. Check the
    // candidate document keys in the same transaction that advances the
    // counter; otherwise a stale counter could overwrite a live record.
    for (let attempt = 0; attempt < 32; attempt += 1) {
        const result = await runTransaction(db, async transaction => {
            const counter = await transaction.get(counterRef);
            if (!counter.exists()) {
                throw new Error(`Sequential IDs for ${collectionName} are not initialized. Ask an administrator to initialize this counter.`);
            }
            const lastIssued = Number(counter.data().lastIssued);
            if (!Number.isSafeInteger(lastIssued) || lastIssued < 0) {
                throw new Error(`The ${collectionName} ID counter is invalid.`);
            }
            if (!Number.isSafeInteger(lastIssued + count)) throw new Error('Document ID counter exhausted.');
            const first = lastIssued + 1;
            const ids = Array.from({ length: count }, (_, index) =>
                `${prefix}${separator}${String(first + index).padStart(minDigits, '0')}`
            );
            const refs = ids.map(id => doc(db, collectionName, id));
            const snapshots = [];
            for (const ref of refs) snapshots.push(await transaction.get(ref));
            let sourceFieldCollision = false;
            const sourceField = getDocumentIdFormat(collectionName).sourceField;
            if (sourceField && canInitialize) {
                for (const id of ids) {
                    const matches = await transaction.get(query(
                        collection(db, collectionName), where(sourceField, '==', id), limit(1)
                    ));
                    if (!matches.empty) sourceFieldCollision = true;
                }
            }

            if (sourceFieldCollision || snapshots.some(snapshot => snapshot.exists())) {
                // Burn a small window to recover efficiently from a badly
                // stale counter; gaps are intentional and IDs are never reused.
                const next = lastIssued + Math.max(count, 64);
                if (!Number.isSafeInteger(next)) throw new Error('Document ID counter exhausted.');
                transaction.update(counterRef, { lastIssued: next, updatedAt: serverTimestamp() });
                return null;
            }

            transaction.update(counterRef, {
                lastIssued: lastIssued + count,
                updatedAt: serverTimestamp()
            });
            return ids;
        });
        if (result) return result;
    }
    throw new Error(`Unable to reserve unused ${collectionName} IDs. The counter may be far behind existing records; ask an administrator to reconcile it.`);
}

export async function getNextDocumentIdPreview(db, collectionName, prefix, canInitialize = false) {
    prefix = DOCUMENT_ID_CONFIG.find(item => item.collection === collectionName)?.prefix || prefix;
    const counterRef = doc(db, 'id_counters', collectionName);
    let counter = await getDoc(counterRef);
    if (!counter.exists()) {
        if (!canInitialize) {
            throw new Error(`Sequential IDs for ${collectionName} are not initialized. Ask an administrator to initialize this counter.`);
        }
        await initializeCounter(db, collectionName, prefix);
        counter = await getDoc(counterRef);
    }
    if (!counter.exists()) {
        throw new Error(`Sequential IDs for ${collectionName} are not initialized.`);
    }
    const lastIssued = Number(counter.data().lastIssued);
    if (!Number.isSafeInteger(lastIssued) || lastIssued < 0) {
        throw new Error(`The ${collectionName} ID counter is invalid.`);
    }
    const { separator, minDigits } = getDocumentIdFormat(collectionName);
    return `${prefix}${separator}${String(lastIssued + 1).padStart(minDigits, '0')}`;
}

export async function advanceDocumentIdCounter(db, collectionName, prefix, ids, canInitialize = false) {
    prefix = DOCUMENT_ID_CONFIG.find(item => item.collection === collectionName)?.prefix || prefix;
    const { separator, minDigits } = getDocumentIdFormat(collectionName);
    const highestImported = ids
        .map(id => {
            const legacy = {branches:['BRA','-',4],staff:['STA','-',4],ledgers:['LD/COREBIQ','/',3]}[collectionName];
            return parseDocumentId(id, prefix, separator, minDigits) ?? (legacy ? parseDocumentId(id, ...legacy) : null);
        })
        .filter(Number.isSafeInteger)
        .reduce((highest, number) => Math.max(highest, number), 0);
    if (!highestImported) return 0;

    const counterRef = doc(db, 'id_counters', collectionName);
    if (!(await getDoc(counterRef)).exists()) {
        if (!canInitialize) {
            throw new Error(`Sequential IDs for ${collectionName} are not initialized. Ask an administrator to initialize this counter.`);
        }
        await initializeCounter(db, collectionName, prefix);
    }
    await runTransaction(db, async transaction => {
        const counter = await transaction.get(counterRef);
        if (!counter.exists()) {
            throw new Error(`Sequential IDs for ${collectionName} are not initialized.`);
        }
        const lastIssued = Number(counter.data().lastIssued);
        if (!Number.isSafeInteger(lastIssued) || lastIssued < 0) {
            throw new Error(`The ${collectionName} ID counter is invalid.`);
        }
        if (highestImported > lastIssued) {
            transaction.update(counterRef, {
                lastIssued: highestImported,
                updatedAt: serverTimestamp()
            });
        }
        return lastIssued;
    });
}
