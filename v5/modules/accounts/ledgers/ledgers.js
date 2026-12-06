import { readLedgerTotals } from '../../../js/ledger-query-service.js';
import { normalizeMobileKey } from '../../../js/date-utils.js';
import { auth, db } from '../../../js/firebase-config.js'; 
        import { collection, addDoc, query, where, getDocs, getDoc, getAggregateFromServer, sum, count, updateDoc, deleteDoc, doc, runTransaction, orderBy, documentId, limit, startAfter } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
        import { getNextDocumentIdPreview, reserveNextDocumentIds } from '../../../js/document-ids.js';

        const ledgerForm = document.getElementById('ledger-form');
        const categoryForm = document.getElementById('ledger-category-form');
        const ledgerEditor = document.getElementById('ledgerEditor');
        const categoryEditor = document.getElementById('ledgerCategoryEditor');
        const ledgerTitle = document.getElementById('ledgerEditorTitle');
        const saveLedgerButton = document.getElementById('saveLedgerBtn');
        const saveCategoryButton = document.getElementById('saveCatBtn');
        const ledgerNoInput = document.getElementById('lNo');
        const ledgerDocId = document.getElementById('docId');
        let nextLedgerNo = '';

        window.ledgerDataCache = {};

        function showFormError(form, message = '') {
            const feedback = form.querySelector('.ledger-form-error');
            feedback.textContent = message;
            feedback.hidden = !message;
        }

        for (const editor of [ledgerEditor, categoryEditor]) {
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
            ledgerTitle.textContent = 'Add Ledger';
            saveLedgerButton.textContent = 'Save Ledger';
            showFormError(ledgerForm);
            ledgerEditor.showModal();
        });
        document.getElementById('addLedgerCategory').addEventListener('click', () => {
            categoryForm.reset();
            showFormError(categoryForm);
            categoryEditor.showModal();
        });
        const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[character]);
        const formatCurrency = value => `₹${(Number(value) || 0).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}`;

        // 1. Load Categories
        window.loadCategories = async function() {
            const select = document.getElementById('lCategory');
            try {
                const snap = await getDocs(collection(db, "ledger_categories"));

                const defaults = ['Indirect Expense', 'Direct Expense', 'Purchase', 'Sales', 'Fixed Assets', 'Sundry Creditors', 'Sundry Debtors', 'Cash-in-Hand', 'Bank Accounts'];
                const categoryIds = new Map();
                const existingNames = new Set();
                const catList = [];
                snap.forEach(category => {
                    const name = String(category.data().name || '').trim();
                    if(name) {
                        if (category.data().categoryId) categoryIds.set(name.toLowerCase(), category.data().categoryId);
                        existingNames.add(name.toLowerCase());
                        if (!catList.some(item => item.toLowerCase() === name.toLowerCase())) catList.push(name);
                    }
                });
                for(const category of defaults) {
                    if(!existingNames.has(category.toLowerCase())) {
                        // Built-in categories are display defaults, not writes on page load.
                        existingNames.add(category.toLowerCase());
                        catList.push(category);
                    }
                }

                catList.sort((a, b) => a.localeCompare(b));

                select.innerHTML = '<option value="">Select a Category</option>';
                catList.forEach(c => {
                    const opt = document.createElement('option');
                    opt.value = c; opt.text = categoryIds.has(c.toLowerCase()) ? `${c} · ${categoryIds.get(c.toLowerCase())}` : c; select.appendChild(opt);
                });
            } catch(e) { console.error("Error loading categories", e); }
        };

        let linkedLedgersLoaded = false;
        let linkedPatientCursor = null;
        let linkedPatientRows = [];
        let linkedTopRows = '';
        const linkedPageSize = 50;
        const linkedLedgerMore = document.createElement('button');
        linkedLedgerMore.type = 'button';
    linkedLedgerMore.id = 'loadMoreLinkedLedgers';
        linkedLedgerMore.className = 'btn-outline';
        linkedLedgerMore.textContent = 'Load more patient accounts';
        linkedLedgerMore.hidden = true;
        document.getElementById('linkedLedgerTableBody')?.closest('table')?.insertAdjacentElement('afterend', linkedLedgerMore);
        linkedLedgerMore.addEventListener('click', () => window.loadLinkedLedgers(false, true));

        async function patientReceivable(branch, mobile, migrationReady) {
            const digits = normalizeMobileKey(mobile);
            if (!migrationReady) return { sales: 0, receipts: 0, exact: false };
            if (!branch || !digits) return { sales: 0, receipts: 0, exact: Boolean(branch) };
            const base = collection(db, 'transactions');
            const scope = [where('branch', '==', branch), where('mobileKey', '==', digits)];
            const [sales, receipts, payroll] = await Promise.all([
                getAggregateFromServer(query(base, ...scope, where('type', '==', 'Sales')),{ amount: sum('cashOut') }),
                getAggregateFromServer(query(base, ...scope, where('type', '==', 'Receipt')),{ amount: sum('cashIn') }),
                getAggregateFromServer(query(base, ...scope, where('linkedPayrollId', '>', '')),{ records: count() })
            ]);
            return { sales: Number(sales.data().amount || 0), receipts: Number(receipts.data().amount || 0), exact: Number(payroll.data().records || 0) === 0 };
        }

        window.loadLinkedLedgers = async function(force = false, loadMore = false) {
            if (linkedLedgersLoaded && !force && !loadMore) return;
            if (loadMore && !linkedPatientCursor) return;
            const tbody = document.getElementById('linkedLedgerTableBody');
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
                const user = window.currentUser;
                if(!user) throw new Error('User profile is not ready.');
                if(user.role !== 'admin' && (!user.branch || user.branch === 'Unknown')) throw new Error('Your account has no assigned branch.');
                if (!loadMore) {
                    linkedPatientCursor = null;
                    linkedPatientRows = [];
                    linkedTopRows = '';
                    const migration=await getDoc(doc(db,'migration_status','transaction_date_key_v2'));
                    const migrationReady=migration.exists()&&migration.data().status==='complete';
                    let cash={balance:0,exact:false},bank={balance:0,exact:false},sales=null,receipts=null,payroll=null;
                    if(migrationReady){
                        const branchScope = user.role === 'admin' ? [] : [where('branch', '==', user.branch)];
                        const base = collection(db, 'transactions');
                        [cash,bank,sales,receipts,payroll]=await Promise.all([
                            readLedgerTotals({ user: auth.currentUser, profile: user, kind: 'cash' }),
                            readLedgerTotals({ user: auth.currentUser, profile: user, kind: 'bank' }),
                            getAggregateFromServer(query(base, ...branchScope, where('mobileKey', '>', ''), where('type', '==', 'Sales')),{ amount: sum('cashOut') }),
                            getAggregateFromServer(query(base, ...branchScope, where('mobileKey', '>', ''), where('type', '==', 'Receipt')),{ amount: sum('cashIn') }),
                            getAggregateFromServer(query(base, ...branchScope, where('mobileKey', '>', ''), where('linkedPayrollId', '>', '')),{ records: count() })
                        ]);
                    }
                    const renderAccount = account => renderAccountRow({
                        ...account,
                        balance: account.target === 'view-cash-ledger' ? cash.balance : bank.balance,
                        exact: account.target === 'view-cash-ledger' ? cash.exact : bank.exact
                    });
                    const salesTotal = Number(sales?.data().amount || 0), receiptTotal = Number(receipts?.data().amount || 0);
                    const receivablesExact = migrationReady && Number(payroll?.data().records || 0) === 0;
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
                linkedPatientCursor = patientSnapshot.size === linkedPageSize ? patientSnapshot.docs.at(-1) : null;
                for (let offset = 0; offset < patientSnapshot.docs.length; offset += 5) {
                    const batch = patientSnapshot.docs.slice(offset, offset + 5);
                    const rows = await Promise.all(batch.map(async patientDoc => {
                        const patient = patientDoc.data();
                        const mobile = normalizeMobileKey(patient.mobile);
                        const totals = await patientReceivable(String(patient.branch || branch || ''), patient.mobile || mobile, migrationReady);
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
                    linkedPatientRows.push(...rows);
                }
                linkedLedgersLoaded = !linkedPatientCursor;
                tbody.innerHTML = linkedTopRows + linkedPatientRows.join('');
                if (!linkedPatientRows.length) tbody.insertAdjacentHTML('beforeend', '<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--text-muted);">No patient accounts found under Sundry Debtors.</td></tr>');
                linkedLedgerMore.hidden = !linkedPatientCursor;
                linkedLedgerMore.disabled = false;
            } catch(error) {
                console.error('Error loading linked ledger accounts', error);
                linkedLedgerMore.disabled = false;
                tbody.insertAdjacentHTML('beforeend', `<tr><td colspan="6" style="text-align:center;padding:18px;color:var(--danger);">Unable to load patient balances: ${escapeHtml(error.message || 'Check access and try again.')}</td></tr>`);
            }
        };

        // 2. Save New Category
        window.saveCategory = async function() {
            const input = document.getElementById('newCategoryName');
            const name = input.value.trim();
            if (saveCategoryButton.disabled) return;
            showFormError(categoryForm);
            if (!name) return showFormError(categoryForm, 'Enter a category name.');
            if (Array.from(document.getElementById('lCategory').options).some(option => option.value.trim().toLowerCase() === name.toLowerCase())) {
                return showFormError(categoryForm, 'This ledger category already exists.');
            }
            const cancelButton = categoryForm.querySelector('[data-ledger-cancel]');
            cancelButton.disabled = saveCategoryButton.disabled = true;
            saveCategoryButton.textContent = 'Saving…';

            try {
                const normalizedName = name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
                if (normalizedName.length > 100) throw new Error('Category name is too long.');
                const existing = await getDocs(collection(db, 'ledger_categories'));
                if (existing.docs.some(item => String(item.data().name || '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase() === normalizedName)) throw new Error('This ledger category already exists.');
                const categoryRef = doc(db, 'ledger_categories', 'category-' + encodeURIComponent(normalizedName));
                const [categoryId] = await reserveNextDocumentIds(db, 'ledger_categories', 'LDC', 1, window.currentUser?.role === 'admin');
                await runTransaction(db, async transaction => {
                    const snapshot = await transaction.get(categoryRef);
                    if (snapshot.exists()) throw new Error('This ledger category already exists.');
                    transaction.set(categoryRef, { name, normalizedName, categoryId });
                });
                await window.loadCategories();
                categoryEditor.close();
                alert(`Category '${name}' added successfully: ${categoryId}`);
            } catch (error) {
                console.error(error);
                showFormError(categoryForm, error.message || 'Failed to add category.');
            } finally {
                cancelButton.disabled = saveCategoryButton.disabled = false;
                saveCategoryButton.textContent = 'Save Category';
            }
        };

        // 3. Load Ledgers & Auto-generate Ledger No.
        window.loadLedgers = async function() {
            const tbody = document.getElementById('ledgerTableBody');
            try {
                const snap = await getDocs(collection(db, "ledgers"));
                tbody.innerHTML = '';
                window.ledgerDataCache = {};
                
                try {
                    nextLedgerNo = await getNextDocumentIdPreview(
                        db, 'ledgers', 'LDR', window.currentUser?.role === 'admin'
                    );
                    if (!ledgerDocId.value) ledgerNoInput.value = nextLedgerNo;
                } catch (error) {
                    console.error('Unable to preview the next ledger number:', error);
                }

                if(snap.empty) {
                    tbody.innerHTML = '<tr><td colspan="6" class="ledger-empty">No ledgers found.</td></tr>';
                    return;
                }

                let arr = [];
                snap.forEach(d => arr.push({ id: d.id, ...d.data() }));
                // Sort by Ledger No
                arr.sort((a, b) => (a.ledgerNo || '').localeCompare(b.ledgerNo || ''));

                arr.forEach(data => {
                    window.ledgerDataCache[data.id] = data;
                    
                    const badgeClass = data.opType === 'Dr' ? 'badge-dr' : 'badge-cr';
                    const balHtml = data.opAmt > 0 ? `<span class="badge ${badgeClass}">${data.opType} ${Number(data.opAmt).toFixed(2)}</span>` : '<span style="color: var(--text-muted); font-size: var(--font-xs);">Nil</span>';

                    const tr = document.createElement('tr');
                    tr.className = "ledger-row";
                    tr.setAttribute("data-search", `${data.ledgerNo} ${data.name} ${data.category} ${data.otherInfo}`.toLowerCase());

                    tr.innerHTML = `
                        <td><strong>${escapeHtml(data.ledgerNo)}</strong></td>
                        <td><strong style="color: var(--primary);">${escapeHtml(data.name)}</strong></td>
                        <td><span class="badge badge-cat">${escapeHtml(data.category)}</span></td>
                        <td>${balHtml}</td>
                        <td><span style="font-size: var(--font-xs); color: var(--secondary); display: block; max-width: 250px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${escapeHtml(data.otherInfo || '')}">${escapeHtml(data.otherInfo || '--')}</span></td>
                        <td class="ledger-row-actions">
                            <button type="button" class="btn btn-outline ledger-edit" aria-label="Edit ledger" title="Edit ledger">
                                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 3 5 5M4 20l4-1 13-13-4-4L4 15z"/></svg>
                            </button>
                            <button type="button" class="btn btn-outline ledger-delete" aria-label="Delete ledger" title="Delete ledger">
                                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 10v7M14 10v7"/></svg>
                            </button>
                        </td>
                    `;
                    tr.querySelector('.ledger-edit').addEventListener('click', () => window.editLedger(data.id));
                    tr.querySelector('.ledger-delete').addEventListener('click', () => window.deleteLedger(data.id));
                    tbody.appendChild(tr);
                });

            } catch (error) { console.error("Error loading ledgers", error); }
        };

        // 4. Save Ledger
        window.saveLedger = async function() {
            const docId = ledgerDocId.value;
            const name = document.getElementById('lName').value.trim();
            const category = document.getElementById('lCategory').value;
            const opType = document.getElementById('lOpType').value;
            const opAmt = Number(document.getElementById('lOpAmt').value || 0);
            const otherInfo = document.getElementById('lOtherInfo').value.trim();
            
            if (saveLedgerButton.disabled) return;
            showFormError(ledgerForm);
            if (!name || !category) return showFormError(ledgerForm, 'Fill in the required fields.');
            if (!Number.isFinite(opAmt) || opAmt < 0) return showFormError(ledgerForm, 'Enter a valid non-negative opening balance.');

            const cancelButton = ledgerForm.querySelector('[data-ledger-cancel]');
            cancelButton.disabled = saveLedgerButton.disabled = true;
            saveLedgerButton.textContent = 'Saving…';

            const payload = {
                ledgerNo: window.ledgerDataCache[docId]?.ledgerNo,
                name: name,
                category: category,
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
                    await addDoc(collection(db, "ledgers"), payload);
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
            alert(docId ? 'Ledger updated!' : 'New ledger saved!');
            await window.loadLedgers();
        };

        // 5. Edit / Delete / Reset / Filter
        window.editLedger = function(id) {
            const data = window.ledgerDataCache[id];
            if(!data) return;
            ledgerDocId.value = id;
            document.getElementById('lNo').value = data.ledgerNo;
            document.getElementById('lName').value = data.name;
            document.getElementById('lCategory').value = data.category;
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

        window.filterLedgers = function() {
            const query = document.getElementById('searchLedger').value.toLowerCase();
            const rows = document.querySelectorAll('#ledger-module .ledger-row');
            rows.forEach(row => {
                const txt = row.getAttribute('data-search') || '';
                row.style.display = txt.includes(query) ? '' : 'none';
            });
        };

        // Bootstrap Module
        window.loadCategories();
        window.loadLedgers();
        const ledgerView = document.getElementById('ledger-module')?.closest('.view-section');
        const loadLinkedLedgersWhenVisible = () => {
            if (ledgerView?.classList.contains('active')) void window.loadLinkedLedgers();
        };
        const ledgerViewObserver = ledgerView && new MutationObserver(loadLinkedLedgersWhenVisible);
        ledgerViewObserver?.observe(ledgerView, { attributes: true, attributeFilter: ['class'] });
        loadLinkedLedgersWhenVisible();
        window.addEventListener('care:transactions-changed', () => {
            linkedLedgersLoaded = false;
            loadLinkedLedgersWhenVisible();
        });
