'use strict';

const STORAGE_KEY = 'corebiq.cashbook.v1';
const $ = (id) => document.getElementById(id);
const cashTypes = new Set(['Cash', 'Bank']);
const categoryTypes = ['Income', 'Expense', 'Transfer', 'Other'];
const ledgerTypes = ['Cash', 'Bank', 'Receivable', 'Payable', 'Income', 'Expense', 'Capital', 'Other'];
const today = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
const dateValue = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : today();
const money = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
const shortMoney = (value) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value) || 0);
const displayDate = (value) => {
  if (!value) return '—';
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
const monthKey = (value) => (value || '').slice(0, 7);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const uid = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

const seedState = () => ({
  version: 1,
  ledgers: [
    { id: 'LED-CASH-001', name: 'Cash on Hand', type: 'Cash', openingBalance: 0, createdAt: new Date().toISOString() },
    { id: 'LED-BANK-001', name: 'Bank Account', type: 'Bank', openingBalance: 0, createdAt: new Date().toISOString() },
    { id: 'LED-INCOME-001', name: 'Sales & Receipts', type: 'Income', openingBalance: 0, createdAt: new Date().toISOString() },
    { id: 'LED-EXPENSE-001', name: 'General Expenses', type: 'Expense', openingBalance: 0, createdAt: new Date().toISOString() }
  ],
  categories: [
    { id: 'CAT-INCOME-001', name: 'Sales & receipts', type: 'Income' },
    { id: 'CAT-EXPENSE-001', name: 'Office expense', type: 'Expense' },
    { id: 'CAT-EXPENSE-002', name: 'Travel', type: 'Expense' },
    { id: 'CAT-TRANSFER-001', name: 'Account transfer', type: 'Transfer' },
    { id: 'CAT-OTHER-001', name: 'Other', type: 'Other' }
  ],
  transactions: []
});

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.ledgers) || !Array.isArray(parsed.categories) || !Array.isArray(parsed.transactions)) return seedState();
    return { version: 1, ledgers: parsed.ledgers, categories: parsed.categories, transactions: parsed.transactions };
  } catch (error) {
    return seedState();
  }
}

let state = loadState();
let activeView = 'dashboard';
let noticeTimer = null;
let transactionFilters = { q: '', ledger: 'all', direction: 'all', from: '', to: '' };

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    showToast('Browser storage is full. Export a backup and remove old data.');
    return false;
  }
}

function byId(list, id) { return list.find((item) => item.id === id); }
function ledgerName(id) { return byId(state.ledgers, id)?.name || 'Unknown ledger'; }
function categoryName(id) { return byId(state.categories, id)?.name || 'No category'; }
function isCashLedger(id) { const ledger = byId(state.ledgers, id); return !!ledger && cashTypes.has(ledger.type); }
function getLedgerBalance(ledgerId, excludingId = '') {
  const ledger = byId(state.ledgers, ledgerId);
  if (!ledger) return 0;
  return Number(ledger.openingBalance || 0) + state.transactions.reduce((balance, transaction) => {
    if (transaction.id === excludingId) return balance;
    const amount = Number(transaction.amount) || 0;
    if (transaction.ledgerInId === ledgerId) return balance + amount;
    if (transaction.ledgerOutId === ledgerId) return balance - amount;
    return balance;
  }, 0);
}
function getCashOpening() {
  return state.ledgers.filter((ledger) => cashTypes.has(ledger.type)).reduce((sum, ledger) => sum + Number(ledger.openingBalance || 0), 0);
}
function cashDelta(transaction) {
  const amount = Number(transaction.amount) || 0;
  return (isCashLedger(transaction.ledgerInId) ? amount : 0) - (isCashLedger(transaction.ledgerOutId) ? amount : 0);
}
function transactionOrder(a, b) {
  return String(a.date).localeCompare(String(b.date)) || String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id));
}
function orderedTransactions() { return [...state.transactions].sort(transactionOrder); }
function getCashBalance() { return getCashOpening() + state.transactions.reduce((sum, transaction) => sum + cashDelta(transaction), 0); }
function balanceAfterTransaction(transactionId) {
  const rows = orderedTransactions();
  let balance = getCashOpening();
  for (const row of rows) {
    balance += cashDelta(row);
    if (row.id === transactionId) return balance;
  }
  return getCashBalance();
}
function cashTotalsInRange(from, to) {
  const rows = state.transactions.filter((transaction) => (!from || transaction.date >= from) && (!to || transaction.date <= to));
  return rows.reduce((totals, transaction) => {
    const delta = cashDelta(transaction);
    if (delta > 0) totals.in += delta;
    if (delta < 0) totals.out += Math.abs(delta);
    return totals;
  }, { in: 0, out: 0 });
}
function txCashFlow(transaction) {
  const delta = cashDelta(transaction);
  if (delta > 0) return 'in';
  if (delta < 0) return 'out';
  return 'transfer';
}
function monthRange() {
  const now = today();
  return { from: `${now.slice(0, 7)}-01`, to: now };
}
function refreshIcons() { if (window.lucide) window.lucide.createIcons(); }

function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function setActiveView(view) {
  if (!['dashboard', 'transactions', 'ledgers', 'categories'].includes(view)) return;
  activeView = view;
  render();
  $('main-content').scrollTo({ top: 0, behavior: 'smooth' });
  $('screen').focus({ preventScroll: true });
}

