(function () {
  "use strict";

  var STORAGE_KEY = "corebiq.cash-voucher.v1";
  var state = loadState();
  var toastTimer = null;
  var ACTIVE_VIEW = "overview";

  function defaultState() {
    return {
      version: 1,
      categories: [
        { id: "cat-assets", name: "Cash & Bank", type: "Asset" },
        { id: "cat-income", name: "Income", type: "Income" },
        { id: "cat-expenses", name: "Expenses", type: "Expense" },
        { id: "cat-equity", name: "Capital", type: "Equity" },
        { id: "cat-liability", name: "Liability", type: "Liability" },
        { id: "cat-transfer", name: "Transfers", type: "Transfer" }
      ],
      ledgers: [
        { id: "led-cash", name: "Cash in Hand", categoryId: "cat-assets", openingBalance: 0, openingSide: "debit", isCash: true },
        { id: "led-sales", name: "Sales & Receipts", categoryId: "cat-income", openingBalance: 0, openingSide: "credit", isCash: false },
        { id: "led-expenses", name: "General Expenses", categoryId: "cat-expenses", openingBalance: 0, openingSide: "debit", isCash: false },
        { id: "led-capital", name: "Owner's Capital", categoryId: "cat-equity", openingBalance: 0, openingSide: "credit", isCash: false }
      ],
      transactions: []
    };
  }

  function loadState() {
    try {
      var saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && Array.isArray(saved.categories) && Array.isArray(saved.ledgers) && Array.isArray(saved.transactions)) {
        saved.categories = saved.categories.filter(function (x) { return x && x.id && x.name; });
        saved.ledgers = saved.ledgers.filter(function (x) { return x && x.id && x.name; });
        saved.transactions = saved.transactions.filter(function (x) {
          return x && x.id && x.date && x.ledgerIn && x.ledgerOut && Number.isFinite(Number(x.amount));
        });
        if (!saved.ledgers.some(function (x) { return x.isCash; }) && saved.ledgers.length) saved.ledgers[0].isCash = true;
        return saved;
      }
    } catch (error) {
      console.warn("Could not read local cash data.", error);
    }
    return defaultState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      return true;
    } catch (error) {
      showToast("Could not save data. Download a backup and free browser storage.");
      return false;
    }
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }

  function roundMoney(value) { return Math.round((Number(value) + Number.EPSILON) * 100) / 100; }
  function money(value) {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value) || 0);
  }
  function formatDate(dateString) {
    if (!dateString) return "—";
    var parts = dateString.split("-");
    if (parts.length !== 3) return dateString;
    var date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }
  function todayIso() {
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function uid(prefix) { return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7); }
  function getLedger(id) { return state.ledgers.find(function (item) { return item.id === id; }); }
  function getCategory(id) { return state.categories.find(function (item) { return item.id === id; }); }
  function getCashLedger() { return state.ledgers.find(function (ledger) { return ledger.isCash; }) || null; }
  function byDateAscending(a, b) {
    var dateOrder = a.date.localeCompare(b.date);
    if (dateOrder) return dateOrder;
    return String(a.createdAt || a.id).localeCompare(String(b.createdAt || b.id));
  }
  function byDateDescending(a, b) { return byDateAscending(b, a); }

  function calculateBalances(transactions) {
    var ledgerBalances = {};
    state.ledgers.forEach(function (ledger) {
      var open = Number(ledger.openingBalance) || 0;
      ledgerBalances[ledger.id] = ledger.openingSide === "credit" ? -open : open;
    });
    var cashLedger = getCashLedger();
    var cashBalance = cashLedger ? ledgerBalances[cashLedger.id] || 0 : 0;
    var cashByTransaction = {};
    (transactions || state.transactions).slice().sort(byDateAscending).forEach(function (tx) {
      var amount = Number(tx.amount) || 0;
      ledgerBalances[tx.ledgerIn] = (ledgerBalances[tx.ledgerIn] || 0) + amount;
      ledgerBalances[tx.ledgerOut] = (ledgerBalances[tx.ledgerOut] || 0) - amount;
      if (cashLedger) {
        if (tx.ledgerIn === cashLedger.id) cashBalance += amount;
        if (tx.ledgerOut === cashLedger.id) cashBalance -= amount;
      }
      cashByTransaction[tx.id] = roundMoney(cashBalance);
    });
    return { ledgerBalances: ledgerBalances, cashByTransaction: cashByTransaction, cashBalance: roundMoney(cashBalance) };
  }

  function signedBalance(amount) {
    return money(Math.abs(amount)) + (amount < 0 ? " Cr" : " Dr");
  }

  function iconRefresh() {
    if (window.lucide && typeof window.lucide.createIcons === "function") window.lucide.createIcons();
  }

  function showToast(message) {
    var toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("show");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove("show"); }, 2600);
  }

  function showView(viewName) {
    if (!["overview", "transactions", "ledgers", "categories"].includes(viewName)) return;
    ACTIVE_VIEW = viewName;
    document.querySelectorAll(".page-view").forEach(function (page) {
      page.hidden = page.id !== "view-" + viewName;
    });
    document.querySelectorAll(".nav-button").forEach(function (button) {
      if (button.dataset.view === viewName) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    if (viewName === "transactions") renderTransactions();
    if (viewName === "ledgers") renderLedgers();
    if (viewName === "categories") renderCategories();
    iconRefresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderAll() {
    renderOverview();
    renderTransactions();
    renderLedgers();
    renderCategories();
    iconRefresh();
  }

  function renderOverview() {
    var cash = getCashLedger();
    var balances = calculateBalances();
    document.getElementById("cashLedgerLabel").textContent = cash ? cash.name : "Cash balance";
    document.getElementById("cashBalance").textContent = money(balances.cashBalance);
    document.getElementById("cashBalanceHint").textContent = cash ? "Opening balance plus recorded cash movement" : "Mark a ledger as cash in hand to track cash movement";

    var now = new Date();
    var monthTransactions = state.transactions.filter(function (tx) {
      var p = tx.date.split("-");
      return Number(p[0]) === now.getFullYear() && Number(p[1]) === now.getMonth() + 1;
    });
    var cashIn = 0;
    var cashOut = 0;
    monthTransactions.forEach(function (tx) {
      if (cash && tx.ledgerIn === cash.id) cashIn += Number(tx.amount) || 0;
      if (cash && tx.ledgerOut === cash.id) cashOut += Number(tx.amount) || 0;
    });
    document.getElementById("monthIn").textContent = money(cashIn);
    document.getElementById("monthOut").textContent = money(cashOut);
    document.getElementById("monthNet").textContent = money(cashIn - cashOut);
    document.getElementById("monthCount").textContent = String(monthTransactions.length);

    renderChart(cash);
    renderRecent(cash);
  }

  function renderChart(cash) {
    var root = document.getElementById("movementChart");
    var days = [];
    var today = new Date();
    for (var offset = 6; offset >= 0; offset--) {
      var date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      var iso = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
      var ins = 0, outs = 0;
      state.transactions.forEach(function (tx) {
        if (tx.date !== iso || !cash) return;
        if (tx.ledgerIn === cash.id) ins += Number(tx.amount) || 0;
        if (tx.ledgerOut === cash.id) outs += Number(tx.amount) || 0;
      });
      days.push({ date: date, inValue: ins, outValue: outs });
    }
    var max = Math.max.apply(null, days.map(function (d) { return Math.max(d.inValue, d.outValue); }).concat([1]));
    root.innerHTML = days.map(function (item) {
      var inHeight = item.inValue ? Math.max(4, Math.round(item.inValue / max * 100)) : 2;
      var outHeight = item.outValue ? Math.max(4, Math.round(item.outValue / max * 100)) : 2;
      var label = item.date.toLocaleDateString("en-IN", { weekday: "short" });
      return '<div class="chart-day" title="' + escapeHtml(formatDate(item.date.getFullYear() + "-" + String(item.date.getMonth() + 1).padStart(2, "0") + "-" + String(item.date.getDate()).padStart(2, "0"))) + ' · in ' + escapeHtml(money(item.inValue)) + ' · out ' + escapeHtml(money(item.outValue)) + '">' +
        '<div class="chart-bars"><span class="chart-bar inflow" style="height:' + inHeight + '%"></span><span class="chart-bar outflow" style="height:' + outHeight + '%"></span></div><span class="chart-day-label">' + escapeHtml(label) + '</span></div>';
    }).join("");
  }

  function renderRecent(cash) {
    var root = document.getElementById("recentTransactions");
    var entries = state.transactions.slice().sort(byDateDescending).slice(0, 5);
    if (!entries.length) {
      root.innerHTML = '<div class="empty-inline"><i data-lucide="receipt-text"></i><span>No entries recorded yet</span></div>';
      return;
    }
    root.innerHTML = entries.map(function (tx) {
      var incoming = cash && tx.ledgerIn === cash.id;
      var other = getLedger(incoming ? tx.ledgerOut : tx.ledgerIn);
      var label = tx.reference || (other ? other.name : "Cash entry");
      return '<div class="recent-item"><span class="recent-icon ' + (incoming ? "in" : "out") + '"><i data-lucide="' + (incoming ? "arrow-down-left" : "arrow-up-right") + '"></i></span><div class="recent-description"><strong>' + escapeHtml(label) + '</strong><small>' + escapeHtml(formatDate(tx.date)) + " · " + escapeHtml(tx.id) + '</small></div><span class="recent-amount ' + (incoming ? "in" : "out") + '">' + (incoming ? "+" : "−") + escapeHtml(money(tx.amount)) + '</span></div>';
    }).join("");
  }

  function getFilteredTransactions() {
    var query = (document.getElementById("transactionSearch").value || "").trim().toLowerCase();
    var from = document.getElementById("dateFrom").value;
    var to = document.getElementById("dateTo").value;
    return state.transactions.filter(function (tx) {
      if (from && tx.date < from) return false;
      if (to && tx.date > to) return false;
      if (!query) return true;
      var names = [tx.id, tx.reference, tx.notes, getLedger(tx.ledgerIn) && getLedger(tx.ledgerIn).name, getLedger(tx.ledgerOut) && getLedger(tx.ledgerOut).name].join(" ").toLowerCase();
      return names.includes(query);
    }).sort(byDateDescending);
  }

  function renderTransactions() {
    var rows = getFilteredTransactions();
    var body = document.getElementById("transactionsBody");
    var empty = document.getElementById("transactionsEmpty");
    var balances = calculateBalances();
    empty.hidden = rows.length !== 0;
    body.innerHTML = rows.map(function (tx) {
      var inLedger = getLedger(tx.ledgerIn);
      var outLedger = getLedger(tx.ledgerOut);
      var cashBalance = balances.cashByTransaction[tx.id];
      var inName = inLedger ? inLedger.name : "Deleted ledger";
      var outName = outLedger ? outLedger.name : "Deleted ledger";
      return '<tr><td>' + escapeHtml(formatDate(tx.date)) + '</td><td><span class="table-strong">' + escapeHtml(tx.id) + '</span></td>' +
        '<td><span class="ledger-flow">' + escapeHtml(inName) + (inLedger && inLedger.isCash ? ' <span class="cash-pill">Cash</span>' : '') + '</span></td>' +
        '<td><span class="ledger-flow">' + escapeHtml(outName) + (outLedger && outLedger.isCash ? ' <span class="cash-pill">Cash</span>' : '') + '</span></td>' +
        '<td class="align-right"><span class="table-amount">' + escapeHtml(money(tx.amount)) + '</span></td>' +
        '<td class="align-right"><span class="cash-balance ' + (cashBalance < 0 ? "negative" : "") + '">' + escapeHtml(money(cashBalance)) + '</span></td>' +
        '<td><span class="table-strong">' + escapeHtml(tx.reference || "—") + '</span></td><td><span class="table-muted" title="' + escapeHtml(tx.notes || "") + '">' + escapeHtml(tx.notes || "—") + '</span></td>' +
        '<td><span class="row-actions"><button class="row-action" type="button" data-action="edit-transaction" data-id="' + escapeHtml(tx.id) + '" aria-label="Edit ' + escapeHtml(tx.id) + '"><i data-lucide="pencil"></i></button><button class="row-action danger" type="button" data-action="delete-transaction" data-id="' + escapeHtml(tx.id) + '" aria-label="Delete ' + escapeHtml(tx.id) + '"><i data-lucide="trash-2"></i></button></span></td></tr>';
    }).join("");
    document.getElementById("transactionCount").textContent = rows.length + (rows.length === 1 ? " transaction" : " transactions");
    iconRefresh();
  }

  function renderLedgers() {
    var body = document.getElementById("ledgersBody");
    var empty = document.getElementById("ledgersEmpty");
    var balances = calculateBalances();
    var sorted = state.ledgers.slice().sort(function (a, b) { return Number(b.isCash) - Number(a.isCash) || a.name.localeCompare(b.name); });
    empty.hidden = sorted.length > 0;
    body.innerHTML = sorted.map(function (ledger) {
      var category = getCategory(ledger.categoryId);
      var opening = (ledger.openingSide === "credit" ? -1 : 1) * (Number(ledger.openingBalance) || 0);
      var current = balances.ledgerBalances[ledger.id] || 0;
      return '<tr><td><span class="table-strong">' + escapeHtml(ledger.name) + '</span></td>' +
        '<td><span class="type-pill">' + escapeHtml(category ? category.name : "Uncategorised") + '</span></td>' +
        '<td class="align-right"><span class="table-amount">' + escapeHtml(signedBalance(opening)) + '</span></td>' +
        '<td class="align-right"><span class="table-amount">' + escapeHtml(signedBalance(current)) + '</span></td>' +
        '<td>' + (ledger.isCash ? '<span class="cash-pill"><i data-lucide="wallet"></i>Cash account</span>' : '<span class="table-muted">Ledger</span>') + '</td>' +
        '<td><span class="row-actions"><button class="row-action" type="button" data-action="edit-ledger" data-id="' + escapeHtml(ledger.id) + '" aria-label="Edit ' + escapeHtml(ledger.name) + '"><i data-lucide="pencil"></i></button><button class="row-action danger" type="button" data-action="delete-ledger" data-id="' + escapeHtml(ledger.id) + '" aria-label="Delete ' + escapeHtml(ledger.name) + '"><i data-lucide="trash-2"></i></button></span></td></tr>';
    }).join("");
    var totals = Object.values(balances.ledgerBalances).reduce(function (sum, value) { return sum + value; }, 0);
    document.getElementById("ledgerSummary").innerHTML =
      '<article class="ledger-summary-card"><span>Ledgers</span><strong>' + state.ledgers.length + '</strong></article>' +
      '<article class="ledger-summary-card"><span>Cash in hand</span><strong>' + escapeHtml(money(getCashLedger() ? balances.cashBalance : 0)) + '</strong></article>' +
      '<article class="ledger-summary-card"><span>Net ledger balances</span><strong>' + escapeHtml(money(totals)) + '</strong></article>';
    iconRefresh();
  }

  function renderCategories() {
    var root = document.getElementById("categoryGrid");
    var empty = document.getElementById("categoriesEmpty");
    var typeIcons = { Asset: "landmark", Liability: "hand-coins", Equity: "wallet", Income: "trending-up", Expense: "trending-down", Transfer: "arrow-left-right" };
    empty.hidden = state.categories.length > 0;
    root.innerHTML = state.categories.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (category) {
      var used = state.ledgers.filter(function (ledger) { return ledger.categoryId === category.id; }).length;
      return '<article class="category-card"><span class="category-icon"><i data-lucide="' + (typeIcons[category.type] || "folder") + '"></i></span><div><h3>' + escapeHtml(category.name) + '</h3><p>' + escapeHtml(category.type) + ' · ' + used + (used === 1 ? " ledger" : " ledgers") + '</p></div><span class="row-actions"><button class="row-action" type="button" data-action="edit-category" data-id="' + escapeHtml(category.id) + '" aria-label="Edit ' + escapeHtml(category.name) + '"><i data-lucide="pencil"></i></button><button class="row-action danger" type="button" data-action="delete-category" data-id="' + escapeHtml(category.id) + '" aria-label="Delete ' + escapeHtml(category.name) + '"><i data-lucide="trash-2"></i></button></span></article>';
    }).join("");
    iconRefresh();
  }

  function fillLedgerSelects() {
    var inSelect = document.getElementById("ledgerIn");
    var outSelect = document.getElementById("ledgerOut");
    var categorySelect = document.getElementById("ledgerCategory");
    var options = state.ledgers.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (ledger) {
      return '<option value="' + escapeHtml(ledger.id) + '">' + escapeHtml(ledger.name) + (ledger.isCash ? " · Cash" : "") + '</option>';
    }).join("");
    var categoryOptions = state.categories.slice().sort(function (a, b) { return a.name.localeCompare(b.name); }).map(function (category) {
      return '<option value="' + escapeHtml(category.id) + '">' + escapeHtml(category.name) + " · " + escapeHtml(category.type) + '</option>';
    }).join("");
    inSelect.innerHTML = options;
    outSelect.innerHTML = options;
    categorySelect.innerHTML = categoryOptions;
  }

  function nextTransactionId(date) {
    var yy = date.slice(2, 4);
    var prefix = "CV-" + yy + "-";
    var max = 0;
    state.transactions.forEach(function (tx) {
      if (tx.id.indexOf(prefix) === 0) {
        var value = Number(tx.id.slice(prefix.length));
        if (Number.isFinite(value)) max = Math.max(max, value);
      }
    });
    return prefix + String(max + 1).padStart(4, "0");
  }

  function openTransaction(id) {
    if (!state.ledgers.length || !getCashLedger()) {
      showToast("Create a cash in hand ledger first.");
      showView("ledgers");
      return;
    }
    fillLedgerSelects();
    var form = document.getElementById("transactionForm");
    form.reset();
    var tx = id ? state.transactions.find(function (item) { return item.id === id; }) : null;
    document.getElementById("transactionEditId").value = tx ? tx.id : "";
    document.getElementById("transactionDialogTitle").textContent = tx ? "Edit transaction" : "New transaction";
    document.getElementById("transactionDate").value = tx ? tx.date : todayIso();
    document.getElementById("transactionAmount").value = tx ? Number(tx.amount).toFixed(2) : "";
    document.getElementById("transactionReference").value = tx ? tx.reference || "" : "";
    document.getElementById("transactionNotes").value = tx ? tx.notes || "" : "";
    if (tx) {
      document.getElementById("ledgerIn").value = tx.ledgerIn;
      document.getElementById("ledgerOut").value = tx.ledgerOut;
    } else {
      var cash = getCashLedger();
      var other = state.ledgers.find(function (ledger) { return ledger.id !== cash.id; });
      document.getElementById("ledgerIn").value = cash.id;
      if (other) document.getElementById("ledgerOut").value = other.id;
    }
    document.getElementById("transactionIdPreview").textContent = tx ? tx.id : nextTransactionId(document.getElementById("transactionDate").value);
    updateBalancePreview();
    document.getElementById("transactionDialog").showModal();
    iconRefresh();
  }

  function updateBalancePreview() {
    var date = document.getElementById("transactionDate").value || todayIso();
    var editId = document.getElementById("transactionEditId").value;
    var cash = getCashLedger();
    var id = editId || nextTransactionId(date);
    var amount = Number(document.getElementById("transactionAmount").value) || 0;
    var existing = state.transactions.find(function (item) { return item.id === editId; });
    var temp = { id: id, date: date, amount: amount, ledgerIn: document.getElementById("ledgerIn").value, ledgerOut: document.getElementById("ledgerOut").value, createdAt: existing ? existing.createdAt : "zz-preview" };
    var txs = state.transactions.filter(function (item) { return item.id !== editId; }).concat([temp]);
    var result = calculateBalances(txs);
    document.getElementById("balancePreview").textContent = money(cash ? (result.cashByTransaction[id] || 0) : 0);
  }

  function openLedger(id) {
    fillLedgerSelects();
    var form = document.getElementById("ledgerForm");
    form.reset();
    var ledger = id ? getLedger(id) : null;
    document.getElementById("ledgerEditId").value = ledger ? ledger.id : "";
    document.getElementById("ledgerDialogTitle").textContent = ledger ? "Edit ledger" : "Add ledger";
    document.getElementById("ledgerName").value = ledger ? ledger.name : "";
    document.getElementById("ledgerCategory").value = ledger ? ledger.categoryId : (state.categories[0] && state.categories[0].id || "");
    document.getElementById("ledgerOpening").value = ledger ? Number(ledger.openingBalance || 0).toFixed(2) : "0";
    document.getElementById("ledgerOpeningSide").value = ledger ? ledger.openingSide || "debit" : "debit";
    document.getElementById("ledgerIsCash").checked = ledger ? !!ledger.isCash : !getCashLedger();
    document.getElementById("ledgerDialog").showModal();
    iconRefresh();
  }

  function openCategory(id) {
    var form = document.getElementById("categoryForm");
    form.reset();
    var category = id ? getCategory(id) : null;
    document.getElementById("categoryEditId").value = category ? category.id : "";
    document.getElementById("categoryDialogTitle").textContent = category ? "Edit category" : "Add category";
    document.getElementById("categoryName").value = category ? category.name : "";
    document.getElementById("categoryType").value = category ? category.type : "Expense";
    document.getElementById("categoryDialog").showModal();
    iconRefresh();
  }

  function duplicateName(collection, name, exceptId) {
    var normalized = name.trim().toLocaleLowerCase();
    return collection.some(function (item) { return item.id !== exceptId && item.name.trim().toLocaleLowerCase() === normalized; });
  }

  function saveTransaction(event) {
    event.preventDefault();
    var editId = document.getElementById("transactionEditId").value;
    var date = document.getElementById("transactionDate").value;
    var amount = roundMoney(Number(document.getElementById("transactionAmount").value));
    var ledgerIn = document.getElementById("ledgerIn").value;
    var ledgerOut = document.getElementById("ledgerOut").value;
    var cash = getCashLedger();
    if (!date || !Number.isFinite(amount) || amount <= 0) { showToast("Enter a date and an amount greater than zero."); return; }
    if (!ledgerIn || !ledgerOut || ledgerIn === ledgerOut) { showToast("Choose two different ledgers."); return; }
    if (!cash || (ledgerIn !== cash.id && ledgerOut !== cash.id)) { showToast("Choose the cash in hand ledger on one side."); return; }
    var existing = editId ? state.transactions.find(function (tx) { return tx.id === editId; }) : null;
    var tx = {
      id: editId || nextTransactionId(date),
      date: date,
      ledgerIn: ledgerIn,
      ledgerOut: ledgerOut,
      amount: amount,
      reference: document.getElementById("transactionReference").value.trim(),
      notes: document.getElementById("transactionNotes").value.trim(),
      createdAt: existing ? existing.createdAt : new Date().toISOString()
    };
    var without = state.transactions.filter(function (item) { return item.id !== tx.id; });
    state.transactions = without.concat([tx]);
    if (!saveState()) return;
    document.getElementById("transactionDialog").close();
    renderAll();
    showToast(existing ? "Transaction updated." : "Transaction saved.");
  }

  function saveLedger(event) {
    event.preventDefault();
    var id = document.getElementById("ledgerEditId").value;
    var name = document.getElementById("ledgerName").value.trim();
    var categoryId = document.getElementById("ledgerCategory").value;
    var opening = roundMoney(Number(document.getElementById("ledgerOpening").value) || 0);
    var openingSide = document.getElementById("ledgerOpeningSide").value;
    var isCash = document.getElementById("ledgerIsCash").checked;
    var existing = id ? getLedger(id) : null;
    if (!name || !categoryId) { showToast("Enter a ledger name and choose a category."); return; }
    if (duplicateName(state.ledgers, name, id)) { showToast("A ledger with that name already exists."); return; }
    if (isCash && state.ledgers.some(function (item) { return item.isCash && item.id !== id; })) { showToast("There is already a cash in hand ledger. Edit that ledger to change it."); return; }
    var ledger = { id: existing ? existing.id : uid("led"), name: name, categoryId: categoryId, openingBalance: opening, openingSide: openingSide, isCash: isCash };
    state.ledgers = state.ledgers.filter(function (item) { return item.id !== ledger.id; }).concat([ledger]);
    if (!saveState()) return;
    document.getElementById("ledgerDialog").close();
    renderAll();
    showToast(existing ? "Ledger updated." : "Ledger created.");
  }

  function saveCategory(event) {
    event.preventDefault();
    var id = document.getElementById("categoryEditId").value;
    var name = document.getElementById("categoryName").value.trim();
    var type = document.getElementById("categoryType").value;
    var existing = id ? getCategory(id) : null;
    if (!name) { showToast("Enter a category name."); return; }
    if (duplicateName(state.categories, name, id)) { showToast("A category with that name already exists."); return; }
    var category = { id: existing ? existing.id : uid("cat"), name: name, type: type };
    state.categories = state.categories.filter(function (item) { return item.id !== category.id; }).concat([category]);
    if (!saveState()) return;
    document.getElementById("categoryDialog").close();
    renderAll();
    showToast(existing ? "Category updated." : "Category created.");
  }

  function deleteTransaction(id) {
    var tx = state.transactions.find(function (item) { return item.id === id; });
    if (!tx || !window.confirm("Delete transaction " + id + "? Balances will be recalculated.")) return;
    state.transactions = state.transactions.filter(function (item) { return item.id !== id; });
    saveState(); renderAll(); showToast("Transaction deleted.");
  }

  function deleteLedger(id) {
    var ledger = getLedger(id);
    if (!ledger) return;
    if (ledger.isCash) { showToast("Assign a different cash ledger before deleting this one."); return; }
    if (state.transactions.some(function (tx) { return tx.ledgerIn === id || tx.ledgerOut === id; })) { showToast("This ledger has transactions. Keep it or edit those entries first."); return; }
    if (!window.confirm("Delete ledger " + ledger.name + "?")) return;
    state.ledgers = state.ledgers.filter(function (item) { return item.id !== id; });
    saveState(); renderAll(); showToast("Ledger deleted.");
  }

  function deleteCategory(id) {
    var category = getCategory(id);
    if (!category) return;
    if (state.ledgers.some(function (ledger) { return ledger.categoryId === id; })) { showToast("Move the ledgers out of this category before deleting it."); return; }
    if (!window.confirm("Delete category " + category.name + "?")) return;
    state.categories = state.categories.filter(function (item) { return item.id !== id; });
    saveState(); renderAll(); showToast("Category deleted.");
  }

  function downloadFile(filename, text, mime) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportBackup() {
    var backup = { app: "COREBIQ Cash Voucher", version: 1, exportedAt: new Date().toISOString(), data: state };
    downloadFile("cash-voucher-backup-" + todayIso() + ".json", JSON.stringify(backup, null, 2), "application/json");
    showToast("Backup downloaded.");
  }

  function csvCell(value) {
    var text = String(value == null ? "" : value);
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    var rows = getFilteredTransactions();
    var balances = calculateBalances();
    var header = ["ID", "Date", "Ledger In", "Ledger Out", "Amount", "Cash Balance", "Ref No / Name", "Notes"];
    var lines = [header.map(csvCell).join(",")];
    rows.forEach(function (tx) {
      lines.push([
        tx.id, tx.date, getLedger(tx.ledgerIn) ? getLedger(tx.ledgerIn).name : "",
        getLedger(tx.ledgerOut) ? getLedger(tx.ledgerOut).name : "", Number(tx.amount).toFixed(2),
        (balances.cashByTransaction[tx.id] || 0).toFixed(2), tx.reference || "", tx.notes || ""
      ].map(csvCell).join(","));
    });
    downloadFile("cash-voucher-transactions-" + todayIso() + ".csv", "\ufeff" + lines.join("\r\n"), "text/csv;charset=utf-8");
    showToast("CSV exported.");
  }

  function importBackup(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result));
        var data = parsed && parsed.data ? parsed.data : parsed;
        if (!data || !Array.isArray(data.categories) || !Array.isArray(data.ledgers) || !Array.isArray(data.transactions)) throw new Error("Invalid backup format");
        var ids = new Set();
        data.ledgers.forEach(function (ledger) { if (!ledger.id || !ledger.name || ids.has(ledger.id)) throw new Error("Invalid ledger data"); ids.add(ledger.id); });
        var categoryIds = new Set(data.categories.map(function (category) { return category.id; }));
        if (data.ledgers.some(function (ledger) { return !categoryIds.has(ledger.categoryId); })) throw new Error("A ledger refers to a missing category");
        var cashCount = data.ledgers.filter(function (ledger) { return ledger.isCash; }).length;
        if (data.ledgers.length && cashCount !== 1) throw new Error("Backup must contain exactly one cash ledger");
        if (data.transactions.some(function (tx) {
          return !tx.id || !tx.date || !data.ledgers.some(function (ledger) { return ledger.id === tx.ledgerIn; }) ||
            !data.ledgers.some(function (ledger) { return ledger.id === tx.ledgerOut; }) || !(Number(tx.amount) > 0);
        })) throw new Error("A transaction is missing a ledger or a valid amount");
        if (!window.confirm("Restore this backup? It will replace the data currently saved in this browser.")) return;
        state = { version: 1, categories: data.categories, ledgers: data.ledgers, transactions: data.transactions };
        if (saveState()) { renderAll(); showToast("Backup restored."); }
      } catch (error) {
        showToast("Backup could not be restored: " + error.message);
      } finally {
        document.getElementById("backupFile").value = "";
      }
    };
    reader.onerror = function () { showToast("Could not read this backup file."); };
    reader.readAsText(file);
  }

  document.addEventListener("click", function (event) {
    var viewButton = event.target.closest("[data-view]");
    if (viewButton) { showView(viewButton.dataset.view); return; }
    var button = event.target.closest("[data-action]");
    if (!button) return;
    var action = button.dataset.action;
    var id = button.dataset.id;
    if (action === "add-transaction") openTransaction();
    else if (action === "edit-transaction") openTransaction(id);
    else if (action === "delete-transaction") deleteTransaction(id);
    else if (action === "add-ledger") openLedger();
    else if (action === "edit-ledger") openLedger(id);
    else if (action === "delete-ledger") deleteLedger(id);
    else if (action === "add-category") openCategory();
    else if (action === "edit-category") openCategory(id);
    else if (action === "delete-category") deleteCategory(id);
    else if (action === "close-dialog") button.closest("dialog").close();
    else if (action === "backup") exportBackup();
    else if (action === "import") document.getElementById("backupFile").click();
    else if (action === "export-csv") exportCsv();
    else if (action === "print") window.print();
  });

  document.getElementById("transactionForm").addEventListener("submit", saveTransaction);
  document.getElementById("ledgerForm").addEventListener("submit", saveLedger);
  document.getElementById("categoryForm").addEventListener("submit", saveCategory);
  ["transactionDate", "transactionAmount", "ledgerIn", "ledgerOut"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", updateBalancePreview);
    document.getElementById(id).addEventListener("change", updateBalancePreview);
  });
  ["transactionSearch", "dateFrom", "dateTo"].forEach(function (id) {
    document.getElementById(id).addEventListener(id === "transactionSearch" ? "input" : "change", renderTransactions);
  });
  document.getElementById("backupFile").addEventListener("change", function (event) {
    importBackup(event.target.files && event.target.files[0]);
  });
  document.addEventListener("keydown", function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "n") {
      event.preventDefault();
      openTransaction();
    }
  });

  renderAll();
  iconRefresh();
})();

