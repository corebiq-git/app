"use strict";

(() => {
  const get = id => document.getElementById(id);
  const q = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const { evaluate, calculateBusiness, splitGST, combine, group } = CalcEngine;
  const glyphs = { "+": "+", "-": "−", "*": "×", "/": "÷" };
  const operators = Object.keys(glyphs);
  const STORAGE = "calc-iq/1";
  const MAX_TOKENS = 80;
  const HISTORY_LIMIT = 100;

  const tools = {
    "add-tax": ["Add GST", "Net amount", "GST rate (%)", "Total including GST", "GST amount"],
    "remove-tax": ["Extract GST", "Gross amount", "GST rate (%)", "Amount before GST", "GST amount"],
    discount: ["Discount", "Original price", "Discount (%)", "Price after discount", "Amount saved"],
    markup: ["Markup", "Cost price", "Markup (%)", "Selling price", "Markup amount"],
    margin: ["Target margin", "Cost price", "Margin (%)", "Selling price", "Gross profit"]
  };

  function load() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE)) || {};
    } catch (_) {
      return {};
    }
  }

  function previousHistory() {
    try {
      const items = JSON.parse(localStorage.getItem("cm-calculator-history"));
      if (!Array.isArray(items)) return [];
      return items.filter(item => item && typeof item.label === "string" && Number.isFinite(item.value))
        .slice(0, HISTORY_LIMIT).map(item => ({
          mode: "standard",
          expression: item.label,
          result: item.value.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 16 }),
          date: item.date
        }));
    } catch (_) {
      return [];
    }
  }

  const saved = load();
  let history = Array.isArray(saved.history) ? saved.history.slice(0, HISTORY_LIMIT) : previousHistory();
  let memory = typeof saved.memory === "string" ? saved.memory : null;
  let mode = saved.mode === "business" ? "business" : "standard";
  let tokens = Array.isArray(saved.tokens) ? saved.tokens.slice(0, MAX_TOKENS) : [];
  let entry = typeof saved.entry === "string" ? saved.entry : null;
  let percent = saved.percent === true;
  let solved = typeof saved.solved === "string" ? saved.solved : null;
  let standardError = "";
  let businessResult = null;
  let noticeTimer;
  let darkTheme = saved.darkTheme === true;
  let hapticFeedback = saved.hapticFeedback === true;
  let activeSheet = null;
  const shell = q(".calc-shell");
  const businessTool = get("business-tool");
  const businessAmount = get("business-amount");
  const businessRate = get("business-rate");
  const gstSupply = get("gst-supply");
  const isGST = tool => tool === "add-tax" || tool === "remove-tax";

  function displayGST(value) {
    const [whole, decimals = ""] = value.split(".");
    const formatted = whole.replace(/(\d)(?=(?:\d{2})*\d{3}$)/g, "$1,");
    return "₹" + formatted + "." + decimals.padEnd(2, "0");
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE, JSON.stringify({
        history, memory, mode, tokens, entry, percent, solved, darkTheme, hapticFeedback,
        tool: businessTool.value, amount: businessAmount.value, rate: businessRate.value,
        supply: gstSupply.value, businessComplete: Boolean(businessResult)
      }));
    } catch (_) {
      // The calculator remains usable if local storage becomes unavailable.
    }
  }

  function showNotice(message) {
    const notice = get("notice");
    clearTimeout(noticeTimer);
    notice.textContent = message;
    noticeTimer = setTimeout(() => { notice.textContent = ""; }, 1700);
  }

  function announce(message) {
    get("announcement").textContent = message;
  }

  function setReadout(element, text) {
    element.textContent = text;
    element.dataset.fit = text.length > 17 ? "small" : text.length > 10 ? "medium" : "large";
    element.scrollLeft = element.scrollWidth;
  }

  function setExpression(element, text) {
    element.textContent = text || "\u00a0";
    element.scrollLeft = element.scrollWidth;
  }

  function chooseMode(next) {
    mode = next;
    for (const name of ["standard", "business"]) {
      const selected = name === mode;
      const tab = get("tab-" + name);
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      get(name).hidden = !selected;
    }
    if (next === "standard") renderStandard();
    else renderBusiness();
    persist();
  }

  function currentOperand() {
    return { text: entry === null ? "0" : entry, percent };
  }

  function completeTokens() {
    if (entry !== null) return [...tokens, currentOperand()];
    return tokens.length ? tokens.slice(0, -1) : [currentOperand()];
  }

  function expressionText(list) {
    return list.map(token => typeof token === "string"
      ? glyphs[token]
      : group(token.text) + (token.percent ? "%" : "")
    ).join(" ");
  }

  function numericDisplay() {
    if (standardError) return null;
    if (entry !== null) return percent ? evaluate([currentOperand()]) : entry;
    return evaluate(completeTokens());
  }

  function renderStandard() {
    let text = "0";
    try {
      text = standardError ? "Error" : group(numericDisplay());
    } catch (_) {
      text = "—";
    }
    setReadout(get("readout"), text);
    setExpression(get("expression"), solved || (tokens.length
      ? expressionText(entry === null ? tokens : [...tokens, currentOperand()])
      : percent ? expressionText([currentOperand()]) : ""));
    get("standard-error").hidden = !standardError;
    get("standard-error").textContent = standardError;
    get("memory-marker").hidden = memory === null;
    q('[data-copy="standard"]').disabled = text === "Error" || text === "—";
    for (const button of all(".operator")) {
      button.classList.toggle("selected", entry === null && button.dataset.key === tokens[tokens.length - 1]);
    }
  }

  function resetStandard() {
    tokens = [];
    entry = null;
    percent = false;
    solved = null;
    standardError = "";
  }

  function finishStandard() {
    const list = completeTokens();
    try {
      entry = evaluate(list);
      solved = expressionText(list) + " =";
      tokens = [];
      percent = false;
      addHistory({ mode: "standard", expression: solved, result: entry });
      announce("Result " + group(entry));
    } catch (error) {
      standardError = error.message;
      announce(standardError);
    }
  }

  function enterDigit(key) {
    if (solved || standardError) resetStandard();
    if (percent) {
      percent = false;
      entry = null;
    }
    if (entry === null) entry = "0";
    if (key === ".") {
      if (!entry.includes(".")) entry += ".";
    } else if (entry === "0" || entry === "-0") {
      entry = entry === "-0" ? "-" + key : key;
    } else if (entry.replace(/\D/g, "").length < 16) {
      entry += key;
    }
  }

  function enterOperator(key) {
    if (standardError) return;
    solved = null;
    if (entry === null && tokens.length) {
      tokens[tokens.length - 1] = key;
    } else if (tokens.length < MAX_TOKENS) {
      tokens.push(currentOperand(), key);
      entry = null;
      percent = false;
    } else {
      showNotice("Press equals to continue this calculation.");
    }
  }

  function erase() {
    if (standardError) standardError = "";
    solved = null;
    if (percent) {
      percent = false;
    } else if (entry !== null) {
      entry = entry.slice(0, -1);
      if (!entry || entry === "-") entry = null;
    } else if (tokens.length) {
      tokens.pop();
      const operand = tokens.pop();
      entry = operand.text;
      percent = operand.percent;
    }
  }

  function press(key) {
    if (/^[0-9.]$/.test(key)) enterDigit(key);
    else if (operators.includes(key)) enterOperator(key);
    else if (key === "clear") resetStandard();
    else if (key === "backspace") erase();
    else if (key === "equals" && !solved && !standardError && (entry !== null || tokens.length)) finishStandard();
    else if (key === "sign" && !standardError) {
      solved = null;
      entry = entry || "0";
      entry = entry.startsWith("-") ? entry.slice(1) : "-" + entry;
    } else if (key === "percent" && entry !== null && !standardError) {
      solved = null;
      percent = true;
    }
    renderStandard();
    persist();
  }

  function useMemory(action) {
    try {
      if (action === "clear") {
        memory = null;
        showNotice("Memory cleared");
      } else if (action === "recall") {
        if (memory === null) return showNotice("Memory is empty");
        if (solved || standardError) resetStandard();
        entry = memory;
        percent = false;
        announce("Recalled " + group(entry));
      } else {
        const value = numericDisplay();
        if (value === null) return;
        memory = combine(memory || "0", action === "add" ? "+" : "-", value);
        showNotice("Memory " + group(memory));
      }
      renderStandard();
      persist();
    } catch (error) {
      showNotice(error.message);
    }
  }

  function renderGSTBreakdown() {
    const panel = get("gst-breakdown");
    const applicable = isGST(businessTool.value);
    get("gst-options").hidden = !applicable;
    for (const button of all("[data-rate]")) {
      const rate = businessRate.value;
      button.setAttribute("aria-pressed", String(rate !== "" && Number(rate) === Number(button.dataset.rate)));
    }
    panel.hidden = !applicable || !businessResult;
    panel.textContent = "";
    if (panel.hidden) return;

    const { amount, total, difference } = businessResult;
    const isAdding = businessTool.value === "add-tax";
    const taxRows = gstSupply.value === "inter"
      ? [["IGST", difference]]
      : splitGST(difference).map((tax, index) => [index === 0 ? "CGST" : "SGST", tax]);
    for (const [label, value] of [
      ["Taxable value", isAdding ? amount : total],
      ...taxRows,
      ["Invoice total", isAdding ? total : amount]
    ]) {
      const term = document.createElement("dt");
      const detail = document.createElement("dd");
      term.textContent = label;
      detail.textContent = displayGST(value);
      const row = document.createElement("div");
      row.append(term, detail);
      panel.append(row);
    }
  }

  function renderBusiness() {
    const labels = tools[businessTool.value];
    const gst = isGST(businessTool.value);
    get("amount-label").textContent = labels[1] + (gst ? " (INR)" : "");
    get("rate-label").textContent = labels[2];
    get("business-caption").textContent = labels[3];
    get("business-difference-label").textContent = labels[4];
    get("business-breakdown").hidden = !businessResult;
    q('[data-copy="business"]').disabled = !businessResult;
    setReadout(get("business-total"), businessResult ? (gst ? displayGST(businessResult.total) : group(businessResult.total)) : "—");
    setExpression(get("business-expression"), businessResult ? businessResult.expression : "");
    get("business-difference").textContent = businessResult
      ? (gst ? displayGST(businessResult.difference) : group(businessResult.difference)) : "";
    renderGSTBreakdown();
  }

  function clearBusinessFeedback() {
    get("business-error").hidden = true;
    for (const input of [businessAmount, businessRate]) {
      input.removeAttribute("aria-invalid");
      input.removeAttribute("aria-describedby");
    }
  }

  function refreshBusiness() {
    businessResult = null;
    clearBusinessFeedback();
    renderBusiness();
    persist();
  }

  function submitBusiness(record = true) {
    clearBusinessFeedback();
    const tool = businessTool.value;
    const amount = businessAmount.value.trim().replace(/^\./, "0.");
    const rate = businessRate.value.trim().replace(/^\./, "0.");
    let invalidField;
    try {
      if (!/^\d{1,16}(?:\.\d{0,2})?$/.test(amount)) {
        invalidField = businessAmount;
        throw new Error("Enter an amount with up to 16 digits and 2 decimal places.");
      }
      if (!/^\d{1,5}(?:\.\d{0,4})?$/.test(rate) || Number(rate) > 10000) {
        invalidField = businessRate;
        throw new Error("Enter a rate from 0 to 10,000% with up to 4 decimal places.");
      }
      if (tool === "margin" && Number(rate) >= 100) {
        invalidField = businessRate;
        throw new Error("Target margin must be below 100%.");
      }
      if (isGST(tool) && Number(rate) > 100) {
        invalidField = businessRate;
        throw new Error("Enter a GST rate from 0 to 100%.");
      }
      if (tool === "discount" && Number(rate) > 100) {
        invalidField = businessRate;
        throw new Error("Discount must be 100% or less.");
      }
      const result = calculateBusiness(tool, amount, rate);
      const expression = tools[tool][0] + " · " + group(amount) + " at " + group(rate) + "%";
      businessResult = { ...result, amount: combine(amount, "+", "0"), expression };
      if (record) {
        addHistory({ mode: "business", expression, result: result.total, tool, amount, rate, supply: gstSupply.value });
        announce(tools[tool][3] + " " + group(result.total));
      }
    } catch (error) {
      businessResult = null;
      if (record) {
        get("business-error").textContent = error.message;
        get("business-error").hidden = false;
        if (invalidField) {
          invalidField.setAttribute("aria-invalid", "true");
          invalidField.setAttribute("aria-describedby", "business-error");
          invalidField.focus();
        } else {
          announce(error.message);
        }
      }
    }
    renderBusiness();
    persist();
  }

  function addHistory(item) {
    const last = history[0];
    if (!last || last.expression !== item.expression || last.result !== item.result || last.mode !== item.mode || last.supply !== item.supply) {
      history = [{ ...item, date: new Date().toISOString() }, ...history.slice(0, HISTORY_LIMIT - 1)];
    }
  }

  function renderHistory() {
    const list = get("history-list");
    list.textContent = "";
    get("history-empty").hidden = history.length !== 0;
    get("history-footer").hidden = history.length === 0;
    history.forEach((item, index) => {
      const row = document.createElement("li");
      const button = document.createElement("button");
      const description = document.createElement("span");
      const result = document.createElement("strong");
      button.type = "button";
      button.className = "history-entry";
      button.dataset.history = String(index);
      description.textContent = item.expression;
      result.textContent = group(item.result);
      button.append(description, result);
      const savedAt = new Date(item.date);
      if (item.date && !Number.isNaN(savedAt.getTime())) {
        const date = document.createElement("time");
        date.dateTime = savedAt.toISOString();
        date.textContent = savedAt.toLocaleString("en-IN");
        button.append(date);
      }
      row.append(button);
      list.append(row);
    });
  }

  function clearConfirmation(confirming) {
    get("history-confirm").hidden = !confirming;
    get("clear-history").hidden = confirming;
    if (activeSheet === "history") get(confirming ? "cancel-clear" : "clear-history").focus();
  }

  function openSheet(name) {
    if (name === "history") {
      renderHistory();
      clearConfirmation(false);
    }
    activeSheet = name;
    get(name + "-overlay").hidden = false;
    document.body.classList.add("sheet-open");
    get("close-" + name).focus();
    shell.setAttribute("aria-hidden", "true");
    shell.setAttribute("inert", "");
  }

  function closeSheet() {
    const name = activeSheet;
    if (!name) return;
    activeSheet = null;
    get(name + "-overlay").hidden = true;
    document.body.classList.remove("sheet-open");
    shell.removeAttribute("aria-hidden");
    shell.removeAttribute("inert");
    get("show-" + name).focus();
  }

  function applyPreferences() {
    const classes = document.documentElement.classList;
    classes.toggle("dark", darkTheme);
    classes.toggle("light", !darkTheme);
    q('meta[name="theme-color"]').content = darkTheme ? "#131314" : "#f0f4f9";
    if (window.CalcIqDevice) window.CalcIqDevice.setDarkTheme(darkTheme);
    get("theme-toggle").setAttribute("aria-checked", String(darkTheme));
    get(darkTheme ? "theme-sun" : "theme-moon").setAttribute("hidden", "");
    get(darkTheme ? "theme-moon" : "theme-sun").removeAttribute("hidden");
    get("theme-value").textContent = darkTheme ? "Dark" : "Light";
    get("haptic-toggle").setAttribute("aria-checked", String(hapticFeedback));
    get("haptic-value").textContent = hapticFeedback ? "On" : "Off";
  }

  function playKeyFeedback(event) {
    if (!hapticFeedback || !event.isTrusted || event.detail === 0) return;
    if (window.CalcIqDevice) window.CalcIqDevice.tap();
    else if (typeof navigator.vibrate === "function") navigator.vibrate(12);
  }

  function restoreHistory(item) {
    closeSheet();
    if (item.mode === "business") {
      businessTool.value = item.tool;
      businessAmount.value = item.amount;
      businessRate.value = item.rate;
      gstSupply.value = item.supply === "inter" ? "inter" : "local";
      submitBusiness(false);
    } else {
      resetStandard();
      entry = item.result;
      solved = item.expression;
    }
    chooseMode(item.mode);
  }

  async function copyResult(source) {
    let value;
    try {
      value = source === "standard" ? numericDisplay() : businessResult && businessResult.total;
      if (value === null || value === undefined) return;
      if (window.CalcIqClipboard && window.CalcIqClipboard.copyNumber(value)) {
        showNotice("Result copied");
        return;
      }
      const field = document.createElement("textarea");
      field.className = "sr-only";
      field.readOnly = true;
      field.value = value;
      const previousFocus = document.activeElement;
      document.body.append(field);
      field.select();
      let copied;
      try {
        copied = document.execCommand("copy");
      } finally {
        field.remove();
        if (previousFocus) previousFocus.focus();
      }
      if (!copied) await navigator.clipboard.writeText(value);
      showNotice("Result copied");
    } catch (_) {
      showNotice("Could not copy the result");
    }
  }

  function handleBack() {
    if (activeSheet) {
      if (activeSheet === "history" && !get("history-confirm").hidden) clearConfirmation(false);
      else closeSheet();
      return true;
    }
    if (mode === "business") {
      chooseMode("standard");
      return true;
    }
    return false;
  }

  window.calcIqBack = handleBack;

  for (const tab of all('[role="tab"]')) {
    tab.addEventListener("click", () => chooseMode(tab.id.replace("tab-", "")));
    tab.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "standard" :
        event.key === "End" || mode === "standard" ? "business" : "standard";
      chooseMode(next);
      get("tab-" + next).focus();
    });
  }

  for (const key of all("[data-key]")) key.addEventListener("click", event => {
    press(key.dataset.key);
    playKeyFeedback(event);
  });
  for (const key of all("[data-memory]")) key.addEventListener("click", event => {
    useMemory(key.dataset.memory);
    playKeyFeedback(event);
  });
  for (const key of all("[data-copy]")) key.addEventListener("click", () => { void copyResult(key.dataset.copy); });
  for (const name of ["info", "settings", "history"]) {
    const overlay = get(name + "-overlay");
    get("show-" + name).addEventListener("click", () => openSheet(name));
    get("close-" + name).addEventListener("click", closeSheet);
    overlay.addEventListener("click", event => { if (event.target === overlay) closeSheet(); });
  }
  get("theme-toggle").addEventListener("click", () => {
    darkTheme = !darkTheme;
    applyPreferences();
    persist();
  });
  get("haptic-toggle").addEventListener("click", event => {
    hapticFeedback = !hapticFeedback;
    applyPreferences();
    persist();
    playKeyFeedback(event);
  });
  get("clear-history").addEventListener("click", () => clearConfirmation(true));
  get("cancel-clear").addEventListener("click", () => clearConfirmation(false));
  get("confirm-clear").addEventListener("click", () => {
    history = [];
    persist();
    renderHistory();
    clearConfirmation(false);
    get("close-history").focus();
  });
  get("history-list").addEventListener("click", event => {
    const button = event.target.closest("[data-history]");
    if (button) restoreHistory(history[Number(button.dataset.history)]);
  });

  get("business-form").addEventListener("submit", event => {
    event.preventDefault();
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
    submitBusiness();
  });
  for (const button of all("[data-rate]")) button.addEventListener("click", () => {
    businessRate.value = button.dataset.rate;
    refreshBusiness();
  });
  gstSupply.addEventListener("change", () => {
    renderGSTBreakdown();
    persist();
  });
  businessTool.addEventListener("change", refreshBusiness);
  businessAmount.addEventListener("input", refreshBusiness);
  businessRate.addEventListener("input", refreshBusiness);

  document.addEventListener("keydown", event => {
    if (activeSheet) {
      if (event.key === "Escape") handleBack();
      if (event.key === "Tab") {
        const buttons = [...get(activeSheet + "-overlay").querySelectorAll("button")].filter(button => button.getClientRects().length);
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
      return;
    }
    if (mode !== "standard" || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter" && document.activeElement instanceof HTMLButtonElement) return;
    const aliases = { Enter: "equals", "=": "equals", Escape: "clear", Delete: "clear", Backspace: "backspace", "%": "percent" };
    const key = Object.prototype.hasOwnProperty.call(aliases, event.key) ? aliases[event.key] : event.key;
    if (!/^[\d.]$/.test(key) && !operators.includes(key) && !Object.values(aliases).includes(key)) return;
    event.preventDefault();
    press(key);
  });

  applyPreferences();
  if (Object.prototype.hasOwnProperty.call(tools, saved.tool)) businessTool.value = saved.tool;
  if (typeof saved.amount === "string") businessAmount.value = saved.amount;
  if (typeof saved.rate === "string") businessRate.value = saved.rate;
  if (saved.supply === "inter") gstSupply.value = "inter";
  if (saved.businessComplete) submitBusiness(false);
  chooseMode(mode);
})();
