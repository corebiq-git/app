import { printLegacyReceipt } from '../../../js/legacy-receipt-print.js';
import { normalizeDateKey, normalizeMobileKey } from '../../../js/date-utils.js';
import { formatDisplayDate } from '../../../js/date-utils.js';
import { getDocsPaged, readBranches, sharedRead } from '../../../js/firebase-reads.js';
import { readLedgerTransactions } from "../../../js/ledger-view.js";
import { readTransactionPage } from '../../../js/transaction-queries.js';
import { auth, db } from "../../../js/firebase-config.js";
        import { reserveNextDocumentIds } from "../../../js/document-ids.js";
        import { collection, query, where, getDocs, getAggregateFromServer, sum, count, deleteDoc, doc, runTransaction, orderBy, documentId, startAfter, limit } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

        window.txnDataCache = {};
        window.allBranchesStringTxn = "";
        const escapeTxnHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[character]);

        window.openTransactionReceiptTemplate = function(transaction) {
            const receiptWindow = window.open(new URL('../../templates/template-receipt/template-receipt.html', import.meta.url), '_blank');
            if (!receiptWindow) {
                alert('The receipt template was blocked. Allow pop-ups for this site and try again.');
                return;
            }

            let receiptReadyTimeout;
            const cleanupReceiptReady = () => {
                clearTimeout(receiptReadyTimeout);
                window.removeEventListener('message', handleReceiptReady);
            };
            const handleReceiptReady = event => {
                if (
                    event.origin !== window.location.origin ||
                    event.source !== receiptWindow ||
                    event.data?.type !== 'corebiq:receipt:ready'
                ) return;

                cleanupReceiptReady();
                receiptWindow.postMessage({
                    type: 'corebiq:receipt:data',
                    payload: {
                        receiptNumber: transaction.txnId || transaction.id || '',
                        date: transaction.date || '',
                        name: transaction.name || '',
                        mobile: transaction.mobile || '',
                        amount: Number(transaction.cashIn) || 0,
                        paymentMethod: transaction.mode || '',
                        purpose: transaction.ref || transaction.notes || 'Payment received',
                        notes: transaction.notes || ''
                    }
                }, window.location.origin);
            };

            window.addEventListener('message', handleReceiptReady);
            receiptReadyTimeout = setTimeout(cleanupReceiptReady, 30000);
        };

        document.getElementById('txnTableBody')?.addEventListener('click', event => {
            const button = event.target.closest('[data-receipt-id]');
            if (!button) return;
            const transaction = window.txnDataCache[button.dataset.receiptId];
            if (!transaction) {
                alert('Transaction details are unavailable. Reload the transaction list and try again.');
                return;
            }
            if (String(transaction.type || '').toLowerCase() === 'receipt') {
                window.openTransactionReceiptTemplate({ ...transaction, id: button.dataset.receiptId });
                return;
            }
            window.printReceipt(
                transaction.txnId,
                transaction.name,
                transaction.date,
                transaction.type,
                transaction.mode,
                transaction.cashIn,
                transaction.cashOut
            );
        });

        const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
        document.getElementById("txnDate").value = today;
        document.getElementById("filterTxnDateFrom").value = today;
        document.getElementById("filterTxnDateTo").value = today;
