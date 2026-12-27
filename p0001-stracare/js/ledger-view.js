import { compareRecordIdsDescending, pageSize, recordPageButton } from './module-page.mjs';
import { normalizeDateKey } from './date-utils.js';
import { auth, db } from './firebase-config.js';
import { getDocsPaged, readBranches, sharedRead } from './firebase-reads.js';
import { collection, query, where } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js';
import { readLedgerPage, readLedgerTotals } from './ledger-query-service.js';

// Kept temporarily for the all-patient statement report, which is a separate
// report workflow and still needs its own patient-scoped pagination design.
export function readLedgerTransactions(user, profile) {
    if (!user || auth.currentUser?.uid !== user.uid || !profile || (profile.role !== 'admin' && !profile.branch)) throw new Error('Ledger access unavailable.');
    const constraints = profile.role === 'admin' ? [] : [where('branch', '==', profile.branch)];
    return sharedRead(['patient-statement-transactions', user.uid, profile.role, profile.branch || ''], () =>
        getDocsPaged(collection(db, 'transactions'), constraints));
}
const ledgerNumberFormat = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const currency = value => `₹${ledgerNumberFormat.format(Number(value) || 0)}`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function getLedgerAmounts(transaction) {
    const type = String(transaction.type || '').trim().toLowerCase();
    return {
        cashIn: type === 'receipt' ? Number(transaction.cashIn) || 0 : 0,
        cashOut: type === 'payment' || type === 'expense'
            ? Number(transaction.cashOut) || 0
            : 0
    };
}

