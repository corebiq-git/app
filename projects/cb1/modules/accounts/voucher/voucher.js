import { collection, documentId, getDocs, limit, orderBy, query, startAfter, where } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import { auth, db } from '../../../js/firebase-config.js';
import { formatDisplayDate, legacyDateValues } from '../../../js/date-utils.js';
import { pageSize, recordPageButton } from '../../../js/module-page.mjs';
import { readTransactionTypePage } from '../../../js/transaction-queries.js';

const root = document.getElementById('voucher-module');
const view = root.closest('.view-section');
const tabs = [...root.querySelectorAll('[role="tab"]')];
const panel = root.querySelector('#voucher-panel');
const headings = panel.querySelector('thead tr');
const rows = panel.querySelector('tbody');
const dates = panel.querySelector('#voucher-dates');
const from = dates.querySelector('#voucher-from');
const to = dates.querySelector('#voucher-to');
const openModule = panel.querySelector('#voucher-open-module');
const appointmentDay = panel.querySelector('#voucher-appointment-day');
const status = panel.querySelector('#voucher-status');
const retry = panel.querySelector('#voucher-retry');
const previous = recordPageButton('previous');
const next = recordPageButton('next');
panel.querySelector('#voucher-pagination').append(previous, next);

const clinicDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
});
let today;
let range;
let activeTab = tabs[0];
let pageCursors = [null];
let pageIndex = 0;
let nextCursor = null;
let requestVersion = 0;

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const formatMoney = value => value != null && value !== '' && Number.isFinite(Number(value))
    ? currency.format(Number(value)) : '–';

async function readAppointments(cursor, profile) {
    const branch = profile.role === 'admin' ? [] : [where('branch', '==', profile.branch)];
    const dateValues = [today, ...legacyDateValues(today, today)];
    // Query both saved date formats and use the same ID boundary for each.
    const pages = await Promise.all(dateValues.map(date => getDocs(query(
        collection(db, 'appointments'), ...branch, where('date', '==', date),
        orderBy('date', 'desc'), orderBy(documentId(), 'desc'),
        ...(cursor ? [startAfter(date, cursor)] : []), limit(pageSize + 1)
    ))));
    const records = pages.flatMap(page => page.docs)
        .sort((first, second) => first.id < second.id ? 1 : first.id > second.id ? -1 : 0);
    const docs = records.slice(0, pageSize);
    return { docs, nextCursor: records.length > pageSize ? docs.at(-1).id : null };
}

function renderRow(record, appointments) {
    const data = record.data();
    const date = formatDisplayDate(data.dateKey || data.date);
    const values = appointments
        ? [data.id || record.id, date, data.name, data.branch, data.status || data.statusKey, formatMoney(data.fee)]
        : [data.txnId || record.id, date, data.name, data.branch, formatMoney(data.cashIn), formatMoney(data.cashOut)];
    const row = document.createElement('tr');
    values.forEach(value => {
        row.insertCell().textContent = value || '–';
    });
    return row;
}

async function loadPage(index) {
    const version = ++requestVersion;
    const uid = auth.currentUser?.uid;
    const profile = window.currentUser;
    const appointments = activeTab.id === 'voucher-appointments';
    const voucherType = activeTab.dataset.voucherType;
    const recordName = appointments ? 'appointments' : `${voucherType.toLowerCase()} vouchers`;
    const columns = appointments
        ? ['Appointment ID', 'Date', 'Patient', 'Branch', 'Status', 'Fee']
        : ['Voucher ID', 'Date', 'Name', 'Branch', 'Money in', 'Money out'];

    headings.replaceChildren(...columns.map(label => {
        const heading = document.createElement('th');
        heading.scope = 'col';
        heading.textContent = label;
        return heading;
    }));
    rows.replaceChildren();
    retry.hidden = true;
    previous.disabled = next.disabled = true;
    status.textContent = `Loading ${recordName}…`;

    try {
        if (!uid || !profile?.role || (profile.role !== 'admin' && (!profile.branch || profile.branch === 'Unknown'))) {
            throw new Error('Your account needs an assigned branch to view these records.');
        }
        const cursor = pageCursors[index];
        const page = appointments
            ? await readAppointments(cursor, profile)
            : await readTransactionTypePage({ ...range, types: [voucherType], pageSize, cursor });
        if (version !== requestVersion || auth.currentUser?.uid !== uid || window.currentUser !== profile) return;

        rows.replaceChildren(...page.docs.map(record => renderRow(record, appointments)));
        pageIndex = index;
        nextCursor = page.nextCursor;
        previous.disabled = pageIndex === 0;
        next.disabled = !nextCursor;
        status.textContent = page.docs.length
            ? `Showing ${pageIndex * pageSize + 1}–${pageIndex * pageSize + page.docs.length}`
            : `No ${recordName} found.`;
    } catch (error) {
        if (version !== requestVersion || auth.currentUser?.uid !== uid || window.currentUser !== profile) return;
        console.error(`Unable to load ${recordName}:`, error);
        status.textContent = `Unable to load ${recordName}. Try again.`;
        retry.hidden = false;
        retry.onclick = () => { void loadPage(index); };
    }
}

function reloadRecords() {
    const currentDay = clinicDate.format(new Date());
    if (!range || (range.from === today && range.to === today && currentDay !== today)) {
        from.value = to.value = currentDay;
        range = { from: currentDay, to: currentDay };
    }
    today = currentDay;
    appointmentDay.dateTime = today;
    appointmentDay.textContent = `Today · ${formatDisplayDate(today)}`;
    pageCursors = [null];
    void loadPage(0);
}

function selectTab(tab) {
    activeTab = tab;
    tabs.forEach(item => {
        item.setAttribute('aria-selected', String(item === tab));
        item.tabIndex = item === tab ? 0 : -1;
    });
    panel.setAttribute('aria-labelledby', tab.id);
    const appointments = tab.id === 'voucher-appointments';
    dates.hidden = appointments;
    appointmentDay.hidden = !appointments;
    openModule.textContent = appointments ? 'Open Appointments' : 'Open Transactions';
    reloadRecords();
}

window.openVoucherTab = async tabName => {
    const target = tabs.find(tab => tab.id === `voucher-${tabName}`);
    if (!target) return;
    await window.switchView('view-voucher', null);
    if (target !== activeTab) selectTab(target);
};

tabs.forEach(tab => tab.addEventListener('click', () => {
    if (tab !== activeTab) selectTab(tab);
}));

root.querySelector('[role="tablist"]').addEventListener('keydown', event => {
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    const targets = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    tabs[targets[event.key]].focus();
});

dates.addEventListener('input', () => to.setCustomValidity(''));
dates.addEventListener('submit', event => {
    event.preventDefault();
    if (from.value > to.value) {
        to.setCustomValidity('Choose an end date on or after the start date.');
        to.reportValidity();
        return;
    }
    range = { from: from.value, to: to.value };
    reloadRecords();
});

openModule.addEventListener('click', () => {
    void window.switchView(activeTab.id === 'voucher-appointments' ? 'view-appointments' : 'view-transaction');
});
previous.addEventListener('click', () => { void loadPage(pageIndex - 1); });
next.addEventListener('click', () => {
    pageCursors[pageIndex + 1] = nextCursor;
    void loadPage(pageIndex + 1);
});

if (view) {
    new MutationObserver(() => {
        if (view.classList.contains('active')) reloadRecords();
        else requestVersion++;
    }).observe(view, { attributes: true, attributeFilter: ['class'] });
    if (view.classList.contains('active')) reloadRecords();
} else {
    reloadRecords();
}

import './accounting-book.js';
