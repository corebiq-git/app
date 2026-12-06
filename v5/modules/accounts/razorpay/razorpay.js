import { clinicDateKey, formatDisplayDate } from '../../../js/date-utils.js';
import { createRecordPager, pageSize } from '../../../js/module-page.mjs';
import { app } from '../../../js/firebase-config.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-functions.js';

const call = httpsCallable(getFunctions(app, 'us-central1'), 'manageRazorpayPayments');
const form = document.getElementById('razorpay-form');
const kind = form.elements.kind;
const status = document.getElementById('razorpay-status');
const list = document.getElementById('razorpay-list');
const refresh = document.querySelector('[data-razorpay-refresh]');
const period = document.getElementById('razorpay-period');
const {footer, status: pageStatus, previous, next} = createRecordPager();
list.after(footer);
const formatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const providerPageSize = 20;
let page = 0;
let providerOffset = 0;
let requests = [];
let moreRequests = true;
let today;
let mode;
let busy = false;

function appendText(parent, tag, value) {
    const element = document.createElement(tag);
    element.textContent = value;
    parent.append(element);
    return element;
}

function render(items, paymentKind) {
    const isLink = paymentKind === 'link';
    list.replaceChildren();
    if (!items.length) appendText(list, 'p', 'No payment requests on this page.');
    for (const item of items) {
        const row = document.createElement('article');
        row.className = 'razorpay-row';
        appendText(row, 'strong', item.description || item.id);
        const amount = item.amount == null ? 'Variable amount' : formatter.format(item.amount / 100);
        const received = formatter.format((item.received ?? 0) / 100);
        appendText(row, 'p', `${amount} · Received ${received} · ${item.status}`);
        const date = item.created ? formatDisplayDate(clinicDateKey(new Date(item.created * 1000))) : '';
        appendText(row, 'p', date ? `${item.id} · ${date}` : item.id);
        const actions = document.createElement('div');
        actions.className = 'razorpay-actions';
        if (typeof item.url === 'string' && item.url.startsWith('https://')) {
            if (!isLink) {
                const image = document.createElement('img');
                image.src = item.url;
                image.alt = 'UPI payment QR';
                image.loading = 'lazy';
                image.referrerPolicy = 'no-referrer';
                row.append(image);
            }
            const open = appendText(actions, 'a', isLink ? 'Open payment link' : 'Open QR image');
            open.href = item.url;
            open.target = '_blank';
            open.rel = 'noopener noreferrer';
            const copy = appendText(actions, 'button', isLink ? 'Copy link' : 'Copy QR URL');
            copy.type = 'button';
            copy.onclick = async () => {
                try {
                    await navigator.clipboard.writeText(item.url);
                    status.textContent = 'Copied to clipboard.';
                } catch {
                    status.textContent = 'Could not copy. Open the URL to share it.';
                }
            };
        }
        if (isLink ? ['created', 'partially_paid'].includes(item.status) : item.status === 'active') {
            const label = isLink ? 'Cancel link' : 'Close QR';
            const close = appendText(actions, 'button', label);
            close.type = 'button';
            close.onclick = async () => {
                const message = `${label} ${item.id}?`;
                const confirmed = window.careConfirm
                    ? await window.careConfirm(message, { title: label, action: label })
                    : window.confirm(message);
                if (confirmed && kind.value === paymentKind) {
                    await run({ action: 'close', id: item.id });
                }
            };
        }
        row.append(actions);
        list.append(row);
    }
}

function resetRequests() {
    page = 0;
    providerOffset = 0;
    requests = [];
    moreRequests = true;
    today = clinicDateKey();
}

async function readRequests(paymentKind, end) {
    while (moreRequests && requests.length <= end) {
        const { data } = await call({ action: 'list', kind: paymentKind, skip: providerOffset });
        const items = data.items;
        mode = data.mode;
        providerOffset += items.length;
        moreRequests = items.length === providerPageSize;
        if (period.value === 'today') {
            const dayStart = Date.parse(today + 'T00:00:00+05:30') / 1000;
            const dayEnd = dayStart + 86400;
            requests.push(...items.filter(item => item.created >= dayStart && item.created < dayEnd));
            // The existing provider listing pages start with the most recent requests.
            if (!items.some(item => item.created >= dayStart) ||
                items.some(item => item.created > 0 && item.created < dayStart)) moreRequests = false;
        } else {
            requests.push(...items);
        }
    }
}

async function run(operation, targetPage = 0) {
    if (busy) return;
    busy = true;
    const paymentKind = kind.value;
    const controls = [...form.elements, period, refresh, previous, next, ...list.querySelectorAll('button')];
    for (const control of controls) control.disabled = true;
    status.textContent = 'Contacting Razorpay…';
    try {
        if (operation.action !== 'list') {
            const { data } = await call({ ...operation, kind: paymentKind });
            resetRequests();
            if (operation.action === 'create') {
                render(data.items, paymentKind);
                pageStatus.textContent = 'Showing 1–1';
                status.textContent = `${data.mode} mode · Payment request created. Refresh to view the saved requests.`;
                moreRequests = false;
                return;
            }
        } else if (today !== clinicDateKey() || operation.refresh) {
            resetRequests();
            targetPage = 0;
        }
        const start = targetPage * pageSize;
        await readRequests(paymentKind, start + pageSize);
        const items = requests.slice(start, start + pageSize);
        render(items, paymentKind);
        page = targetPage;
        pageStatus.textContent = items.length ? `Showing ${start + 1}–${start + items.length}` : 'No matching requests';
        status.textContent = `${mode} mode.`;
    } catch (error) {
        status.textContent = error.code === 'functions/not-found'
            ? 'The Razorpay Firebase function is unavailable. Check its deployment.'
            : error.message || 'Razorpay operation failed.';
    } finally {
        busy = false;
        for (const control of controls) control.disabled = false;
        previous.disabled = page === 0;
        const nextStart = (page + 1) * pageSize;
        next.disabled = requests.length <= nextStart && (!moreRequests || requests.length < nextStart);
    }
}

form.addEventListener('submit', event => {
    event.preventDefault();
    const amount = Math.round(Number(form.elements.amount.value) * 100);
    void run({ action: 'create', amount, description: form.elements.description.value });
});
function refreshRequests() {
    list.replaceChildren();
    pageStatus.textContent = '';
    return run({ action: 'list', refresh: true });
}
kind.addEventListener('change', refreshRequests);
period.addEventListener('change', refreshRequests);
refresh.onclick = refreshRequests;
previous.onclick = () => run({ action: 'list' }, page - 1);
next.onclick = () => run({ action: 'list' }, page + 1);
void run({ action: 'list' });