function pageHead(eyebrow, title, detail, actionLabel, actionName, icon = 'plus') {
  return `<div class="page-heading"><div><p class="eyebrow">${eyebrow}</p><h1>${title}</h1><p>${detail}</p></div><div class="heading-actions">${actionLabel ? `<button class="primary-btn" type="button" data-action="${actionName}"><i data-lucide="${icon}"></i><span>${actionLabel}</span></button>` : ''}</div></div>`;
}

function renderDashboard() {
  const { from, to } = monthRange();
  const totals = cashTotalsInRange(from, to);
  const allCashLedgers = state.ledgers.filter((ledger) => cashTypes.has(ledger.type));
  const recent = [...state.transactions].sort((a, b) => transactionOrder(b, a)).slice(0, 5);
  const monthTransactions = state.transactions.filter((transaction) => monthKey(transaction.date) === monthKey(today()));
  const balance = getCashBalance();
  return `${pageHead('CASH OVERVIEW', 'Cash overview', 'A clear view of your available cash and recent activity.', '', '')}
    <section class="hero-card" aria-label="Current cash balance">
      <div class="hero-top"><div><p class="hero-label">Available cash & bank balance</p><strong class="hero-balance">${money(balance)}</strong><span class="hero-tag"><i data-lucide="wallet-cards"></i>Calculated from Cash and Bank ledgers</span></div><div class="hero-actions"><button class="hero-action" type="button" data-action="new-transaction"><i data-lucide="plus"></i><span>Add transaction</span></button><button class="hero-action" type="button" data-view="ledgers"><i data-lucide="book-open"></i><span>Manage ledgers</span></button></div></div>
      <div class="hero-foot"><div class="hero-foot-item"><span>Cash in · this month</span><strong class="income">+ ${money(totals.in)}</strong></div><div class="hero-foot-item"><span>Cash out · this month</span><strong class="expense">− ${money(totals.out)}</strong></div><div class="hero-foot-item"><span>Transactions · this month</span><strong>${monthTransactions.length}</strong></div></div>
    </section>
    <section class="stat-grid" aria-label="Cash book summary">
      <div class="stat-card"><span class="stat-icon green"><i data-lucide="arrow-down-left"></i></span><div class="stat-copy"><span>Money received this month</span><strong>${shortMoney(totals.in)}</strong></div></div>
      <div class="stat-card"><span class="stat-icon amber"><i data-lucide="arrow-up-right"></i></span><div class="stat-copy"><span>Money paid this month</span><strong>${shortMoney(totals.out)}</strong></div></div>
      <div class="stat-card"><span class="stat-icon purple"><i data-lucide="book-open"></i></span><div class="stat-copy"><span>Active ledgers</span><strong>${state.ledgers.length}</strong></div></div>
      <div class="stat-card"><span class="stat-icon"><i data-lucide="arrow-left-right"></i></span><div class="stat-copy"><span>All transactions</span><strong>${state.transactions.length}</strong></div></div>
    </section>
    <div class="panel"><div class="section-heading"><div><h2>Recent transactions</h2><p>Your latest cash book entries</p></div><button class="text-link" type="button" data-view="transactions">View all <i data-lucide="arrow-right"></i></button></div>${recent.length ? `<div class="recent-list">${recent.map(renderRecentTransaction).join('')}</div>` : renderEmpty('No transactions yet', 'Add your first cash entry to start tracking the balance.', 'arrow-left-right', 'Add transaction', 'new-transaction')}</div>
    <div class="split-grid"><section class="panel"><div class="section-heading"><div><h2>Cash & bank ledgers</h2><p>Opening amount plus ledger entries</p></div><button class="text-link" type="button" data-view="ledgers">All ledgers <i data-lucide="arrow-right"></i></button></div><div class="mini-ledger-list">${allCashLedgers.length ? allCashLedgers.slice(0, 5).map(renderMiniLedger).join('') : `<div class="empty-state"><strong>No cash or bank ledgers</strong><p>Add a Cash or Bank ledger to calculate the available balance.</p></div>`}</div></section>
    <section class="panel"><div class="section-heading"><div><h2>Quick actions</h2><p>Keep your records up to date</p></div></div><div class="quick-actions"><button class="quick-action" type="button" data-action="new-transaction"><span class="quick-action-icon"><i data-lucide="plus"></i></span><span>Record a transaction</span></button><button class="quick-action" type="button" data-action="new-ledger"><span class="quick-action-icon"><i data-lucide="book-plus"></i></span><span>Add a ledger</span></button><button class="quick-action" type="button" data-action="new-category"><span class="quick-action-icon"><i data-lucide="tag"></i></span><span>Create a category</span></button></div></section></div>`;
}

