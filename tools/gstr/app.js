(function () {
  "use strict";

  const STORAGE_KEY = "corebiq.gstr.computation.v1";
  const STATES = [
    ["01", "Jammu and Kashmir"], ["02", "Himachal Pradesh"], ["03", "Punjab"], ["04", "Chandigarh"],
    ["05", "Uttarakhand"], ["06", "Haryana"], ["07", "Delhi"], ["08", "Rajasthan"],
    ["09", "Uttar Pradesh"], ["10", "Bihar"], ["11", "Sikkim"], ["12", "Arunachal Pradesh"],
    ["13", "Nagaland"], ["14", "Manipur"], ["15", "Mizoram"], ["16", "Tripura"],
    ["17", "Meghalaya"], ["18", "Assam"], ["19", "West Bengal"], ["20", "Jharkhand"],
    ["21", "Odisha"], ["22", "Chhattisgarh"], ["23", "Madhya Pradesh"], ["24", "Gujarat"],
    ["26", "Dadra and Nagar Haveli and Daman and Diu"], ["27", "Maharashtra"], ["29", "Karnataka"],
    ["30", "Goa"], ["31", "Lakshadweep"], ["32", "Kerala"], ["33", "Tamil Nadu"],
    ["34", "Puducherry"], ["35", "Andaman and Nicobar Islands"], ["36", "Telangana"],
    ["37", "Andhra Pradesh"], ["38", "Ladakh"], ["97", "Other territory"]
  ];
  const stateOptions = STATES.map(function (item) {
    return { value: item[0] + "-" + item[1], label: item[0] + " - " + item[1] };
  });
  const descriptionOptions = [
    "Inter-State supplies to registered persons",
    "Intra-State supplies to registered persons",
    "Inter-State supplies to unregistered persons",
    "Intra-State supplies to unregistered persons"
  ];
  const SECTIONS = {
    b2b: {
      label: "B2B invoices", code: "4A", icon: "building-2",
      description: "Invoice-wise taxable outward supplies made to registered recipients.",
      fields: [
        { key: "recipientGSTIN", label: "GSTIN/UIN of Recipient", required: true, wide: true, max: 15 },
        { key: "receiverName", label: "Receiver Name", wide: true, max: 120 },
        { key: "invoiceNumber", label: "Invoice Number", required: true, max: 40 },
        { key: "invoiceDate", label: "Invoice date", type: "date", required: true },
        { key: "invoiceValue", label: "Invoice Value (₹)", type: "number", min: 0, step: "0.01" },
        { key: "pos", label: "Place Of Supply", type: "select", options: stateOptions },
        { key: "reverseCharge", label: "Reverse Charge", type: "select", options: [{ value: "N", label: "No" }, { value: "Y", label: "Yes" }], default: "N" },
        { key: "applicablePct", label: "Applicable % of Tax Rate", type: "number", min: 0, step: "0.01", default: "100" },
        { key: "invoiceType", label: "Invoice Type", type: "select", options: [{ value: "Regular", label: "Regular" }, { value: "SEZ supplies with payment", label: "SEZ with payment" }, { value: "SEZ supplies without payment", label: "SEZ without payment" }, { value: "Deemed exports", label: "Deemed exports" }], default: "Regular" },
        { key: "ecommerceGSTIN", label: "E-Commerce GSTIN", max: 15 },
        { key: "rate", label: "Rate (%)", type: "number", min: 0, step: "0.01", required: true },
        { key: "taxableValue", label: "Taxable Value (₹)", type: "number", min: 0, step: "0.01", required: true },
        { key: "cessAmount", label: "Cess Amount (₹)", type: "number", min: 0, step: "0.01", default: "0" }
      ],
      csvHeaders: ["GSTIN/UIN of Recipient", "Receiver Name", "Invoice Number", "Invoice date", "Invoice Value", "Place Of Supply", "Reverse Charge", "Applicable % of Tax Rate", "Invoice Type", "E-Commerce GSTIN", "Rate", "Taxable Value", "Cess Amount"],
      columns: [
        { key: "invoiceNumber", label: "Invoice" }, { key: "recipientGSTIN", label: "Recipient" },
        { key: "pos", label: "Place of supply" }, { key: "rate", label: "Rate", numeric: true },
        { key: "taxableValue", label: "Taxable value", money: true }, { key: "tax", label: "Tax", money: true },
        { key: "cessAmount", label: "Cess", money: true }, { key: "invoiceValue", label: "Invoice value", money: true }
      ]
    },
    b2cs: {
      label: "B2C others", code: "7", icon: "receipt",
      description: "Consolidated details for taxable outward supplies to unregistered persons.",
      fields: [
        { key: "type", label: "Type", type: "select", options: [{ value: "OE", label: "Other than e-commerce (OE)" }, { value: "E", label: "Through e-commerce (E)" }], default: "OE", required: true, wide: true },
        { key: "pos", label: "Place Of Supply", type: "select", options: stateOptions, required: true },
        { key: "applicablePct", label: "Applicable % of Tax Rate", type: "number", min: 0, step: "0.01", default: "100" },
        { key: "rate", label: "Rate (%)", type: "number", min: 0, step: "0.01", required: true },
        { key: "taxableValue", label: "Taxable Value (₹)", type: "number", min: 0, step: "0.01", required: true },
        { key: "cessAmount", label: "Cess Amount (₹)", type: "number", min: 0, step: "0.01", default: "0" },
        { key: "ecommerceGSTIN", label: "E-Commerce GSTIN", max: 15, wide: true }
      ],
      csvHeaders: ["Type", "Place Of Supply", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount", "E-Commerce GSTIN"],
      columns: [
        { key: "type", label: "Supply type" }, { key: "pos", label: "Place of supply" },
        { key: "rate", label: "Rate", numeric: true }, { key: "taxableValue", label: "Taxable value", money: true },
        { key: "igst", label: "IGST", money: true }, { key: "localTax", label: "CGST + SGST", money: true },
        { key: "cessAmount", label: "Cess", money: true }
      ]
    },
    cdnr: {
      label: "Credit / debit notes", code: "9B", icon: "file-minus-2",
      description: "Registered recipient credit and debit notes, including the note type and place of supply.",
      fields: [
        { key: "recipientGSTIN", label: "GSTIN/UIN of Recipient", required: true, wide: true, max: 15 },
        { key: "receiverName", label: "Receiver Name", wide: true, max: 120 },
        { key: "noteNumber", label: "Note Number", required: true, max: 40 },
        { key: "noteDate", label: "Note Date", type: "date", required: true },
        { key: "noteType", label: "Note Type", type: "select", options: [{ value: "Credit", label: "Credit note" }, { value: "Debit", label: "Debit note" }], default: "Credit", required: true },
        { key: "pos", label: "Place Of Supply", type: "select", options: stateOptions, required: true },
        { key: "reverseCharge", label: "Reverse Charge", type: "select", options: [{ value: "N", label: "No" }, { value: "Y", label: "Yes" }], default: "N" },
        { key: "noteSupplyType", label: "Note Supply Type", type: "select", options: [{ value: "Regular", label: "Regular" }, { value: "SEZ supplies with payment", label: "SEZ with payment" }, { value: "SEZ supplies without payment", label: "SEZ without payment" }, { value: "Deemed exports", label: "Deemed exports" }], default: "Regular" },
        { key: "noteValue", label: "Note Value (₹)", type: "number", min: 0, step: "0.01" },
        { key: "applicablePct", label: "Applicable % of Tax Rate", type: "number", min: 0, step: "0.01", default: "100" },
        { key: "rate", label: "Rate (%)", type: "number", min: 0, step: "0.01", required: true },
        { key: "taxableValue", label: "Taxable Value (₹)", type: "number", min: 0, step: "0.01", required: true },
        { key: "cessAmount", label: "Cess Amount (₹)", type: "number", min: 0, step: "0.01", default: "0" }
      ],
      csvHeaders: ["GSTIN/UIN of Recipient", "Receiver Name", "Note Number", "Note Date", "Note Type", "Place Of Supply", "Reverse Charge", "Note Supply Type", "Note Value", "Applicable % of Tax Rate", "Rate", "Taxable Value", "Cess Amount"],
      columns: [
        { key: "noteNumber", label: "Note" }, { key: "recipientGSTIN", label: "Recipient" },
        { key: "noteType", label: "Type" }, { key: "pos", label: "Place of supply" },
        { key: "taxableValue", label: "Taxable value", money: true }, { key: "tax", label: "Tax", money: true },
        { key: "cessAmount", label: "Cess", money: true }
      ]
    },
    exp: {
      label: "Exports", code: "6", icon: "plane",
      description: "Export invoices with payment of tax or under LUT/bond without payment.",
      fields: [
        { key: "exportType", label: "Export Type", type: "select", options: [{ value: "With payment", label: "With payment of tax" }, { value: "Without payment", label: "Without payment of tax" }], default: "With payment", required: true, wide: true },
        { key: "invoiceNumber", label: "Invoice Number", required: true, max: 40 },
        { key: "invoiceDate", label: "Invoice date", type: "date", required: true },
        { key: "invoiceValue", label: "Invoice Value (₹)", type: "number", min: 0, step: "0.01" },
        { key: "portCode", label: "Port Code", max: 10 },
        { key: "shippingBillNumber", label: "Shipping Bill Number", max: 30 },
        { key: "shippingBillDate", label: "Shipping Bill Date", type: "date" },
        { key: "rate", label: "Rate (%)", type: "number", min: 0, step: "0.01", default: "0", required: true },
        { key: "taxableValue", label: "Taxable Value (₹)", type: "number", min: 0, step: "0.01", required: true },
        { key: "cessAmount", label: "Cess Amount (₹)", type: "number", min: 0, step: "0.01", default: "0" }
      ],
      csvHeaders: ["Export Type", "Invoice Number", "Invoice date", "Invoice Value", "Port Code", "Shipping Bill Number", "Shipping Bill Date", "Rate", "Taxable Value", "Cess Amount"],
      columns: [
        { key: "invoiceNumber", label: "Invoice" }, { key: "exportType", label: "Tax treatment" },
        { key: "shippingBillNumber", label: "Shipping bill" }, { key: "rate", label: "Rate", numeric: true },
        { key: "taxableValue", label: "Taxable value", money: true }, { key: "igst", label: "IGST", money: true },
        { key: "cessAmount", label: "Cess", money: true }
      ]
    },
    exemp: {
      label: "Nil / exempt / non-GST", code: "8", icon: "circle-slash-2",
      description: "Four supply categories from the GSTR-1 nil-rated, exempt and non-GST summary.",
      fields: [
        { key: "description", label: "Description", type: "select", options: descriptionOptions.map(function (x) { return { value: x, label: x }; }), required: true, wide: true },
        { key: "nilRated", label: "Nil Rated Supplies (₹)", type: "number", min: 0, step: "0.01", default: "0" },
        { key: "exempted", label: "Exempted supplies (₹)", type: "number", min: 0, step: "0.01", default: "0" },
        { key: "nonGST", label: "Non-GST supplies (₹)", type: "number", min: 0, step: "0.01", default: "0" }
      ],
      csvHeaders: ["Description", "Nil Rated Supplies", "Exempted (other than nil rated/non GST supply )", "Non-GST supplies"],
      columns: [
        { key: "description", label: "Description" }, { key: "nilRated", label: "Nil rated", money: true },
        { key: "exempted", label: "Exempted", money: true }, { key: "nonGST", label: "Non-GST", money: true }
      ]
    },
    hsn: {
      label: "HSN summary", code: "12", icon: "barcode",
      description: "HSN/SAC-wise summary of outward supplies. Supply type supports B2B and B2C entries.",
      fields: [
        { key: "supplyType", label: "Supply Type", type: "select", options: [{ value: "B2B", label: "B2B" }, { value: "B2C", label: "B2C" }], default: "B2B", required: true },
        { key: "hsn", label: "HSN / SAC", required: true, max: 12 },
        { key: "description", label: "Description", wide: true, max: 120 },
        { key: "uqc", label: "UQC", max: 12 },
        { key: "totalQuantity", label: "Total Quantity", type: "number", min: 0, step: "0.001" },
        { key: "totalValue", label: "Total Value (₹)", type: "number", min: 0, step: "0.01" },
        { key: "rate", label: "Rate (%)", type: "number", min: 0, step: "0.01" },
        { key: "taxableValue", label: "Taxable Value (₹)", type: "number", min: 0, step: "0.01" },
        { key: "integratedTax", label: "Integrated Tax Amount (₹)", type: "number", min: 0, step: "0.01" },
        { key: "centralTax", label: "Central Tax Amount (₹)", type: "number", min: 0, step: "0.01" },
        { key: "stateTax", label: "State/UT Tax Amount (₹)", type: "number", min: 0, step: "0.01" },
        { key: "cessAmount", label: "Cess Amount (₹)", type: "number", min: 0, step: "0.01" }
      ],
      csvHeaders: ["Supply Type", "HSN", "Description", "UQC", "Total Quantity", "Total Value", "Rate", "Taxable Value", "Integrated Tax Amount", "Central Tax Amount", "State/UT Tax Amount", "Cess Amount"],
      columns: [
        { key: "supplyType", label: "Type" }, { key: "hsn", label: "HSN / SAC" }, { key: "description", label: "Description" },
        { key: "uqc", label: "UQC" }, { key: "totalQuantity", label: "Quantity", numeric: true },
        { key: "taxableValue", label: "Taxable value", money: true }, { key: "integratedTax", label: "IGST", money: true },
        { key: "centralTax", label: "CGST", money: true }, { key: "stateTax", label: "SGST / UTGST", money: true }
      ]
    },
    docs: {
      label: "Documents issued", code: "13", icon: "files",
      description: "Document number ranges and cancellations reported for the tax period.",
      fields: [
        { key: "nature", label: "Nature of Document", required: true, wide: true, max: 120 },
        { key: "serialFrom", label: "Sr. No. From", required: true, max: 40 },
        { key: "serialTo", label: "Sr. No. To", required: true, max: 40 },
        { key: "totalNumber", label: "Total Number", type: "number", min: 0, step: "1", required: true },
        { key: "cancelled", label: "Cancelled", type: "number", min: 0, step: "1", default: "0", required: true }
      ],
      csvHeaders: ["Nature of Document", "Sr. No. From", "Sr. No. To", "Total Number", "Cancelled"],
      columns: [
        { key: "nature", label: "Nature of document" }, { key: "serialFrom", label: "Sr. no. from" },
        { key: "serialTo", label: "Sr. no. to" }, { key: "totalNumber", label: "Total number", numeric: true },
        { key: "cancelled", label: "Cancelled", numeric: true }
      ]
    }
  };

  const SECTION_KEYS = Object.keys(SECTIONS);
  const $ = function (selector) { return document.querySelector(selector); };
  const $$ = function (selector) { return Array.from(document.querySelectorAll(selector)); };
  const store = readStore();
  let activeView = "summary";
  let activeKey = "";
  let state = loadInitialState();
  let editingId = "";
  let toastTimer = 0;

  function readStore() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (!parsed || typeof parsed !== "object") return { drafts: {}, current: null };
      parsed.drafts = parsed.drafts || {};
      return parsed;
    } catch (error) {
      return { drafts: {}, current: null };
    }
  }

  function currentMonth() {
    const now = new Date();
    return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0");
  }

  function blankData() {
    return {
      b2b: [], b2cs: [], cdnr: [], exp: [],
      exemp: descriptionOptions.map(function (description) {
        return { id: makeId(), description: description, nilRated: "0", exempted: "0", nonGST: "0" };
      }),
      hsn: [], docs: []
    };
  }

  function cleanData(data) {
    const defaults = blankData();
    const result = {};
    SECTION_KEYS.forEach(function (key) {
      if (Array.isArray(data && data[key])) result[key] = data[key].map(function (row) {
        const copy = Object.assign({}, row);
        if (!copy.id) copy.id = makeId();
        return copy;
      });
      else result[key] = defaults[key];
    });
    return result;
  }

  function loadInitialState() {
    const current = store.current && typeof store.current === "object" ? store.current : {};
    const company = {
      gstin: String(current.gstin || "").toUpperCase(),
      legalName: String(current.legalName || ""),
      period: String(current.period || currentMonth())
    };
    const key = draftKey(company);
    const draft = store.drafts[key];
    activeKey = key;
    return { company: company, data: cleanData(draft && draft.data) };
  }

  function draftKey(company) {
    return (String(company.gstin || "").toUpperCase() || "NEW") + "|" + (company.period || currentMonth());
  }

  function makeId() {
    return "row_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function number(value) {
    const parsed = Number(String(value === undefined || value === null ? "" : value).replace(/,/g, ""));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function formatMoney(value) {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(number(value));
  }

  function formatAmount(value) {
    return new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(number(value));
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function signedMultiplier(sectionKey, row) {
    return sectionKey === "cdnr" && String(row.noteType || "").toLowerCase().indexOf("credit") >= 0 ? -1 : 1;
  }

  function supplierStateCode() {
    const gstin = String(state.company.gstin || "").toUpperCase();
    return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin) ? gstin.slice(0, 2) : "";
  }

  function placeStateCode(place) {
    const match = String(place || "").match(/^(\d{2})/);
    return match ? match[1] : "";
  }

  function taxParts(sectionKey, row) {
    const sign = signedMultiplier(sectionKey, row);
    const taxable = number(row.taxableValue) * sign;
    const rate = number(row.rate) * (number(row.applicablePct || 100) / 100);
    let tax = taxable * rate / 100;
    const treatment = String(sectionKey === "exp" ? row.exportType : sectionKey === "cdnr" ? row.noteSupplyType : row.invoiceType || "").toLowerCase();
    if ((sectionKey === "exp" || sectionKey === "b2b" || sectionKey === "cdnr") && treatment.indexOf("without payment") >= 0) tax = 0;
    const sezSupply = treatment.indexOf("sez") >= 0;
    let igst = 0;
    let cgst = 0;
    let sgst = 0;
    if (sectionKey === "exp" || sezSupply || !supplierStateCode() || !placeStateCode(row.pos) || supplierStateCode() !== placeStateCode(row.pos)) {
      igst = tax;
    } else {
      cgst = tax / 2;
      sgst = tax / 2;
    }
    const cess = number(row.cessAmount) * sign;
    return { taxable: taxable, igst: igst, cgst: cgst, sgst: sgst, cess: cess, tax: igst + cgst + sgst, localTax: cgst + sgst };
  }

  function invoiceValue(sectionKey, row) {
    const key = sectionKey === "cdnr" ? "noteValue" : "invoiceValue";
    const entered = number(row[key]);
    if (entered) return entered * signedMultiplier(sectionKey, row);
    const calc = taxParts(sectionKey, row);
    return calc.taxable + calc.tax + calc.cess;
  }

  function sectionTaxable(sectionKey) {
    if (!["b2b", "b2cs", "cdnr", "exp"].includes(sectionKey)) return 0;
    return state.data[sectionKey].reduce(function (sum, row) { return sum + taxParts(sectionKey, row).taxable; }, 0);
  }

  function sectionTax(sectionKey) {
    if (!["b2b", "b2cs", "cdnr", "exp"].includes(sectionKey)) return { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, tax: 0 };
    return state.data[sectionKey].reduce(function (sum, row) {
      const part = taxParts(sectionKey, row);
      sum.taxable += part.taxable;
      sum.igst += part.igst;
      sum.cgst += part.cgst;
      sum.sgst += part.sgst;
      sum.cess += part.cess;
      sum.tax += part.tax;
      return sum;
    }, { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, tax: 0 });
  }

  function exemptTotal() {
    return state.data.exemp.reduce(function (sum, row) {
      return sum + number(row.nilRated) + number(row.exempted) + number(row.nonGST);
    }, 0);
  }

  function totals() {
    return ["b2b", "b2cs", "cdnr", "exp"].reduce(function (sum, key) {
      const value = sectionTax(key);
      sum.taxable += value.taxable;
      sum.igst += value.igst;
      sum.cgst += value.cgst;
      sum.sgst += value.sgst;
      sum.cess += value.cess;
      return sum;
    }, { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0 });
  }

  function persistDraft() {
    try {
      store.drafts[activeKey] = { company: Object.assign({}, state.company), data: state.data, updatedAt: new Date().toISOString() };
      store.current = Object.assign({}, state.company);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      const status = $("#saveStatus");
      if (status) status.innerHTML = '<i data-lucide="hard-drive" aria-hidden="true"></i> Saved on this device';
    } catch (error) {
      showToast("This browser could not save the draft. Export a CSV copy to keep your work.", true);
    }
  }

  function iconRefresh() {
    if (window.lucide && typeof window.lucide.createIcons === "function") window.lucide.createIcons();
  }

  function showToast(message, isError) {
    const region = $("#toastRegion");
    const toast = document.createElement("div");
    toast.className = "toast" + (isError ? " error" : "");
    toast.innerHTML = '<i data-lucide="' + (isError ? "circle-alert" : "circle-check") + '" aria-hidden="true"></i><span>' + escapeHtml(message) + "</span>";
    region.appendChild(toast);
    iconRefresh();
    window.setTimeout(function () {
      toast.remove();
    }, 3600);
  }

  function renderNavigation() {
    $$(".nav-item").forEach(function (button) {
      button.classList.toggle("active", button.dataset.view === activeView);
    });
  }

  function renderSummary() {
    const t = totals();
    const totalTax = t.igst + t.cgst + t.sgst;
    const recordCount = ["b2b", "b2cs", "cdnr", "exp"].reduce(function (sum, key) { return sum + state.data[key].length; }, 0);
    $("#summaryCards").innerHTML =
      '<article class="metric-card"><span class="metric-icon"><i data-lucide="indian-rupee"></i></span><div><div class="metric-label">Taxable outward value</div><div class="metric-value">' + escapeHtml(formatMoney(t.taxable)) + '</div><div class="metric-sub">B2B, B2C, notes and exports</div></div></article>' +
      '<article class="metric-card"><span class="metric-icon"><i data-lucide="calculator"></i></span><div><div class="metric-label">Computed tax</div><div class="metric-value">' + escapeHtml(formatMoney(totalTax)) + '</div><div class="metric-sub">IGST + CGST + SGST</div></div></article>' +
      '<article class="metric-card"><span class="metric-icon"><i data-lucide="files"></i></span><div><div class="metric-label">Supply records</div><div class="metric-value">' + recordCount + '</div><div class="metric-sub">Across taxable sections</div></div></article>' +
      '<article class="metric-card"><span class="metric-icon"><i data-lucide="circle-slash-2"></i></span><div><div class="metric-label">Nil / exempt / non-GST</div><div class="metric-value">' + escapeHtml(formatMoney(exemptTotal())) + '</div><div class="metric-sub">Table 8 summary</div></div></article>';

    $("#taxBreakdown").innerHTML =
      '<div class="tax-row"><span>Integrated tax (IGST)</span><strong>' + escapeHtml(formatMoney(t.igst)) + "</strong></div>" +
      '<div class="tax-row"><span>Central tax (CGST)</span><strong>' + escapeHtml(formatMoney(t.cgst)) + "</strong></div>" +
      '<div class="tax-row"><span>State / UT tax (SGST)</span><strong>' + escapeHtml(formatMoney(t.sgst)) + "</strong></div>" +
      '<div class="tax-row"><span>Cess</span><strong>' + escapeHtml(formatMoney(t.cess)) + "</strong></div>" +
      '<div class="tax-row total"><span>Total computed tax</span><strong>' + escapeHtml(formatMoney(totalTax)) + "</strong></div>";

    $("#sectionSummary").innerHTML = SECTION_KEYS.map(function (key) {
      const section = SECTIONS[key];
      const rows = state.data[key] || [];
      const value = key === "exemp" ? exemptTotal() : sectionTaxable(key);
      return '<button type="button" data-open-section="' + key + '"><i data-lucide="' + section.icon + '"></i><span>' + escapeHtml(section.label) + '</span><small>' + rows.length + " row" + (rows.length === 1 ? "" : "s") + '</small><strong>' + escapeHtml(formatMoney(value)) + "</strong></button>";
    }).join("");

    const validGSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(state.company.gstin || "").toUpperCase());
    $("#identityHint").textContent = validGSTIN
      ? "Supplier state " + supplierStateCode() + " was read from the GSTIN. Tax split uses the place of supply saved on each row."
      : "Enter a valid 15-character GSTIN to calculate intra-state and inter-state tax splits. Until then, tax is shown as IGST.";

    const period = state.company.period || "";
    const hasB2BOrB2CS = state.data.b2b.length + state.data.b2cs.length > 0;
    const notice = $("#complianceNotice");
    if (period >= "2025-05" && hasB2BOrB2CS && state.data.docs.length === 0) {
      notice.hidden = false;
      notice.innerHTML = '<i data-lucide="triangle-alert" aria-hidden="true"></i><div><strong>Documents issued details need attention</strong>Table 13 document details are required for periods from May 2025 when B2B or B2C records are reported. Add the relevant document ranges before final review.</div>';
    } else {
      notice.hidden = true;
      notice.innerHTML = "";
    }
    iconRefresh();
  }

  function cellValue(sectionKey, row, column) {
    const key = column.key;
    if (key === "tax" || key === "igst" || key === "localTax") {
      const part = taxParts(sectionKey, row);
      return key === "tax" ? part.tax : key === "igst" ? part.igst : part.localTax;
    }
    if (key === "invoiceValue") return invoiceValue(sectionKey, row);
    if (key === "taxableValue" && sectionKey === "cdnr") return taxParts(sectionKey, row).taxable;
    if (column.money) {
      const value = number(row[key]);
      return key === "cessAmount" && sectionKey === "cdnr" ? value * signedMultiplier(sectionKey, row) : value;
    }
    return row[key] || "";
  }

  function rowPrimary(sectionKey, row, columnKey) {
    if (sectionKey === "b2b" && columnKey === "invoiceNumber") {
      return '<span class="primary-cell">' + escapeHtml(row.invoiceNumber || "—") + '</span><span class="sub-cell">' + escapeHtml(row.invoiceDate || "") + "</span>";
    }
    if (sectionKey === "b2b" && columnKey === "recipientGSTIN") {
      return '<span class="primary-cell">' + escapeHtml(row.recipientGSTIN || "—") + '</span><span class="sub-cell">' + escapeHtml(row.receiverName || "") + "</span>";
    }
    if (sectionKey === "cdnr" && columnKey === "noteNumber") {
      return '<span class="primary-cell">' + escapeHtml(row.noteNumber || "—") + '</span><span class="sub-cell">' + escapeHtml(row.noteDate || "") + "</span>";
    }
    if (sectionKey === "cdnr" && columnKey === "recipientGSTIN") {
      return '<span class="primary-cell">' + escapeHtml(row.recipientGSTIN || "—") + '</span><span class="sub-cell">' + escapeHtml(row.receiverName || "") + "</span>";
    }
    if (sectionKey === "exp" && columnKey === "invoiceNumber") {
      return '<span class="primary-cell">' + escapeHtml(row.invoiceNumber || "—") + '</span><span class="sub-cell">' + escapeHtml(row.invoiceDate || "") + "</span>";
    }
    if (column.money) return escapeHtml(formatMoney(cellValue(sectionKey, row, column)));
    if (column.numeric) return escapeHtml(formatAmount(cellValue(sectionKey, row, column)));
    if (column.key === "rate") return escapeHtml(number(row.rate).toFixed(2).replace(/\.00$/, "") + "%");
    return escapeHtml(cellValue(sectionKey, row, column) || "—");
  }

  function filteredRows(sectionKey) {
    const query = String($("#tableSearch").value || "").trim().toLowerCase();
    const rows = state.data[sectionKey] || [];
    if (!query) return rows;
    return rows.filter(function (row) {
      return Object.keys(row).some(function (key) { return String(row[key] || "").toLowerCase().includes(query); });
    });
  }

  function renderSection() {
    const section = SECTIONS[activeView];
    if (!section) return;
    $("#sectionEyebrow").textContent = "GSTR-1 TABLE " + section.code;
    $("#sectionTitle").textContent = section.label;
    $("#sectionDescription").textContent = section.description;
    $("#sectionAddButton").hidden = activeView === "exemp";
    const rows = state.data[activeView] || [];
    let sectionAmount = activeView === "exemp" ? exemptTotal() : sectionTaxable(activeView);
    let taxAmount = ["b2b", "b2cs", "cdnr", "exp"].includes(activeView) ? sectionTax(activeView).tax : 0;
    $("#sectionKpis").innerHTML =
      '<div class="section-kpi"><span>Rows in section</span><strong>' + rows.length + "</strong></div>" +
      '<div class="section-kpi"><span>' + (activeView === "exemp" ? "Nil / exempt / non-GST" : "Taxable value") + '</span><strong>' + escapeHtml(formatMoney(sectionAmount)) + "</strong></div>" +
      '<div class="section-kpi"><span>Computed tax</span><strong>' + escapeHtml(formatMoney(taxAmount)) + "</strong></div>";
    $("#recordCount").innerHTML = "<strong>" + filteredRows(activeView).length + "</strong> of " + rows.length + " rows";
    const visible = filteredRows(activeView);
    if (!visible.length) {
      $("#tableMount").innerHTML = '<div class="empty-state"><span class="empty-icon"><i data-lucide="file-plus-2"></i></span><strong>' + (rows.length ? "No matching rows" : "No entries in this section") + '</strong><p>' + (rows.length ? "Try another search term." : "Add a manual entry or import a CSV file with matching column headings.") + '</p>' + (rows.length ? "" : '<button class="button button-primary" type="button" data-empty-add="' + activeView + '"><i data-lucide="plus"></i><span>Add entry</span></button>') + "</div>";
    } else {
      const header = section.columns.map(function (column) {
        return '<th class="' + (column.money || column.numeric ? "numeric" : "") + '">' + escapeHtml(column.label) + "</th>";
      }).join("");
      const body = visible.map(function (row) {
        const cells = section.columns.map(function (column) {
          const className = column.money || column.numeric ? "numeric" : "";
          return '<td class="' + className + '">' + rowPrimary(activeView, row, column.key) + "</td>";
        }).join("");
        return '<tr><td class="actions-cell"><div class="table-actions"><button class="table-action" type="button" data-edit="' + escapeHtml(row.id) + '" aria-label="Edit row"><i data-lucide="pencil"></i></button><button class="table-action danger" type="button" data-delete="' + escapeHtml(row.id) + '" aria-label="Delete row"><i data-lucide="trash-2"></i></button></div></td>' + cells + "</tr>";
      }).join("");
      $("#tableMount").innerHTML = '<table class="data-table"><thead><tr><th>Actions</th>' + header + '</tr></thead><tbody>' + body + "</tbody></table>";
    }
    iconRefresh();
  }

  function renderAll() {
    $("#summaryView").hidden = activeView !== "summary";
    $("#sectionView").hidden = activeView === "summary";
    renderNavigation();
    if (activeView === "summary") renderSummary();
    else renderSection();
    iconRefresh();
  }

  function setView(view) {
    activeView = SECTIONS[view] || view === "summary" ? view : "summary";
    $("#tableSearch").value = "";
    renderAll();
  }

  function fillCompanyInputs() {
    $("#companyGstin").value = state.company.gstin || "";
    $("#companyName").value = state.company.legalName || "";
    $("#companyPeriod").value = state.company.period || currentMonth();
  }

  function updateCompany() {
    const previousKey = activeKey;
    const company = {
      gstin: String($("#companyGstin").value || "").trim().toUpperCase(),
      legalName: String($("#companyName").value || "").trim(),
      period: $("#companyPeriod").value || currentMonth()
    };
    const nextKey = draftKey(company);
    if (nextKey !== previousKey) {
      const prior = store.drafts[previousKey];
      store.drafts[previousKey] = {
        company: prior && prior.company ? prior.company : Object.assign({}, state.company, { gstin: String((prior && prior.company && prior.company.gstin) || "").toUpperCase() }),
        data: state.data,
        updatedAt: new Date().toISOString()
      };
    }
    state.company = company;
    if (nextKey !== previousKey) {
      activeKey = nextKey;
      const existing = store.drafts[nextKey];
      state.data = existing ? cleanData(existing.data) : blankData();
    }
    persistDraft();
    renderAll();
  }

  function openEntry(sectionKey, rowId) {
    const targetSection = SECTIONS[sectionKey] ? sectionKey : "b2b";
    editingId = rowId || "";
    const select = $("#entrySection");
    select.innerHTML = SECTION_KEYS.map(function (key) {
      return '<option value="' + key + '">' + escapeHtml(SECTIONS[key].label) + " (Table " + escapeHtml(SECTIONS[key].code) + ")</option>";
    }).join("");
    select.value = targetSection;
    select.disabled = !!editingId;
    $("#entryDialogTitle").textContent = editingId ? "Edit entry" : "Add " + SECTIONS[targetSection].label.toLowerCase();
    renderEntryFields();
    const existing = editingId ? (state.data[targetSection] || []).find(function (row) { return row.id === editingId; }) : null;
    if (existing) {
      SECTIONS[targetSection].fields.forEach(function (field) {
        const element = $("#entryFields [name='" + field.key + "']");
        if (element) element.value = existing[field.key] === undefined ? "" : existing[field.key];
      });
    } else {
      SECTIONS[targetSection].fields.forEach(function (field) {
        const element = $("#entryFields [name='" + field.key + "']");
        if (!element) return;
        if (field.key === "invoiceDate" || field.key === "noteDate") element.value = todayISO();
        if (field.default !== undefined) element.value = field.default;
      });
    }
    $("#entryDialog").showModal();
    iconRefresh();
  }

  function renderEntryFields() {
    const sectionKey = $("#entrySection").value;
    const section = SECTIONS[sectionKey];
    $("#entryFields").innerHTML = section.fields.map(function (field) {
      let control = "";
      const id = "entry-" + field.key;
      if (field.type === "select") {
        control = '<select id="' + id + '" name="' + field.key + '"' + (field.required ? " required" : "") + '><option value="">Select</option>' +
          field.options.map(function (option) { return '<option value="' + escapeHtml(option.value) + '">' + escapeHtml(option.label) + "</option>"; }).join("") +
          "</select>";
      } else {
        const type = field.type || "text";
        const attrs = [
          'id="' + id + '"', 'name="' + field.key + '"', 'type="' + type + '"',
          field.required ? "required" : "", field.max ? 'maxlength="' + field.max + '"' : "",
          field.min !== undefined ? 'min="' + field.min + '"' : "",
          field.step ? 'step="' + field.step + '"' : "",
          type === "number" ? 'inputmode="decimal"' : ""
        ].filter(Boolean).join(" ");
        control = "<input " + attrs + ">";
      }
      return '<label class="' + (field.wide ? "wide" : "") + '"><span>' + escapeHtml(field.label) + (field.required ? " *" : "") + "</span>" + control + "</label>";
    }).join("");
  }

  function todayISO() {
    const now = new Date();
    return now.getFullYear() + "-" + String(now.getMonth() + 1).padStart(2, "0") + "-" + String(now.getDate()).padStart(2, "0");
  }

  function saveEntry(event) {
    event.preventDefault();
    const sectionKey = $("#entrySection").value;
    const section = SECTIONS[sectionKey];
    const row = { id: editingId || makeId() };
    for (const field of section.fields) {
      const element = $("#entryFields [name='" + field.key + "']");
      const value = element ? element.value.trim() : "";
      if (field.required && !value) {
        if (element) element.focus();
        showToast(field.label + " is required.", true);
        return;
      }
      if (field.type === "number" && value !== "" && number(value) < 0) {
        element.focus();
        showToast(field.label + " cannot be negative.", true);
        return;
      }
      row[field.key] = value;
    }
    if (sectionKey === "exemp") {
      const duplicate = state.data.exemp.find(function (item) { return item.description === row.description && item.id !== editingId; });
      if (duplicate) {
        showToast("This supply category already exists. Edit its existing row.", true);
        return;
      }
    }
    if (editingId) {
      state.data[sectionKey] = state.data[sectionKey].map(function (item) { return item.id === editingId ? row : item; });
    } else {
      state.data[sectionKey].push(row);
    }
    $("#entryDialog").close();
    editingId = "";
    persistDraft();
    renderAll();
    showToast("Entry saved.");
  }

  function deleteRow(rowId) {
    const key = activeView;
    const row = (state.data[key] || []).find(function (item) { return item.id === rowId; });
    if (!row) return;
    const label = key === "b2b" || key === "exp" ? row.invoiceNumber : key === "cdnr" ? row.noteNumber : key === "hsn" ? row.hsn : row.nature || row.description || SECTIONS[key].label;
    if (!window.confirm("Delete " + (label || "this row") + "?")) return;
    state.data[key] = state.data[key].filter(function (item) { return item.id !== rowId; });
    persistDraft();
    renderAll();
    showToast("Entry deleted.");
  }

  function normalizeHeader(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function headerMap(sectionKey, headers) {
    const section = SECTIONS[sectionKey];
    const mapping = {};
    section.fields.forEach(function (field) { mapping[normalizeHeader(field.key)] = field.key; mapping[normalizeHeader(field.label)] = field.key; });
    const aliases = {
      recipientGSTIN: ["gstin", "gstinuinofrecipient", "recipientgstin"],
      receiverName: ["receivername", "recipientname"],
      invoiceNumber: ["invoiceno", "documentnumber"],
      invoiceDate: ["dateofinvoice"],
      invoiceValue: ["totalinvoicevalue", "invoiceamount"],
      pos: ["placeofsupply", "pos"],
      reverseCharge: ["reversechargeapplicable"],
      applicablePct: ["applicablepercentoftaxrate", "applicablepercentageoftaxrate"],
      invoiceType: ["typeofinvoice"],
      ecommerceGSTIN: ["ecommercegstin", "ecommerceoperatorgstin"],
      rate: ["taxrate", "gst rate"],
      taxableValue: ["taxableamount", "taxablevalue"],
      cessAmount: ["cess", "cessvalue"],
      type: ["supplytype", "category"],
      noteNumber: ["noteno", "creditdebitnotenumber"],
      noteDate: ["notedate"],
      noteType: ["creditdebitnotetype"],
      noteSupplyType: ["notesupplytype"],
      noteValue: ["notetotalvalue"],
      exportType: ["typeofexport", "exportcategory"],
      portCode: ["portofloading", "port"],
      shippingBillNumber: ["shippingbillno", "shippingbill"],
      shippingBillDate: ["shippingbilldate"],
      nilRated: ["nilrated", "nilratedsupplies"],
      exempted: ["exempted", "exemptedamount", "exemptedotherthannilratednongst"],
      nonGST: ["nongst", "nongstsupplies"],
      hsn: ["hsnsac", "hsncode"],
      uqc: ["unitquantitycode"],
      totalQuantity: ["quantity", "totalqty"],
      totalValue: ["value", "totalinvoicevalue"],
      integratedTax: ["integratedtaxamount", "igst"],
      centralTax: ["centraltaxamount", "cgst"],
      stateTax: ["stateuttaxamount", "sgst", "utgst"],
      nature: ["natureofdocument"],
      serialFrom: ["srnofrom", "serialnumberfrom"],
      serialTo: ["srnoto", "serialnumberto"],
      totalNumber: ["totalno", "totaldocuments"],
      cancelled: ["totalcancelled", "cancelleddocuments"]
    };
    Object.keys(aliases).forEach(function (key) {
      aliases[key].forEach(function (alias) {
        if (section.fields.some(function (field) { return field.key === key; })) mapping[normalizeHeader(alias)] = key;
      });
    });
    return headers.map(function (header) { return mapping[normalizeHeader(header)] || ""; });
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    for (let index = 0; index < text.length; index += 1) {
      const ch = text[index];
      if (quoted) {
        if (ch === '"' && text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else if (ch === '"') {
          quoted = false;
        } else {
          cell += ch;
        }
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && text[index + 1] === "\n") index += 1;
        row.push(cell);
        if (row.some(function (item) { return item.trim() !== ""; })) rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
    }
    row.push(cell);
    if (row.some(function (item) { return item.trim() !== ""; })) rows.push(row);
    return rows;
  }

  function normalizeImportedValue(sectionKey, field, value) {
    let result = String(value || "").trim();
    if (!result) return field.default !== undefined ? String(field.default) : "";
    if (field.type === "date") {
      const iso = result.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
      if (iso) return iso[1] + "-" + String(iso[2]).padStart(2, "0") + "-" + String(iso[3]).padStart(2, "0");
      const dmy = result.match(/^(\d{1,2})[-/ ]([A-Za-z]{3,9}|[0-9]{1,2})[-/ ](\d{2,4})$/);
      if (dmy) {
        const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
        const month = /^[0-9]/.test(dmy[2]) ? Number(dmy[2]) : monthNames.indexOf(dmy[2].slice(0, 3).toLowerCase()) + 1;
        const year = dmy[3].length === 2 ? "20" + dmy[3] : dmy[3];
        if (month > 0 && month <= 12) return year + "-" + String(month).padStart(2, "0") + "-" + String(dmy[1]).padStart(2, "0");
      }
      return result;
    }
    if (field.key === "pos") {
      const code = result.match(/^(\d{2})/);
      if (code) {
        const found = stateOptions.find(function (option) { return option.value.indexOf(code[1] + "-") === 0; });
        if (found) return found.value;
      }
    }
    if (field.key === "reverseCharge") return /^(yes|y|true|1)$/i.test(result) ? "Y" : /^(no|n|false|0)$/i.test(result) ? "N" : result;
    if (["noteType"].includes(field.key)) return /debit/i.test(result) ? "Debit" : /credit/i.test(result) ? "Credit" : result;
    if (field.type === "number") return result.replace(/,/g, "").replace(/[₹\s]/g, "");
    if (field.key === "recipientGSTIN" || field.key === "ecommerceGSTIN") return result.toUpperCase();
    return result;
  }

  function importCSV(text, sectionKey, replace) {
    const rows = parseCSV(text.replace(/^\uFEFF/, ""));
    if (rows.length < 2) {
      showToast("The CSV needs a header row and at least one data row.", true);
      return;
    }
    let headerIndex = -1;
    let mapping = [];
    let bestScore = 0;
    rows.slice(0, 10).forEach(function (candidate, index) {
      const candidateMap = headerMap(sectionKey, candidate);
      const score = candidateMap.filter(Boolean).length;
      if (score > bestScore) {
        bestScore = score;
        headerIndex = index;
        mapping = candidateMap;
      }
    });
    if (headerIndex < 0 || !bestScore) {
      showToast("No matching GSTR-1 column headings were found for " + SECTIONS[sectionKey].label + ".", true);
      return;
    }
    const fields = SECTIONS[sectionKey].fields;
    const imported = rows.slice(headerIndex + 1).map(function (values) {
      const row = { id: makeId() };
      fields.forEach(function (field) { row[field.key] = field.default === undefined ? "" : String(field.default); });
      mapping.forEach(function (key, index) {
        if (!key) return;
        const field = fields.find(function (item) { return item.key === key; });
        if (field) row[key] = normalizeImportedValue(sectionKey, field, values[index]);
      });
      return row;
    }).filter(function (row) {
      return fields.some(function (field) { return String(row[field.key] || "").trim() !== ""; });
    });
    if (!imported.length) {
      showToast("The CSV did not contain any usable rows.", true);
      return;
    }
    state.data[sectionKey] = replace ? imported : state.data[sectionKey].concat(imported);
    persistDraft();
    if (activeView === "summary") activeView = sectionKey;
    renderAll();
    showToast(imported.length + " CSV row" + (imported.length === 1 ? "" : "s") + " imported.");
  }

  function csvEscape(value) {
    const text = String(value === undefined || value === null ? "" : value);
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function makeCSV(rows) {
    return rows.map(function (row) { return row.map(csvEscape).join(","); }).join("\r\n");
  }

  function downloadCSV(filename, rows) {
    const blob = new Blob(["\uFEFF" + makeCSV(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function safeFilename(value) {
    return String(value || "").replace(/[^A-Z0-9_-]/gi, "_").replace(/^_+|_+$/g, "") || "return";
  }

  function exportSection(sectionKey, templateOnly) {
    const section = SECTIONS[sectionKey];
    const rows = [section.csvHeaders];
    if (!templateOnly) {
      (state.data[sectionKey] || []).forEach(function (record) {
        rows.push(section.fields.map(function (field) {
          const value = record[field.key];
          if (field.type === "number" && value !== undefined && value !== "") return number(value);
          return value || "";
        }));
      });
    }
    const suffix = safeFilename(state.company.period || "period");
    downloadCSV("GSTR1_" + sectionKey.toUpperCase() + "_" + suffix + (templateOnly ? "_template" : "") + ".csv", rows);
    showToast(templateOnly ? "CSV template downloaded." : "Section CSV exported.");
  }

  function exportSummary() {
    const t = totals();
    const taxTotal = t.igst + t.cgst + t.sgst;
    const lines = [
      ["GSTR-1 Computation Summary"],
      ["GSTIN", state.company.gstin || ""],
      ["Legal Name", state.company.legalName || ""],
      ["Period", state.company.period || ""],
      [],
      ["Section", "Rows", "Taxable Value", "IGST", "CGST", "SGST / UTGST", "Cess"]
    ];
    ["b2b", "b2cs", "cdnr", "exp"].forEach(function (key) {
      const result = sectionTax(key);
      lines.push([SECTIONS[key].label, state.data[key].length, result.taxable, result.igst, result.cgst, result.sgst, result.cess]);
    });
    lines.push(["Nil / exempt / non-GST", state.data.exemp.length, exemptTotal(), 0, 0, 0, 0]);
    lines.push(["TOTAL", "", t.taxable, t.igst, t.cgst, t.sgst, t.cess]);
    lines.push(["Computed tax total", "", "", "", "", "", taxTotal]);
    downloadCSV("GSTR1_Summary_" + safeFilename(state.company.period || "period") + ".csv", lines);
    showToast("Summary CSV exported.");
  }

  function openCSVDialog() {
    $("#csvSection").innerHTML = SECTION_KEYS.map(function (key) {
      return '<option value="' + key + '">' + escapeHtml(SECTIONS[key].label) + " (Table " + escapeHtml(SECTIONS[key].code) + ")</option>";
    }).join("");
    $("#csvSection").value = SECTIONS[activeView] ? activeView : "b2b";
    $("#csvFile").value = "";
    $("#replaceRows").checked = false;
    $("#csvDialog").showModal();
    iconRefresh();
  }

  function handleCSVFile() {
    const file = $("#csvFile").files && $("#csvFile").files[0];
    if (!file) return;
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      showToast("Choose a CSV file.", true);
      $("#csvFile").value = "";
      return;
    }
    const sectionKey = $("#csvSection").value;
    const replace = $("#replaceRows").checked;
    const reader = new FileReader();
    reader.onload = function () {
      $("#csvDialog").close();
      importCSV(String(reader.result || ""), sectionKey, replace);
    };
    reader.onerror = function () { showToast("The CSV file could not be read.", true); };
    reader.readAsText(file);
  }

  function startNewDraft() {
    const count = Object.keys(state.data).reduce(function (sum, key) { return sum + state.data[key].length; }, 0);
    if (count && !window.confirm("Start a blank draft for this GSTIN and period? This clears the current saved rows from this browser.")) return;
    state.data = blankData();
    persistDraft();
    activeView = "summary";
    renderAll();
    showToast("Blank draft ready.");
  }

  function bindEvents() {
    $$(".nav-item").forEach(function (button) {
      button.addEventListener("click", function () { setView(button.dataset.view); });
    });
    $("#companyGstin").addEventListener("input", function () {
      this.value = this.value.toUpperCase();
      state.company.gstin = this.value;
      renderSummary();
    });
    $("#companyName").addEventListener("input", function () {
      state.company.legalName = this.value;
    });
    $("#companyGstin").addEventListener("change", updateCompany);
    $("#companyName").addEventListener("change", updateCompany);
    $("#companyPeriod").addEventListener("change", updateCompany);
    $("#addEntryButton").addEventListener("click", function () { openEntry(SECTIONS[activeView] && activeView !== "exemp" ? activeView : "b2b"); });
    $("#sectionAddButton").addEventListener("click", function () { openEntry(activeView); });
    $("#entrySection").addEventListener("change", renderEntryFields);
    $("#entryForm").addEventListener("submit", saveEntry);
    $("#importButton").addEventListener("click", openCSVDialog);
    $("#exportButton").addEventListener("click", function () {
      if (SECTIONS[activeView]) exportSection(activeView, false);
      else exportSummary();
    });
    $("#templateButton").addEventListener("click", function () { exportSection(activeView, true); });
    $("#csvFile").addEventListener("change", handleCSVFile);
    $("#tableSearch").addEventListener("input", function () { renderSection(); });
    $("#newDraftButton").addEventListener("click", startNewDraft);
    document.addEventListener("click", function (event) {
      const closer = event.target.closest("[data-close]");
      if (closer) {
        const dialog = document.getElementById(closer.dataset.close);
        if (dialog) dialog.close();
        return;
      }
      const openSection = event.target.closest("[data-open-section]");
      if (openSection) {
        setView(openSection.dataset.openSection);
        return;
      }
      const edit = event.target.closest("[data-edit]");
      if (edit) {
        openEntry(activeView, edit.dataset.edit);
        return;
      }
      const remove = event.target.closest("[data-delete]");
      if (remove) {
        deleteRow(remove.dataset.delete);
        return;
      }
      const emptyAdd = event.target.closest("[data-empty-add]");
      if (emptyAdd) openEntry(emptyAdd.dataset.emptyAdd);
    });
    [$("#entryDialog"), $("#csvDialog")].forEach(function (dialog) {
      dialog.addEventListener("click", function (event) {
        if (event.target === dialog) dialog.close();
      });
    });
  }

  fillCompanyInputs();
  bindEvents();
  renderAll();
  persistDraft();
})();