export function initializeLedgerView(kind) {
    const prefix = kind === 'cash' ? 'cash' : 'bank';
    const root = document.getElementById(`${prefix}-ledger-module`);
    if (!root || root.dataset.ledgerInitialized === 'true') return;
    root.dataset.ledgerInitialized = 'true';

    const elements = {
        body: root.querySelector(`#${prefix}LedgerRows`),
        from: root.querySelector(`#${prefix}LedgerFrom`),
        to: root.querySelector(`#${prefix}LedgerTo`),
        type: root.querySelector(`#${prefix}LedgerType`),
        branch: root.querySelector(`#${prefix}LedgerBranch`),
        search: root.querySelector(`#${prefix}LedgerSearch`),
        count: root.querySelector(`#${prefix}LedgerCount`),
        totalIn: root.querySelector(`#${prefix}LedgerIn`),
        totalOut: root.querySelector(`#${prefix}LedgerOut`),
        balance: root.querySelector(`#${prefix}LedgerBalance`)
    };

    // Start with the latest paginated history. Date-indexed filtering requires
    // the administrator's transaction date migration and must not blank the ledger.
    // Exact totals still explicitly say "Review required" until migration is complete.
    elements.from.value = '';
    elements.to.value = '';

    let records = [];
    let indexedRecords = [];
    let suspected = new Set();
    let page = 0;
    let pageCursors = [null];
    let hasMore = false;
    let totals = null;
    let loading = false;
    let searchTimer;
    function rebuildIndex() {
        indexedRecords = records.map(item => {
            const data = item.data;
            return {...item, date: normalizeDateKey(data.date),
                type: String(data.type || '').toLowerCase(),
                branch: String(data.branch || '').toLowerCase(),
                searchable: [data.name,data.mobile,data.txnId,data.ref,data.notes,data.branch].map(v => String(v ?? '')).join(' ').toLowerCase()};
        });
        const groups = new Map();
        for (const {id,data} of records) {
            const ref = String(data.ref || '').trim().toLowerCase();
            if (!ref || ['auto-bill','cash','na','n/a','-'].includes(ref)) continue;
            const key = JSON.stringify([data.branch,data.type,data.mode].map(v => String(v || '').trim().toLowerCase()).concat(ref));
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(id);
        }
        suspected = new Set([...groups.values()].filter(g => g.length > 1).flat());
    }
    let loaded = false;
    let activeUid = null;
    let loadVersion = 0;

    function render() {
        const term = elements.search.value.trim().toLowerCase();
        const visible = indexedRecords.filter(item => !term || item.searchable.includes(term))
            .sort((a, b) => compareRecordIdsDescending(a.data.txnId || a.id, b.data.txnId || b.id));

        const validTotals = Boolean(totals?.exact);
        elements.totalIn.textContent = validTotals ? currency(totals.cashIn) : 'Review required';
        elements.totalOut.textContent = validTotals ? currency(totals.cashOut) : 'Review required';
        elements.balance.textContent = validTotals ? currency(totals.balance) : 'Review required';
        elements.balance.title = 'Exact server total for the selected account, date range, transaction type, and branch. Opening balance is excluded.';
        // Flag potential duplicates across the loaded branch-scoped ledger, including other dates.
        const flagged = visible.filter(item => suspected.has(item.id)).length;
        elements.count.textContent = `${totals?.exact ? totals.records : 'Review required'} matching records · page ${page + 1}${flagged ? ` · ${flagged} possible repeated references on this page` : ''}`;
        elements.count.title = totals?.exact
            ? 'Totals and matching record count come from server aggregate queries. Search filters only the rows currently loaded.'
            : 'Exact totals require a completed transaction date and amount migration and canonical payment modes. Search filters only the rows currently loaded.';

        previous.disabled = page === 0 || loading;
        next.disabled = !hasMore || loading;
        pager.hidden = page === 0 && !hasMore;
        if (!visible.length) {
            elements.body.innerHTML = `<tr><td colspan="7" class="empty">${records.length ? 'No transactions match this page search.' : `No ${kind} transactions found.`}</td></tr>`;
            return;
        }
        pageLabel.textContent = `Page ${page + 1}`;
        elements.body.innerHTML = visible.map(({ id, data }) => {
            const amounts = getLedgerAmounts(data);
            return `<tr>
            <td><strong>${escapeHtml(data.date || '—')}</strong><br><span style="color:var(--care-text-muted);font-size:var(--font-size-10px)">${escapeHtml(data.txnId || '—')}</span></td>
            <td><strong>${escapeHtml(data.name || '—')}</strong><br><span style="color:var(--care-text-muted);font-size:var(--font-size-11px)">${escapeHtml(data.mobile || '—')}</span></td>
            <td>${escapeHtml(data.branch || 'Unassigned')}</td>
            <td><span class="tag">${escapeHtml(data.type || 'Transaction')}</span><br><span style="color:var(--care-text-muted);font-size:var(--font-size-11px)">${escapeHtml(data.mode || '—')}</span></td>
            <td style="text-align:right" class="amount-in">${amounts.cashIn > 0 ? currency(amounts.cashIn) : '—'}</td>
            <td style="text-align:right" class="amount-out">${amounts.cashOut > 0 ? currency(amounts.cashOut) : '—'}</td>
            <td>${escapeHtml([data.ref, data.notes, suspected.has(id) ? 'Repeated reference — review' : ''].filter(Boolean).join(' · ') || '—')}</td>
        </tr>`;
        }).join('');
    }

    const pager = document.createElement('div');
    pager.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:8px';
    const previous = recordPageButton('previous');
    const next = recordPageButton('next');
    const pageLabel = document.createElement('span');
    for (const button of [previous,next]) { button.type = 'button'; button.classList.add('ledger-btn'); }
    previous.addEventListener('click', () => { if (page > 0) void loadLedger(auth.currentUser, true, page - 1); });
    next.addEventListener('click', () => { if (hasMore) void loadLedger(auth.currentUser, true, page + 1); });
    pager.append(previous,pageLabel,next);
    const table = elements.body.closest('table');
    if (table) table.insertAdjacentElement('afterend',pager);
    else root.appendChild(pager);
    pager.hidden = true;
    const previousClear = window.clearLedgerFilters;
    window.clearLedgerFilters = requestedKind => {
        if (requestedKind !== kind) return previousClear?.(requestedKind);
        elements.from.value = '';
        elements.to.value = '';
        elements.type.value = '';
        elements.branch.value = '';
        elements.search.value = '';
        clearTimeout(searchTimer); page = 0; pageCursors = [null];
        void loadLedger(auth.currentUser, true);
    };
    window.openView = target => {
        if (target === 'view-transaction') window.switchView(target, null);
    };

    [elements.from, elements.to, elements.type, elements.branch, elements.search].forEach(control => {
        control.addEventListener(control === elements.search ? 'input' : 'change', () => {
            clearTimeout(searchTimer);
            if (control === elements.search) searchTimer = setTimeout(render, 300);
            else { page = 0; pageCursors = [null]; void loadLedger(auth.currentUser, true, 0); }
        });
    });

    async function loadLedger(user, force = false, targetPage = 0) {
        if (!root.isConnected) return;
        if (!user) {
            ++loadVersion; activeUid = null; loaded = false; records = []; totals = null; pageCursors = [null]; page = 0;
            rebuildIndex(); render();
            elements.body.innerHTML = '<tr><td colspan="7" class="empty error">Sign in to view ledger transactions.</td></tr>';
            return;
        }
        if (!force && loaded && activeUid === user.uid) return;
        activeUid = user.uid;
        const version = ++loadVersion;
        loading = true;
        if (targetPage === 0) { records = []; totals = null; pageCursors = [null]; }
        rebuildIndex(); render();
        loaded = true;
        elements.body.innerHTML = '<tr><td colspan="7" class="empty">Loading transactions…</td></tr>';
        try {
            const currentUser = window.currentUser;
            if (!currentUser) throw new Error('User profile is not ready. Reopen this ledger in a moment.');
            const filters = { user, profile: currentUser, kind,
                from: elements.from.value, to: elements.to.value,
                type: elements.type.value, branch: elements.branch.value };
            const totalsRequest = targetPage === 0 || !totals
                ? readLedgerTotals(filters)
                : Promise.resolve(totals);
            const [pageResult, totalResult] = await Promise.allSettled([
                readLedgerPage({ ...filters, cursor: pageCursors[targetPage], pageSize }),
                totalsRequest
            ]);
            if (pageResult.status === 'rejected') throw pageResult.reason;
            const snapshot = pageResult.value;
            const aggregate = totalResult.status === 'fulfilled' ? totalResult.value : null;
            if (!root.isConnected || version !== loadVersion || auth.currentUser?.uid !== user.uid) return;
            page = targetPage;
            hasMore = snapshot.hasMore;
            if (snapshot.nextCursor) pageCursors[targetPage + 1] = snapshot.nextCursor;
            pageCursors.length = targetPage + 2;
            totals = aggregate;
            records = snapshot.docs.map(document => ({ id: document.id, data: document.data() }));
            if (totalResult.status === 'rejected') {
                console.warn('Exact ledger totals require a verified transaction migration:', totalResult.reason);
                elements.balance.title = 'Historical transactions loaded; exact totals require administrator transaction date migration.';
            }
            rebuildIndex();
            const branchSnapshot = await readBranches(true);
            const branches = branchSnapshot.docs.map(item => String(item.data().name || '').trim()).filter(Boolean);
            const selectedBranch = elements.branch.value;
            while (elements.branch.options.length > 1) elements.branch.remove(1);
            branches.forEach(name => {
                const option = document.createElement('option');
                option.value = name;
                option.textContent = name;
                elements.branch.appendChild(option);
            });
            if ([...elements.branch.options].some(option => option.value === selectedBranch)) elements.branch.value = selectedBranch;
            else if (selectedBranch) { elements.branch.value = ''; page = 0; pageCursors = [null]; void loadLedger(user, true, 0); return; }
            render();
        } catch (error) {
            if (!root.isConnected || version !== loadVersion || auth.currentUser?.uid !== user.uid) return;
            loaded = false;
            console.error(`Could not load ${kind} ledger:`, error);
            elements.body.innerHTML = `<tr><td colspan="7" class="empty error">${escapeHtml(error.message || 'Unable to load transactions. Check Firestore permissions.')}</td></tr>`;
        } finally {
            if (version === loadVersion) { loading = false; render(); }
        }
    }
    const todayButton = document.createElement('button');
    todayButton.type='button';
    todayButton.className='ledger-btn';
    todayButton.textContent='Today';
    todayButton.addEventListener('click',()=>{
        const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
        elements.from.value=date;
        elements.to.value=date;
        page=0;pageCursors=[null];
        void loadLedger(auth.currentUser,true,0);
    });
    root.querySelector('.head-actions')?.prepend(todayButton);
    const refresh = document.createElement('button');
    refresh.type = 'button';
    refresh.className = 'ledger-btn';
    refresh.textContent = 'Refresh';
    refresh.addEventListener('click', async () => {
        refresh.disabled = true;
        try { await loadLedger(auth.currentUser, true); }
        finally { refresh.disabled = false; }
    });
    root.querySelector('.head-actions')?.prepend(refresh);
    // Retry a failed initial load when the cached module becomes visible again.
    const view = root.closest('.view-section');
    let observer;
    if (view) {
        observer = new MutationObserver(() => {
            if (view.classList.contains('active') && !loaded && auth.currentUser) {
                void loadLedger(auth.currentUser);
            }
        });
        observer.observe(view, { attributes: true, attributeFilter: ['class'] });
    }
    const onTransactionsChanged = () => {
        ++loadVersion;
        loaded = false;
        records = [];
        rebuildIndex(); render();
        if (view?.classList.contains('active') && auth.currentUser) {
            page = 0; pageCursors = [null]; void loadLedger(auth.currentUser, true, 0);
        }
    };
    window.addEventListener('care:transactions-changed', onTransactionsChanged);
    // Refresh on returning to a visible ledger after a bounded interval.
    let lastForegroundCheck = Date.now();
    const onVisibility = () => {
        if (document.visibilityState !== 'visible' || !view?.classList.contains('active') || !auth.currentUser) return;
        if (Date.now() - lastForegroundCheck < 60000) return;
        lastForegroundCheck = Date.now();
        page = 0; pageCursors = [null]; void loadLedger(auth.currentUser, true, 0);
    };
    document.addEventListener('visibilitychange', onVisibility);
    const unsubscribe = onAuthStateChanged(auth, user => loadLedger(user));
    const lifecycle = new MutationObserver(() => {
        if (root.isConnected) return;
        lifecycle.disconnect(); observer?.disconnect(); unsubscribe();
        window.removeEventListener('care:transactions-changed', onTransactionsChanged);
        document.removeEventListener('visibilitychange', onVisibility);
        clearTimeout(searchTimer); ++loadVersion;
        records = []; indexedRecords = []; suspected.clear();
    });
    lifecycle.observe(document.body, {childList:true, subtree:true});
}