function renderRecentTransaction(transaction) {
  const flow = txCashFlow(transaction);
  const title = transaction.reference || categoryName(transaction.categoryId);
  const subtitle = `${ledgerName(transaction.ledgerInId)} → ${ledgerName(transaction.ledgerOutId)}`;
  return `<div class="transaction-row"><div class="row-main"><span class="flow-dot ${flow === 'out' ? 'out' : flow === 'transfer' ? 'transfer' : ''}"><i data-lucide="${flow === 'out' ? 'arrow-up-right' : flow === 'transfer' ? 'arrow-left-right' : 'arrow-down-left'}"></i></span><div><div class="row-title">${escapeHtml(title)}</div><div class="row-sub">${escapeHtml(subtitle)}</div></div></div><div class="row-date">${displayDate(transaction.date)}</div><div class="row-reference">${escapeHtml(transaction.id)}</div><div class="row-amount ${flow === 'in' ? 'in' : flow === 'out' ? 'out' : ''}">${flow === 'in' ? '+' : flow === 'out' ? '−' : ''}${money(transaction.amount)}</div></div>`;
}

function renderMiniLedger(ledger) {
  const icon = ledger.type === 'Bank' ? 'landmark' : 'wallet';
  return `<div class="ledger-row"><div class="ledger-name"><span class="ledger-mark"><i data-lucide="${icon}"></i></span><div><strong>${escapeHtml(ledger.name)}</strong><span>${escapeHtml(ledger.type)} ledger</span></div></div><strong class="ledger-balance">${money(getLedgerBalance(ledger.id))}</strong></div>`;
}

function renderEmpty(title, description, icon, actionLabel, actionName) {
  return `<div class="empty-state"><span class="empty-art"><i data-lucide="${icon}"></i></span><strong>${title}</strong><p>${description}</p>${actionLabel ? `<button class="soft-btn" type="button" data-action="${actionName}"><i data-lucide="plus"></i>${actionLabel}</button>` : ''}</div>`;
}

function filteredTransactions() {
  const q = transactionFilters.q.trim().toLowerCase();
  return [...state.transactions].filter((transaction) => {
    const flow = txCashFlow(transaction);
    const searchable = [transaction.id, transaction.reference, transaction.notes, ledgerName(transaction.ledgerInId), ledgerName(transaction.ledgerOutId), categoryName(transaction.categoryId)].join(' ').toLowerCase();
    if (q && !searchable.includes(q)) return false;
    if (transactionFilters.ledger !== 'all' && transaction.ledgerInId !== transactionFilters.ledger && transaction.ledgerOutId !== transactionFilters.ledger) return false;
    if (transactionFilters.direction !== 'all' && flow !== transactionFilters.direction) return false;
    if (transactionFilters.from && transaction.date < transactionFilters.from) return false;
    if (transactionFilters.to && transaction.date > transactionFilters.to) return false;
    return true;
  }).sort((a, b) => transactionOrder(b, a));
}

function transactionTableRow(transaction) {
  const flow = txCashFlow(transaction);
  const signed = flow === 'in' ? '+' : flow === 'out' ? '−' : '';
  const extra = [categoryName(transaction.categoryId), transaction.reference].filter(Boolean).join(' · ');
  return `<tr><td class="id-cell">${escapeHtml(transaction.id)}</td><td>${displayDate(transaction.date)}</td><td><strong>${escapeHtml(ledgerName(transaction.ledgerInId))}</strong></td><td><strong>${escapeHtml(ledgerName(transaction.ledgerOutId))}</strong></td><td><span class="flow-pill ${flow}">${flow === 'in' ? 'Cash in' : flow === 'out' ? 'Cash out' : 'Transfer'}</span></td><td class="amount-cell ${flow}">${signed}${money(transaction.amount)}</td><td class="balance-cell">${money(balanceAfterTransaction(transaction.id))}</td><td><strong>${escapeHtml(transaction.reference || '—')}</strong>${transaction.notes ? `<span class="table-note">${escapeHtml(transaction.notes)}</span>` : ''}<span class="table-note">${escapeHtml(extra)}</span></td><td><div class="row-actions"><button class="small-icon-btn" type="button" data-action="edit-transaction" data-id="${escapeHtml(transaction.id)}" aria-label="Edit ${escapeHtml(transaction.id)}"><i data-lucide="pencil"></i></button><button class="small-icon-btn delete" type="button" data-action="delete-transaction" data-id="${escapeHtml(transaction.id)}" aria-label="Delete ${escapeHtml(transaction.id)}"><i data-lucide="trash-2"></i></button></div></td></tr>`;
}

function mobileTransaction(transaction) {
  const flow = txCashFlow(transaction);
  const signed = flow === 'in' ? '+' : flow === 'out' ? '−' : '';
  const title = transaction.reference || categoryName(transaction.categoryId);
  return `<article class="mobile-transaction"><div><div class="row-main"><span class="flow-dot ${flow === 'out' ? 'out' : flow === 'transfer' ? 'transfer' : ''}"><i data-lucide="${flow === 'out' ? 'arrow-up-right' : flow === 'transfer' ? 'arrow-left-right' : 'arrow-down-left'}"></i></span><div class="row-copy"><div class="row-title">${escapeHtml(title)}</div><div class="row-sub">${escapeHtml(transaction.id)} · ${flow === 'in' ? 'Cash in' : flow === 'out' ? 'Cash out' : 'Transfer'}</div></div></div><div class="mobile-tx-meta"><span>${displayDate(transaction.date)}</span><span>·</span><span>${escapeHtml(ledgerName(transaction.ledgerInId))} → ${escapeHtml(ledgerName(transaction.ledgerOutId))}</span></div></div><div class="mobile-tx-right"><div class="row-amount ${flow === 'in' ? 'in' : flow === 'out' ? 'out' : ''}">${signed}${money(transaction.amount)}</div><div class="balance-inline">Balance <strong>${money(balanceAfterTransaction(transaction.id))}</strong></div><div class="mobile-tx-actions"><button class="small-icon-btn" type="button" data-action="edit-transaction" data-id="${escapeHtml(transaction.id)}" aria-label="Edit transaction"><i data-lucide="pencil"></i></button><button class="small-icon-btn delete" type="button" data-action="delete-transaction" data-id="${escapeHtml(transaction.id)}" aria-label="Delete transaction"><i data-lucide="trash-2"></i></button></div></div></article>`;
}

