// Keep the counter and attendance record together. A stale counter can
// point at an occupied ID that the signed-in branch cannot read.
export async function createBranchAttendance(db, payload, {doc, runTransaction, serverTimestamp}, stage) {
    const counterRef = doc(db, 'id_counters', 'daily_attendance');
    for (const step of [1, 2, 8, 64, 256, 500]) {
        try {
            return await runTransaction(db, async tx => {
                stage('reading the attendance ID counter');
                const counter = await tx.get(counterRef);
                if (!counter.exists()) throw Error('Sequential IDs for daily_attendance are not initialized.');
                const last = counter.data().lastIssued;
                if (!Number.isSafeInteger(last) || last < 0 || !Number.isSafeInteger(last + step))
                    throw Error('Invalid attendance counter. Ask an administrator to reconcile attendance IDs.');
                const id = 'ATT-' + String(last + step).padStart(4, '0');
                const ref = doc(db, 'daily_attendance', id);
                stage('checking the next attendance ID');
                let existing;
                try {
                    existing = await tx.get(ref);
                } catch (error) {
                    if (error.code !== 'permission-denied' || step === 500) throw error;
                    throw new OccupiedId();
                }
                if (existing.exists()) throw new OccupiedId();
                stage('saving attendance and its ID');
                tx.update(counterRef, {lastIssued:last + step, updatedAt:serverTimestamp()});
                tx.set(ref, {...payload, id, createdAt:serverTimestamp(), updatedAt:serverTimestamp()});
                return id;
            });
        } catch (error) {
            if (!(error instanceof OccupiedId)) throw error;
        }
    }
    throw Error('Attendance IDs are occupied. Ask an administrator to reconcile the counter.');
}

class OccupiedId extends Error {}
