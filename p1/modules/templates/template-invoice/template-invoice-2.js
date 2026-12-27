import { auth, db } from '../../../js/firebase-config.js';

import { mountA4PagePreview } from '../../../js/a4-page-preview.mjs';

        import { doc, getDoc } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

        mountA4PagePreview(document.getElementById('invoice-container'));

        const loadCompanyProfile = async () => {
            const cachedProfile = window.invoicePayload?.company;
            if (cachedProfile) window.applyCompanyProfile(cachedProfile);
            try {
                const profile = await getDoc(doc(db, 'settings', 'company_profile'));
                if (!profile.exists()) {
                    if (!cachedProfile) window.showToast('Company profile was not found.', true);
                } else {
                    window.applyCompanyProfile(profile.data());
                }
            } catch (error) {
                console.error('Company profile could not be loaded:', error);
                window.showToast(cachedProfile
                    ? 'Using company profile loaded with this invoice; refresh failed.'
                    : 'Company profile could not be loaded.', true);
            }
        };
        loadCompanyProfile();

        const loadInvoiceBranches = async () => {
            const target = document.getElementById('invoice-branches');
            const ids = Array.from({length:5}, (_,i) => 'BRN-' + String(i+1).padStart(4,'0'));
            const results = await Promise.allSettled(ids.map(id => getDoc(doc(db,'branches',id))));
            const names = results.flatMap(result => {
                if (result.status !== 'fulfilled' || !result.value.exists()) return [];
                const name = result.value.data().name;
                return typeof name === 'string' && name.trim() ? [name.trim()] : [];
            });
            target.textContent = [...new Set(names)].join(' | ');
            if (results.some(r => r.status === 'rejected')) {
                console.warn('Some invoice branch names are not readable for this account.');
            }
            if (!names.length) window.showToast('Branch names could not be loaded.', true);
        };
        auth.onAuthStateChanged(user => {
            if (user) loadInvoiceBranches();
            else document.getElementById('invoice-branches').textContent = '';
        });
