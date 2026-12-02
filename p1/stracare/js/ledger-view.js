import { getDocsPaged, sharedRead } from './firebase-reads.js';
import { chunkValues, legacyDateValues, normalizeDateKey } from './date-utils.js';
import { auth, db } from './firebase-config.js';
import { collection, query, where } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import { onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js';

export function readLedgerTransactions(user, profile, { from = '', to = '' } = {}) {
    if (!user || auth.currentUser?.uid !== user.uid || !profile || (profile.role !== 'admin' && !profile.branch)) throw new Error('Ledger access unavailable.');
    const base = collection(db, 'transactions');
    const branchConstraint = profile.role === 'admin' ? [] : [where('branch', '==', profile.branch)];
    if (!from || !to) {
        return sharedRead(['ledger-transactions', user.uid, profile.role, profile.branch || ''], () =>
            getDocsPaged(base, branchConstraint));
    }
    const start = normalizeDateKey(from), end = normalizeDateKey(to);
    if (!start || !end || start > end) throw new Error('Invalid ledger date range.');
    const key = ['ledger-transactions', user.uid, profile.role, profile.branch || '', start, end];
    const requests = [sharedRead([...key, 'iso'], () => getDocsPaged(base, [...branchConstraint, where('date', '>=', start), where('date', '<=', end)], [['date', 'desc']]))];
    for (const values of chunkValues(legacyDateValues(start, end))) {
        requests.push(sharedRead([...key, 'legacy', values], () => getDocsPaged(base, [...branchConstraint, where('date', 'in', values)], [['date', 'desc']])));
    }
    return Promise.all(requests).then(snapshots => {
        const docs = new Map();
        snapshots.forEach(snapshot => snapshot.docs.forEach(item => docs.set(item.id, item)));
        return { docs: [...docs.values()] };
    });
}
const ledgerNumberFormat = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const currency = value => `₹${ledgerNumberFormat.format(Number(value) || 0)}`;
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function belongsInLedger(transaction, kind) {
    const mode = String(transaction.mode || '').trim().toLowerCase();
    if (kind === 'cash') return mode === 'cash';
    return mode !== '' && mode !== 'cash' && mode !== 'credit';
}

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

    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
        .toISOString()
        .split('T')[0];
    elements.from.value = today;
    elements.to.value = today;

    let records = [];
    let indexedRecords = [];
    let suspected = new Set();
    let page = 0;
    const pageSize = 25;
    let searchTimer;
    function rebuildIndex() {
        indexedRecords = records.map(item => {
            const data = item.data;
            return {...item, date: normalizeDateKey(data.date),
                type: String(data.type || '').toLowerCase(),
                branch: String(data.branch || '').toLowerCase(),
                searchable: [data.name,data.mobile,data.txnId,data.ref,data.notes,data.branch].map(v => String(v ?? '')).join(' ').toLowerCase()};
        }).sort((a,b) => String(b.date || '').localeCompare(String(a.date || '')) || String(b.data.txnId || '').localeCompare(String(a.data.txnId || '')));
        const groups = new Map();
        for (const {id,data} of records) {
            const ref = String(data.ref || '').trim().toLowerCase();
            if (!ref || ['auto-bill','cash','na','n/a','-'].includes(ref)) continue;
            const key = JSON.stringify([data.branch,data.type,data.mode].map(v => String(v || '').trim().toLowerCase()).concat(ref));
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(id);
        }
        suspected = new Set([...groups.values()].filter(g => g.length > 1).flat());
        page = 0;
    }
    let loaded = false;
    let activeUid = null;
    let loadVersion = 0;

    function render() {
        const from = elements.from.value;
        const to = elements.to.value;
        const type = elements.type.value.toLowerCase();
        const branch = elements.branch.value;
        const term = elements.search.value.trim().toLowerCase();
        const visible = indexedRecords.filter(item => item.date
            && (!from || item.date >= from) && (!to || item.date <= to)
            && (!type || item.type === type) && (!branch || item.branch === branch)
            && (!term || item.searchable.includes(term)));

        const toPaise = value => {
            if (value == null || value === '') return 0;
            const amount = Number(value);
            const paise = Math.round(amount * 100);
            return Number.isFinite(amount) && amount >= 0 && Number.isSafeInteger(paise)
                && Math.abs(amount * 100 - paise) < 0.000001 ? paise : NaN;
        };
        let inPaise = 0, outPaise = 0;
        for (const { data } of visible) {
            const type = String(data.type || '').trim().toLowerCase();
            inPaise += type === 'receipt' ? toPaise(data.cashIn) : 0;
            outPaise += ['payment', 'expense'].includes(type) ? toPaise(data.cashOut) : 0;
        }
        const validTotals = Number.isSafeInteger(inPaise) && Number.isSafeInteger(outPaise);
        elements.totalIn.textContent = validTotals ? currency(inPaise / 100) : 'Review required';
        elements.totalOut.textContent = validTotals ? currency(outPaise / 100) : 'Review required';
        elements.balance.textContent = validTotals ? currency((inPaise - outPaise) / 100) : 'Review required';
        elements.balance.title = 'Net movement of filtered transactions; excludes opening balance.';
        // Flag potential duplicates across the loaded branch-scoped ledger, including other dates.
        const flagged = visible.filter(item => suspected.has(item.id)).length;
        elements.count.textContent = `${visible.length} record${visible.length === 1 ? '' : 's'}${flagged ? ' · ' + flagged + ' repeated-reference records — review required' : ''}`;
        elements.count.title = flagged ? 'Repeated references are potential duplicates, not confirmed duplicates. Totals include all records.' : '';

        const pages = Math.max(1, Math.ceil(visible.length / pageSize));
        page = Math.min(page, pages - 1);
        previous.disabled = page === 0;
        next.disabled = page >= pages - 1;
        pageLabel.textContent = `Page ${page + 1} of ${pages}`;
        pager.hidden = pages === 1;
        if (!visible.length) {
            elements.body.innerHTML = `<tr><td colspan="7" class="empty">${records.length ? 'No transactions match these filters.' : `No ${kind} transactions found.`}</td></tr>`;
            return;
        }
        elements.body.innerHTML = visible.slice(page * pageSize, (page + 1) * pageSize).map(({ id, data }) => {
            const amounts = getLedgerAmounts(data);
            return `<tr>
            <td><strong>${escapeHtml(data.date || '—')}</strong><br><span style="color:#64748b;font-size:10px">${escapeHtml(data.txnId || '—')}</span></td>
            <td><strong>${escapeHtml(data.name || '—')}</strong><br><span style="color:#64748b;font-size:11px">${escapeHtml(data.mobile || '—')}</span></td>
            <td>${escapeHtml(data.branch || 'Unassigned')}</td>
            <td><span class="tag">${escapeHtml(data.type || 'Transaction')}</span><br><span style="color:#64748b;font-size:11px">${escapeHtml(data.mode || '—')}</span></td>
            <td style="text-align:right" class="amount-in">${amounts.cashIn > 0 ? currency(amounts.cashIn) : '—'}</td>
            <td style="text-align:right" class="amount-out">${amounts.cashOut > 0 ? currency(amounts.cashOut) : '—'}</td>
            <td>${escapeHtml([data.ref, data.notes, suspected.has(id) ? 'Repeated reference — review' : ''].filter(Boolean).join(' · ') || '—')}</td>
        </tr>`;
        }).join('');
    }

    const pager = document.createElement('div');
    pager.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;padding:8px';
    const previous = document.createElement('button');
    const next = document.createElement('button');
    const pageLabel = document.createElement('span');
    for (const button of [previous,next]) { button.type = 'button'; button.className = 'ledger-btn'; }
    previous.textContent = 'Previous';
    next.textContent = 'Next';
    previous.addEventListener('click', () => { if (page > 0) { page--; render(); } });
    next.addEventListener('click', () => { page++; render(); });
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
        clearTimeout(searchTimer); page = 0;
        void loadLedger(auth.currentUser, true);
    };
    window.openView = target => {
        if (target === 'view-transaction') window.switchView(target, null);
    };

    [elements.from, elements.to, elements.type, elements.branch, elements.search].forEach(control => {
        control.addEventListener(control === elements.search ? 'input' : 'change', () => {
            clearTimeout(searchTimer);
            page = 0;
            if (control === elements.search) searchTimer = setTimeout(render, 300);
            else if (control === elements.from || control === elements.to) void loadLedger(auth.currentUser, true);
            else render();
        });
    });

    async function loadLedger(user, force = false) {
        if (!root.isConnected) return;
        if (!user) {
            ++loadVersion; activeUid = null; loaded = false; records = [];
            rebuildIndex(); render();
            elements.body.innerHTML = '<tr><td colspan="7" class="empty error">Sign in to view ledger transactions.</td></tr>';
            return;
        }
        if (!force && loaded && activeUid === user.uid) return;
        activeUid = user.uid;
        const version = ++loadVersion;
        records = []; rebuildIndex(); render();
        loaded = true;
        elements.body.innerHTML = '<tr><td colspan="7" class="empty">Loading transactions…</td></tr>';
        try {
            const currentUser = window.currentUser;
            if (!currentUser) throw new Error('User profile is not ready. Reopen this ledger in a moment.');
            const snapshot = await readLedgerTransactions(user, currentUser, { from: elements.from.value, to: elements.to.value });
            if (!root.isConnected || version !== loadVersion || auth.currentUser?.uid !== user.uid) return;
            records = snapshot.docs
                .map(document => ({ id: document.id, data: document.data() }))
                .filter(record => belongsInLedger(record.data, kind) && ['receipt','payment','expense'].includes(String(record.data.type || '').trim().toLowerCase()));
            rebuildIndex();
            const branches = [...new Set(records.map(record => String(record.data.branch || '').trim()).filter(Boolean))]
                .sort((a, b) => a.localeCompare(b));
            const selectedBranch = elements.branch.value;
            while (elements.branch.options.length > 1) elements.branch.remove(1);
            branches.forEach(name => {
                const option = document.createElement('option');
                option.value = name.toLowerCase();
                option.textContent = name;
                elements.branch.appendChild(option);
            });
            if ([...elements.branch.options].some(option => option.value === selectedBranch)) {
                elements.branch.value = selectedBranch;
            }
            render();
        } catch (error) {
            if (!root.isConnected || version !== loadVersion || auth.currentUser?.uid !== user.uid) return;
            loaded = false;
            console.error(`Could not load ${kind} ledger:`, error);
            elements.body.innerHTML = `<tr><td colspan="7" class="empty error">${escapeHtml(error.message || 'Unable to load transactions. Check Firestore permissions.')}</td></tr>`;
        }
    }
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
            void loadLedger(auth.currentUser, true);
        }
    };
    window.addEventListener('care:transactions-changed', onTransactionsChanged);
    // Refresh on returning to a visible ledger after a bounded interval.
    let lastForegroundCheck = Date.now();
    const onVisibility = () => {
        if (document.visibilityState !== 'visible' || !view?.classList.contains('active') || !auth.currentUser) return;
        if (Date.now() - lastForegroundCheck < 60000) return;
        lastForegroundCheck = Date.now();
        void loadLedger(auth.currentUser, true);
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