function renderTransactions() {
  const rows = filteredTransactions();
  const allTotals = rows.reduce((sum, transaction) => {
    const delta = cashDelta(transaction);
    if (delta > 0) sum.in += delta;
    if (delta < 0) sum.out += Math.abs(delta);
    return sum;
  }, { in: 0, out: 0 });
  return `${pageHead('CASH BOOK', 'Transactions', 'Record and review money moving between your ledgers.', 'New transaction', 'new-transaction')}
    <div class="toolbar"><div class="toolbar-group"><label class="search-wrap"><span class="sr-only">Search transactions</span><i data-lucide="search"></i><input class="search-input" id="transaction-search" type="search" value="${escapeHtml(transactionFilters.q)}" placeholder="Search ID, name, ledger or note"></label></div><div class="toolbar-group"><select class="filter-select" id="filter-ledger" aria-label="Filter by ledger"><option value="all">All ledgers</option>${state.ledgers.map((ledger) => `<option value="${escapeHtml(ledger.id)}" ${transactionFilters.ledger === ledger.id ? 'selected' : ''}>${escapeHtml(ledger.name)}</option>`).join('')}</select><select class="filter-select" id="filter-direction" aria-label="Filter by cash direction"><option value="all">All entries</option><option value="in" ${transactionFilters.direction === 'in' ? 'selected' : ''}>Cash in</option><option value="out" ${transactionFilters.direction === 'out' ? 'selected' : ''}>Cash out</option><option value="transfer" ${transactionFilters.direction === 'transfer' ? 'selected' : ''}>Transfers</option></select></div><div class="toolbar-group"><label class="date-filter"><span>From</span><input class="date-input" id="filter-from" type="date" value="${escapeHtml(transactionFilters.from)}" aria-label="From date"></label><label class="date-filter"><span>To</span><input class="date-input" id="filter-to" type="date" value="${escapeHtml(transactionFilters.to)}" aria-label="To date"></label><button class="plain-btn" type="button" data-action="clear-filters">Clear</button></div></div>
    <div class="list-heading"><strong>${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}</strong><span>Cash in ${money(allTotals.in)} &nbsp;·&nbsp; Cash out ${money(allTotals.out)}</span></div>
    ${rows.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>ID</th><th>Date</th><th>Ledger In</th><th>Ledger Out</th><th>Flow</th><th>Amount</th><th>Balance</th><th>Ref / Name · Category</th><th><span class="sr-only">Actions</span></th></tr></thead><tbody>${rows.map(transactionTableRow).join('')}</tbody></table></div><div class="mobile-transaction-list">${rows.map(mobileTransaction).join('')}</div>` : renderEmpty('No matching transactions', state.transactions.length ? 'Try changing the search or filters.' : 'Create an entry with both ledger sides and an amount.', 'arrow-left-right', state.transactions.length ? '' : 'New transaction', state.transactions.length ? '' : 'new-transaction')}`;
}

function ledgerTransactions(ledgerId) { return state.transactions.filter((transaction) => transaction.ledgerInId === ledgerId || transaction.ledgerOutId === ledgerId); }
function renderLedgerCard(ledger) {
  const related = ledgerTransactions(ledger.id);
  const received = related.filter((transaction) => transaction.ledgerInId === ledger.id).reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  const paid = related.filter((transaction) => transaction.ledgerOutId === ledger.id).reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  const icon = ledger.type === 'Bank' ? 'landmark' : ledger.type === 'Cash' ? 'wallet' : ledger.type === 'Income' ? 'trending-up' : ledger.type === 'Expense' ? 'receipt' : 'book-open';
  return `<article class="ledger-card"><div class="card-top"><div class="ledger-card-title"><span class="ledger-mark"><i data-lucide="${icon}"></i></span><div><h3>${escapeHtml(ledger.name)}</h3><p>${escapeHtml(ledger.type)} · ${related.length} ${related.length === 1 ? 'entry' : 'entries'}</p></div></div><div class="card-more"><button class="small-icon-btn" type="button" data-action="edit-ledger" data-id="${escapeHtml(ledger.id)}" aria-label="Edit ${escapeHtml(ledger.name)}"><i data-lucide="pencil"></i></button><button class="small-icon-btn delete" type="button" data-action="delete-ledger" data-id="${escapeHtml(ledger.id)}" aria-label="Delete ${escapeHtml(ledger.name)}"><i data-lucide="trash-2"></i></button></div></div><div class="card-balance"><span>Current balance</span><strong>${money(getLedgerBalance(ledger.id))}</strong></div><div class="card-stats"><div class="card-stat"><span>Opening balance</span><strong>${money(ledger.openingBalance)}</strong></div><div class="card-stat"><span>Ledger in</span><strong class="income">+${money(received)}</strong></div><div class="card-stat"><span>Ledger out</span><strong class="expense">−${money(paid)}</strong></div><div class="card-stat"><span>Net movement</span><strong>${money(received - paid)}</strong></div></div></article>`;
}

function renderLedgers() {
  const cashCount = state.ledgers.filter((ledger) => cashTypes.has(ledger.type)).length;
  return `${pageHead('ACCOUNT SETUP', 'Ledgers', 'Set up your cash, bank and other accounts with opening balances.', 'Add ledger', 'new-ledger')}
    <div class="list-heading"><strong>${state.ledgers.length} ${state.ledgers.length === 1 ? 'ledger' : 'ledgers'}</strong><span>${cashCount} Cash / Bank ledgers contribute to the available cash balance</span></div>
    ${state.ledgers.length ? `<div class="ledger-grid">${state.ledgers.map(renderLedgerCard).join('')}</div>` : renderEmpty('No ledgers set up', 'Add a cash ledger to start recording entries and balances.', 'book-open', 'Add ledger', 'new-ledger')}`;
}

function categoryTotal(category) {
  return state.transactions.filter((transaction) => transaction.categoryId === category.id).reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
}
function renderCategoryCard(category) {
  const count = state.transactions.filter((transaction) => transaction.categoryId === category.id).length;
  return `<article class="category-card type-${category.type.toLowerCase()}"><div class="card-top"><div><h3>${escapeHtml(category.name)}</h3><p><span class="type-pill ${category.type.toLowerCase()}">${escapeHtml(category.type)}</span></p></div><div class="card-more"><button class="small-icon-btn" type="button" data-action="edit-category" data-id="${escapeHtml(category.id)}" aria-label="Edit ${escapeHtml(category.name)}"><i data-lucide="pencil"></i></button><button class="small-icon-btn delete" type="button" data-action="delete-category" data-id="${escapeHtml(category.id)}" aria-label="Delete ${escapeHtml(category.name)}"><i data-lucide="trash-2"></i></button></div></div><div class="cat-summary"><span>${count} ${count === 1 ? 'transaction' : 'transactions'}</span><strong>${money(categoryTotal(category))}</strong></div></article>`;
}
function renderCategories() {
  const counts = categoryTypes.map((type) => ({ type, count: state.categories.filter((category) => category.type === type).length }));
  return `${pageHead('ACCOUNT SETUP', 'Categories', 'Group entries for clearer reporting and review.', 'Add category', 'new-category')}
    <div class="list-heading"><strong>${state.categories.length} categories</strong><span>${counts.map((row) => `${row.count} ${row.type}`).join(' · ')}</span></div>
    ${state.categories.length ? `<div class="category-grid">${state.categories.map(renderCategoryCard).join('')}</div>` : renderEmpty('No categories yet', 'Create a category to organize transactions.', 'tags', 'Add category', 'new-category')}`;
}

function render() {
  const screen = $('screen');
  screen.innerHTML = activeView === 'dashboard' ? renderDashboard() : activeView === 'transactions' ? renderTransactions() : activeView === 'ledgers' ? renderLedgers() : renderCategories();
  document.querySelectorAll('[data-view]').forEach((button) => {
    const active = button.dataset.view === activeView;
    button.classList.toggle('is-active', active);
    if (button.hasAttribute('aria-current')) button.removeAttribute('aria-current');
    if (active && button.classList.contains('nav-item')) button.setAttribute('aria-current', 'page');
  });
  $('transaction-count').textContent = String(state.transactions.length);
  refreshIcons();
}

function optionMarkup(items, selected, labeler = (item) => item.name, valueKey = 'id') {
  return items.map((item) => `<option value="${escapeHtml(item[valueKey])}" ${item[valueKey] === selected ? 'selected' : ''}>${escapeHtml(labeler(item))}</option>`).join('');
}

function openModal(title, subtitle, body, wide = false) {
  $('modal-host').innerHTML = `<div class="modal-overlay" data-action="close-modal"><section class="modal-card ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="modal-title" tabindex="-1"><div class="modal-heading"><div><h2 id="modal-title">${title}</h2><p>${subtitle}</p></div><button class="icon-btn" type="button" data-action="close-modal" aria-label="Close dialog"><i data-lucide="x"></i></button></div>${body}</section></div>`;
  refreshIcons();
  $('modal-host').querySelector('.modal-card').focus({ preventScroll: true });
}
function closeModal() { $('modal-host').replaceChildren(); }

