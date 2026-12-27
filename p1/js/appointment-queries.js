import { auth, db } from './firebase-config.js';
import { collection, query, where, limit, startAfter, getDocs } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

export function patientAppointmentPages({ mobile, adminBranch = '', profile = window.currentUser } = {}) {
    const uid = auth.currentUser?.uid;
    const assertAccess = () => {
        if (!uid || auth.currentUser?.uid !== uid || window.currentUser !== profile || !profile?.role ||
            (profile.role !== 'admin' && (!profile.branch || profile.branch === 'Unknown'))) {
            throw new Error('Appointment access unavailable.');
        }
    };
    assertAccess();
    if (!mobile) throw new Error('Patient mobile required.');
    const branch = profile.role === 'admin' ? adminBranch : profile.branch;
    const filters = [where('mobile', '==', mobile)];
    if (branch) filters.push(where('branch', '==', branch));
    return async (cursor = null) => {
        assertAccess();
        const page = await getDocs(query(collection(db, 'appointments'), ...filters, ...(cursor ? [startAfter(cursor)] : []), limit(100)));
        assertAccess();
        return page;
    };
}
