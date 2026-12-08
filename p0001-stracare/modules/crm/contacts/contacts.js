import { careProfileKey } from '../../../js/care-access.js';
import { auth, db } from '../../../js/firebase-config.js';
import { sharedRead } from '../../../js/firebase-reads.js';
        import {
            collection,
            doc,
            getDoc,
            getDocs,
            query,
            where,
            orderBy,
            documentId,
            limit,
            startAfter
        } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
        import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js';

        const contactsList = document.getElementById('contacts-list');
        const searchInput = document.getElementById('contacts-search-input');
        const countElement = document.getElementById('contacts-count');
        const loadMoreButton = document.getElementById('contacts-load-more');
        const tabs = Array.from(document.querySelectorAll('.contacts-tab'));
        const contactTypes = {
            patients: { collection: 'patients', label: 'patient', idField: 'patientId' },
            staff: { collection: 'staff', label: 'staff', idField: 'empId' },
            therapists: { collection: 'therapists', label: 'therapist', idField: 'therapistId' }
        };
        const contactsByType = { patients: null, staff: null, therapists: null };
        const contactsCursor = { patients: null, staff: null, therapists: null };
        const contactsHasMore = { patients: false, staff: false, therapists: false };
        const contactLoadVersions = { patients: 0, staff: 0, therapists: 0 };
        const loadingTypes = new Set();
        let activeType = 'patients';
        let currentAuthUser = null;
        let currentUserProfile = null;

        function showState(message, isError = false) {
            contactsList.replaceChildren();
            const state = document.createElement('div');
            state.className = `contacts-state${isError ? ' error' : ''}`;
            state.textContent = message;
            contactsList.appendChild(state);
            countElement.textContent = isError ? 'Unable to load contacts' : '0 contacts';
        }

        function getInitials(name) {
            return name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toUpperCase() || '?';
        }

        function normalizePhone(value) {
            let digits = String(value || '').replace(/\D/g, '');
            if (digits.startsWith('00')) digits = digits.slice(2);
            if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
            if (digits.length === 10) digits = `91${digits}`;
            return digits;
        }

        function appendContact(contact) {
            const row = document.createElement('article');
            row.className = 'contact-row';
        row.dataset.recordId = contact.recordId || '';

            const avatar = document.createElement('span');
            avatar.className = 'contact-avatar';
            avatar.setAttribute('aria-hidden', 'true');
            avatar.textContent = getInitials(contact.name);

            const details = document.createElement('div');
            details.className = 'contact-details';
            const name = document.createElement('span');
            name.className = 'contact-name';
            name.textContent = contact.name;
            const meta = document.createElement('div');
            meta.className = 'contact-meta';
            const mobile = document.createElement('span');
            mobile.textContent = contact.mobile || 'No phone number';
            meta.appendChild(mobile);
            [contact.recordId, contact.detail, contact.branch].filter(Boolean).forEach(value => {
                const item = document.createElement('span');
                item.textContent = value;
                meta.appendChild(item);
            });
            details.append(name, meta);
            row.append(avatar, details);

            const actions = document.createElement('div');
            actions.className = 'contact-actions';
            if (contact.phoneDigits) {
                const call = document.createElement('a');
                call.className = 'contact-action';
                call.href = `tel:+${contact.phoneDigits}`;
                call.setAttribute('aria-label', `Call ${contact.name}`);
                call.title = 'Call';
                call.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.2 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72l.7 3.03a2 2 0 0 1-.45 2.11L8.09 10.13a16 16 0 0 0 5.78 5.78l1.27-1.27a2 2 0 0 1 2.11-.45l3.03.7A2 2 0 0 1 22 16.92z"/></svg>';
                actions.appendChild(call);

                const whatsapp = document.createElement('a');
                whatsapp.className = 'contact-action whatsapp';
                whatsapp.href = `https://wa.me/${contact.phoneDigits}`;
                whatsapp.target = '_blank';
                whatsapp.rel = 'noopener noreferrer';
                whatsapp.setAttribute('aria-label', `WhatsApp ${contact.name}`);
                whatsapp.title = 'WhatsApp';
                whatsapp.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8z"/></svg>';
                actions.appendChild(whatsapp);
            }
            row.appendChild(actions);
            contactsList.appendChild(row);
        }

        function renderContacts() {
            const search = searchInput.value.trim().toLocaleLowerCase();
            const contacts = contactsByType[activeType] || [];
            const filtered = contacts.filter(contact =>
                `${contact.name} ${contact.mobile} ${contact.recordId} ${contact.detail} ${contact.branch}`.toLocaleLowerCase().includes(search)
            );
            countElement.textContent = `${filtered.length} ${filtered.length === 1 ? 'contact' : 'contacts'}`;
            loadMoreButton.hidden = !contactsHasMore[activeType];
            contactsList.replaceChildren();
            if (!filtered.length) {
                const state = document.createElement('div');
                state.className = 'contacts-state';
                state.textContent = contacts.length
                    ? 'No contacts match your search.'
                    : `No ${contactTypes[activeType].label} contacts found.`;
                contactsList.appendChild(state);
                return;
            }
            filtered.forEach(appendContact);
        }

        function setActiveType(type) {
            if (!contactTypes[type]) return;
            activeType = type;
            loadMoreButton.disabled = loadingTypes.has(type);
            tabs.forEach(tab => {
                const selected = tab.dataset.contactType === type;
                tab.classList.toggle('active', selected);
                tab.setAttribute('aria-selected', String(selected));
                tab.tabIndex = selected ? 0 : -1;
            });
            searchInput.value = '';
            const label = contactTypes[type].label;
            searchInput.placeholder = `Search ${label} name, mobile, ID, or branch...`;
            if (contactsByType[type]) renderContacts();
            else loadContacts(currentAuthUser, type);
        }

        async function loadContacts(user, type) {
            const append = contactsByType[type] !== null;
            if (!user || !contactTypes[type] || (append && !contactsHasMore[type]) || loadingTypes.has(type)) return;
            loadingTypes.add(type);
            const requestVersion = ++contactLoadVersions[type];
            const requestUid = user.uid;
            const label = contactTypes[type].label;
            if (type === activeType) loadMoreButton.disabled = true;
            if (type === activeType) {
                contactsList.replaceChildren();
                const state = document.createElement('div');
                state.className = 'contacts-state';
                state.textContent = `Loading ${label} contacts...`;
                contactsList.appendChild(state);
                countElement.textContent = 'Loading contacts...';
            }

            try {
                if (!currentUserProfile) {
                    const userSnapshot = await sharedRead(['contacts-profile', requestUid], () => getDoc(doc(db, 'users', careProfileKey(user))));
                    if (!userSnapshot.exists()) throw new Error('User profile was not found.');
                    if (requestVersion !== contactLoadVersions[type] || auth.currentUser?.uid !== requestUid) return;
                    currentUserProfile = userSnapshot.data();
                }
                if (requestVersion !== contactLoadVersions[type] || auth.currentUser?.uid !== requestUid) return;
                const typeConfig = contactTypes[type];
                const constraints = [];
                if (currentUserProfile && currentUserProfile.role !== 'admin') {
                    constraints.push(where('branch', '==', currentUserProfile.branch));
                }
                const contactQuery = query(
                    collection(db, typeConfig.collection), ...constraints,
                    orderBy(documentId(), 'desc'), limit(100),
                    ...(append && contactsCursor[type] ? [startAfter(contactsCursor[type])] : [])
                );
                const snapshot = await getDocs(contactQuery);
                if (requestVersion !== contactLoadVersions[type] || auth.currentUser?.uid !== requestUid) return;
                const page = snapshot.docs.map(contactDoc => {
                    const data = contactDoc.data();
                    const mobile = String(data.mobile || data.contact || '').trim();
                    return {
                        name: String(data.name || 'Unnamed contact').trim(),
                        mobile,
                        recordId: String(data[typeConfig.idField] || '').trim(),
                        detail: String(data.role || data.specialisation || '').trim(),
                        branch: String(data.branch || '').trim(),
                        phoneDigits: normalizePhone(mobile)
                    };
                });
                contactsByType[type] = [...(append ? contactsByType[type] : []), ...page]
                    .sort((a, b) => a.name.localeCompare(b.name));
                contactsCursor[type] = snapshot.docs.at(-1) || contactsCursor[type];
                contactsHasMore[type] = snapshot.size === 100;
                if (type === activeType) renderContacts();
            } catch (error) {
                console.error(`Unable to load ${label} contacts:`, error);
                if (requestVersion === contactLoadVersions[type] && auth.currentUser?.uid === requestUid && type === activeType) {
                    showState(`Could not load ${label} contacts: ${error.message}`, true);
                }
            } finally {
                if (requestVersion === contactLoadVersions[type]) {
                    loadingTypes.delete(type);
                    if (type === activeType) loadMoreButton.disabled = false;
                }
            }
        }

        loadMoreButton.addEventListener('click', () => loadContacts(currentAuthUser, activeType));

        searchInput.addEventListener('input', renderContacts);
        tabs.forEach((tab, index) => {
            tab.addEventListener('click', () => setActiveType(tab.dataset.contactType));
            tab.addEventListener('keydown', event => {
                if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                event.preventDefault();
                const offset = event.key === 'ArrowRight' ? 1 : -1;
                const nextTab = tabs[(index + offset + tabs.length) % tabs.length];
                nextTab.focus();
                setActiveType(nextTab.dataset.contactType);
            });
        });
        onAuthStateChanged(auth, user => {
            if (!user) {
                currentAuthUser = null;
                currentUserProfile = null;
                Object.keys(contactsByType).forEach(type => {
                    contactsByType[type] = null;
                    contactsCursor[type] = null;
                    contactsHasMore[type] = false;
                    contactLoadVersions[type]++;
                });
                loadingTypes.clear();
                loadMoreButton.hidden = true;
                showState('Sign in to view patient contacts.', true);
                return;
            }
            if (currentAuthUser?.uid !== user.uid) {
                currentAuthUser = user;
                currentUserProfile = null;
                Object.keys(contactsByType).forEach(type => {
                    contactsByType[type] = null;
                    contactsCursor[type] = null;
                    contactsHasMore[type] = false;
                    contactLoadVersions[type]++;
                });
                loadingTypes.clear();
            }
            loadContacts(user, activeType);
        });