function makeTransactionId(date, currentId = '') {
  const key = (date || today()).slice(2, 7).replace('-', '');
  const prefix = `CT-${key}-`;
  const values = state.transactions.filter((row) => row.id !== currentId && row.id.startsWith(prefix)).map((row) => Number(row.id.slice(prefix.length))).filter(Number.isFinite);
  return `${prefix}${String(Math.max(0, ...values) + 1).padStart(4, '0')}`;
}

function transactionForm(transaction = null) {
  const id = transaction?.id || makeTransactionId(today());
  const activeLedgers = state.ledgers;
  const categoryOptions = state.categories;
  const body = `<form id="transaction-form" class="modal-form" novalidate><div class="form-grid"><div class="form-section-label">Transaction details</div><div class="field"><label for="tx-id">ID</label><input id="tx-id" value="${escapeHtml(id)}" readonly></div><div class="field"><label for="tx-date">Date <span class="required">*</span></label><input id="tx-date" type="date" value="${escapeHtml(transaction?.date || today())}" required></div><div class="field"><label for="tx-amount">Amount (₹) <span class="required">*</span></label><input id="tx-amount" type="number" inputmode="decimal" min="0.01" step="0.01" value="${transaction ? escapeHtml(transaction.amount) : ''}" placeholder="0.00" required></div><div class="balance-preview"><span>Cash balance after this entry</span><strong id="tx-balance-preview">${money(getCashBalance())}</strong></div><div class="form-section-label">Ledger posting</div><div class="field"><label for="tx-ledger-in">Ledger In <span class="required">*</span></label><select id="tx-ledger-in" required><option value="">Select ledger</option>${optionMarkup(activeLedgers, transaction?.ledgerInId || activeLedgers.find((ledger) => ledger.type === 'Cash')?.id || '')}</select></div><div class="field"><label for="tx-ledger-out">Ledger Out <span class="required">*</span></label><select id="tx-ledger-out" required><option value="">Select ledger</option>${optionMarkup(activeLedgers, transaction?.ledgerOutId || activeLedgers.find((ledger) => ledger.type === 'Income')?.id || activeLedgers.find((ledger) => ledger.id !== (activeLedgers.find((ledger) => ledger.type === 'Cash')?.id))?.id || '')}</select></div><div class="field"><label for="tx-category">Category <span class="required">*</span></label><select id="tx-category" required><option value="">Select category</option>${optionMarkup(categoryOptions, transaction?.categoryId || categoryOptions[0]?.id || '')}</select></div><div class="field"><label for="tx-reference">Ref No / Name</label><input id="tx-reference" value="${escapeHtml(transaction?.reference || '')}" maxlength="100" placeholder="Receipt no. or person / business"></div><div class="field full"><label for="tx-notes">Notes</label><textarea id="tx-notes" maxlength="500" placeholder="Add a short note about this transaction">${escapeHtml(transaction?.notes || '')}</textarea></div></div><p class="field-help">Use Ledger In for the account receiving value and Ledger Out for the account giving value. Choose a Cash or Bank ledger on one side for the cash balance to move.</p><p id="tx-error" class="inline-error" role="alert" hidden></p><div class="modal-actions"><button class="plain-btn" type="button" data-action="close-modal">Cancel</button><button class="primary-btn" type="submit"><i data-lucide="check"></i><span>${transaction ? 'Save changes' : 'Save transaction'}</span></button></div></form>`;
  openModal(transaction ? 'Edit transaction' : 'New transaction', 'Enter the amount and both sides of the ledger entry.', body, true);
  updateTransactionPreview(transaction?.id || '');
}

