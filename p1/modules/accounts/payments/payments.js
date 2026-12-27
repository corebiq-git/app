import { db } from "../../../js/firebase-config.js";
import { resolveRegisteredBranchId, readBranches } from '../../../js/firebase-reads.js';
        import { readTransactionTypePage, readTransactionTypeTotals } from '../../../js/transaction-queries.js';
        import { normalizeDateKey } from '../../../js/date-utils.js';
        import { reserveNextDocumentIds } from "../../../js/document-ids.js";
        import { updateDoc, deleteDoc, doc, setDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

        const formatVoucherTotal = value => window.formatCorebiqCurrency ? window.formatCorebiqCurrency(value) : `${String.fromCharCode(8377)}${(Number(value) || 0).toFixed(2)}`;

        window.txnDataCache = {};
        window.allBranchesStringTxn = "";

        document.getElementById("txnDate").value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
        const paymentsToday = document.getElementById('filterTxnDateTo').value || new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        document.getElementById('filterTxnDateFrom').value ||= paymentsToday;
        document.getElementById('filterTxnDateTo').value ||= paymentsToday;

        window.loadBranchesForTxn = async function() {
            const select = document.getElementById('txnBranch');
            if (window.currentUser && window.currentUser.role !== 'admin') {
                const userBranch = window.currentUser.branch;
                select.innerHTML = `<option value="${userBranch}">${userBranch}</option>`;
                select.style.pointerEvents = 'none';
                select.style.background = 'var(--grey-med)';
                window.allBranchesStringTxn = userBranch;
                return; 
            }
            try {
                const snap = await readBranches();
                let branchList = [];
                snap.forEach(doc => { if(doc.data().name) branchList.push(doc.data().name); });
                branchList.sort();
                window.allBranchesStringTxn = branchList.join(" | ");
                select.innerHTML = '<option value="">Select Branch</option>';
                branchList.forEach(bName => {
                    const option = document.createElement('option');
                    option.value = bName; option.text = bName; select.appendChild(option);
                });
            } catch(e) { select.innerHTML = '<option value="Main Branch">Main Branch</option>'; }
        };
        window.loadBranchesForTxn();

        let voucherCursor = null, voucherHasMore = false, voucherRequest = 0;
        window.loadTransactions = async function(loadMore = false) {
            const tableBody = document.getElementById('txnTableBody');
            const request = ++voucherRequest;
            if (!loadMore) { voucherCursor = null; voucherHasMore = false; tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:20px;">Loading payment vouchers...</td></tr>'; }
            try {
                const from = document.getElementById('filterTxnDateFrom').value, to = document.getElementById('filterTxnDateTo').value;
                if (!from || !to || from > to) throw new Error('Choose a valid date range to load payment vouchers.');
                const selected = document.getElementById('filterTxnType').value;
                const types = selected ? [selected === 'payment' ? 'Payment' : 'Expense'] : ['Payment', 'Expense'];
                const branch = window.currentUser?.role === 'admin' ? '' : window.currentUser?.branch;
                const [totals, page] = await Promise.all([
                    loadMore ? Promise.resolve(null) : readTransactionTypeTotals({ from, to, branch, types, excludeLinkedPayroll: false }),
                    readTransactionTypePage({ from, to, branch, types, pageSize:50, cursor:loadMore ? voucherCursor : null })
                ]);
                if (request !== voucherRequest) return;
                if (!loadMore) {
                    const payments = totals.Payment?.amount || 0, expenses = totals.Expense?.amount || 0;
                    document.getElementById('ledgerTotalPayments').innerText = formatVoucherTotal(payments);
                    document.getElementById('ledgerTotalExpenses').innerText = formatVoucherTotal(expenses);
                    document.getElementById('ledgerTotalOut').innerText = formatVoucherTotal(payments + expenses);
                    window.txnDataCache = {}; tableBody.innerHTML = '';
                }
                const txnList = page.docs.map(d => ({ id:d.id, data:d.data() }));
                voucherCursor = page.nextCursor; voucherHasMore = page.hasMore;
                txnList.forEach((item) => {
                    const data = item.data;
                    const docId = item.id; 
                    window.txnDataCache[docId] = data;
                    
                    let typeBadge = data.type === 'Payment' ? '<span class="badge badge-payment">Payment</span>' : '<span class="badge badge-expense">Expense</span>';
                    let amountHtml = `<strong style="color: var(--danger);">- ₹${data.cashOut || 0}</strong>`;

                    const tr = document.createElement('tr');
                    tr.dataset.recordId = data.txnId || docId;
                    tr.setAttribute("data-type", data.type.toLowerCase());
                    tr.setAttribute("data-date", data.date);
                    tr.setAttribute("data-search", `${data.name} ${data.txnId} ${data.notes} ${data.ref}`.toLowerCase());

                    tr.innerHTML = `
                        <td data-label="Date/ID"><strong>${data.date}</strong><br><span style="font-size:var(--font-size-11px); color:var(--text-muted);">${data.txnId || '--'}</span></td>
                        <td data-label="Payee"><strong>${data.name}</strong></td>
                        <td data-label="Branch"><span style="font-size:var(--font-xs); color:var(--primary); font-weight:600;">${data.branch || 'Unassigned'}</span></td>
                        <td data-label="Type">${typeBadge}<br><span style="font-size:var(--font-xs); color:var(--text-muted);">${data.mode}</span></td>
                        <td data-label="Notes"><span style="font-size:var(--font-xs);">Ref: ${data.ref || '--'}</span><br><span style="font-size:var(--font-xs); color:var(--secondary);">${data.notes}</span></td>
                        <td data-label="Amount">${amountHtml}</td>
                        <td class="no-print" data-label="Actions" style="text-align: right;">
                            <div style="display:flex; gap: 8px; align-items:center; justify-content: flex-end;">
                                <span class="material-symbols-rounded" style="color: var(--primary); cursor: pointer; font-size: var(--font-size-20px);" title="Print Voucher" onclick="window.printVoucher('${data.txnId}', '${data.name}', '${data.date}', '${data.type}', '${data.mode}', '${data.cashOut}', '${data.notes}')">receipt_long</span>
                                <span class="material-symbols-rounded" style="color: var(--secondary); cursor: pointer; font-size: var(--font-lg);" title="Edit" onclick="window.editTxn('${docId}')">edit</span>
                                <span class="material-symbols-rounded" style="color: var(--danger); cursor: pointer; font-size: var(--font-lg);" title="Delete" onclick="window.deleteTxn('${docId}')">delete</span>
                            </div>
                        </td>
                    `;
                    tableBody.appendChild(tr);
                });
                if (!txnList.length && !tableBody.querySelector('tr')) tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:20px; color:var(--text-muted);">No matching vouchers.</td></tr>';
                const more = document.getElementById('paymentsLoadMore'); if (more) more.hidden = !voucherHasMore;
                const status = document.getElementById('paymentsPageStatus'); if (status) status.textContent = voucherHasMore ? 'Showing this page. Load more to continue.' : 'All matching records loaded.';
            } catch (error) { console.error("Firebase Read Error:", error); if (!loadMore) tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:20px;">${error.message}</td></tr>`; }
        };

        window.loadTransactions();
        document.getElementById('paymentsLoadMore')?.addEventListener('click', () => window.loadTransactions(true));

        window.filterTxnTable = function() {
            const typeQuery = document.getElementById("filterTxnType").value.toLowerCase();
            const dateFromQuery = document.getElementById("filterTxnDateFrom").value;
            const dateToQuery = document.getElementById("filterTxnDateTo").value;
            const textQuery = document.getElementById("txnSearchInput").value.toLowerCase();
            const trs = document.getElementById("txnTableBody").getElementsByTagName("tr");

            for (let i = 0; i < trs.length; i++) {
                if (trs[i].cells.length === 1) continue; 
                const rowType = trs[i].getAttribute("data-type");
                const rowDate = trs[i].getAttribute("data-date");
                const rowSearch = trs[i].getAttribute("data-search");

                let show = true;
                if (typeQuery && rowType !== typeQuery) show = false;
                if (dateFromQuery && rowDate < dateFromQuery) show = false;
                if (dateToQuery && rowDate > dateToQuery) show = false;
                if (textQuery && rowSearch.indexOf(textQuery) === -1) show = false;
                trs[i].style.display = show ? "" : "none";
            }
        }

        document.getElementById('filterTxnDateFrom').addEventListener('change', () => window.loadTransactions());
        document.getElementById('filterTxnDateTo').addEventListener('change', () => window.loadTransactions());

        window.clearTxnFilters = function() {
            document.getElementById("filterTxnDateFrom").value = paymentsToday;
            document.getElementById("filterTxnDateTo").value = paymentsToday;
            document.getElementById("filterTxnType").value = "";
            document.getElementById("txnSearchInput").value = "";
            window.loadTransactions();
        }

        window.printVoucher = function(txnId, name, date, type, mode, amount, notes) {
            const branchesText = window.allBranchesStringTxn || 'Mahe | Chokli | Panoor | Koothuparamba';
            const displayAmount = window.formatCorebiqCurrency
                ? window.formatCorebiqCurrency(amount)
                : `₹${(Number(amount) || 0).toFixed(2)}`;
            const win = window.open('', '_blank');
            win.document.write(`
                <html>
                <head><link rel="stylesheet" href="${new URL('../../../css/care-theme.css', import.meta.url).href}"><style>body{font-family:var(--font-family)}</style>
                    <title>Payment Voucher - ${txnId}</title>
                    
                </head>
                <body>
                    <div class="header-row">
                        <div class="logo-area">
                            <img src="${new URL('../../../assets/logo.png', import.meta.url)}" alt="Logo">
                            <img src="${new URL('../../../assets/name.png', import.meta.url)}" alt="STRA CARE">
                        </div>
                        <div class="company-info">
                            <strong>+91 97449 02555 | +91 90612 07871</strong><br>
                            info@stracares.in | www.stracares.in<br>
                            Branches: ${branchesText}
                        </div>
                    </div>
                    <div style="text-align: center; margin-bottom: 20px;">
                        <h2 style="margin:0; color: #EF4444; text-transform: uppercase;">Payment Voucher</h2>
                    </div>
                    <div class="row"><strong>Voucher No:</strong> ${txnId}</div>
                    <div class="row"><strong>Date:</strong> ${date}</div>
                    <div class="box">
                        <div class="row"><strong>Paid To:</strong> <span>${name}</span></div>
                        <div class="row"><strong>Payment Type:</strong> <span>${type}</span></div>
                        <div class="row"><strong>Payment Mode:</strong> <span>${mode}</span></div>
                        <div class="row" style="margin-top:10px; padding-top:10px; border-top:1px solid #eee;">
                            <strong>Particulars:</strong> <span style="text-align:right; max-width:60%;">${notes || 'N/A'}</span>
                        </div>
                    </div>
                    <div class="amt">Amount Paid: ${displayAmount}</div>
                    <div style="margin-top: 60px; display: flex; justify-content: space-between;">
                        <div>_____________________<br>Authorized Signatory</div>
                        <div>_____________________<br>Receiver's Signature</div>
                    </div>
                    <div class="footer-text">Generated by COREBIQ</div>
                    <script>window.onload = function() { window.print(); }<\/script>
                </body>
                </html>
            `);
            win.document.close();
        }

        window.editTxn = function(docId) {
            const data = window.txnDataCache[docId];
            if(!data) return;
            document.getElementById('txnDocId').value = docId; 
            document.getElementById('txnIdDisplay').value = data.txnId; 
            document.getElementById('txnDate').value = data.date || '';
            document.getElementById('txnType').value = data.type || 'Payment';
            document.getElementById('patientName').value = data.name || '';
            document.getElementById('txnBranch').value = data.branch || '';
            document.getElementById('txnMode').value = data.mode || 'Cash';
            document.getElementById('txnRef').value = data.ref || '';
            document.getElementById('txnCashOut').value = data.cashOut || '';
            document.getElementById('txnNotes').value = data.notes || '';
            
            document.getElementById('saveTxnBtn').innerText = "Update Payment";
            const mc = document.getElementById('main-content');
            if (!voucherEditor.open) voucherEditor.showModal();
        }

        window.deleteTxn = async function(docId) {
            if(await (window.careConfirm ?? window.confirm.bind(window))("Are you sure you want to permanently delete this payment voucher?")) {
                try {
                    await deleteDoc(doc(db, "transactions", docId));
                    alert("Voucher deleted.");
                    window.loadTransactions();
                } catch(e) { alert("Error deleting transaction."); }
            }
        }

        window.resetTxnForm = function() {
            document.getElementById('transaction-form').reset();
            document.getElementById('txnDocId').value = ''; 
            document.getElementById('txnIdDisplay').value = 'Auto-Generated'; 
            document.getElementById('txnDate').value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
            document.getElementById('saveTxnBtn').innerText = "Save Payment";
            if (window.currentUser && window.currentUser.role !== 'admin') {
                document.getElementById('txnBranch').value = window.currentUser.branch;
            }
        }

        window.saveTransaction = async function() {
            const saveBtn = document.getElementById('saveTxnBtn');
            if (saveBtn.disabled) return;
            const docId = document.getElementById('txnDocId').value; 
            
            const date = document.getElementById('txnDate').value;
            const type = document.getElementById('txnType').value;
            const branch = document.getElementById('txnBranch').value;
            const name = document.getElementById('patientName').value;
            const mode = document.getElementById('txnMode').value;
            const ref = document.getElementById('txnRef').value;
            const cashOut = document.getElementById('txnCashOut').value || 0;
            const notes = document.getElementById('txnNotes').value;

            if (!name || !date || !type || !branch || !cashOut) return alert("Required fields missing! Ensure amount is entered.");

            let branchId;
            try { branchId = await resolveRegisteredBranchId(branch); }
            catch (error) { return alert(error.message); }
            saveBtn.innerText = "Saving...";
            saveBtn.disabled = true;

            const payload = {
                date: date,
                dateKey: normalizeDateKey(date),
                type: type,
                branch: branch,
                branchId,
                mobile: "", // Not typically needed for vendor payments, but keeping field for schema consistency
                mobileKey: "",
                name: name,
                mode: mode,
                ref: ref,
                cashIn: 0, // Enforce 0 for payments out
                cashOut: parseFloat(cashOut),
                notes: notes,
                updatedAt: new Date()
            };

            try {
                if(docId) {
                    payload.id = docId;
                    payload.txnId = docId;
                    await updateDoc(doc(db, "transactions", docId), payload);
                    alert(`Payment updated successfully!\nPayment ID: ${docId}`);
                } else {
                    const now = new Date();
                    const [transactionId] = await reserveNextDocumentIds(
                        db, 'transactions', 'TRA', 1, window.currentUser?.role === 'admin'
                    );
                    payload.id = transactionId;
                    payload.txnId = transactionId;
                    payload.createdAt = now;
                    
                    await setDoc(doc(db, 'transactions', transactionId), payload);
                    alert(`Payment saved successfully!\nPayment ID: ${transactionId}`);
                }
                window.resetTxnForm();
                voucherEditor.close();
                window.loadTransactions();
            } catch (error) { console.error(error); alert("Failed to save."); }
            saveBtn.innerText = "Save Payment";
            saveBtn.disabled = false;
        }

const voucherEditor = document.querySelector('#transaction-module #payments-editor');
const voucherSave = voucherEditor.querySelector('#saveTxnBtn');
const cancelVoucher = () => { if (!voucherSave.disabled) { window.resetTxnForm(); voucherEditor.close(); } };
voucherEditor.addEventListener('cancel', e => { e.preventDefault(); cancelVoucher(); });
voucherEditor.querySelector('#payments-close').addEventListener('click', cancelVoucher);
voucherEditor.querySelector('#payments-cancel').addEventListener('click', cancelVoucher);
document.querySelector('#transaction-module #payments-add').addEventListener('click', () => { if (!voucherSave.disabled) { window.resetTxnForm(); if (!voucherEditor.open) voucherEditor.showModal(); } });
