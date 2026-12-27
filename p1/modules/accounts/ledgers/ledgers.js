import { readLedgerTotals } from '../../../js/ledger-query-service.js';
import { normalizeMobileKey } from '../../../js/date-utils.js';
import { auth, db } from '../../../js/firebase-config.js'; 
        import { collection, query, where, getDocs, getDoc, getAggregateFromServer, sum, count, updateDoc, deleteDoc, doc, orderBy, documentId, limit, startAfter, runTransaction } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
        import { getNextDocumentIdPreview, reserveNextDocumentIds } from '../../../js/document-ids.js';

        const ledgerForm = document.getElementById('ledger-form');
        const ledgerEditor = document.getElementById('ledgerEditor');
        const ledgerTitle = document.getElementById('ledgerEditorTitle');
        const saveLedgerButton = document.getElementById('saveLedgerBtn');
        const ledgerNoInput = document.getElementById('lNo');
        const ledgerDocId = document.getElementById('docId');
        const ledgerGroup = document.getElementById('lGroup');
        const ledgerSubgroup = document.getElementById('lSubgroup');
        let nextLedgerNo = '';

        // Ledger classification is stable application master data. It is deliberately
        // kept local so opening the ledger form does not read or write helper records.
        const LEDGER_GROUPS = Object.freeze({
            Assets: ['Cash in Hand', 'Bank Account', 'Sundry Debtors', 'Fixed Assets', 'Investments'],
            Liability: ['Capital Account', 'Sundry Creditors', 'Loans & Borrowings', 'Duties & Taxes'],
            Income: ['Sales', 'Direct Income', 'Indirect Income', 'Other Income'],
            Expenses: ['Purchase', 'Direct Expenses', 'Indirect Expenses', 'Finance Expenses']
        });
        const subgroupToGroup = new Map(Object.entries(LEDGER_GROUPS).flatMap(([group, subgroups]) => subgroups.map(subgroup => [subgroup.toLowerCase(), group])));
        const legacySubgroups = Object.freeze({
            'cash-in-hand': 'Cash in Hand',
            'bank accounts': 'Bank Account',
            'indirect expense': 'Indirect Expenses',
            'direct expense': 'Direct Expenses'
        });
        const normalizeSubgroup = value => legacySubgroups[String(value || '').trim().toLowerCase()] || String(value || '').trim();
        const groupForSubgroup = value => {
            const subgroup = normalizeSubgroup(value);
            return subgroupToGroup.get(subgroup.toLowerCase()) || '';
        };

        window.ledgerDataCache = {};

        function showFormError(form, message = '') {
            const feedback = form.querySelector('.ledger-form-error');
            feedback.textContent = message;
            feedback.hidden = !message;
        }

        for (const editor of [ledgerEditor]) {
            const submitButton = editor.querySelector('button[type="submit"]');
            const cancelButton = editor.querySelector('[data-ledger-cancel]');
            cancelButton.addEventListener('click', () => editor.close());
            editor.addEventListener('cancel', event => {
                if (submitButton.disabled) event.preventDefault();
            });
        }

        document.getElementById('addLedger').addEventListener('click', () => {
            ledgerForm.reset();
            ledgerDocId.value = '';
            ledgerNoInput.value = nextLedgerNo;
            populateLedgerGroups();
            ledgerTitle.textContent = 'Add Ledger';
            saveLedgerButton.textContent = 'Save Ledger';
            showFormError(ledgerForm);
            ledgerEditor.showModal();
        });
        function populateLedgerGroups(selected = '') {
            ledgerGroup.innerHTML = '<option value="">Select a group</option>';
            Object.keys(LEDGER_GROUPS).forEach(group => ledgerGroup.add(new Option(group, group)));
            ledgerGroup.value = selected;
            populateLedgerSubgroups(selected);
        }
        function populateLedgerSubgroups(group, selected = '') {
            ledgerSubgroup.innerHTML = '<option value="">Select a subgroup</option>';
            ledgerSubgroup.disabled = !group;
            (LEDGER_GROUPS[group] || []).forEach(subgroup => ledgerSubgroup.add(new Option(subgroup, subgroup)));
            ledgerSubgroup.value = selected;
        }
        ledgerGroup.addEventListener('change', () => populateLedgerSubgroups(ledgerGroup.value));
        const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[character]);
        const formatCurrency = value => `₹${(Number(value) || 0).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}`;

        // 1. Load local ledger master data.
        populateLedgerGroups();

        let linkedLedgersLoaded = false;
        let linkedPatientCursor = null;
        let linkedPatientRows = [];
        let linkedTopRows = '';
        let linkedLedgerLoading = false;
        let linkedLedgerCacheScope = '';
        let linkedLedgerMigrationReady = false;
        let linkedLedgerDirty = false;
        let linkedLedgerRequest = 0;
        const linkedPageSize = 50;
        const linkedLedgerMore = document.createElement('button');
        linkedLedgerMore.type = 'button';
    linkedLedgerMore.id = 'loadMoreLinkedLedgers';
        linkedLedgerMore.className = 'btn-outline';
        linkedLedgerMore.textContent = 'Load patient ledger balances';
        linkedLedgerMore.hidden = false;
        document.getElementById('linkedLedgerTableBody')?.closest('table')?.insertAdjacentElement('afterend', linkedLedgerMore);
        linkedLedgerMore.addEventListener('click', () => window.loadLinkedLedgers(
            linkedLedgerDirty, !linkedLedgerDirty && (linkedPatientRows.length > 0 || linkedLedgersLoaded)
        ));

        // Linked patient balances are an optional enrichment of the ledger list.
        // Do not let a missing Firestore composite index block the whole ledger page.
        async function safeAggregate(factory) {
            try {
                return (await factory()).data();
            } catch (error) {
                const message = String(error?.message || '').toLowerCase();
                if (error?.code === 'failed-precondition' && message.includes('index')) {
                    console.warn('Skipping linked ledger aggregate until the optional Firestore index is available.');
                    return null;
                }
                throw error;
            }
        }

        async function safeLedgerTotals(kind, user, profile) {
            try {
                return await readLedgerTotals({ user, profile, kind });
            } catch (error) {
                const message = String(error?.message || '').toLowerCase();
                if (error?.code === 'failed-precondition' && message.includes('index')) {
                    console.warn(`Skipping ${kind} ledger totals until the optional Firestore index is available.`);
                    return { balance: 0, exact: false, unsupportedModeRecords: 0 };
                }
                throw error;
            }
        }

        async function patientReceivable(branch, mobile, migrationReady) {
            const digits = normalizeMobileKey(mobile);
            if (!migrationReady) return { sales: 0, receipts: 0, exact: false };
            if (!branch || !digits) return { sales: 0, receipts: 0, exact: Boolean(branch) };
            const base = collection(db, 'transactions');
            const scope = [where('branch', '==', branch), where('mobileKey', '==', digits)];
            const [sales, receipts, payroll] = await Promise.all([
                safeAggregate(() => getAggregateFromServer(query(base, ...scope, where('type', '==', 'Sales')),{ amount: sum('cashOut') })),
                safeAggregate(() => getAggregateFromServer(query(base, ...scope, where('type', '==', 'Receipt')),{ amount: sum('cashIn') })),
                safeAggregate(() => getAggregateFromServer(query(base, ...scope, where('linkedPayrollId', '>', '')),{ records: count() }))
            ]);
            if (!sales || !receipts || !payroll) return { sales: 0, receipts: 0, exact: false };
            return { sales: Number(sales.amount || 0), receipts: Number(receipts.amount || 0), exact: Number(payroll.records || 0) === 0 };
        }

        window.loadLinkedLedgers = async function(force = false, loadMore = false) {
            const user = window.currentUser;
            const scopeKey = JSON.stringify([auth.currentUser?.uid || '', user?.role || '', user?.branch || '']);
            const tbody = document.getElementById('linkedLedgerTableBody');
            if (scopeKey !== linkedLedgerCacheScope) {
                linkedLedgerRequest++;
                linkedLedgerLoading = false;
                linkedLedgerCacheScope = scopeKey;
                linkedLedgersLoaded = false;
                linkedPatientCursor = null;
                linkedPatientRows = [];
                linkedTopRows = '';
                linkedLedgerMigrationReady = false;
                tbody.replaceChildren();
            }
            if (linkedLedgerLoading) return;
            if (linkedLedgersLoaded && !force && !loadMore) return;
            if (loadMore && !linkedPatientCursor) return;
            if (linkedPatientRows.length && !force && !loadMore) {
                tbody.innerHTML = linkedTopRows + linkedPatientRows.join('');
                linkedLedgerMore.hidden = !linkedPatientCursor;
                return;
            }
            linkedLedgerLoading = true;
            const requestVersion = ++linkedLedgerRequest;
            linkedLedgerMore.disabled = true;
            const accountRows = [
                { name: 'Cash', category: 'Cash-in-Hand', target: 'view-cash-ledger', details: 'Live account from the existing Cash Ledger.' },
                { name: 'Bank', category: 'Bank Accounts', target: 'view-bank-ledger', details: 'Live account from the existing Bank Ledger.' }
            ];
            const renderAccountRow = ({ name, category, target, details, balance, exact }) => `
                <tr class="ledger-row" data-search="${escapeHtml(`${name} ${category} ${details}`.toLowerCase())}">
                    <td><strong>COREBIQ</strong></td><td><strong style="color:var(--primary)">${escapeHtml(name)}</strong></td>
                    <td><span class="badge badge-cat">${escapeHtml(category)}</span></td>
                    <td><span class="badge badge-dr">${!exact ? 'Review required' : balance === undefined ? 'Open ledger for balance' : formatCurrency(balance)}</span></td>
                    <td><span style="font-size:var(--font-xs);color:var(--secondary)">${escapeHtml(details)}</span></td>
                    <td style="text-align:right"><button type="button" class="btn btn-outline" onclick="window.switchView('${target}',null)">Open ledger</button></td>
                </tr>`;
            try {
                if(!user) throw new Error('User profile is not ready.');
                if(user.role !== 'admin' && (!user.branch || user.branch === 'Unknown')) throw new Error('Your account has no assigned branch.');
                if (!loadMore) {
                    if (force) {
                        linkedLedgersLoaded = false;
                        linkedPatientCursor = null;
                        linkedPatientRows = [];
                        linkedTopRows = '';
                        linkedLedgerMigrationReady = false;
                    }
                    linkedPatientCursor = null;
                    linkedPatientRows = [];
                    linkedTopRows = '';
                    const migration=await getDoc(doc(db,'migration_status','transaction_date_key_v2'));
                    if (requestVersion !== linkedLedgerRequest) return;
                    linkedLedgerMigrationReady=migration.exists()&&migration.data().status==='complete';
                    let cash={balance:0,exact:false},bank={balance:0,exact:false},sales=null,receipts=null,payroll=null;
                    if(linkedLedgerMigrationReady){
                        const branchScope = user.role === 'admin' ? [] : [where('branch', '==', user.branch)];
                        const base = collection(db, 'transactions');
                        [cash,bank,sales,receipts,payroll]=await Promise.all([
                            safeLedgerTotals('cash', auth.currentUser, user),
                            safeLedgerTotals('bank', auth.currentUser, user),
                            safeAggregate(() => getAggregateFromServer(query(base, ...branchScope, where('mobileKey', '>', ''), where('type', '==', 'Sales')),{ amount: sum('cashOut') })),
                            safeAggregate(() => getAggregateFromServer(query(base, ...branchScope, where('mobileKey', '>', ''), where('type', '==', 'Receipt')),{ amount: sum('cashIn') })),
                            safeAggregate(() => getAggregateFromServer(query(base, ...branchScope, where('mobileKey', '>', ''), where('linkedPayrollId', '>', '')),{ records: count() }))
                        ]);
                        if (requestVersion !== linkedLedgerRequest) return;
                    }
                    const renderAccount = account => renderAccountRow({
                        ...account,
                        balance: account.target === 'view-cash-ledger' ? cash.balance : bank.balance,
                        exact: account.target === 'view-cash-ledger' ? cash.exact : bank.exact
                    });
                    const salesTotal = Number(sales?.amount || 0), receiptTotal = Number(receipts?.amount || 0);
                    const receivablesExact = linkedLedgerMigrationReady && sales && receipts && payroll && Number(payroll.records || 0) === 0;
                    const due = salesTotal - receiptTotal;
                    const salesInfo = `Sales ${formatCurrency(salesTotal)} · Receipts ${formatCurrency(receiptTotal)} · Patient receivables`;
                    const salesRow = `<tr class="ledger-row" data-search="sales sundry debtors patients">
                        <td><strong>COREBIQ</strong></td><td><strong style="color:var(--primary)">Patient Sales</strong></td>
                        <td><span class="badge badge-cat">Sundry Debtors</span></td>
                        <td><span class="badge ${due < 0 ? 'badge-cr' : 'badge-dr'}">${receivablesExact ? `${due < 0 ? 'Cr' : 'Dr'} ${formatCurrency(Math.abs(due))}` : 'Review required'}</span></td>
                        <td><span style="font-size:var(--font-xs);color:var(--secondary)">${escapeHtml(receivablesExact ? salesInfo : 'Payroll-linked transactions with patient mobile need reconciliation.')}</span></td>
                        <td style="text-align:right"><button type="button" class="btn btn-outline" onclick="window.switchView('view-transaction',null)">Sales & receipts</button></td></tr>`;
                    linkedTopRows = accountRows.map(renderAccount).join('') + salesRow;
                }
                const branch = user.role === 'admin' ? '' : user.branch;
                let patientsQuery = collection(db, 'patients');
                if (branch) patientsQuery = query(patientsQuery, where('branch', '==', branch));
                patientsQuery = query(patientsQuery, orderBy(documentId(), 'desc'), limit(linkedPageSize), ...(loadMore && linkedPatientCursor ? [startAfter(linkedPatientCursor)] : []));
                const patientSnapshot = await getDocs(patientsQuery);
                if (requestVersion !== linkedLedgerRequest) return;
                linkedPatientCursor = patientSnapshot.size === linkedPageSize ? patientSnapshot.docs.at(-1) : null;
                const pageReceivables = new Map(); // Deduplicate shared branch/mobile lookups within this page only.
                for (let offset = 0; offset < patientSnapshot.docs.length; offset += 5) {
                    const batch = patientSnapshot.docs.slice(offset, offset + 5);
                    const rows = await Promise.all(batch.map(async patientDoc => {
                        const patient = patientDoc.data();
                        const mobile = normalizeMobileKey(patient.mobile);
                        const patientBranch = String(patient.branch || branch || '');
                        const balanceKey = JSON.stringify([patientBranch, mobile]);
                        if (!pageReceivables.has(balanceKey)) pageReceivables.set(balanceKey, patientReceivable(patientBranch, patient.mobile || mobile, linkedLedgerMigrationReady));
                        const totals = await pageReceivables.get(balanceKey);
                        const due = totals.sales - totals.receipts;
                        const balanceType = due < 0 ? 'Cr' : 'Dr';
                        const info = totals.exact ? `Sales ${formatCurrency(totals.sales)} · Receipts ${formatCurrency(totals.receipts)} · ${mobile || 'No mobile'}` : `Payroll-linked mobile entries need review · ${mobile || 'No mobile'}`;
                        const search = `${patient.name || ''} ${mobile} Sundry Debtors sales patients`.toLowerCase();
                        return `<tr class="ledger-row" data-record-id="${escapeHtml(patient.patientId || patient.id || '')}" data-search="${escapeHtml(search)}">
                            <td><strong>${escapeHtml(patient.patientId || 'PATIENT')}</strong></td>
                            <td><strong style="color:var(--primary)">${escapeHtml(patient.name || 'Unnamed patient')}</strong></td>
                            <td><span class="badge badge-cat">Sundry Debtors</span></td>
                            <td><span class="badge ${totals.exact ? (balanceType === 'Dr' ? 'badge-dr' : 'badge-cr') : 'badge-dr'}">${totals.exact ? `${balanceType} ${formatCurrency(Math.abs(due))}` : 'Review required'}</span></td>
                            <td><span style="font-size:var(--font-xs);color:var(--secondary)">${escapeHtml(info)}</span></td>
                            <td style="text-align:right"><button type="button" class="btn btn-outline" onclick="window.switchView('view-patients',null)">Patient</button></td></tr>`;
                    }));
                    if (requestVersion !== linkedLedgerRequest) return;
                    linkedPatientRows.push(...rows);
                }
                linkedLedgersLoaded = !linkedPatientCursor;
                linkedLedgerDirty = false;
                tbody.innerHTML = linkedTopRows + linkedPatientRows.join('');
                if (!linkedPatientRows.length) tbody.insertAdjacentHTML('beforeend', '<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--text-muted);">No patient accounts found under Sundry Debtors.</td></tr>');
                linkedLedgerMore.hidden = !linkedPatientCursor;
                linkedLedgerMore.textContent = 'Load more patient accounts';
                linkedLedgerMore.disabled = false;
            } catch(error) {
                if (requestVersion !== linkedLedgerRequest) return;
                console.error('Error loading linked ledger accounts', error);
                tbody.insertAdjacentHTML('beforeend', `<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--danger);">Unable to load patient balances: ${escapeHtml(error.message || 'Check access and try again.')}</td></tr>`);
            } finally {
                if (requestVersion === linkedLedgerRequest) {
                    linkedLedgerLoading = false;
                    linkedLedgerMore.disabled = false;
                }
            }
        };

        let ledgerRecords = [];
        let ledgerCursor = null;
        let ledgerHasMore = false;
        let ledgerLoadVersion = 0;
        let ledgerCreatedFilter = 'today';

        function createdDateKey(value) {
            if (!value) return '';
            if (value && typeof value.toDate === 'function') value = value.toDate();
            if (value instanceof Date && !Number.isNaN(value.getTime())) {
                return new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
                }).format(value);
            }
            const text = String(value).trim();
            const parsed = new Date(text);
            if (!Number.isNaN(parsed.getTime())) {
                return new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
                }).format(parsed);
            }
            return text.slice(0, 10);
        }

        function todayIndiaKey() {
            return new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
            }).format(new Date());
        }

        function compareLedgerIds(a, b) {
            return String(b.ledgerNo || b.id || '').localeCompare(String(a.ledgerNo || a.id || ''), undefined, { numeric: true });
        }

        function renderLedgers() {
            const tbody = document.getElementById('ledgerTableBody');
            const search = String(document.getElementById('searchLedger')?.value || '').trim().toLowerCase();
            const groupFilter = document.getElementById('filterLedgerGroup')?.value || '';
            const sort = document.getElementById('ledgerSortSelect')?.value || 'idDesc';
            const today = todayIndiaKey();
            let rows = ledgerRecords.filter(data => {
                const subgroup = normalizeSubgroup(data.subgroup || data.subGroup || data.category || '');
                const group = data.group || groupForSubgroup(subgroup);
                const text = `${data.ledgerNo || ''} ${data.name || ''} ${group} ${subgroup} ${data.otherInfo || ''}`.toLowerCase();
                const created = createdDateKey(data.createdAt || data.createdOn || data.updatedAt);
                const dateMatch = ledgerCreatedFilter !== 'today' || created === today;
                return dateMatch && (!groupFilter || group === groupFilter) && (!search || text.includes(search));
            });
            rows.sort((a, b) => {
                if (sort === 'idAsc') return compareLedgerIds(b, a);
                if (sort === 'nameAsc') return String(a.name || '').localeCompare(String(b.name || ''));
                if (sort === 'createdDesc') return createdDateKey(b.createdAt || b.createdOn || b.updatedAt).localeCompare(createdDateKey(a.createdAt || a.createdOn || a.updatedAt));
                return compareLedgerIds(a, b);
            });
            tbody.innerHTML = '';
            if (!rows.length) {
                tbody.innerHTML = `<tr><td colspan="6" class="ledger-empty">${ledgerCreatedFilter === 'today' ? 'No ledgers created today.' : 'No matching ledgers found.'}</td></tr>`;
            }
            rows.forEach(data => {
                window.ledgerDataCache[data.id] = data;
                const badgeClass = data.opType === 'Dr' ? 'badge-dr' : 'badge-cr';
                const balHtml = data.opAmt > 0 ? `<span class="badge ${badgeClass}">${data.opType} ${Number(data.opAmt).toFixed(2)}</span>` : '<span style="color: var(--text-muted); font-size: var(--font-xs);">Nil</span>';
                const subgroup = normalizeSubgroup(data.subgroup || data.subGroup || data.category || '');
                const group = data.group || groupForSubgroup(subgroup);
                const tr = document.createElement('tr');
                tr.className = 'ledger-row';
                tr.innerHTML = `
                    <td><strong>${escapeHtml(data.ledgerNo)}</strong></td>
                    <td><strong style="color: var(--primary);">${escapeHtml(data.name)}</strong></td>
                    <td><span class="badge badge-cat">${escapeHtml(group || '—')} · ${escapeHtml(subgroup || '—')}</span></td>
                    <td>${balHtml}</td>
                    <td><span class="ledger-info" title="${escapeHtml(data.otherInfo || '')}">${escapeHtml(data.otherInfo || '--')}</span></td>
                    <td class="ledger-row-actions">
                        <button type="button" class="btn btn-outline ledger-edit" aria-label="Edit ledger" title="Edit ledger"><span class="material-symbols-rounded" aria-hidden="true">edit</span></button>
                        <button type="button" class="btn btn-outline ledger-delete" aria-label="Delete ledger" title="Delete ledger"><span class="material-symbols-rounded" aria-hidden="true">delete</span></button>
                    </td>`;
                tr.querySelector('.ledger-edit').addEventListener('click', () => window.editLedger(data.id));
                tr.querySelector('.ledger-delete').addEventListener('click', () => window.deleteLedger(data.id));
                tbody.appendChild(tr);
            });
            const status = document.getElementById('ledgerViewStatus');
            if (status) status.textContent = ledgerCreatedFilter === 'today' ? `Today · ${rows.length} saved` : `${rows.length} saved ledgers`;
        }

        // 2. Load Ledgers & Auto-generate Ledger No.
        window.loadLedgers = async function(loadMore = false) {
            if (loadMore && (!ledgerHasMore || !ledgerCursor)) return;
            const requestVersion = ++ledgerLoadVersion;
            if (!loadMore) {
                ledgerCursor = null;
                ledgerHasMore = false;
                ledgerRecords = [];
                window.ledgerDataCache = {};
            }
            const loadMoreButton = document.getElementById('loadMoreLedgers');
            if (loadMoreButton) loadMoreButton.disabled = true;
            try {
                const pageQuery = query(
                    collection(db, 'ledgers'), orderBy(documentId(), 'desc'), limit(100),
                    ...(loadMore && ledgerCursor ? [startAfter(ledgerCursor)] : [])
                );
                const snap = await getDocs(pageQuery);
                if (requestVersion !== ledgerLoadVersion) return;
                if (!loadMore) {
                    try {
                        nextLedgerNo = await getNextDocumentIdPreview(
                            db, 'ledgers', 'LDR', window.currentUser?.role === 'admin'
                        );
                        if (!ledgerDocId.value) ledgerNoInput.value = nextLedgerNo;
                    } catch (error) {
                        console.error('Unable to preview the next ledger number:', error);
                    }
                }
                ledgerRecords.push(...snap.docs.map(d => ({ id: d.id, ...d.data() })));
                ledgerCursor = snap.docs.at(-1) || ledgerCursor;
                ledgerHasMore = snap.size === 100;
                renderLedgers();
                if (loadMoreButton) loadMoreButton.hidden = !ledgerHasMore;
            } catch (error) {
                console.error('Error loading ledgers', error);
            } finally {
                if (loadMoreButton && requestVersion === ledgerLoadVersion) loadMoreButton.disabled = false;
            }
        };

        // 3. Save Ledger
        window.saveLedger = async function() {
            const docId = ledgerDocId.value;
            const name = document.getElementById('lName').value.trim();
            const group = ledgerGroup.value;
            const subgroup = ledgerSubgroup.value;
            const opType = document.getElementById('lOpType').value;
            const opAmt = Number(document.getElementById('lOpAmt').value || 0);
            const otherInfo = document.getElementById('lOtherInfo').value.trim();
            
            if (saveLedgerButton.disabled) return;
            showFormError(ledgerForm);
            if (!name || !group || !subgroup) return showFormError(ledgerForm, 'Fill in the required fields.');
            if (!Number.isFinite(opAmt) || opAmt < 0) return showFormError(ledgerForm, 'Enter a valid non-negative opening balance.');

            const cancelButton = ledgerForm.querySelector('[data-ledger-cancel]');
            cancelButton.disabled = saveLedgerButton.disabled = true;
            saveLedgerButton.textContent = 'Saving…';

            const payload = {
                ledgerNo: window.ledgerDataCache[docId]?.ledgerNo,
                name: name,
                group,
                subgroup,
                // Keep category for older reports, exports and saved records.
                category: subgroup,
                opType: opType,
                opAmt: opAmt,
                otherInfo: otherInfo,
                updatedAt: new Date()
            };

            try {
                if(docId) {
                    if(!payload.ledgerNo) throw new Error('Existing ledger number unavailable. Reload the ledger.');
                    await updateDoc(doc(db, "ledgers", docId), payload);
                } else {
                    const [ledgerNo] = await reserveNextDocumentIds(
                        db, 'ledgers', 'LDR', 1, window.currentUser?.role === 'admin'
                    );
                    payload.ledgerNo = ledgerNo;
                    payload.createdAt = new Date();
                    const ledgerRef = doc(db, 'ledgers', ledgerNo);
                    await runTransaction(db, async transaction => {
                        const existing = await transaction.get(ledgerRef);
                        if (existing.exists()) throw new Error('This ledger ID is already in use. Reload and try again.');
                        transaction.set(ledgerRef, payload);
                    });
                    nextLedgerNo = '';
                }
            } catch (error) {
                console.error(error);
                showFormError(ledgerForm, 'Error saving ledger.');
                return;
            } finally {
                cancelButton.disabled = saveLedgerButton.disabled = false;
                saveLedgerButton.textContent = docId ? 'Update Ledger' : 'Save Ledger';
            }

            ledgerEditor.close();
            alert((docId ? 'Ledger updated successfully!' : 'New ledger saved successfully!') + `\nLedger ID: ${payload.ledgerNo}`);
            await window.loadLedgers();
        };

        // 4. Edit / Delete / Reset / Filter
        window.editLedger = function(id) {
            const data = window.ledgerDataCache[id];
            if(!data) return;
            ledgerDocId.value = id;
            document.getElementById('lNo').value = data.ledgerNo;
            document.getElementById('lName').value = data.name;
            const subgroup = normalizeSubgroup(data.subgroup || data.subGroup || data.category || '');
            const group = data.group || groupForSubgroup(subgroup);
            populateLedgerGroups(group);
            populateLedgerSubgroups(group, subgroup);
            document.getElementById('lOpType').value = data.opType || 'Dr';
            document.getElementById('lOpAmt').value = data.opAmt || '';
            document.getElementById('lOtherInfo').value = data.otherInfo || '';
            
            ledgerTitle.textContent = 'Edit Ledger';
            saveLedgerButton.textContent = 'Update Ledger';
            showFormError(ledgerForm);
            ledgerEditor.showModal();
        };

        window.deleteLedger = async function(id) {
            if(await (window.careConfirm ?? window.confirm.bind(window))("Are you sure you want to permanently delete this Ledger?")) {
                try {
                    await deleteDoc(doc(db, "ledgers", id));
                    window.loadLedgers();
                } catch(e) { alert("Error deleting ledger."); }
            }
        };

        window.filterLedgers = function() { renderLedgers(); };
        window.clearLedgerSearch = function() {
            document.getElementById('searchLedger').value = '';
            renderLedgers();
        };
        window.setLedgerToday = function() {
            ledgerCreatedFilter = 'today';
            renderLedgers();
        };
        window.showAllLedgers = function() {
            ledgerCreatedFilter = 'all';
            renderLedgers();
        };
        window.clearLedgerFilters = function() {
            document.getElementById('searchLedger').value = '';
            document.getElementById('filterLedgerGroup').value = '';
            document.getElementById('ledgerSortSelect').value = 'idDesc';
            ledgerCreatedFilter = 'today';
            renderLedgers();
        };

        // Bootstrap Module
        window.loadLedgers();
        window.addEventListener('care:transactions-changed', () => {
            linkedLedgerDirty = true;
            linkedLedgerMore.hidden = false;
            linkedLedgerMore.textContent = 'Refresh patient balances';
        });
        document.getElementById('linkedLedgerTableBody').innerHTML = '<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--text-muted);">Patient balances are optional. Load them when needed.</td></tr>';

const accountingReportsButton = document.getElementById('openAccountingReports');
if(accountingReportsButton && window.currentUser?.role === 'admin') { accountingReportsButton.hidden=false; accountingReportsButton.onclick=()=>window.switchView('view-voucher',null); }