function updateTransactionPreview(excludingId = '') {
  const amount = Number($('tx-amount')?.value) || 0;
  const inId = $('tx-ledger-in')?.value;
  const outId = $('tx-ledger-out')?.value;
  const draft = { id: 'draft', date: dateValue($('tx-date')?.value || today()), amount, ledgerInId: inId, ledgerOutId: outId, createdAt: new Date().toISOString() };
  const rows = orderedTransactions().filter((row) => row.id !== excludingId);
  rows.push(draft);
  rows.sort(transactionOrder);
  let balance = getCashOpening();
  let result = balance;
  for (const row of rows) {
    balance += cashDelta(row);
    if (row.id === 'draft') result = balance;
  }
  const output = $('tx-balance-preview');
  if (output) output.textContent = money(result);
}

function setFormError(message) {
  const error = $('tx-error');
  if (!error) return;
  error.textContent = message;
  error.hidden = !message;
}

function submitTransaction(event) {
  event.preventDefault();
  const existing = byId(state.transactions, $('tx-id').value);
  const date = $('tx-date').value;
  const amount = Number($('tx-amount').value);
  const ledgerInId = $('tx-ledger-in').value;
  const ledgerOutId = $('tx-ledger-out').value;
  const categoryId = $('tx-category').value;
  if (!date) return setFormError('Choose a transaction date.');
  if (!Number.isFinite(amount) || amount <= 0) return setFormError('Enter an amount greater than zero.');
  if (!ledgerInId || !ledgerOutId) return setFormError('Select both Ledger In and Ledger Out.');
  if (ledgerInId === ledgerOutId) return setFormError('Ledger In and Ledger Out must be different.');
  if (!categoryId) return setFormError('Select a category.');
  if (!byId(state.ledgers, ledgerInId) || !byId(state.ledgers, ledgerOutId)) return setFormError('One of the selected ledgers is no longer available.');
  if (!byId(state.categories, categoryId)) return setFormError('The selected category is no longer available.');
  const item = { id: $('tx-id').value, date, amount: Math.round(amount * 100) / 100, ledgerInId, ledgerOutId, categoryId, reference: $('tx-reference').value.trim(), notes: $('tx-notes').value.trim(), createdAt: existing?.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
  if (existing) state.transactions = state.transactions.map((row) => row.id === item.id ? item : row);
  else state.transactions.push(item);
  saveState();
  closeModal();
  render();
  showToast(existing ? 'Transaction updated.' : 'Transaction saved.');
}

function ledgerForm(ledger = null) {
  const body = `<form id="ledger-form" class="modal-form" novalidate><div class="form-grid"><div class="field full"><label for="ledger-name">Ledger name <span class="required">*</span></label><input id="ledger-name" maxlength="80" value="${escapeHtml(ledger?.name || '')}" placeholder="e.g. Cash on Hand" required></div><div class="field"><label for="ledger-type">Ledger type <span class="required">*</span></label><select id="ledger-type" required>${ledgerTypes.map((type) => `<option ${type === (ledger?.type || 'Cash') ? 'selected' : ''}>${type}</option>`).join('')}</select></div><div class="field"><label for="ledger-opening">Opening balance (₹)</label><input id="ledger-opening" type="number" inputmode="decimal" step="0.01" value="${escapeHtml(ledger?.openingBalance ?? 0)}"><span class="field-help">Enter a minus sign for a credit or negative opening balance.</span></div>${ledger ? `<input id="ledger-id" type="hidden" value="${escapeHtml(ledger.id)}">` : ''}</div><p id="ledger-error" class="inline-error" role="alert" hidden></p><div class="modal-actions"><button class="plain-btn" type="button" data-action="close-modal">Cancel</button><button class="primary-btn" type="submit"><i data-lucide="check"></i><span>${ledger ? 'Save ledger' : 'Create ledger'}</span></button></div></form>`;
  openModal(ledger ? 'Edit ledger' : 'New ledger', 'Opening balances and transactions calculate each ledger balance.', body);
}

function submitLedger(event) {
  event.preventDefault();
  const name = $('ledger-name').value.trim();
  const type = $('ledger-type').value;
  const openingBalance = Number($('ledger-opening').value) || 0;
  const id = $('ledger-id')?.value;
  const duplicate = state.ledgers.some((ledger) => ledger.id !== id && ledger.name.trim().toLowerCase() === name.toLowerCase());
  if (!name) return showInlineError('ledger-error', 'Enter a ledger name.');
  if (duplicate) return showInlineError('ledger-error', 'A ledger with this name already exists.');
  if (!Number.isFinite(openingBalance)) return showInlineError('ledger-error', 'Enter a valid opening balance.');
  if (id) state.ledgers = state.ledgers.map((ledger) => ledger.id === id ? { ...ledger, name, type, openingBalance: Math.round(openingBalance * 100) / 100 } : ledger);
  else state.ledgers.push({ id: uid('LED'), name, type, openingBalance: Math.round(openingBalance * 100) / 100, createdAt: new Date().toISOString() });
  saveState();
  closeModal();
  render();
  showToast(id ? 'Ledger updated.' : 'Ledger created.');
}

function showInlineError(id, message) { const node = $(id); node.textContent = message; node.hidden = false; }

function categoryForm(category = null) {
  const body = `<form id="category-form" class="modal-form" novalidate><div class="form-grid"><div class="field full"><label for="category-name">Category name <span class="required">*</span></label><input id="category-name" maxlength="70" value="${escapeHtml(category?.name || '')}" placeholder="e.g. Vehicle expense" required></div><div class="field full"><label for="category-type">Category type <span class="required">*</span></label><select id="category-type" required>${categoryTypes.map((type) => `<option ${type === (category?.type || 'Expense') ? 'selected' : ''}>${type}</option>`).join('')}</select></div>${category ? `<input id="category-id" type="hidden" value="${escapeHtml(category.id)}">` : ''}</div><p id="category-error" class="inline-error" role="alert" hidden></p><div class="modal-actions"><button class="plain-btn" type="button" data-action="close-modal">Cancel</button><button class="primary-btn" type="submit"><i data-lucide="check"></i><span>${category ? 'Save category' : 'Create category'}</span></button></div></form>`;
  openModal(category ? 'Edit category' : 'New category', 'Choose a type to keep reports and lists organized.', body);
}

function submitCategory(event) {
  event.preventDefault();
  const name = $('category-name').value.trim();
  const type = $('category-type').value;
  const id = $('category-id')?.value;
  const duplicate = state.categories.some((category) => category.id !== id && category.name.trim().toLowerCase() === name.toLowerCase());
  if (!name) return showInlineError('category-error', 'Enter a category name.');
  if (duplicate) return showInlineError('category-error', 'A category with this name already exists.');
  if (id) state.categories = state.categories.map((category) => category.id === id ? { ...category, name, type } : category);
  else state.categories.push({ id: uid('CAT'), name, type });
  saveState();
  closeModal();
  render();
  showToast(id ? 'Category updated.' : 'Category created.');
}

function deleteTransaction(id) {
  const transaction = byId(state.transactions, id);
  if (!transaction || !window.confirm(`Delete transaction ${transaction.id}? Its running balance will be recalculated.`)) return;
  state.transactions = state.transactions.filter((row) => row.id !== id);
  saveState(); render(); showToast('Transaction deleted; balances recalculated.');
}
function deleteLedger(id) {
  const ledger = byId(state.ledgers, id);
  if (!ledger) return;
  if (ledgerTransactions(id).length) return showToast('This ledger is used in transactions. Move or remove those entries first.');
  if (!window.confirm(`Delete ledger “${ledger.name}”?`)) return;
  state.ledgers = state.ledgers.filter((row) => row.id !== id);
  saveState(); render(); showToast('Ledger deleted.');
}
function deleteCategory(id) {
  const category = byId(state.categories, id);
  if (!category) return;
  if (state.transactions.some((transaction) => transaction.categoryId === id)) return showToast('This category is used in transactions. Change those entries first.');
  if (!window.confirm(`Delete category “${category.name}”?`)) return;
  state.categories = state.categories.filter((row) => row.id !== id);
  saveState(); render(); showToast('Category deleted.');
}

function csvCell(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
function exportCsv() {
  const headers = ['ID', 'Date', 'Ledger In', 'Ledger Out', 'Amount (INR)', 'Balance (INR)', 'Ref No / Name', 'Category', 'Notes'];
  const rows = [...state.transactions].sort((a, b) => transactionOrder(b, a)).map((transaction) => [transaction.id, transaction.date, ledgerName(transaction.ledgerInId), ledgerName(transaction.ledgerOutId), Number(transaction.amount || 0).toFixed(2), balanceAfterTransaction(transaction.id).toFixed(2), transaction.reference, categoryName(transaction.categoryId), transaction.notes]);
  const csv = [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  downloadBlob(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }), `cash-book-transactions-${today()}.csv`);
  showToast('CSV export downloaded.');
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function backupData() {
  const backup = { app: 'COREBIQ Cash Book', version: 1, exportedAt: new Date().toISOString(), data: state };
  downloadBlob(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), `cash-book-backup-${today()}.json`);
  showToast('Backup downloaded.');
}
function restoreData(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result));
      const data = parsed.data || parsed;
      if (!Array.isArray(data.ledgers) || !Array.isArray(data.categories) || !Array.isArray(data.transactions)) throw new Error('The file is not a Cash Book backup.');
      const ids = data.transactions.map((transaction) => transaction.id);
      if (new Set(ids).size !== ids.length) throw new Error('Backup contains duplicate transaction IDs.');
      const ledgerIds = new Set(data.ledgers.map((ledger) => ledger.id));
      const categoryIds = new Set(data.categories.map((category) => category.id));
      const validTransactions = data.transactions.every((transaction) => ledgerIds.has(transaction.ledgerInId) && ledgerIds.has(transaction.ledgerOutId) && categoryIds.has(transaction.categoryId) && Number(transaction.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(transaction.date));
      if (!validTransactions) throw new Error('Backup has transactions with missing ledgers, categories, dates or amounts.');
      if (!window.confirm('Replace this browser’s Cash Book data with the selected backup?')) return;
      state = { version: 1, ledgers: data.ledgers, categories: data.categories, transactions: data.transactions };
      saveState(); render(); showToast('Backup restored.');
    } catch (error) {
      showToast(error.message || 'Could not read this backup file.');
    }
  };
  reader.readAsText(file);
}

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-view], [data-action]');
  if (!target) return;
  if (target.dataset.view) return setActiveView(target.dataset.view);
  const { action, id } = target.dataset;
  if (action === 'new-transaction') {
    if (state.ledgers.length < 2) return showToast('Create at least two ledgers before recording a transaction.');
    if (!state.categories.length) return showToast('Create a category before recording a transaction.');
    transactionForm();
  } else if (action === 'edit-transaction') transactionForm(byId(state.transactions, id));
  else if (action === 'delete-transaction') deleteTransaction(id);
  else if (action === 'new-ledger') ledgerForm();
  else if (action === 'edit-ledger') ledgerForm(byId(state.ledgers, id));
  else if (action === 'delete-ledger') deleteLedger(id);
  else if (action === 'new-category') categoryForm();
  else if (action === 'edit-category') categoryForm(byId(state.categories, id));
  else if (action === 'delete-category') deleteCategory(id);
  else if (action === 'export-csv') exportCsv();
  else if (action === 'backup') backupData();
  else if (action === 'clear-filters') { transactionFilters = { q: '', ledger: 'all', direction: 'all', from: '', to: '' }; render(); }
  else if (action === 'close-modal' && (target.classList.contains('icon-btn') || target.classList.contains('plain-btn') || target === event.target)) closeModal();
});

document.addEventListener('submit', (event) => {
  if (event.target.id === 'transaction-form') submitTransaction(event);
  if (event.target.id === 'ledger-form') submitLedger(event);
  if (event.target.id === 'category-form') submitCategory(event);
});

document.addEventListener('input', (event) => {
  if (event.target.id === 'transaction-search') {
    const cursor = event.target.selectionStart;
    transactionFilters.q = event.target.value;
    render();
    const input = $('transaction-search'); input.focus(); input.setSelectionRange(cursor, cursor);
  }
  if (['tx-amount', 'tx-date', 'tx-ledger-in', 'tx-ledger-out'].includes(event.target.id)) updateTransactionPreview($('tx-id')?.value || '');
});
document.addEventListener('change', (event) => {
  const filterMap = { 'filter-ledger': 'ledger', 'filter-direction': 'direction', 'filter-from': 'from', 'filter-to': 'to' };
  if (filterMap[event.target.id]) { transactionFilters[filterMap[event.target.id]] = event.target.value; render(); }
});
$('restore-file').addEventListener('change', (event) => {
  const file = event.target.files?.[0];
  if (file) restoreData(file);
  event.target.value = '';
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && $('modal-host').childElementCount) closeModal();
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
render();