function txnTodayISO(){const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
let selectedTransactionDate=today;
function transactionDateFromKey(key){return new Date(key+'T12:00:00');}
function renderTransactionWeek(){
  const selectedDate=transactionDateFromKey(selectedTransactionDate);
  const weekStart=new Date(selectedDate);
  weekStart.setDate(weekStart.getDate()-((weekStart.getDay()+6)%7));
  const weekEnd=new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate()+6);
  const label=document.getElementById('transactionWeekLabel');
  const days=document.getElementById('transactionWeekDays');
  if(!label||!days)return;
  const dateLabel = formatDisplayDate;
  const endYear=String(weekEnd.getFullYear()).slice(-2);
  if(weekStart.getFullYear()===weekEnd.getFullYear()){
    label.textContent=weekStart.getMonth()===weekEnd.getMonth()
      ? `${weekStart.getDate()}–${weekEnd.getDate()} ${weekEnd.toLocaleDateString('en-IN',{month:'short'})} '${endYear}`
      : `${dateLabel(weekStart)}–${dateLabel(weekEnd)} '${endYear}`;
  }else{
    label.textContent=`${dateLabel(weekStart)} '${String(weekStart.getFullYear()).slice(-2)}–${dateLabel(weekEnd)} '${endYear}`;
  }
  days.replaceChildren();
  for(let index=0;index<7;index++){
    const date=new Date(weekStart);
    date.setDate(weekStart.getDate()+index);
    const dateKey=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
    const button=document.createElement('button');
    button.type='button';
    button.className='dashboard-week-day';
    if(dateKey===txnTodayISO())button.classList.add('dashboard-week-day-today');
    button.setAttribute('aria-pressed',String(dateKey===selectedTransactionDate));
    button.setAttribute('aria-label',date.toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'}));
    const dayName=document.createElement('span');
    dayName.className='dashboard-week-day-name';
    dayName.textContent=date.toLocaleDateString('en-IN',{weekday:'short'});
    const dayNumber=document.createElement('span');
    dayNumber.className='dashboard-week-day-number';
    dayNumber.textContent=String(date.getDate());
    const year=document.createElement('span');
    year.className='dashboard-week-day-year';
    year.textContent=`'${String(date.getFullYear()).slice(-2)}`;
    button.append(dayName,dayNumber,year);
    button.addEventListener('click',()=>{
      selectedTransactionDate=dateKey;
      document.getElementById('filterTxnDateFrom').value=dateKey;
      document.getElementById('filterTxnDateTo').value=dateKey;
      renderTransactionWeek();
      window.loadTransactions();
    });
    days.appendChild(button);
  }
}
function shiftTransactionWeek(days){
  const date=transactionDateFromKey(selectedTransactionDate);
  date.setDate(date.getDate()+days);
  selectedTransactionDate=`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  document.getElementById('filterTxnDateFrom').value=selectedTransactionDate;
  document.getElementById('filterTxnDateTo').value=selectedTransactionDate;
  renderTransactionWeek();
  window.loadTransactions();
}
document.getElementById('transactionPreviousWeek').addEventListener('click',()=>shiftTransactionWeek(-7));
document.getElementById('transactionNextWeek').addEventListener('click',()=>shiftTransactionWeek(7));
document.getElementById('transactionCurrentWeek').addEventListener('click',()=>{
  selectedTransactionDate=txnTodayISO();
  document.getElementById('filterTxnDateFrom').value=selectedTransactionDate;
  document.getElementById('filterTxnDateTo').value=selectedTransactionDate;
  renderTransactionWeek();
  window.loadTransactions();
});
renderTransactionWeek();
window.transactionDateFilterChanged=()=>{
  const from=document.getElementById('filterTxnDateFrom').value;
  if(from)selectedTransactionDate=from;
  renderTransactionWeek();
  return window.loadTransactions();
};


        window.openTxnForm = function() {
            window.resetTxnForm();
            document.getElementById('txnFormTitle').textContent = 'Log Transaction';
            document.getElementById('txnModal').classList.add('show');
        };

        window.closeTxnForm = function() {
            document.getElementById('txnModal').classList.remove('show');
            window.resetTxnForm();
        };

        // --- 0. LOAD BRANCHES (WITH RBAC) ---
        window.loadBranchesForTxn = async function() {
            const select = document.getElementById('txnBranch');
            if (window.currentUser && window.currentUser.role !== 'admin') {
                const userBranch = window.currentUser.branch;
                select.innerHTML = `<option value="${escapeTxnHtml(userBranch)}">${escapeTxnHtml(userBranch)}</option>`;
                select.disabled = true;
                window.allBranchesStringTxn = userBranch;
                return;
            }

            try {
                const snap = await readBranches();
                const branchList = [];
                snap.forEach(branchDoc => {
                    const branchName = branchDoc.data().name;
                    if (branchName) branchList.push(branchName);
                });
                branchList.sort((a, b) => a.localeCompare(b));
                window.allBranchesStringTxn = branchList.join(" | ");
                select.innerHTML = '<option value="">Select Branch</option>';
                branchList.forEach(branchName => {
                    const option = document.createElement('option');
                    option.value = branchName;
                    option.textContent = branchName;
                    select.appendChild(option);
                });
            } catch (error) {
                console.error('Could not load transaction branches:', error);
                select.innerHTML = '<option value="">Branches could not be loaded</option>';
                throw error;
            }
        };

        window.loadBranchesForTxn().catch(error => console.error('Could not initialize transaction branches:', error));

        // --- 1. AUTO-FILL PATIENT & LOAD DUE DASHBOARD ---
        window.verifyTxnMobile = async function() {
            const mobile = document.getElementById('mobileInput').value;
            const btn = document.getElementById('verifyTxnBtn');
            const dash = document.getElementById('patientSummaryDash');

            if (mobile.length !== 10) return alert("Enter 10-digit mobile number.");

            btn.innerText = "...";
            try {
                const currentUser = window.currentUser;
                if (!currentUser) throw new Error('Your account profile is not available. Please sign out and sign in again.');
                const isBranchUser = currentUser.role !== 'admin';
                const branch = String(currentUser.branch || '').trim();
                if (isBranchUser && (!branch || branch === 'Unknown')) {
                    throw new Error('Your account has no assigned branch.');
                }
                const selectedBranch = document.getElementById('txnBranch').value;
                if(!selectedBranch)throw new Error('Select a branch before looking up patient dues.');
                const patientMatches = await getDocsPaged(collection(db, 'patients'), [where('branch', '==', selectedBranch), where('mobile', '==', mobile)]);
                const scopedPatients = patientMatches.docs;
                if (scopedPatients.length > 1) {
                    dash.style.display = 'none';
                    throw new Error('Multiple patients share this mobile number in the selected branch. Verify the patient before collecting dues.');
                }
                const patient = scopedPatients[0];
                if (patient) {
                    document.getElementById('patientName').value = patient.data().name;
                } else {
                    alert("No patient found. Type name manually.");
                    dash.style.display = 'none';
                }

                if(patient) {
                    const transactionBase=collection(db,'transactions');
                    const patientScope=[where('branch','==',selectedBranch),where('patientId','==',patient.id)];
                    const mobileScope=[where('branch','==',selectedBranch),where('mobile','==',mobile)];
                    const [allMobileCount,verifiedMobileCount,linkedPayrollCount]=await Promise.all([
                        getAggregateFromServer(query(transactionBase,...mobileScope),{records:count()}),
                        getAggregateFromServer(query(transactionBase,...mobileScope,where('patientId','==',patient.id)),{records:count()}),
                        getAggregateFromServer(query(transactionBase,...patientScope,where('linkedPayrollId','>', '')),{records:count()})
                    ]);
                    let tBilled=0,tPaid=0,hasHistory=false;
                    if(allMobileCount.data().records===verifiedMobileCount.data().records&&linkedPayrollCount.data().records===0){
                        const [sales,receipts]=await Promise.all([
                            getAggregateFromServer(query(transactionBase,...patientScope,where('type','==','Sales')),{amount:sum('cashOut'),records:count()}),
                            getAggregateFromServer(query(transactionBase,...patientScope,where('type','==','Receipt')),{amount:sum('cashIn'),records:count()})
                        ]);
                        tBilled=Number(sales.data().amount)||0;
                        tPaid=Number(receipts.data().amount)||0;
                        hasHistory=sales.data().records+receipts.data().records>0;
                    }else{
                        // Until all legacy mobile-based rows have a verified patientId, preserve the reconciliation guard.
                        const [mobileHistory,identityHistory]=await Promise.all([
                            getDocsPaged(transactionBase,mobileScope),
                            getDocsPaged(transactionBase,patientScope)
                        ]);
                        const merged=new Map(mobileHistory.docs.map(entry=>[entry.id,entry]));
                        identityHistory.docs.forEach(entry=>merged.set(entry.id,entry));
                        const history=[...merged.values()].filter(entry=>entry.data().branch===selectedBranch&&(!entry.data().patientId||entry.data().patientId===patient.id));
                        if(history.some(entry=>!entry.data().patientId&&['Sales','Receipt'].includes(entry.data().type)&&!entry.data().linkedPayrollId)){
                            dash.style.display='none';
                            throw new Error('Historical transactions without a verified patient ID require reconciliation before automatic due collection.');
                        }
                        history.forEach(entry=>{
                            const record=entry.data();if(record.linkedPayrollId)return;
                            if(record.type==='Sales')tBilled+=parseFloat(record.cashOut)||0;
                            if(record.type==='Receipt')tPaid+=parseFloat(record.cashIn)||0;
                        });
                        hasHistory=history.length>0;
                    }
                    if(hasHistory) {

                    const tPending = tBilled - tPaid;

                    document.getElementById('dashTotalBilled').innerText = `₹${tBilled.toFixed(2)}`;
                    document.getElementById('dashTotalPaid').innerText = `₹${tPaid.toFixed(2)}`;
                    document.getElementById('dashTotalPending').innerText = `₹${tPending.toFixed(2)}`;

                    // Auto-fill form to clear dues
                    if(tPending > 0) {
                        document.getElementById('txnType').value = 'Receipt';
                        document.getElementById('txnCashIn').value = tPending.toFixed(2);
                        document.getElementById('txnCashOut').value = '';
                        document.getElementById('txnNotes').value = "Clearing pending dues";
                    }

                    dash.style.display = 'flex';
                    } else {
                    dash.style.display = 'none';
                    }
                } else {
                    dash.style.display = 'none';
                }

            } catch(error) {
                console.error('Transaction lookup failed:', error);
                alert(error.message || 'Could not search patient transactions.');
            }
            btn.innerText = "Search";
        }

        // --- 2. LOAD TRANSACTIONS (WITH RBAC) ---
        let transactionLoadId = 0, transactionCursor = null, transactionHasMore = false;
        window.loadTransactions = async function(loadMore = false) {
            const tableBody = document.getElementById('txnTableBody');
            const loadId = ++transactionLoadId;
            const fromDate = document.getElementById('filterTxnDateFrom').value;
            const toDate = document.getElementById('filterTxnDateTo').value;
            if (!loadMore) tableBody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding: 20px;">Loading transactions...</td></tr>';
            const moreButton=document.getElementById('loadMoreTransactions');if(moreButton)moreButton.disabled=true;

            try {
                const currentUser = window.currentUser;
                if (!currentUser) throw new Error('Your account profile is not available. Please sign out and sign in again.');
                const isBranchUser = currentUser.role !== 'admin';
                const constraints = [];
                let branch = '';
                // Reuse the same branch directory snapshot for validating the selected
                // filter and rendering its options; never query it twice in one load.
                let adminBranchesSnapshot = null;
                if (isBranchUser) {
                    branch = String(currentUser.branch || '').trim();
                    if (!branch || branch === 'Unknown') throw new Error('Your account has no assigned branch.');
                    constraints.push(where("branch", "==", branch));
                } else {
                    const selectedBranch = document.getElementById('filterTxnBranch').value;
                    if (selectedBranch) {
                        adminBranchesSnapshot = await readBranches(true);
                        branch = adminBranchesSnapshot.docs.map(item => String(item.data().name || '').trim())
                            .find(name => name.toLowerCase() === selectedBranch.toLowerCase()) || '';
                        if (!branch) throw new Error('Selected branch is no longer available. Refresh the branch list.');
                        constraints.push(where('branch', '==', branch));
                    }
                }
                let querySnapshot;
                if (!fromDate && !toDate) {
                    if (!loadMore) { transactionCursor=null; transactionHasMore=false; }
                    const pageQuery=query(collection(db,'transactions'),...constraints,orderBy(documentId(),'desc'),limit(100),...(loadMore&&transactionCursor?[startAfter(transactionCursor)]:[]));
                    querySnapshot=await getDocs(pageQuery);
                    if(loadId!==transactionLoadId)return;
                    if(querySnapshot.docs.length)transactionCursor=querySnapshot.docs[querySnapshot.docs.length-1];
                    transactionHasMore=querySnapshot.size===100;
                } else {
                  if (!fromDate || !toDate) throw new Error('Choose both a start and end date, or clear both dates.');
                  if (!loadMore) { transactionCursor=null; transactionHasMore=false; }
                  const page = await readTransactionPage({ from: fromDate, to: toDate, branch,
                    pageSize: 100, cursor: loadMore ? transactionCursor : null });
                  transactionCursor = page.nextCursor;
                  transactionHasMore = page.hasMore;
                  querySnapshot = { docs: page.records.map(record => ({ id: record.documentId, data: () => record })),
                    empty: page.records.length === 0, size: page.records.length };
                }
                if (loadId !== transactionLoadId) return;
                if(!loadMore)tableBody.innerHTML = '';
                if(!loadMore)window.txnDataCache = {};
                const branchFilter = document.getElementById('filterTxnBranch');
                const selectedBranch = branchFilter.value;
                if(!loadMore)branchFilter.innerHTML = '<option value="">All Branches</option>';
                let txnList = querySnapshot.docs.map(transactionDoc => ({
                    id: transactionDoc.id,
                    data: transactionDoc.data()
                }));
                if (!loadMore && currentUser.role === 'admin') {
                    adminBranchesSnapshot ??= await readBranches(true);
                    const branchNames = adminBranchesSnapshot.docs.map(item => String(item.data().name || '').trim()).filter(Boolean);
                    branchFilter.innerHTML = '<option value="">All Branches</option>';
                    branchNames.forEach(name => {
                        const option = document.createElement('option'); option.value = name; option.textContent = name;
                        branchFilter.appendChild(option);
                    });
                    branchFilter.value = branchNames.find(name => name.toLowerCase() === selectedBranch.toLowerCase()) || '';
                }

                txnList.sort((a, b) => new Date(b.data.date || 0) - new Date(a.data.date || 0));
                if (!txnList.length) {
                    tableBody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:20px; color:var(--text-muted);">${querySnapshot.empty ? 'No transactions for this date or branch. Choose Last 30 Days to view history.' : 'No transactions match the selected date range.'}</td></tr>`;
                    return;
                }

                txnList.forEach((item) => {
                    const data = item.data;
                    const docId = item.id;
                    window.txnDataCache[docId] = data;

                    let typeBadge = '';
                    if(data.type === 'Sales') typeBadge = '<span class="badge badge-sales">Sales</span>';
                    else if(data.type === 'Expense' || data.type === 'Payment') typeBadge = `<span class="badge badge-expense">${data.type}</span>`;
                    else typeBadge = `<span class="badge badge-receipt">${data.type}</span>`;

                    let amountHtml = '';
                    if(data.cashIn > 0) amountHtml += `<strong style="color: var(--success);">+ ₹${data.cashIn}</strong><br>`;
                    if(data.cashOut > 0) amountHtml += `<strong style="color: var(--danger);">- ₹${data.cashOut}</strong>`;

                    const receiptAmount = window.formatCorebiqCurrency
                        ? window.formatCorebiqCurrency(data.cashIn || data.cashOut)
                        : `₹${data.cashIn || data.cashOut}`;
                    const waText = encodeURIComponent(`Hello ${data.name}, your payment receipt for ${receiptAmount} has been successfully processed at STRA CARE. Thank you!`);

                    const tr = document.createElement('tr');
                    tr.dataset.recordId = data.txnId || docId;
                    tr.setAttribute("data-type", data.type.toLowerCase());
                    tr.setAttribute("data-date", data.date);
                    tr.setAttribute("data-search", `${data.name} ${data.mobile} ${data.txnId} ${data.invoiceNo || (data.linkedAptId ? `INV-${data.linkedAptId}` : '')} ${data.linkedAptId || ''} ${data.ref}`.toLowerCase());
                    tr.dataset.branch = String(data.branch || '').toLowerCase();
                    tr.dataset.mode = String(data.mode || '').toLowerCase();
                    tr.dataset.name = String(data.name || '').toLowerCase();
                    tr.dataset.amount = String(Math.max(Number(data.cashIn) || 0, Number(data.cashOut) || 0));

                    tr.innerHTML = `
                        <td data-label="Date/ID"><strong>${escapeTxnHtml(data.date || '—')}</strong><br><span style="font-size:var(--font-size-11px);color:var(--text-muted)">${escapeTxnHtml(data.txnId || '--')}</span>${data.invoiceNo || data.linkedAptId ? `<br><span style="font-size:var(--font-size-11px);color:var(--primary);font-weight:600">${escapeTxnHtml(data.invoiceNo || `INV-${data.linkedAptId}`)}</span>` : ''}</td>
                        <td data-label="Ledger">
                            <strong>${data.name}</strong><br><span style="font-size:var(--font-xs); color:var(--text-muted);">${data.mobile || '--'}</span>
                            <div class="no-print" style="margin-top: 6px;">
                                <a href="https://wa.me/91${data.mobile}?text=${waText}" class="cta-link" target="_blank" title="Send Receipt via WhatsApp"><span class="material-symbols-rounded" style="font-size: var(--font-button); color: var(--success);">chat</span></a>
                            </div>
                        </td>
                        <td data-label="Branch"><span style="font-size:var(--font-xs); color:var(--primary); font-weight:600;">${data.branch || 'Unassigned'}</span></td>
                        <td data-label="Type">${typeBadge}<br><span style="font-size:var(--font-xs); color:var(--text-muted);">${data.mode}</span></td>
                        <td data-label="Notes"><span style="font-size:var(--font-xs);">Ref: ${data.ref || '--'}</span><br><span style="font-size:var(--font-xs); color:var(--secondary);">${data.notes}</span></td>
                        <td data-label="Amount">${amountHtml}</td>
                        <td class="no-print" data-label="Actions" style="text-align: right;">
                            <div class="transaction-row-actions">
                                ${String(data.type || '').toLowerCase() === 'sales' && data.linkedAptId ? `<button type="button" class="transaction-row-action" data-appointment-invoice="${escapeTxnHtml(data.linkedAptId)}" title="Open linked appointment invoice" aria-label="Open linked appointment invoice"><span class="material-symbols-rounded">description</span></button>` : ''}
                                <button type="button" class="transaction-row-action" title="Print Statement Ledger" aria-label="Print statement ledger" onclick="window.printPatientStatement('${data.mobile}', '${data.name}')"><span class="material-symbols-rounded">account_box</span></button>
                                <button type="button" class="transaction-row-action" data-receipt-id="${escapeTxnHtml(docId)}" title="${String(data.type || '').toLowerCase() === 'receipt' ? 'Open S4 receipt template' : 'Print receipt or voucher'}" aria-label="${String(data.type || '').toLowerCase() === 'receipt' ? 'Open S4 receipt template' : 'Print receipt or voucher'}"><span class="material-symbols-rounded">receipt_long</span></button>
                                <button type="button" class="transaction-row-action" title="Edit" aria-label="Edit transaction" onclick="window.editTxn('${docId}')"><span class="material-symbols-rounded">edit</span></button>
                                <button type="button" class="transaction-row-action danger" title="Delete" aria-label="Delete transaction" onclick="window.deleteTxn('${docId}')"><span class="material-symbols-rounded">delete</span></button>
                            </div>
                        </td>
                    `;
                    tableBody.appendChild(tr);
                });
                window.filterTxnTable();
                const status=document.getElementById('transactionPageStatus');if(status)status.textContent=transactionHasMore?'Showing this page of transactions. Load more to continue.':'No more matching transactions.';
            } catch (error) {
                if (loadId !== transactionLoadId) return;
                console.error("Firebase Read Error:", error);
                tableBody.innerHTML = `<tr><td colspan="7" role="alert" style="text-align:center;padding:24px;color:var(--danger)">${escapeTxnHtml(error.message || 'Unable to load transactions.')}</td></tr>`;
            } finally {if(moreButton){moreButton.hidden=!transactionHasMore;moreButton.disabled=false}}
        };

        document.getElementById('loadMoreTransactions')?.addEventListener('click',()=>window.loadTransactions(true));

        window.loadTransactions();

        document.getElementById('txnTableBody').addEventListener('click', async event => {
            const button = event.target.closest('[data-appointment-invoice]');
            if (!button) return;
            const appointmentId = button.dataset.appointmentInvoice;
            button.disabled = true;
            try {
                if (typeof window.openInvoiceTemplate !== 'function') {
                    await window.switchView('view-appointments', null);
                    for (let attempt = 0; attempt < 40 && typeof window.openInvoiceTemplate !== 'function'; attempt++) {
                        await new Promise(resolve => setTimeout(resolve, 50));
                    }
                }
                if (typeof window.openInvoiceTemplate !== 'function') {
                    throw new Error('Appointment invoice module did not load. Please retry.');
                }
                await window.openInvoiceTemplate(appointmentId);
            } catch (error) {
                console.error('Could not open linked appointment invoice:', error);
                alert(error.message || 'Could not open the linked appointment invoice.');
            } finally {
                button.disabled = false;
            }
        });

        // --- 3. FILTERING WITH FROM / TO DATE ---
        window.filterTxnTable = function() {
            const typeQuery = document.getElementById("filterTxnType").value.toLowerCase();
            const branchQuery = document.getElementById("filterTxnBranch").value.toLowerCase();
            const modeQuery = document.getElementById("filterTxnMode").value.toLowerCase();
            const dateFromQuery = document.getElementById("filterTxnDateFrom").value;
            const dateToQuery = document.getElementById("filterTxnDateTo").value;
            const textQuery = document.getElementById("txnSearchInput").value.toLowerCase().trim();
            const sortMode = document.getElementById("sortTxnBy").value;
            const tableBody = document.getElementById("txnTableBody");
            const trs = [...tableBody.querySelectorAll('tr[data-type]')];

            const filteredRows = trs.filter(row => {
                const rowDate = row.dataset.date || '';
                return (!typeQuery || row.dataset.type === typeQuery)
                    && (!branchQuery || row.dataset.branch === branchQuery)
                    && (!modeQuery || row.dataset.mode === modeQuery)
                    && (!dateFromQuery || rowDate >= dateFromQuery)
                    && (!dateToQuery || rowDate <= dateToQuery)
                    && (!textQuery || row.dataset.search.includes(textQuery));
            });
            const compareText = (a, b, direction) => direction * a.dataset.name.localeCompare(b.dataset.name);
            filteredRows.sort((a, b) => {
                switch (sortMode) {
                    case 'oldest': return a.dataset.date.localeCompare(b.dataset.date);
                    case 'name-asc': return compareText(a, b, 1);
                    case 'name-desc': return compareText(a, b, -1);
                    case 'amount-desc': return Number(b.dataset.amount) - Number(a.dataset.amount);
                    case 'amount-asc': return Number(a.dataset.amount) - Number(b.dataset.amount);
                    default: return b.dataset.date.localeCompare(a.dataset.date);
                }
            });
            trs.forEach(row => { row.style.display = 'none'; });
            filteredRows.forEach(row => {
                row.style.display = '';
                tableBody.appendChild(row);
            });
            let emptyState = tableBody.querySelector('[data-empty-state]');
            if (!filteredRows.length) {
                if (!emptyState) {
                    emptyState = document.createElement('tr');
                    emptyState.dataset.emptyState = 'true';
                    emptyState.innerHTML = '<td colspan="7" class="empty" style="text-align:center;padding:28px;color:var(--text-muted)">No transactions match these filters.</td>';
                    tableBody.appendChild(emptyState);
                }
                emptyState.style.display = '';
            } else if (emptyState) {
                emptyState.style.display = 'none';
            }
        }

        window.transactionBranchFilterChanged = function() {
            return window.loadTransactions(false);
        };
        window.showRecentTransactions = function() {
            const todayKey=txnTodayISO();
            const start=new Date(todayKey+'T12:00:00');
            start.setDate(start.getDate()-29);
            const fromKey=[start.getFullYear(),String(start.getMonth()+1).padStart(2,'0'),String(start.getDate()).padStart(2,'0')].join('-');
            document.getElementById('filterTxnDateFrom').value=fromKey;
            document.getElementById('filterTxnDateTo').value=todayKey;
            return window.loadTransactions(false);
        };

        window.clearTxnFilters = function() {
            document.getElementById("filterTxnDateFrom").value = today;
            document.getElementById("filterTxnDateTo").value = today;
            selectedTransactionDate=txnTodayISO();
            document.getElementById("filterTxnDateFrom").value=selectedTransactionDate;
            document.getElementById("filterTxnDateTo").value=selectedTransactionDate;
            renderTransactionWeek();
            document.getElementById("filterTxnType").value = "";
            document.getElementById("filterTxnBranch").value = "";
            document.getElementById("filterTxnMode").value = "";
            document.getElementById("sortTxnBy").value = "newest";
            document.getElementById("txnSearchInput").value = "";
            window.loadTransactions();
        }

        const escapeReportHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
        })[character]);
        const formatReportMoney = value => window.formatCorebiqCurrency
            ? window.formatCorebiqCurrency(value)
            : `₹${(Number(value) || 0).toFixed(2)}`;

        let reportRecords = [];
        let reportPatients = [];
        let reportLoadId = 0;
        let reportStatus = '';

        function getPatientTxnReports(from, to) {
            const patients = new Map();
            reportRecords.forEach(({ id, data }) => {
                const type = String(data.type || '').toLowerCase();
                if (type !== 'sales' && type !== 'receipt') return;

                const name = String(data.name || 'Unknown patient').trim();
                const mobile = String(data.mobile || '').replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
                const key = JSON.stringify([mobile, name.toLowerCase().replace(/\s+/g, ' '), mobile ? '' : String(data.branch || '')]);
                if (!patients.has(key)) {
                    patients.set(key, { key, name, mobile, transactions: [], billed: 0, received: 0 });
                }
                const patient = patients.get(key);
                const transaction = { id, ...data, type: type === 'sales' ? 'Bill' : 'Receipt' };
                transaction.billAmount = type === 'sales' ? Number(data.cashOut) || 0 : 0;
                transaction.receiptAmount = type === 'receipt' ? Number(data.cashIn) || 0 : 0;
                patient.transactions.push(transaction);
            });

            return [...patients.values()].map(patient => {
                const days = getDailyPatientStatement(patient);
                const openingDays = from ? days.filter(day => day.date < from) : [];
                patient.opening = openingDays.at(-1)?.due ?? 0;
                patient.days = days.filter(day => (!from || day.date >= from) && (!to || day.date <= to));
                patient.billed = patient.days.reduce((sum, day) => sum + day.sales, 0);
                patient.received = patient.days.reduce((sum, day) => sum + day.cashReceipts + day.bankReceipts, 0);
                patient.balance = patient.days.at(-1)?.due ?? patient.opening;
                patient.period = `${from || 'Beginning'} to ${to || 'Latest'}`;
                return patient;
            }).filter(patient => patient.days.length || patient.opening !== 0)
                .sort((a, b) => a.name.localeCompare(b.name));
        }

        window.openPatientTxnReport = async function() {
            const loadId = ++reportLoadId;
            document.getElementById('patientReportModal').classList.add('show');
            document.getElementById('patientReportSearch').value = '';
            document.getElementById('patientReportFrom').value = document.getElementById('filterTxnDateFrom').value;
            document.getElementById('patientReportTo').value = document.getElementById('filterTxnDateTo').value;
            reportRecords = [];
            reportStatus = 'Loading patient statements…';
            window.renderPatientTxnReport();
            try {
                const user = window.currentUser;
                const branch = String(user?.branch || '').trim();
                if (!user || (user.role !== 'admin' && (!branch || branch === 'Unknown'))) {
                    throw new Error('Patient report requires a signed-in account with access to transactions.');
                }
                const snapshot = await readLedgerTransactions(auth.currentUser, user);
                if (loadId !== reportLoadId) return;
                reportRecords = snapshot.docs.map(entry => ({ id: entry.id, data: entry.data() }));
                reportStatus = '';
            } catch (error) {
                if (loadId !== reportLoadId) return;
                console.error('Unable to load patient statements:', error);
                reportStatus = 'Unable to load patient statements. Close and reopen the report to retry.';
            }
            window.renderPatientTxnReport();
        };

        window.closePatientTxnReport = function() {
            ++reportLoadId;
            reportRecords = [];
            reportPatients = [];
            document.getElementById('patientReportModal').classList.remove('show');
        };

        window.renderPatientTxnReport = function() {
            document.getElementById('patientReportDetail').classList.remove('show');
            const from = document.getElementById('patientReportFrom').value;
            const to = document.getElementById('patientReportTo').value;
            const status = reportStatus || (from && to && from > to ? 'From date must be on or before To date.' : '');
            document.getElementById('patientReportStatus').textContent = status;
            reportPatients = status ? [] : getPatientTxnReports(from, to);
            const search = document.getElementById('patientReportSearch').value.toLowerCase().trim();
            const patients = reportPatients.filter(patient => `${patient.name} ${patient.mobile}`.toLowerCase().includes(search));
            document.querySelectorAll('[data-summary-export]').forEach(button => button.disabled = !patients.length);
            const body = document.getElementById('patientReportBody');
            const totalBilled = patients.reduce((sum, patient) => sum + patient.billed, 0);
            const totalReceived = patients.reduce((sum, patient) => sum + patient.received, 0);
            document.getElementById('reportTotalBilled').textContent = formatReportMoney(totalBilled);
            document.getElementById('reportTotalReceived').textContent = formatReportMoney(totalReceived);
            document.getElementById('reportTotalDue').textContent = formatReportMoney(patients.reduce((sum, patient) => sum + patient.balance, 0));

            const visiblePatients = patients.filter(patient =>
                `${patient.name} ${patient.mobile}`.toLowerCase().includes(search)
            );
            if (status) {
                body.innerHTML = '';
                return;
            }
            if (!visiblePatients.length) {
                body.innerHTML = `<tr><td colspan="6" class="report-empty">${patients.length ? 'No patients match your search.' : 'No bills or receipts found in the available transaction records.'}</td></tr>`;
                return;
            }

            body.innerHTML = visiblePatients.map(patient => {
                const encodedKey = encodeURIComponent(patient.key);
                const dueColor = patient.balance > 0 ? '#DC2626' : '#059669';
                return `<tr>
                    <td><strong>${escapeReportHtml(patient.name)}</strong></td>
                    <td>${escapeReportHtml(patient.mobile || '—')}</td>
                    <td style="text-align:right">${formatReportMoney(patient.billed)}</td>
                    <td style="text-align:right;color:#059669">${formatReportMoney(patient.received)}</td>
                    <td style="text-align:right;color:${dueColor};font-weight:750">${formatReportMoney(patient.balance)}</td>
                    <td><div class="report-actions">
                        <button type="button" class="report-icon-btn" data-report-action="details" data-patient="${encodedKey}" title="View bills and receipts" aria-label="View bills and receipts for ${escapeReportHtml(patient.name)}"><span class="material-symbols-rounded">expand_more</span></button>
                        <button type="button" class="report-icon-btn whatsapp" data-report-action="whatsapp" data-patient="${encodedKey}" ${patient.mobile ? '' : 'disabled'} title="Send report via WhatsApp" aria-label="Send report via WhatsApp"><span class="material-symbols-rounded">chat</span></button>
                        <button type="button" class="report-icon-btn download" data-report-action="download" data-patient="${encodedKey}" title="Download patient CSV" aria-label="Download patient CSV"><svg viewBox="0 0 24 28" aria-hidden="true"><path d="M3 1h12l6 6v20H3z" fill="#188038"/><path d="M15 1v6h6" fill="none" stroke="white"/><text x="12" y="19" font-size="7" font-weight="700" text-anchor="middle" fill="white">CSV</text></svg></button><button type="button" class="report-icon-btn" data-report-action="pdf" data-patient="${encodedKey}" title="Download patient PDF" aria-label="Download patient PDF"><svg viewBox="0 0 24 28" aria-hidden="true"><path d="M3 1h12l6 6v20H3z" fill="#ef4444"/><path d="M15 1v6h6" fill="none" stroke="white"/><text x="12" y="19" font-size="7" font-weight="700" text-anchor="middle" fill="white">PDF</text></svg></button>
                    </div></td>
                </tr>`;
            }).join('');
        };

        function getPatientReport(key) {
            return reportPatients.find(patient => patient.key === key);
        }

        function getDailyPatientStatement(patient) {
            const dates = new Map();
            patient.transactions.forEach(transaction => {
                const date = transaction.date || '';
                if (!dates.has(date)) {
                    dates.set(date, { date, sales: 0, cashReceipts: 0, bankReceipts: 0, salesCount: 0, receiptCount: 0, particulars: [] });
                }
                const day = dates.get(date);
                if (transaction.type === 'Bill') {
                    day.sales += transaction.billAmount;
                    day.salesCount++;
                    day.particulars.push(`Invoice ${transaction.invoiceNo || (transaction.linkedAptId ? `INV-${transaction.linkedAptId}` : transaction.txnId || transaction.id)}`);
                } else {
                    const receipt = transaction.receiptAmount;
                    const paymentMode = String(transaction.mode || '').toLowerCase();
                    if (paymentMode === 'cash') day.cashReceipts += receipt;
                    else day.bankReceipts += receipt;
                    day.receiptCount++;
                    day.particulars.push(`${paymentMode === 'cash' ? 'Cash' : 'Bank'} receipt ${transaction.txnId || transaction.id}`);
                }
            });

            let due = 0;
            return [...dates.values()].sort((a, b) => a.date.localeCompare(b.date)).map(day => {
                due += day.sales - day.cashReceipts - day.bankReceipts;
                return { ...day, due };
            });
        }

        function renderPatientReportDetails(patient) {
            const detail = document.getElementById('patientReportDetail');
            const dailyStatement = patient.days;
            const rows = dailyStatement.map(day => `<tr>
                <td>${escapeReportHtml(day.date || '—')}</td>
                <td>${escapeReportHtml(day.particulars.join('; ') || 'Account activity')}</td>
                <td style="text-align:right;color:#B42318;font-weight:650">${day.sales ? formatReportMoney(day.sales) : '—'}</td>
                <td style="text-align:right;color:#067647">${day.cashReceipts ? formatReportMoney(day.cashReceipts) : '—'}</td>
                <td style="text-align:right;color:#0B1F4B">${day.bankReceipts ? formatReportMoney(day.bankReceipts) : '—'}</td>
                <td style="text-align:right;font-weight:750;color:${day.due > 0 ? '#B42318' : '#067647'}">${formatReportMoney(day.due)}</td>
            </tr>`).join('');
            const dueColor = patient.balance > 0 ? '#B42318' : '#067647';
            detail.innerHTML = `<div class="report-detail-head">
                <div><h4>${escapeReportHtml(patient.name)} · Account Statement</h4><div style="margin-top:3px;color:var(--text-muted);font-size:var(--font-xs)">Mobile: ${escapeReportHtml(patient.mobile || '—')} · ${escapeReportHtml(patient.period)}</div></div>
                <div style="text-align:right;font-size:var(--font-xs)"><div>Opening balance ${formatReportMoney(patient.opening)}</div><div>Sales ${formatReportMoney(patient.billed)} · Receipts ${formatReportMoney(patient.received)}</div><div class="report-detail-balance" style="color:${dueColor}">Closing balance ${formatReportMoney(patient.balance)}</div></div>
            </div>
            <div class="report-table-wrap"><table class="report-table">
                <thead><tr><th>Date</th><th>Particulars</th><th style="text-align:right">Sales (+)</th><th style="text-align:right">Cash Receipt (−)</th><th style="text-align:right">Bank Receipt (−)</th><th style="text-align:right">Running Balance</th></tr></thead>
                <tbody>${rows || '<tr><td colspan="6" class="report-empty">No transactions in this date range.</td></tr>'}</tbody>
                <tfoot><tr style="background:#F8FAFC;font-weight:800">
                    <td colspan="2" style="text-align:right">Closing due</td>
                    <td style="text-align:right;color:#B42318">${formatReportMoney(patient.billed)}</td>
                    <td style="text-align:right;color:#067647">${formatReportMoney(dailyStatement.reduce((sum, day) => sum + day.cashReceipts, 0))}</td>
                    <td style="text-align:right;color:#0B1F4B">${formatReportMoney(dailyStatement.reduce((sum, day) => sum + day.bankReceipts, 0))}</td>
                    <td style="text-align:right;color:${dueColor};font-size:var(--font-button)">${formatReportMoney(patient.balance)}</td>
                </tr></tfoot>
            </table></div>`;
            detail.classList.add('show');
        }


        function visibleReportPatients(){
            const search=document.getElementById('patientReportSearch').value.toLowerCase().trim();
            return reportPatients.filter(p=>`${p.name} ${p.mobile}`.toLowerCase().includes(search));
        }
        const reportAmount=n=>Number(n||0).toFixed(2);
        function reportExportRows(patient){
            if(patient)return {title:'Patient Account Statement',meta:[patient.name,'Mobile: '+(patient.mobile||'-'),patient.period,'Opening balance: INR '+reportAmount(patient.opening)],headers:['Date','Particulars','Sales','Cash receipt','Bank receipt','Balance'],rows:patient.days.map(d=>[d.date,d.particulars.join('; '),reportAmount(d.sales),reportAmount(d.cashReceipts),reportAmount(d.bankReceipts),reportAmount(d.due)]),totals:['Closing balance','',reportAmount(patient.billed),reportAmount(patient.days.reduce((a,d)=>a+d.cashReceipts,0)),reportAmount(patient.days.reduce((a,d)=>a+d.bankReceipts,0)),reportAmount(patient.balance)]};
            const p=visibleReportPatients();
            return {title:'Patient-wise Transaction Report',meta:['From: '+(document.getElementById('patientReportFrom').value||'All dates')+' To: '+(document.getElementById('patientReportTo').value||'All dates')],headers:['Patient','Mobile','Billed','Received','Closing balance'],rows:p.map(x=>[x.name,x.mobile,reportAmount(x.billed),reportAmount(x.received),reportAmount(x.balance)]),totals:['Total','',...['billed','received','balance'].map(k=>reportAmount(p.reduce((a,x)=>a+x[k],0)))]};
        }
        let reportPdfLib;
        async function exportReportPdf(patient){
            const data=reportExportRows(patient);
            try{
                if(!reportPdfLib)reportPdfLib=(async()=>{
                    for(const src of ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js','https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js'])await new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=reject;document.head.append(el);});
                })().catch(e=>{reportPdfLib=null;throw e;});
                await reportPdfLib;
                const doc=new window.jspdf.jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
                doc.setFontSize(16);doc.text(data.title,14,15);doc.setFontSize(10);
                const meta=doc.splitTextToSize(data.meta.join(' | '),265);doc.text(meta,14,23);
                doc.autoTable({startY:27+meta.length*5,head:[data.headers],body:data.rows,foot:[data.totals],showFoot:'lastPage',styles:{fontSize:9,overflow:'linebreak'},headStyles:{fillColor:[11,31,75]},footStyles:{fillColor:[235,240,245],textColor:[20,30,40]}});
                doc.save(patient?'patient-account-statement.pdf':'patient-wise-report.pdf');
            }catch(e){console.error(e);alert('Unable to generate PDF. Please retry or download CSV.');}
        }
        window.exportPatientSummary=function(format){
            if(!visibleReportPatients().length)return;
            if(format==='pdf')return exportReportPdf();
            const d=reportExportRows(),rows=[[d.title],...d.meta.map(x=>[x]),d.headers,...d.rows,d.totals];
            const csv='\uFEFF'+rows.map(r=>r.map(reportCsvCell).join(',')).join('\r\n');
            const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
            const a=document.createElement('a');a.href=url;a.download='patient-wise-report.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
        };

        function reportCsvCell(value) {
            const raw=String(value ?? '');
            const safe=/^[\s]*[=+@-]/.test(raw)&&!/^[-+]?\d+(\.\d+)?$/.test(raw)?"'"+raw:raw;
            return `"${safe.replace(/"/g, '""')}"`;
        }

        function downloadPatientTxnReport(patient) {
            const dailyStatement = patient.days;
            const rows = [
                ['ACCOUNT STATEMENT'],
                ['Patient', /^[\s]*[=+@-]/.test(patient.name) ? "'" + patient.name : patient.name],
                ['Period', patient.period],
                ['Opening balance', patient.opening.toFixed(2)],
                ['Mobile', patient.mobile],
                ['Total sales', patient.billed.toFixed(2)],
                ['Cash receipts', dailyStatement.reduce((sum, day) => sum + day.cashReceipts, 0).toFixed(2)],
                ['Bank receipts', dailyStatement.reduce((sum, day) => sum + day.bankReceipts, 0).toFixed(2)],
                ['Closing balance', patient.balance.toFixed(2)],
                [],
                ['Date', 'Particulars', 'Sales (+) INR', 'Cash Receipt (-) INR', 'Bank Receipt (-) INR', 'Running Balance INR']
            ];
            dailyStatement.forEach(day => rows.push([
                day.date,
                day.particulars.join('; '),
                day.sales ? day.sales.toFixed(2) : '',
                day.cashReceipts ? day.cashReceipts.toFixed(2) : '',
                day.bankReceipts ? day.bankReceipts.toFixed(2) : '',
                day.due.toFixed(2)
            ]));
            rows.push([], ['CLOSING BALANCE', '', '', '', '', patient.balance.toFixed(2)]);
            const csv = '\uFEFF' + rows.map(row => row.map(reportCsvCell).join(',')).join('\r\n');
            const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
            const link = document.createElement('a');
            const safeName = patient.name.replace(/[<>:"/\\|?*]+/g, '-').trim() || 'patient';
            link.href = url;
            link.download = `${safeName}-transaction-report.csv`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }

        function sendPatientTxnReport(patient) {
            if (!patient.mobile) {
                alert('This patient has no mobile number for WhatsApp.');
                return;
            }
            let phone = patient.mobile;
            if (phone.length === 11 && phone.startsWith('0')) phone = phone.slice(1);
            if (phone.length === 10) phone = `91${phone}`;
            if (!/^91\d{10}$/.test(phone)) {
                alert('Patient mobile number must be a valid 10-digit Indian number.');
                return;
            }
            const dailyStatement = patient.days;
            const formatMoney = value => window.formatCorebiqCurrency
                ? window.formatCorebiqCurrency(value)
                : `₹${Number(value || 0).toFixed(2)}`;
            const lines = dailyStatement.map(day =>
                `${day.date || 'Date unavailable'} | Sales +${formatMoney(day.sales)} | Cash receipt -${formatMoney(day.cashReceipts)} | Bank receipt -${formatMoney(day.bankReceipts)} | Due ${formatMoney(day.due)}`
            );
            const message = [
                `Account statement: ${patient.name}`,
                `Period: ${patient.period}`,
                `Opening balance: ${formatMoney(patient.opening)}`,
                `Total sales: ${formatMoney(patient.billed)}`,
                `Cash receipts: ${formatMoney(dailyStatement.reduce((sum, day) => sum + day.cashReceipts, 0))}`,
                `Bank receipts: ${formatMoney(dailyStatement.reduce((sum, day) => sum + day.bankReceipts, 0))}`,
                `Closing balance: ${formatMoney(patient.balance)}`,
                '',
                'Date-wise statement:',
                ...lines
            ].join('\n');
            window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
        }

        document.getElementById('patientReportBody').addEventListener('click', event => {
            const button = event.target.closest('[data-report-action]');
            if (!button) return;
            const patient = getPatientReport(decodeURIComponent(button.dataset.patient));
            if (!patient) return;
            if (button.dataset.reportAction === 'details') renderPatientReportDetails(patient);
            if (button.dataset.reportAction === 'download') downloadPatientTxnReport(patient);
            if (button.dataset.reportAction === 'pdf') exportReportPdf(patient);
            if (button.dataset.reportAction === 'whatsapp') sendPatientTxnReport(patient);
        });

        window.addEventListener('keydown', event => {
            if (event.key === 'Escape' && document.getElementById('transaction-module')?.closest('.view-section')?.classList.contains('active')) {
                window.closePatientTxnReport();
                window.closeTxnForm();
            }
        });

        // --- 4. PRINT RECEIPT ---
        window.printReceipt = function(txnId, name, date, type, mode, cashIn, cashOut) {
            return printLegacyReceipt(txnId, name, date, type, mode, cashIn, cashOut, formatReportMoney, false);
        }

        // --- 4B. PRINT FULL PATIENT LEDGER STATEMENT ---
        window.printPatientStatement = async function(mobile, name) {
            if(!mobile || mobile === "undefined") return alert("Cannot generate statement. Invalid mobile number.");

            try {
                const isBranchUser = window.currentUser?.role !== 'admin';
                const transactionConstraints = [where("mobile", "==", mobile), ...(isBranchUser ? [where("branch", "==", window.currentUser.branch)] : [])];
                const snapshot = await getDocsPaged(collection(db, "transactions"), transactionConstraints);
                const txns = snapshot.docs
                    .map(transactionDoc => transactionDoc.data())
                    .filter(transaction => transaction.mobile === mobile && !transaction.linkedPayrollId && ['Sales','Receipt'].includes(transaction.type));
                const totalBilled = txns.reduce((sum, transaction) => sum + (transaction.type === 'Sales' ? (parseFloat(transaction.cashOut) || 0) : 0), 0);
                const totalPaid = txns.reduce((sum, transaction) => sum + (transaction.type === 'Receipt' ? (parseFloat(transaction.cashIn) || 0) : 0), 0);

                if (txns.length === 0) return alert("No transaction history found for this patient.");

                // Sort ascending for chronological ledger view
                txns.sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));

                let balancePending = totalBilled - totalPaid;
                const branchesText = window.allBranchesStringTxn || 'Mahe | Chokli | Panoor | Koothuparamba';

                let tbody = '';
                txns.forEach(t => {
                    tbody += `<tr>
                        <td>${t.date}</td>
                        <td>${t.txnId || '--'}</td>
                        <td>${t.branch || '--'}</td>
                        <td>${t.type} / ${t.mode || '--'}</td>
                        <td style="text-align:right;">${t.cashOut > 0 ? formatReportMoney(t.cashOut) : '-'}</td>
                        <td style="text-align:right; color: #10B981;">${t.cashIn > 0 ? formatReportMoney(t.cashIn) : '-'}</td>
                    </tr>`;
                });

                const win = window.open('', '_blank');
                win.document.write(`
                    <html>
                    <head><link rel="stylesheet" href="${new URL('../../../css/care-theme.css', import.meta.url).href}"><style>body{font-family:var(--font-family)}</style>
                        <title>Statement of Account - ${name}</title>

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

                        <div style="text-align: center; margin-bottom: 30px;">
                            <h2 style="margin: 0; color: #e16349; text-transform: uppercase;">Statement of Account</h2>
                        </div>

                        <div style="display: flex; justify-content: space-between; margin-bottom: 20px;">
                            <div>
                                <strong>Patient Name:</strong> <span style="font-size: var(--font-md);">${name}</span><br>
                                <strong>Mobile Number:</strong> +91 ${mobile}
                            </div>
                            <div style="text-align: right;">
                                <strong>Report Generated:</strong> ${formatDisplayDate(new Date())}
                            </div>
                        </div>

                        <table>
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Transaction ID</th>
                                    <th>Branch</th>
                                    <th>Type / Mode</th>
                                    <th style="text-align:right;">Billed Fee</th>
                                    <th style="text-align:right;">Paid Amt</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${tbody}
                            </tbody>
                        </table>

                        <div class="summary">
                            <div class="summary-row"><span>Total Services Billed:</span> <span>${formatReportMoney(totalBilled)}</span></div>
                            <div class="summary-row"><span>Total Payments Received:</span> <span style="color: #10B981;">${formatReportMoney(totalPaid)}</span></div>
                            <div class="summary-row total"><span>Total Pending Dues:</span> <span>${formatReportMoney(balancePending)}</span></div>
                        </div>

                        <div class="footer-text">
                            Generated by COREBIQ
                        </div>

                    </body>
                    </html>
                `);
                win.onload = function() { win.print(); };
                win.document.close();
            } catch(e) {
                console.error(e);
                alert("Error generating statement.");
            }
        }

        // --- 5. EDIT & DELETE ---
        window.editTxn = function(docId) {
            const data = window.txnDataCache[docId];
            if(!data) return;
            if(data.linkedPayrollId) return alert('Payroll-linked payments cannot be edited directly.');
            if (window.currentUser?.role !== 'admin' && data.branch !== window.currentUser?.branch) {
                return alert('You can only edit transactions for your assigned branch.');
            }
            document.getElementById('txnDocId').value = docId;
            document.getElementById('txnIdDisplay').value = data.txnId;
            document.getElementById('txnDate').value = data.date || '';
            document.getElementById('txnType').value = data.type || 'Sales';
            document.getElementById('mobileInput').value = data.mobile || '';
            document.getElementById('patientName').value = data.name || '';
            document.getElementById('txnBranch').value = data.branch || '';
            document.getElementById('txnMode').value = data.mode || 'Cash';
            document.getElementById('txnRef').value = data.ref || '';
            document.getElementById('txnCashIn').value = data.cashIn || '';
            document.getElementById('txnCashOut').value = data.cashOut || '';
            document.getElementById('txnNotes').value = data.notes || '';

            document.getElementById('saveTxnBtn').innerText = "Update Transaction";
            document.getElementById('txnFormTitle').textContent = 'Edit Transaction';
            document.getElementById('txnModal').classList.add('show');
        }

        window.deleteTxn = async function(docId) {
            const data = window.txnDataCache[docId];
            if (!data) return alert('This transaction is no longer available. Reload the list and try again.');
            if(data.linkedPayrollId) return alert('Payroll-linked payments cannot be deleted directly.');
            if (window.currentUser?.role !== 'admin' && data.branch !== window.currentUser?.branch) {
                return alert('You can only delete transactions for your assigned branch.');
            }
            if(await (window.careConfirm ?? window.confirm.bind(window))("Are you sure you want to permanently delete this transaction?")) {
                try {
                    await deleteDoc(doc(db, "transactions", docId));
                    window.dispatchEvent(new Event("care:transactions-changed"));
                    alert("Transaction deleted.");
                    window.loadTransactions();
                } catch(error) {
                    console.error('Transaction delete failed:', error);
                    alert(error.message || 'Could not delete the transaction.');
                }
            }
        }

        window.resetTxnForm = function() {
            pendingManualTransaction = null;
            document.getElementById('transaction-form').reset();
            document.getElementById('txnDocId').value = '';
            document.getElementById('txnIdDisplay').value = 'Auto-Generated';
            document.getElementById('txnDate').value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
            document.getElementById('saveTxnBtn').innerText = "Save Transaction";
            document.getElementById('txnFormTitle').textContent = "Log Transaction";
            document.getElementById('patientSummaryDash').style.display = 'none';

            if (window.currentUser && window.currentUser.role !== 'admin') {
                document.getElementById('txnBranch').value = window.currentUser.branch;
            }
        }

        // Retain the reserved ID for an unchanged submission after an uncertain write result.
        let pendingManualTransaction = null;
        // --- 6. SAVE TRANSACTION ---
        window.saveTransaction = async function() {
            const saveBtn = document.getElementById('saveTxnBtn');
            if (!saveBtn || saveBtn.disabled) return;
            const docId = document.getElementById('txnDocId').value;

            const date = document.getElementById('txnDate').value;
            const type = document.getElementById('txnType').value;
            const branch = document.getElementById('txnBranch').value;
            const mobile = document.getElementById('mobileInput').value;
            const name = document.getElementById('patientName').value;
            const mode = document.getElementById('txnMode').value;
            const ref = document.getElementById('txnRef').value;
            const cashIn = document.getElementById('txnCashIn').value || 0;
            const cashOut = document.getElementById('txnCashOut').value || 0;
            const notes = document.getElementById('txnNotes').value;
            const currentUser = window.currentUser;

            if (!name || !date || !type || !branch) return alert("Required fields missing!");
            if (!currentUser) return alert('Your signed-in account is not ready. Reopen Transactions after signing in.');
            if (currentUser.role !== 'admin' && branch !== currentUser.branch) {
                return alert('You can only save transactions for your assigned branch.');
            }

            const amounts = [cashIn, cashOut].map(Number);
            if (amounts.some(amount => !Number.isFinite(amount) || amount < 0 || !Number.isSafeInteger(Math.round(amount * 100)) || Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001)) {
                return alert('Enter valid non-negative amounts with no more than two decimal places.');
            }
            saveBtn.innerText = "Saving...";
            saveBtn.disabled = true;

            const dateKey = normalizeDateKey(date);
            if (!dateKey) { saveBtn.disabled = false; saveBtn.innerText = 'Save'; return alert('Enter a valid transaction date.'); }
            const payload = {
                ...(docId ? window.txnDataCache[docId] || {} : {}),
                date: date,
                dateKey,
                type: type,
                branch: branch,
                mobile: mobile,
                mobileKey: normalizeMobileKey(mobile),
                name: name,
                mode: mode,
                ref: ref,
                refNormalized: String(ref || '').trim().toLowerCase(),
                cashIn: parseFloat(cashIn),
                cashOut: parseFloat(cashOut),
                notes: notes,
                updatedAt: new Date()
            };

            try {
                if (!docId && ['Sales', 'Receipt'].includes(type) && /^\d{10}$/.test(mobile)) {
                    const matches = await getDocs(query(collection(db, 'patients'), where('branch', '==', branch), where('mobile', '==', mobile), limit(2)));
                    if (matches.size > 1) throw new Error('Multiple patients share this mobile number. Resolve the patient identity before saving.');
                    if (matches.size === 1) {
                        const patient = matches.docs[0];
                        if (String(patient.data().name || '').trim().toLowerCase() !== name.trim().toLowerCase()) throw new Error('Patient name does not match the registered mobile number.');
                        payload.patientId = patient.id;
                        const { ensureLedgerMaster, lookupPatientLedgerMaster } = await import('../../../js/ledger-master-service.js');
                        payload.masterId = window.currentUser?.role === 'admin'
                            ? await ensureLedgerMaster('patients', patient.id, patient.data().name)
                            : await lookupPatientLedgerMaster(patient.id);
                    }
                }
                // Advisory check only: repeated bank references may be legitimate split payments.
                const normalizedRef = String(ref || '').trim().toLowerCase();
                if (mode === 'Bank/UPI' && normalizedRef && !['na', 'n/a', '-', 'auto-bill'].includes(normalizedRef)) {
                    // Match the entered reference in Firestore before applying normalized comparison.
                    // This avoids downloading every bank transaction for the branch.
                    const [normalizedMatches, legacyExactMatches] = await Promise.all([
                        getDocs(query(collection(db, 'transactions'), where('branch', '==', branch), where('mode', '==', 'Bank/UPI'), where('type', '==', type), where('refNormalized', '==', normalizedRef), limit(2))),
                        getDocs(query(collection(db, 'transactions'), where('branch', '==', branch), where('mode', '==', 'Bank/UPI'), where('type', '==', type), where('ref', '==', ref), limit(2)))
                    ]);
                    const matches = new Map([...normalizedMatches.docs, ...legacyExactMatches.docs].map(entry => [entry.id, entry]));
                    const repeated = [...matches.values()].some(entry => {
                        const data = entry.data();
                        return entry.id !== docId && data.branch === branch
                            && String(data.type || '').trim().toLowerCase() === type.toLowerCase()
                            && String(data.mode || '').trim().toLowerCase() === mode.toLowerCase()
                            && String(data.ref || '').trim().toLowerCase() === normalizedRef;
                    });
                    if (repeated && !window.confirm('This bank reference already exists for this branch and transaction type. Verify the payment before continuing. Save anyway?')) return;
                }
                if(docId) {
                    payload.id = docId;
                    payload.txnId = docId;
                    const existing = window.txnDataCache[docId];
                    if (!existing) throw new Error('Transaction is no longer available. Reload and try again.');
                    if(existing.linkedPayrollId) throw new Error('Payroll-linked payments cannot be edited directly.');
                    if(existing.linkedAptId) throw new Error('Appointment-linked transactions must be edited through the appointment billing workflow.');
                    if (currentUser.role !== 'admin' && existing.branch !== currentUser.branch) throw new Error('You can only edit transactions for your assigned branch.');
                    const editRef = doc(db, 'transactions', docId);
                    await runTransaction(db, async atomicWrite => {
                        const latest = await atomicWrite.get(editRef);
                        if (!latest.exists()) throw new Error('Transaction no longer exists.');
                        const stored = latest.data();
                        if (stored.linkedPayrollId || stored.linkedAptId) throw new Error('Linked transactions must be edited through their original workflow.');
                        if (stored.branch !== existing.branch) throw new Error('Transaction branch changed. Reload and try again.');
                        const stamp = value => value?.toMillis?.() ?? (value instanceof Date ? value.getTime() : value ?? null);
                        if (stamp(stored.updatedAt) !== stamp(existing.updatedAt)) throw new Error('Transaction was changed on another device. Reload and try again.');
                        const { date, dateKey, type, branch, mobile, mobileKey, name, mode, ref, refNormalized, cashIn, cashOut, notes, updatedAt } = payload;
                        atomicWrite.update(editRef, { date, dateKey, type, branch, mobile, mobileKey, name, mode, ref, refNormalized, cashIn, cashOut, notes, updatedAt });
                    });
                    alert(`Transaction updated successfully!\nTransaction ID: ${docId}`);
                } else {
                    const now = new Date();
                    const submissionKey = JSON.stringify([auth.currentUser?.uid, date, type, branch, mobile, name, mode, ref, Number(cashIn), Number(cashOut), notes]);
                    if (pendingManualTransaction?.key !== submissionKey) {
                        const [id] = await reserveNextDocumentIds(
                            db, 'transactions', 'TRA', 1, currentUser.role === 'admin'
                        );
                        pendingManualTransaction = { key: submissionKey, id };
                    }
                    const transactionId = pendingManualTransaction.id;
                    payload.id = transactionId;
                    payload.txnId = transactionId;
                    payload.createdAt = now;
                    const transactionRef = doc(db, 'transactions', transactionId);
                    await runTransaction(db, async atomicWrite => {
                        const existing = await atomicWrite.get(transactionRef);
                        if (existing.exists()) {
                            const saved = existing.data();
                            const fields = ['date', 'dateKey', 'type', 'branch', 'mobile', 'mobileKey', 'name', 'mode', 'ref', 'refNormalized', 'cashIn', 'cashOut', 'notes'];
                            if (!saved.linkedAptId && !saved.linkedPayrollId && fields.every(field => saved[field] === payload[field])) return;
                            throw new Error('Transaction ID already exists. No record was overwritten.');
                        }
                        atomicWrite.set(transactionRef, payload);
                    });
                    pendingManualTransaction = null;
                    alert(`Transaction saved successfully!\nTransaction ID: ${transactionId}`);
                }
                window.dispatchEvent(new Event("care:transactions-changed"));
                window.closeTxnForm();
                window.loadTransactions();
            } catch (error) {
                console.error("Firebase transaction save failed:", error);
                alert(error.message || "Failed to save transaction.");
            } finally {
                saveBtn.innerText = "Save Transaction";
                saveBtn.disabled = false;
            }
        }

// Explicit, administrator-only read-only reconciliation preview.
window.previewHistoricalPatientLinks = async function(){
 if(window.currentUser?.role !== 'admin') return alert('Administrator access required.');
 if(!window.confirm('Scan historical patients and transactions? This uses Firestore reads but makes no changes.')) return;
 const button=document.getElementById('patientReconciliationPreview');
 if(!button||button.disabled)return;
 button.disabled=true;
 try{
  const {previewPatientReconciliation}=await import('../../../js/patient-reconciliation.js');
  const result=await previewPatientReconciliation();
  const lines=['Read-only reconciliation preview', 'Eligible: '+result.eligible.length,'Ambiguous: '+result.ambiguous.length,'Unmatched: '+result.unmatched.length,'Invalid links: '+result.invalidLinks.length,'Verified: '+result.verified,'Excluded: '+result.excluded,'No records changed.'];
  const output=document.getElementById('patientReconciliationResult');
  if(output){
   lines.push('Missing Ledger Master IDs: '+result.missingMasters.length,'Invalid Ledger Master mappings: '+result.invalidMasters.length,'Verified Ledger Masters: '+result.verifiedMasters);
   const details=[];
   for(const item of result.missingMasters) details.push('Missing ledger: '+item.transactionId+' → '+item.proposedMasterId);
   for(const id of result.invalidMasters) details.push('Invalid ledger: '+id);
   for(const item of result.eligible) details.push('Proposed: '+item.transactionId+' → '+item.proposedPatientId);
   for(const category of ['ambiguous','unmatched','invalidLinks']) for(const id of result[category]) details.push(category+': '+id);
   output.textContent=[...lines,'','Review details (first 200):',...details.slice(0,200),...(details.length>200?['Additional records: '+(details.length-200)]:[])].join('\n');
   output.hidden=false;
   const actions=document.createElement('div');
   actions.id='patientReconciliationActions';
   document.getElementById(actions.id)?.remove();
   for(const item of result.eligible.slice(0,200)){
    const approve=document.createElement('button');
    approve.type='button';approve.className='txn-add-btn';
    approve.textContent='Approve '+item.transactionId+' → '+item.proposedPatientId;
    approve.addEventListener('click',async()=>{
     if(window.currentUser?.role!=='admin'||approve.disabled)return;
     if(!window.confirm('Verify original records before approving this patient link. Apply '+item.transactionId+' → '+item.proposedPatientId+'?'))return;
     approve.disabled=true;
     try{
      const {approvePatientLink}=await import('../../../js/patient-reconciliation.js');
      await approvePatientLink(item.transactionId,item.proposedPatientId);
      approve.textContent='Approved '+item.transactionId+' — refresh preview';
     }catch(error){alert(error.message||'Approval failed.');approve.disabled=false;}
    });
    actions.appendChild(approve);
   }
   output.after(actions);
  }
 }catch(error){alert(error.message||'Reconciliation preview failed.');}
 finally{button.disabled=false;}
};
