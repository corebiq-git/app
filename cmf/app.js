const WHATSAPP_ICON_SVG = `
      <svg class="w-4 h-4 text-[#25D366] shrink-0" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12.03 2C6.5 2 2 6.49 2 12.02c0 1.77.46 3.5 1.34 5.02L2 22l5.1-1.33a9.97 9.97 0 0 0 4.93 1.3h.01c5.52 0 10.02-4.49 10.02-10.02C22.06 6.49 17.56 2 12.03 2zm5.82 14.18c-.24.68-1.41 1.31-1.95 1.39-.5.08-1.14.11-1.84-.11-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.28-5.06-4.48-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.84 2.06.92 2.21.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.61.17.3.76 1.25 1.63 2.03 1.12 1 2.07 1.31 2.37 1.46.3.15.47.12.64-.07.17-.2.74-.87.94-1.17.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.08.12.08.72-.16 1.4z"/>
      </svg>
    `;

    // ------------------------------------------------------------------
    // 1. SEED DATA
    // ------------------------------------------------------------------
    const SEED_DATA = {
      clients: [
        { id: 'CL-101', name: 'Malabar Spice Exports Pvt Ltd', type: 'Pvt Ltd', gstin: '32AABCM8492R1Z5', pan: 'AABCM8492R', phone: '919847011223' },
        { id: 'CL-102', name: 'Kochi TechLabs LLP', type: 'LLP', gstin: '32AAKFK2039Q1Z2', pan: 'AAKFK2039Q', phone: '919895044556' },
        { id: 'CL-103', name: 'Dr. Arun Krishnan', type: 'Individual', gstin: 'Unregistered', pan: 'BCPPK9182D', phone: '919447188990' },
        { id: 'CL-104', name: 'Calicut Brews & Roasters', type: 'Partnership', gstin: '32AADFC5521H1Z9', pan: 'AADFC5521H', phone: '919745233445' },
        { id: 'CL-105', name: 'Zamorin Logistics Pvt Ltd', type: 'Pvt Ltd', gstin: '32AABCZ1190M1Z1', pan: 'AABCZ1190M', phone: '919846512340' }
      ],
      compliances: [
        { id: 'TXD-1041', client: 'Malabar Spice Exports Pvt Ltd', service: 'GSTR-9 & 9C Annual Return', status: 'In Progress', amount: 14500, dueDate: '2026-12-10', phone: '919847011223', driveUrl: '' },
        { id: 'TXD-1042', client: 'Kochi TechLabs LLP', service: 'LLP Form 8 & Form 11 ROC', status: 'New', amount: 8500, dueDate: '2026-12-12', phone: '919895044556', driveUrl: '' },
        { id: 'TXD-1043', client: 'Dr. Arun Krishnan', service: 'ITR-3 Revised & Tax Audit', status: 'Quoted', amount: 9000, dueDate: '2026-12-15', phone: '919447188990', driveUrl: '' },
        { id: 'TXD-1044', client: 'Calicut Brews & Roasters', service: 'Trademark Class 30 & 43', status: 'Paid', amount: 11800, dueDate: '2026-12-09', phone: '919745233445', driveUrl: '' },
        { id: 'TXD-1045', client: 'Zamorin Logistics Pvt Ltd', service: 'AOC-4 & MGT-7 Annual Filing', status: 'Filed', amount: 9500, dueDate: '2026-12-02', phone: '919846512340', driveUrl: '' }
      ],
      credentials: [
        { id: 'CR-01', client: 'Malabar Spice Exports Pvt Ltd', portal: 'GST Portal (gst.gov.in)', user: 'malabar_spice32', pass: 'Spice@2026#GST' },
        { id: 'CR-02', client: 'Kochi TechLabs LLP', portal: 'MCA V3 Portal', user: 'kochitechlabs@mca.in', pass: 'KochiLLP$889' },
        { id: 'CR-03', client: 'Dr. Arun Krishnan', portal: 'Income Tax e-Filing', user: 'BCPPK9182D', pass: 'ArunTax#4410' },
        { id: 'CR-04', client: 'Zamorin Logistics Pvt Ltd', portal: 'TRACES (TDS)', user: 'COCH09482F', pass: 'ZamTDS@9021' }
      ],
      payments: [
        { id: 'PL-8821', client: 'Dr. Arun Krishnan', phone: '919447188990', service: 'ITR-3 Revised & Tax Audit', total: 9000, status: 'Demo', date: '2026-12-05', link: '' },
        { id: 'PL-8819', client: 'Calicut Brews & Roasters', phone: '919745233445', service: 'Trademark Class 30 & 43', total: 11800, status: 'Demo', date: '2026-12-03', link: '' }
      ],
      invoices: [
        { id: 'INV-2026-089', client: 'Malabar Spice Exports Pvt Ltd', desc: 'GSTR-9 & 9C Reconciliation (SAC 998221)', taxable: 12288, gst: 2212, total: 14500, status: 'Paid', date: '2026-12-01' },
        { id: 'INV-2026-090', client: 'Zamorin Logistics Pvt Ltd', desc: 'ROC Annual Filing AOC-4 & MGT-7', taxable: 8051, gst: 1449, total: 9500, status: 'Paid', date: '2026-12-04' },
        { id: 'INV-2026-091', client: 'Kochi TechLabs LLP', desc: 'LLP Statutory Compliance Retainer', taxable: 7203, gst: 1297, total: 8500, status: 'Unpaid', date: '2026-12-06' }
      ],
      recentFiles: [
        { name: 'GSTR9C_MalabarSpice_FY26.pdf', client: 'Malabar Spice Exports', size: '1.4 MB', date: 'Today, 2:15 PM', type: 'pdf', url: '' },
        { name: 'ITR3_Computation_ArunK.xlsx', client: 'Dr. Arun Krishnan', size: '420 KB', date: 'Yesterday', type: 'xls', url: '' },
        { name: 'TM_Receipt_CalicutBrews.pdf', client: 'Calicut Brews', size: '680 KB', date: '05 Dec 2026', type: 'pdf', url: '' },
        { name: 'AOC4_SRN_ZamorinLog.pdf', client: 'Zamorin Logistics', size: '910 KB', date: '02 Dec 2026', type: 'pdf', url: '' }
      ],
      notifications: [
        { id: 'N1', title: 'GSTR-1 Due in 4 Days', desc: '14 monthly clients pending invoice upload before Dec 11.', time: '10m ago', unread: true },
        { id: 'N2', title: 'Payment Received (₹11,800)', desc: 'Calicut Brews paid via Razorpay link PL-8819.', time: '2h ago', unread: true },
        { id: 'N3', title: 'ROC Filing Approved', desc: 'Zamorin Logistics AOC-4 SRN generated successfully.', time: '1d ago', unread: false }
      ],
      gstFilings: [
        { appNo: 'GST-2601', name: 'Malabar Spice Exports Pvt Ltd', mobile: '919847011223', gstin: '32AABCM8492R1Z5', fy: '2025-26', returnMonth: 'November', status: 'Pending', fee: 1500, aknNo: '', salesUrl: '', bankUrl: '', purchaseUrl: '', othersUrl: '' },
        { appNo: 'GST-2602', name: 'Kochi TechLabs LLP', mobile: '919895044556', gstin: '32AAKFK2039Q1Z2', fy: '2025-26', returnMonth: 'November', status: 'Filed', fee: 1200, aknNo: 'AA321126094821', salesUrl: '', bankUrl: '', purchaseUrl: '', othersUrl: '' }
      ],
      sheetConfig: {
        clientId: '',
        apiKey: '',
        projectNumber: '',
        spreadsheetId: '',
        spreadsheetName: '',
        driveFolderId: '',
        driveFolderName: '',
        dataTab: 'TAXODIT_Data',
        lastSynced: ''
      },
      settings: {
        companyName: 'TAXODIT Compliance LLP',
        gstin: '32AAJFT4920K1Z8',
        pan: 'AAJFT4920K',
        email: 'admin@taxodit.in',
        phone: '+91 98470 55100',
        address: '2nd Floor, HiLITE Business Park, Kozhikode, Kerala 673014',
        upi: 'taxodit@icici',
      }
    };

    const MONTHLY_REVENUE = [
      { month: 'Jul', val: 48 },
      { month: 'Aug', val: 62 },
      { month: 'Sep', val: 55 },
      { month: 'Oct', val: 78 },
      { month: 'Nov', val: 84 },
      { month: 'Dec', val: 96 }
    ];

    const COMPLIANCE_STATUSES = ['All', 'New', 'Quoted', 'Paid', 'In Progress', 'Filed'];

    // ------------------------------------------------------------------
    // 2. STATE & PERSISTENCE
    // ------------------------------------------------------------------
    let state = {
      activeModule: 'dashboard',
      complianceFilter: 'All',
      theme: 'light',
      revealedCreds: {},
      ...JSON.parse(JSON.stringify(SEED_DATA))
    };

    function sanitizeLegacyPaymentRecord(record) {
      if (!record || typeof record !== 'object') return record;
      const fakePlaceholder = /^https:\/\/rzp\.io\/l\/taxodit-\d+$/i.test(String(record.link || ''));
      if (!fakePlaceholder || record.razorpayId) return record;
      return { ...record, link: '', status: 'Demo' };
    }

    function loadState() {
      try {
        const saved = localStorage.getItem('taxodit_admin_v3');
        if (saved) {
          const parsed = JSON.parse(saved);
          state = { ...state, ...parsed, revealedCreds: {} };
        }
      } catch (e) {
        console.warn('Could not load saved state', e);
      }
      if (Array.isArray(state.payments)) state.payments = state.payments.map(sanitizeLegacyPaymentRecord);
      normalizedSheetConfig();
      loadPendingSheetChanges();
      loadPendingFirebaseChanges();
      if (state.settings) delete state.settings.rzpKey;
      lastRemoteSnapshot = buildRemoteSnapshot();
      applyTheme(state.theme);
    }

    function saveState() {
      try {
        const { revealedCreds, ...toSave } = state;
        localStorage.setItem('taxodit_admin_v3', JSON.stringify(toSave));
      } catch (e) {
        console.warn('Could not save state', e);
      }
      if (suppressRemoteTracking) {
        lastRemoteSnapshot = buildRemoteSnapshot();
        return;
      }
      trackRemoteChanges();
    }

    // ------------------------------------------------------------------
    // 3. LIVE CLOCK FOR HERO CARD
    // ------------------------------------------------------------------
    function updateHeroClock() {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      }).toUpperCase();
      const dateStr = now.toLocaleDateString('en-IN', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric'
      });

      const timeEl = document.getElementById('hero-live-time');
      const dateEl = document.getElementById('hero-live-date');
      if (timeEl) timeEl.textContent = timeStr;
      if (dateEl) dateEl.textContent = dateStr;
    }

    // ------------------------------------------------------------------
    // 4. UTILITIES (INR, TOAST, COPY, WHATSAPP, THEME)
    // ------------------------------------------------------------------
    function formatINR(num) {
      return '₹' + Number(num || 0).toLocaleString('en-IN');
    }

    function showToast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.remove('opacity-0', 'translate-y-2');
      t.classList.add('opacity-100', 'translate-y-0');
      clearTimeout(window._toastTimer);
      window._toastTimer = setTimeout(() => {
        t.classList.remove('opacity-100', 'translate-y-0');
        t.classList.add('opacity-0', 'translate-y-2');
      }, 2200);
    }

    function copyText(text, label = 'Copied to clipboard') {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(label);
      } catch (e) {
        showToast('Copy failed');
      }
    }

    function openWhatsApp(phone, message) {
      const clean = (phone || '').replace(/\D/g, '');
      const url = clean
        ? `https://wa.me/${clean}?text=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;
      window.open(url, '_blank', 'noopener,noreferrer');
    }

    function applyTheme(theme) {
      const html = document.documentElement;
      const meta = document.getElementById('meta-theme-color');
      if (theme === 'dark') {
        html.classList.add('dark');
        meta.setAttribute('content', '#131314');
      } else {
        html.classList.remove('dark');
        meta.setAttribute('content', '#f0f4f9');
      }
    }

    document.getElementById('btn-theme-toggle').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(state.theme);
      saveState();
      showToast(state.theme === 'dark' ? 'Night mode on' : 'Day mode on');
    });

    // ------------------------------------------------------------------
    // 5. HERO SMOOTH ADD DROPDOWN POPUP
    // ------------------------------------------------------------------
    let heroDropdownOpen = false;

    function toggleHeroAddDropdown(e) {
      if (e) e.stopPropagation();
      heroDropdownOpen = !heroDropdownOpen;
      const dd = document.getElementById('hero-add-dropdown');
      const chev = document.getElementById('hero-add-chevron');
      if (heroDropdownOpen) {
        dd.classList.remove('dropdown-closed');
        dd.classList.add('dropdown-open');
        chev.style.transform = 'rotate(180deg)';
      } else {
        dd.classList.add('dropdown-closed');
        dd.classList.remove('dropdown-open');
        chev.style.transform = 'rotate(0deg)';
      }
    }

    function closeHeroAddDropdown() {
      if (!heroDropdownOpen) return;
      heroDropdownOpen = false;
      const dd = document.getElementById('hero-add-dropdown');
      const chev = document.getElementById('hero-add-chevron');
      dd.classList.add('dropdown-closed');
      dd.classList.remove('dropdown-open');
      chev.style.transform = 'rotate(0deg)';
    }

    function openQuickAdd(type) {
      closeHeroAddDropdown();
      if (type === 'client') openModal('modal-add-client');
      if (type === 'compliance') openModal('modal-add-compliance');
      if (type === 'credential') openModal('modal-add-credential');
    }

    document.addEventListener('click', (e) => {
      const dd = document.getElementById('hero-add-dropdown');
      const btn = document.getElementById('btn-hero-add');
      if (heroDropdownOpen && dd && !dd.contains(e.target) && !btn.contains(e.target)) {
        closeHeroAddDropdown();
      }
      const searchBox = document.getElementById('global-search-results');
      const searchInput = document.getElementById('global-search-input');
      if (searchBox && !searchBox.contains(e.target) && e.target !== searchInput) {
        searchBox.classList.add('hidden');
      }
      const searchWrap = document.getElementById('global-search-wrap');
      const searchTrigger = document.getElementById('btn-open-global-search');
      if (searchWrap && !searchWrap.contains(e.target) && !searchTrigger?.contains(e.target)) {
        closeGlobalSearch();
      }
      // Close any open client autocomplete dropdown when clicking outside
      if (!e.target.closest('.client-sugg-wrap')) {
        hideAllClientSuggestions();
      }
    });

    // ------------------------------------------------------------------
    // 5B. SEARCHABLE CLIENT NAME SUGGESTIONS (ALL MODULES)
    // ------------------------------------------------------------------
    function hideAllClientSuggestions() {
      document.querySelectorAll('.client-sugg-box').forEach(el => el.classList.add('hidden'));
    }

    function showClientSuggestions(inputId, suggId, phoneInputId = '') {
      const input = document.getElementById(inputId);
      const box = document.getElementById(suggId);
      if (!input || !box) return;

      const q = (input.value || '').trim().toLowerCase();
      const matches = state.clients.filter(c =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        (c.gstin && c.gstin.toLowerCase().includes(q)) ||
        (c.id && c.id.toLowerCase().includes(q))
      );

      if (matches.length === 0) {
        box.innerHTML = `<div class="px-3 py-2 text-xs text-[#444746] dark:text-[#c4c7c5]">No saved clients match "${input.value.trim()}". You can still type a custom name.</div>`;
      } else {
        box.innerHTML = matches.slice(0, 6).map(c => `
          <button type="button" onclick="pickClientSuggestion('${inputId}', '${suggId}', '${c.id}', '${phoneInputId}')" class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-[#f0f4f9] dark:hover:bg-white/10 text-left transition">
            <div class="min-w-0">
              <div class="text-xs font-semibold text-[#1f1f1f] dark:text-[#e3e3e3] truncate">${c.name}</div>
              <div class="text-[10px] font-mono-num text-[#444746] dark:text-[#c4c7c5] truncate">${c.gstin || 'Unregistered'} • ${c.phone || ''}</div>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-[#e8f0fe] dark:bg-[#1a73e8]/20 text-[#1a73e8] dark:text-[#8ab4f8] text-[10px] font-semibold shrink-0">${c.type}</span>
          </button>
        `).join('');
      }
      box.classList.remove('hidden');
    }

    function pickClientSuggestion(inputId, suggId, clientId, phoneInputId = '') {
      const client = state.clients.find(c => c.id === clientId);
      if (!client) return;
      const input = document.getElementById(inputId);
      if (input) input.value = client.name;
      if (phoneInputId) {
        const phoneEl = document.getElementById(phoneInputId);
        if (phoneEl && client.phone) phoneEl.value = client.phone;
      }
      const box = document.getElementById(suggId);
      if (box) box.classList.add('hidden');
    }

    // ------------------------------------------------------------------
    // 5C. TOUCH SWIPE RIGHT TO OPEN SIDEBAR (AND SWIPE LEFT TO CLOSE)
    // ------------------------------------------------------------------
    function initSwipeSidebar() {
      let startX = 0;
      let startY = 0;
      let startedInScrollable = false;

      document.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        startedInScrollable = !!e.target.closest('.no-scrollbar');
      }, { passive: true });

      document.addEventListener('touchend', (e) => {
        if (!e.changedTouches || e.changedTouches.length !== 1) return;
        const endX = e.changedTouches[0].clientX;
        const endY = e.changedTouches[0].clientY;
        const dx = endX - startX;
        const dy = endY - startY;

        // Ignore vertical scrolls or minor taps
        if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.4) return;

        const drawerPanel = document.getElementById('drawer-panel');
        const isDrawerOpen = drawerPanel && !drawerPanel.classList.contains('-translate-x-full');
        const isModalOpen = !document.getElementById('modal-backdrop').classList.contains('pointer-events-none');

        if (dx > 0 && !isDrawerOpen && !isModalOpen && !startedInScrollable) {
          // Swipe right -> Open Sidebar
          openDrawer();
        } else if (dx < 0 && isDrawerOpen) {
          // Swipe left -> Close Sidebar
          closeDrawer();
        }
      }, { passive: true });
    }

    // ------------------------------------------------------------------
    // 6. GLOBAL HEADER SEARCH
    // ------------------------------------------------------------------
    function toggleGlobalSearch() {
      const wrap = document.getElementById('global-search-wrap');
      const trigger = document.getElementById('btn-open-global-search');
      const input = document.getElementById('global-search-input');
      if (!wrap) return;

      if (!wrap.classList.contains('hidden')) {
        closeGlobalSearch(true);
        return;
      }

      wrap.classList.remove('hidden');
      trigger?.setAttribute('aria-expanded', 'true');
      input?.focus();
    }

    function closeGlobalSearch(restoreFocus = false) {
      const wrap = document.getElementById('global-search-wrap');
      const results = document.getElementById('global-search-results');
      const clearBtn = document.getElementById('btn-clear-global-search');
      const trigger = document.getElementById('btn-open-global-search');
      if (!wrap) return;

      wrap.classList.add('hidden');
      results?.classList.add('hidden');
      clearBtn?.classList.add('hidden');
      clearBtn?.classList.remove('flex');
      trigger?.setAttribute('aria-expanded', 'false');
      if (restoreFocus) trigger?.focus();
    }

    function handleGlobalSearch(query) {
      const q = (query || '').trim().toLowerCase();
      const resBox = document.getElementById('global-search-results');
      const clearBtn = document.getElementById('btn-clear-global-search');

      if (!q) {
        resBox.classList.add('hidden');
        clearBtn.classList.add('hidden');
        clearBtn.classList.remove('flex');
        return;
      }

      clearBtn.classList.remove('hidden');
      clearBtn.classList.add('flex');

      const matches = [];
      state.clients.forEach(c => {
        if (c.name.toLowerCase().includes(q) || c.gstin.toLowerCase().includes(q)) {
          matches.push({ badge: 'Client', title: c.name, sub: c.gstin, module: 'clients' });
        }
      });
      state.compliances.forEach(c => {
        if (c.client.toLowerCase().includes(q) || c.service.toLowerCase().includes(q) || c.id.toLowerCase().includes(q)) {
          matches.push({ badge: 'Compliance', title: c.service, sub: c.client + ' • ' + c.status, module: 'compliances', id: c.id });
        }
      });
      state.credentials.forEach(c => {
        if (c.client.toLowerCase().includes(q) || c.portal.toLowerCase().includes(q)) {
          matches.push({ badge: 'Vault', title: c.portal, sub: c.client, module: 'credentials' });
        }
      });
      state.invoices.forEach(inv => {
        if (inv.client.toLowerCase().includes(q) || inv.id.toLowerCase().includes(q)) {
          matches.push({ badge: 'Invoice', title: inv.id, sub: inv.client + ' • ' + formatINR(inv.total), module: 'invoices' });
        }
      });
      (state.gstFilings || []).forEach(g => {
        if ((g.name || '').toLowerCase().includes(q) || (g.appNo || '').toLowerCase().includes(q) || (g.gstin || '').toLowerCase().includes(q)) {
          matches.push({ badge: 'GST', title: g.appNo || 'GST Filing', sub: g.name + ' • ' + g.returnMonth, module: 'gst' });
        }
      });

      if (matches.length === 0) {
        resBox.innerHTML = `<div class="p-3 text-center text-xs text-[#444746] dark:text-[#c4c7c5]">No results for "${query}"</div>`;
      } else {
        resBox.innerHTML = matches.slice(0, 6).map(m => `
          <button onclick="selectSearchResult('${m.module}', '${m.id || ''}')" class="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-[#f0f4f9] dark:hover:bg-white/10 text-left transition">
            <div class="min-w-0">
              <div class="text-xs font-semibold truncate">${m.title}</div>
              <div class="text-[11px] text-[#444746] dark:text-[#c4c7c5] truncate">${m.sub}</div>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-[#e8f0fe] dark:bg-[#1a73e8]/20 text-[#1a73e8] dark:text-[#8ab4f8] text-[10px] font-semibold shrink-0">${m.badge}</span>
          </button>
        `).join('');
      }
      resBox.classList.remove('hidden');
    }

    function clearGlobalSearch() {
      document.getElementById('global-search-input').value = '';
      handleGlobalSearch('');
    }

    function selectSearchResult(module, id) {
      clearGlobalSearch();
      closeGlobalSearch();
      switchModule(module);
      if (module === 'compliances' && id) {
        openComplianceDetail(id);
      }
    }

    // ------------------------------------------------------------------
    // 7. NAVIGATION, SIDEBAR & MODALS
    // ------------------------------------------------------------------
    const ALL_MODULES = ['dashboard', 'clients', 'compliances', 'gst', 'credentials', 'payments', 'invoices', 'settings'];

    function switchModule(mod) {
      state.activeModule = mod;

      // Toggle sections
      ALL_MODULES.forEach(m => {
        const sec = document.getElementById(`view-${m}`);
        if (sec) sec.classList.toggle('hidden', m !== mod);

        const sBtn = document.getElementById(`snav-${m}`);
        if (sBtn) sBtn.classList.toggle('sidebar-item-active', m === mod);
      });

      // Update Bottom Nav (Home, Clients, Compliances)
      ['dashboard', 'clients', 'compliances'].forEach(b => {
        const btn = document.getElementById(`bnav-${b}`);
        if (!btn) return;
        const pill = btn.querySelector('.nav-pill');
        if (b === mod) {
          pill.classList.add('nav-pill-active');
          btn.classList.add('text-[#1f1f1f]', 'dark:text-[#e3e3e3]');
          btn.classList.remove('text-[#444746]', 'dark:text-[#c4c7c5]');
        } else {
          pill.classList.remove('nav-pill-active');
          btn.classList.remove('text-[#1f1f1f]', 'dark:text-[#e3e3e3]');
          btn.classList.add('text-[#444746]', 'dark:text-[#c4c7c5]');
        }
      });

      window.scrollTo({ top: 0, behavior: 'smooth' });
      renderAll();
    }

    function openDrawer() {
      document.getElementById('drawer-overlay').classList.remove('opacity-0', 'pointer-events-none');
      document.getElementById('drawer-panel').classList.remove('-translate-x-full');
    }

    function closeDrawer() {
      document.getElementById('drawer-overlay').classList.add('opacity-0', 'pointer-events-none');
      document.getElementById('drawer-panel').classList.add('-translate-x-full');
    }

    document.getElementById('btn-open-drawer').addEventListener('click', openDrawer);

    function openModal(id) {
      closeAllModals();
      document.getElementById('modal-backdrop').classList.remove('opacity-0', 'pointer-events-none');
      const m = document.getElementById(id);
      if (m) m.classList.remove('translate-y-full');
      if (window.lucide) lucide.createIcons();
    }

    function closeAllModals() {
      document.getElementById('modal-backdrop').classList.add('opacity-0', 'pointer-events-none');
      document.querySelectorAll('.sheet-panel').forEach(el => el.classList.add('translate-y-full'));
      hideAllClientSuggestions();
    }

    // ------------------------------------------------------------------
    // 8. RENDER FUNCTIONS
    // ------------------------------------------------------------------
    function getStatusClasses(status) {
      switch (status) {
        case 'New': return 'bg-[#e8f0fe] text-[#1967d2] dark:bg-[#1a73e8]/20 dark:text-[#8ab4f8]';
        case 'Quoted':
        case 'Pending':
        case 'Unpaid': return 'bg-[#fef7e0] text-[#b06000] dark:bg-[#fbbc04]/20 dark:text-[#fdd663]';
        case 'Paid': return 'bg-[#e6f4ea] text-[#137333] dark:bg-[#34a853]/20 dark:text-[#81c995]';
        case 'In Progress': return 'bg-[#f3e8fd] text-[#7627bb] dark:bg-[#a142f4]/20 dark:text-[#d7aefb]';
        case 'Filed': return 'bg-[#e0e3e7] text-[#1f1f1f] dark:bg-[#333537] dark:text-[#e3e3e3]';
        default: return 'bg-gray-100 text-gray-700';
      }
    }

    function renderDashboard() {
      const openComps = state.compliances.filter(c => c.status !== 'Filed').length;
      const paidRev = state.invoices.filter(i => i.status === 'Paid').reduce((s, i) => s + Number(i.total || 0), 0);

      document.getElementById('hero-company-badge').textContent = (state.settings.companyName || 'TAXODIT ADMIN').toUpperCase();
      document.getElementById('kpi-clients').textContent = state.clients.length;
      document.getElementById('kpi-compliances').textContent = openComps;
      document.getElementById('kpi-revenue').textContent = formatINR(paidRev);
      document.getElementById('kpi-credentials').textContent = state.credentials.length;

      // Update Hero Sheet Sync Pill
      const syncLabel = document.getElementById('hero-sync-label');
      if (syncLabel) {
        syncLabel.textContent = (state.sheetConfig && state.sheetConfig.spreadsheetId)
          ? (state.sheetConfig.lastSynced ? 'Synced' : 'Sync Sheet')
          : 'Connect Sheet';
      }

      // Render Bar Chart (Responsive Pure SVG)
      const maxVal = Math.max(...MONTHLY_REVENUE.map(d => d.val), 100);
      const chartEl = document.getElementById('dashboard-bar-chart');
      chartEl.innerHTML = `
        <div class="grid grid-cols-6 gap-2.5 items-end h-36 pt-4">
          ${MONTHLY_REVENUE.map((d, idx) => {
            const pct = Math.round((d.val / maxVal) * 100);
            const isLatest = idx === MONTHLY_REVENUE.length - 1;
            return `
              <div class="flex flex-col items-center gap-1.5 h-full justify-end">
                <span class="font-mono-num text-[10px] font-medium text-[#444746] dark:text-[#c4c7c5]">₹${d.val}k</span>
                <div class="w-full max-w-[32px] bg-[#f0f4f9] dark:bg-[#131314] rounded-full h-24 flex items-end overflow-hidden p-0.5">
                  <div style="height: ${pct}%" class="w-full rounded-full transition-all duration-500 ${isLatest ? 'bg-gradient-to-t from-[#1a73e8] to-[#4285f4]' : 'bg-[#a8c7fa] dark:bg-[#004a77]'}"></div>
                </div>
                <span class="text-[11px] font-medium ${isLatest ? 'text-[#1a73e8] dark:text-[#8ab4f8] font-semibold' : 'text-[#444746] dark:text-[#c4c7c5]'}">${d.month}</span>
              </div>
            `;
          }).join('')}
        </div>
      `;

      // Render Compliance Pipeline Breakdown
      const totalC = Math.max(state.compliances.length, 1);
      const stages = [
        { label: 'In Progress', color: 'bg-[#a142f4]', count: state.compliances.filter(c => c.status === 'In Progress').length },
        { label: 'New / Quoted', color: 'bg-[#1a73e8]', count: state.compliances.filter(c => c.status === 'New' || c.status === 'Quoted').length },
        { label: 'Paid', color: 'bg-[#fbbc04]', count: state.compliances.filter(c => c.status === 'Paid').length },
        { label: 'Filed', color: 'bg-[#34a853]', count: state.compliances.filter(c => c.status === 'Filed').length }
      ];

      document.getElementById('dashboard-pipeline-bars').innerHTML = stages.map(s => {
        const pct = Math.round((s.count / totalC) * 100);
        return `
          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="font-medium text-[#1f1f1f] dark:text-[#e3e3e3]">${s.label}</span>
              <span class="font-mono-num text-[#444746] dark:text-[#c4c7c5]">${s.count} (${pct}%)</span>
            </div>
            <div class="w-full h-2 rounded-full bg-[#f0f4f9] dark:bg-[#131314] overflow-hidden">
              <div style="width: ${pct}%" class="h-full rounded-full ${s.color} transition-all duration-500"></div>
            </div>
          </div>
        `;
      }).join('');

      // Render Recent Files
      document.getElementById('dashboard-recent-files').innerHTML = state.recentFiles.map(f => `
        <div class="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-9 h-9 rounded-xl ${f.type === 'pdf' ? 'bg-[#fce8e6] text-[#c5221f] dark:bg-[#ea4335]/20 dark:text-[#f28b82]' : 'bg-[#e6f4ea] text-[#188038] dark:bg-[#34a853]/20 dark:text-[#81c995]'} flex items-center justify-center shrink-0">
              <i data-lucide="${f.type === 'pdf' ? 'file-text' : 'file-spreadsheet'}" class="w-4 h-4"></i>
            </div>
            <div class="min-w-0">
              <div class="text-[13px] font-medium truncate">${escapeHtmlText(f.name || 'Drive file')}</div>
              <div class="text-[11px] text-[#444746] dark:text-[#c4c7c5] truncate">${escapeHtmlText(f.client || 'Drive')} • ${escapeHtmlText(f.size || '')} • ${escapeHtmlText(f.date || '')}</div>
            </div>
          </div>
          <button onclick="openDriveFile('${f.id || ''}')" aria-label="Open Drive file" class="w-8 h-8 rounded-full border border-[#e0e3e7] dark:border-[#333537] flex items-center justify-center text-[#444746] dark:text-[#c4c7c5] hover:bg-black/5 dark:hover:bg-white/10 shrink-0">
            <i data-lucide="external-link" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      `).join('');
    }

    function renderClients() {
      const list = document.getElementById('clients-list');
      list.innerHTML = state.clients.map(c => `
        <div class="bg-white dark:bg-[#1e1f20] border border-[#e0e3e7] dark:border-[#333537] rounded-[22px] p-4 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <h3 class="font-display text-[16px] font-semibold leading-snug">${c.name}</h3>
              <div class="flex flex-wrap items-center gap-2 mt-1">
                <span class="px-2 py-0.5 rounded-full bg-[#e8f0fe] dark:bg-[#1a73e8]/20 text-[#1a73e8] dark:text-[#8ab4f8] text-[10px] font-semibold">${c.type}</span>
                <span class="font-mono-num text-[11px] text-[#444746] dark:text-[#c4c7c5]">GST: ${c.gstin}</span>
              </div>
            </div>
            <span class="font-mono-num text-[11px] text-[#444746] dark:text-[#c4c7c5]">${c.id}</span>
          </div>
          <div class="flex items-center justify-between pt-2 border-t border-[#e0e3e7]/70 dark:border-[#333537]/70">
            <span class="font-mono-num text-xs text-[#444746] dark:text-[#c4c7c5]">PAN: ${c.pan || 'N/A'}</span>
            <button onclick="openWhatsApp('${c.phone}', 'Hello ${c.name}, reaching out from ${state.settings.companyName}.')" class="px-3.5 py-1.5 rounded-full bg-white dark:bg-[#1e1f20] hover:bg-gray-50 dark:hover:bg-white/5 border border-[#e0e3e7] dark:border-[#333537] text-xs font-medium inline-flex items-center gap-1.5 shadow-sm active:scale-95 transition">
              ${WHATSAPP_ICON_SVG}
              <span>WhatsApp</span>
            </button>
          </div>
        </div>
      `).join('');
    }

    function renderCompliances() {
      const chipsEl = document.getElementById('compliance-status-chips');
      chipsEl.innerHTML = COMPLIANCE_STATUSES.map(st => {
        const active = state.complianceFilter === st;
        return `
          <button onclick="setComplianceFilter('${st}')" class="px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
            active
              ? 'bg-[#1a73e8] text-white shadow-sm'
              : 'bg-white dark:bg-[#1e1f20] text-[#444746] dark:text-[#c4c7c5] border border-[#e0e3e7] dark:border-[#333537]'
          }">${st}</button>
        `;
      }).join('');

      const filtered = state.compliances.filter(c => state.complianceFilter === 'All' || c.status === state.complianceFilter);
      const list = document.getElementById('compliances-list');

      if (filtered.length === 0) {
        list.innerHTML = `<div class="bg-white dark:bg-[#1e1f20] border border-[#e0e3e7] dark:border-[#333537] rounded-[22px] p-6 text-center text-xs text-[#444746] dark:text-[#c4c7c5]">No compliances in "${state.complianceFilter}" stage.</div>`;
        return;
      }

      list.innerHTML = filtered.map(c => `
        <div onclick="openComplianceDetail('${c.id}')" class="bg-white dark:bg-[#1e1f20] border border-[#e0e3e7] dark:border-[#333537] rounded-[22px] p-4 active:scale-[0.99] transition cursor-pointer">
          <div class="flex items-center justify-between gap-2 mb-1">
            <span class="font-mono-num text-[11px] text-[#444746] dark:text-[#c4c7c5]">${c.id}</span>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${getStatusClasses(c.status)}">${c.status}</span>
          </div>
          <h3 class="font-display text-[16px] font-semibold leading-snug">${c.service}</h3>
          <p class="text-xs text-[#444746] dark:text-[#c4c7c5] mt-0.5">${c.client}</p>
          <div class="flex items-center justify-between mt-3 pt-2.5 border-t border-[#e0e3e7]/70 dark:border-[#333537]/70">
            <span class="font-mono-num text-xs text-[#444746] dark:text-[#c4c7c5] inline-flex items-center gap-1">
              <i data-lucide="calendar" class="w-3.5 h-3.5"></i> Due: ${c.dueDate}
            </span>
            <span class="font-mono-num text-sm font-semibold">${formatINR(c.amount)}</span>
          </div>
        </div>
      `).join('');
    }

    function setComplianceFilter(st) {
      state.complianceFilter = st;
      renderCompliances();
      if (window.lucide) lucide.createIcons();
    }

    function renderCredentials() {
      const list = document.getElementById('credentials-list');
      list.innerHTML = state.credentials.map(cr => {
        const revealed = !!state.revealedCreds[cr.id];
        return `
          <div class="bg-white dark:bg-[#1e1f20] border border-[#e0e3e7] dark:border-[#333537] rounded-[22px] p-4 space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div>
                <h3 class="font-display text-[15px] font-semibold">${cr.client}</h3>
                <span class="inline-block mt-0.5 px-2.5 py-0.5 rounded-full bg-[#f0f4f9] dark:bg-[#131314] text-[11px] font-medium text-[#1a73e8] dark:text-[#8ab4f8]">${cr.portal}</span>
              </div>
              <button onclick="toggleCredVisibility('${cr.id}')" class="w-8 h-8 rounded-full hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center text-[#444746] dark:text-[#c4c7c5]">
                <i data-lucide="${revealed ? 'eye-off' : 'eye'}" class="w-4 h-4"></i>
              </button>
            </div>
            <div class="grid grid-cols-2 gap-2 pt-1">
              <button onclick="copyText('${cr.user}', 'Username copied')" class="px-3 py-2 rounded-xl bg-[#f0f4f9] dark:bg-[#131314] text-left active:scale-95 transition">
                <div class="text-[10px] text-[#444746] dark:text-[#c4c7c5]">User ID (Tap to copy)</div>
                <div class="font-mono-num text-xs font-medium truncate mt-0.5">${cr.user}</div>
              </button>
              <button onclick="copyText('${cr.pass}', 'Password copied')" class="px-3 py-2 rounded-xl bg-[#f0f4f9] dark:bg-[#131314] text-left active:scale-95 transition">
                <div class="text-[10px] text-[#444746] dark:text-[#c4c7c5]">Password (Tap to copy)</div>
                <div class="font-mono-num text-xs font-medium truncate mt-0.5">${revealed ? cr.pass : '••••••••••'}</div>
              </button>
            </div>
          </div>
        `;
      }).join('');
    }

    function toggleCredVisibility(id) {
      state.revealedCreds[id] = !state.revealedCreds[id];
      renderCredentials();
      if (window.lucide) lucide.createIcons();
    }

    function renderPayments() {
      const list = document.getElementById('payments-list');
      list.innerHTML = state.payments.map(p => `
        <div class="bg-white dark:bg-[#1e1f20] border border-[#e0e3e7] dark:border-[#333537] rounded-[22px] p-4 space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="font-mono-num text-[11px] text-[#444746] dark:text-[#c4c7c5]">${p.id} • ${p.date}</span>
              <h3 class="font-display text-[16px] font-semibold mt-0.5">${p.client}</h3>
              <p class="text-xs text-[#444746] dark:text-[#c4c7c5]">${p.service}</p>
            </div>
            <span class="px-2.5 py-1 rounded-full text-[11px] font-semibold ${getStatusClasses(p.status)}">${p.status}</span>
          </div>
          <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-[#f0f4f9] dark:bg-[#131314]">
            <span class="font-mono-num text-xs text-[#1a73e8] dark:text-[#8ab4f8] truncate mr-2">${p.link || 'No live link generated'}</span>
            <span class="font-mono-num text-sm font-bold shrink-0">${formatINR(p.total)}</span>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="copyPaymentLink('${p.id}')" class="flex-1 py-2 rounded-full border border-[#747775] dark:border-[#8e918f] text-xs font-medium inline-flex items-center justify-center gap-1.5 active:scale-95 transition">
              <i data-lucide="copy" class="w-3.5 h-3.5"></i> Copy Link
            </button>
            <button onclick="sendPaymentWhatsApp('${p.id}')" class="flex-1 py-2 rounded-full bg-white dark:bg-[#1e1f20] hover:bg-gray-50 dark:hover:bg-white/5 border border-[#e0e3e7] dark:border-[#333537] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition">
              ${WHATSAPP_ICON_SVG}
              <span>WhatsApp</span>
            </button>
          </div>
        </div>
      `).join('');
    }

    function renderInvoices() {
      const list = document.getElementById('invoices-list');
      list.innerHTML = state.invoices.map(inv => `
        <div class="bg-white dark:bg-[#1e1f20] border border-[#e0e3e7] dark:border-[#333537] rounded-[22px] p-4 space-y-2.5">
          <div class="flex items-start justify-between gap-2">
            <div>
              <span class="font-mono-num text-[11px] text-[#444746] dark:text-[#c4c7c5]">${inv.id} • ${inv.date}</span>
              <h3 class="font-display text-[16px] font-semibold mt-0.5">${inv.client}</h3>
              <p class="text-xs text-[#444746] dark:text-[#c4c7c5]">${inv.desc}</p>
            </div>
            <button onclick="toggleInvoiceStatus('${inv.id}')" class="px-2.5 py-1 rounded-full text-[11px] font-semibold ${getStatusClasses(inv.status)}">${inv.status}</button>
          </div>
          <div class="flex items-center justify-between pt-2 border-t border-[#e0e3e7]/70 dark:border-[#333537]/70">
            <div class="font-mono-num text-[11px] text-[#444746] dark:text-[#c4c7c5]">
              Taxable: ${formatINR(inv.taxable)} + GST: ${formatINR(inv.gst)}
            </div>
            <div class="font-mono-num text-base font-bold">${formatINR(inv.total)}</div>
          </div>
        </div>
      `).join('');
    }

    function renderSettings() {
      document.getElementById('set-company-name').value = state.settings.companyName || '';
      document.getElementById('set-gstin').value = state.settings.gstin || '';
      document.getElementById('set-pan').value = state.settings.pan || '';
      document.getElementById('set-email').value = state.settings.email || '';
      document.getElementById('set-phone').value = state.settings.phone || '';
      document.getElementById('set-address').value = state.settings.address || '';
      document.getElementById('set-upi').value = state.settings.upi || '';

      // Populate Google Workspace connection fields
      const cfg = state.sheetConfig || SEED_DATA.sheetConfig;
      const setField = (id, value) => { const el = document.getElementById(id); if (el) el.value = value || ''; };
      setField('set-google-client-id', cfg.clientId);
      setField('set-google-api-key', cfg.apiKey);
      setField('set-google-project-number', cfg.projectNumber);
      const sheetLabel = document.getElementById('selected-sheet-label');
      const driveLabel = document.getElementById('selected-drive-label');
      const statusEl = document.getElementById('sheet-sync-status-text');
      if (sheetLabel) sheetLabel.textContent = cfg.spreadsheetName || (cfg.spreadsheetId ? 'Selected spreadsheet' : 'No spreadsheet selected');
      if (driveLabel) driveLabel.textContent = cfg.driveFolderName || (cfg.driveFolderId ? 'Selected Drive folder' : 'No folder selected');
      if (statusEl) {
        const googleConnected = !!googleAccessToken && Date.now() < googleTokenExpiresAt;
        const statusParts = [
          googleConnected ? 'Google connected' : 'Google not connected',
          cfg.spreadsheetId ? 'Sheet selected' : 'Sheet not selected',
          cfg.driveFolderId ? 'Drive folder selected' : 'Drive folder not selected',
          pendingSheetChanges.length ? pendingSheetChanges.length + ' changes queued' : '',
          cfg.lastSynced ? 'Last sync ' + cfg.lastSynced : ''
        ].filter(Boolean);
        statusEl.textContent = statusParts.join(' • ');
      }
      const originEl = document.getElementById('google-app-origin');
      if (originEl) originEl.textContent = window.location.origin;
    }

    function renderGstFilings() {
      const list = document.getElementById('gst-list');
      if (!list) return;
      const rows = state.gstFilings || [];
      if (rows.length === 0) {
        list.innerHTML = `<div class="bg-white dark:bg-[#1e1f20] border border-[#e0e3e7] dark:border-[#333537] rounded-[22px] p-6 text-center text-xs text-[#444746] dark:text-[#c4c7c5]">No GST filings found. Connect your Google Sheet in Settings to sync.</div>`;
        return;
      }

      list.innerHTML = rows.map((g, idx) => {
        const docs = [
          { label: 'Sales', url: g.salesUrl },
          { label: 'Bank', url: g.bankUrl },
          { label: 'Purchase', url: g.purchaseUrl },
          { label: 'Others', url: g.othersUrl }
        ].filter(d => d.url && (d.url.startsWith('http://') || d.url.startsWith('https://')));

        return `
          <div class="bg-white dark:bg-[#1e1f20] border border-[#e0e3e7] dark:border-[#333537] rounded-[22px] p-4 space-y-2.5">
            <div class="flex items-start justify-between gap-2">
              <div>
                <span class="font-mono-num text-[11px] text-[#444746] dark:text-[#c4c7c5]">${g.appNo || 'GST'} • ${g.fy || ''} / ${g.returnMonth || ''}</span>
                <h3 class="font-display text-[16px] font-semibold mt-0.5">${g.name || 'Unnamed Client'}</h3>
                <p class="font-mono-num text-[11px] text-[#444746] dark:text-[#c4c7c5]">GSTIN: ${g.gstin || '—'}</p>
              </div>
              <button onclick="toggleGstStatus(${idx})" class="px-2.5 py-1 rounded-full text-[11px] font-semibold ${getStatusClasses(g.status)}">${g.status || 'Pending'}</button>
            </div>
            ${docs.length > 0 ? `
              <div class="flex flex-wrap gap-1.5 pt-1">
                ${docs.map(d => `
                  <button onclick="window.open('${d.url}', '_blank', 'noopener')" class="px-2.5 py-1 rounded-full bg-[#e8f0fe] dark:bg-[#1a73e8]/20 text-[#1a73e8] dark:text-[#8ab4f8] text-[11px] font-medium inline-flex items-center gap-1">
                    <span>${d.label}</span><i data-lucide="external-link" class="w-3 h-3"></i>
                  </button>
                `).join('')}
              </div>
            ` : ''}
            <div class="flex items-center justify-between pt-2 border-t border-[#e0e3e7]/70 dark:border-[#333537]/70">
              <span class="font-mono-num text-[11px] text-[#444746] dark:text-[#c4c7c5]">Ack: ${g.aknNo || 'Pending'}</span>
              <span class="font-mono-num text-sm font-bold">${formatINR(g.fee)}</span>
            </div>
          </div>
        `;
      }).join('');
    }

    function renderNotifications() {
      const unreadCount = state.notifications.filter(n => n.unread).length;
      const dot = document.getElementById('notif-dot');
      if (dot) dot.classList.toggle('hidden', unreadCount === 0);

      document.getElementById('notifications-list').innerHTML = state.notifications.map(n => `
        <div class="p-3.5 rounded-2xl ${n.unread ? 'bg-[#e8f0fe]/70 dark:bg-[#1a73e8]/15' : 'bg-[#f0f4f9] dark:bg-[#131314]'}">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-semibold">${n.title}</span>
            <span class="text-[10px] text-[#444746] dark:text-[#c4c7c5] font-mono-num">${n.time}</span>
          </div>
          <p class="text-xs text-[#444746] dark:text-[#c4c7c5] mt-1">${n.desc}</p>
        </div>
      `).join('');
    }

    function renderAll() {
      renderDashboard();
      renderClients();
      renderCompliances();
      renderGstFilings();
      renderCredentials();
      renderPayments();
      renderInvoices();
      renderSettings();
      renderNotifications();
      if (window.lucide) lucide.createIcons();
    }

    // ------------------------------------------------------------------
    // 9. FORM HANDLERS & INTERACTIONS
    // ------------------------------------------------------------------
    function handleAddClient(e) {
      e.preventDefault();
      const newClient = {
        id: 'CL-' + Math.floor(110 + Math.random() * 880),
        name: document.getElementById('c-name').value.trim(),
        type: document.getElementById('c-type').value,
        phone: document.getElementById('c-phone').value.trim(),
        gstin: (document.getElementById('c-gstin').value.trim() || 'Unregistered').toUpperCase(),
        pan: (document.getElementById('c-pan').value.trim() || 'N/A').toUpperCase()
      };
      state.clients.unshift(newClient);
      saveState();
      pushSheetAction('clients', 'insert', {
        clientId: newClient.id,
        clientName: newClient.name,
        constitution: newClient.type,
        clientStatus: 'Active',
        pan: newClient.pan,
        gstin: newClient.gstin
      });
      e.target.reset();
      closeAllModals();
      switchModule('clients');
      showToast('Client added successfully');
    }

    function handleAddCompliance(e) {
      e.preventDefault();
      const newComp = {
        id: 'TXD-' + Math.floor(1050 + Math.random() * 8900),
        client: document.getElementById('comp-client').value.trim(),
        service: document.getElementById('comp-service').value.trim(),
        dueDate: document.getElementById('comp-due').value,
        amount: Number(document.getElementById('comp-amount').value || 0),
        phone: document.getElementById('comp-phone').value.trim(),
        status: 'New',
        driveUrl: ''
      };
      state.compliances.unshift(newComp);
      saveState();
      pushSheetAction('compliances', 'insert', {
        complianceId: newComp.id,
        complianceDate: new Date().toISOString().slice(0, 10),
        complianceName: newComp.service,
        clientName: newComp.client,
        dueDate: newComp.dueDate,
        complianceFee: newComp.amount,
        complianceStatus: 'Pending',
        paymentStatus: 'Not Paid',
        priority: 'Medium'
      });
      e.target.reset();
      closeAllModals();
      switchModule('compliances');
      showToast('Compliance filing created');
    }

    function handleAddCredential(e) {
      e.preventDefault();
      const newCred = {
        id: 'CR-' + Math.floor(10 + Math.random() * 89),
        client: document.getElementById('cred-client').value.trim(),
        portal: document.getElementById('cred-portal').value,
        user: document.getElementById('cred-user').value.trim(),
        pass: document.getElementById('cred-pass').value.trim()
      };
      state.credentials.unshift(newCred);
      saveState();
      pushSheetAction('credentials', 'insert', {
        credentialId: newCred.id,
        clientName: newCred.client,
        PortalName: newCred.portal,
        UserName: newCred.user,
        Password: newCred.pass,
        credentialStatus: 'Active'
      });
      e.target.reset();
      closeAllModals();
      switchModule('credentials');
      showToast('Credentials saved to vault');
    }

    function openPaymentModal() {
      recalcPaymentTotal();
      openModal('modal-add-payment');
    }

    function recalcPaymentTotal() {
      const prof = Number(document.getElementById('p-prof-fee').value || 0);
      const govt = Number(document.getElementById('p-govt-fee').value || 0);
      const gstOn = document.getElementById('p-gst-toggle').checked;
      const gstAmt = gstOn ? Math.round(prof * 0.18) : 0;
      const total = prof + govt + gstAmt;
      document.getElementById('p-total-display').textContent = formatINR(total);
      document.getElementById('p-gst-breakdown').textContent = gstOn ? `Incl. ${formatINR(gstAmt)} (18% GST)` : 'No GST applied';
    }

    async function handleAddPaymentLink(e) {
      e.preventDefault();
      if (!isFirebaseAdmin() || !firebaseCloudReady || !window.CMF_FIREBASE) {
        showToast('Connect Firebase and initialize its records before creating Razorpay links');
        switchModule('settings');
        return;
      }

      const professionalFee = Math.max(0, Math.round(Number(document.getElementById('p-prof-fee').value || 0)));
      const governmentFee = Math.max(0, Math.round(Number(document.getElementById('p-govt-fee').value || 0)));
      const gstApplied = document.getElementById('p-gst-toggle').checked;
      const total = professionalFee + governmentFee + (gstApplied ? Math.round(professionalFee * 0.18) : 0);
      const recordId = 'PL-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
      const payment = {
        id: recordId,
        client: document.getElementById('p-client').value.trim(),
        phone: document.getElementById('p-phone').value.trim(),
        service: document.getElementById('p-service').value.trim(),
        professionalFee: professionalFee,
        governmentFee: governmentFee,
        gstApplied: gstApplied,
        total: total,
        status: 'Pending',
        date: new Date().toISOString().slice(0, 10),
        link: '',
        razorpayId: ''
      };

      const submitButton = e.submitter || document.querySelector('#form-add-payment button[type="submit"]');
      if (submitButton) submitButton.disabled = true;
      try {
        const created = await window.CMF_FIREBASE.createPaymentLink(payment);
        payment.link = created.shortUrl;
        payment.razorpayId = created.razorpayId;
        payment.status = created.status || 'Pending';
        state.payments.unshift(payment);
        saveState();
        e.target.reset();
        document.getElementById('p-prof-fee').value = 3500;
        document.getElementById('p-govt-fee').value = 1000;
        document.getElementById('p-gst-toggle').checked = true;
        closeAllModals();
        switchModule('payments');
        showToast('Razorpay payment link created');
      } catch (error) {
        console.error('Razorpay link creation failed:', error);
        showToast(error.message || 'Could not create Razorpay link. Check Firebase function setup.');
      } finally {
        if (submitButton) submitButton.disabled = false;
      }
    }

    function togglePaymentStatus() {
      showToast('Payment status is updated by Razorpay webhook events');
    }

    function handleAddInvoice(e) {
      e.preventDefault();
      const taxable = Number(document.getElementById('inv-amount').value || 0);
      const gst = Math.round(taxable * 0.18);
      const total = taxable + gst;
      const num = String(state.invoices.length + 92).padStart(3, '0');

      state.invoices.unshift({
        id: `INV-2026-${num}`,
        client: document.getElementById('inv-client').value.trim(),
        desc: document.getElementById('inv-desc').value.trim(),
        taxable,
        gst,
        total,
        status: document.getElementById('inv-status').value,
        date: new Date().toISOString().slice(0, 10)
      });
      saveState();
      e.target.reset();
      closeAllModals();
      switchModule('invoices');
      showToast('GST Invoice generated');
    }

    function toggleInvoiceStatus(id) {
      const idx = state.invoices.findIndex(i => i.id === id);
      if (idx !== -1) {
        state.invoices[idx].status = state.invoices[idx].status === 'Paid' ? 'Unpaid' : 'Paid';
        saveState();
        renderAll();
        showToast(`Invoice marked ${state.invoices[idx].status}`);
      }
    }

    function openComplianceDetail(id) {
      const c = state.compliances.find(item => item.id === id);
      if (!c) return;
      const stages = ['New', 'Quoted', 'Paid', 'In Progress', 'Filed'];

      document.getElementById('compliance-detail-content').innerHTML = `
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="font-mono-num text-xs text-[#444746] dark:text-[#c4c7c5]">${c.id}</span>
            <h2 class="font-display text-lg font-semibold mt-0.5">${c.service}</h2>
            <p class="text-xs text-[#444746] dark:text-[#c4c7c5]">${c.client}</p>
          </div>
          <button onclick="closeAllModals()" class="w-8 h-8 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"><i data-lucide="x" class="w-5 h-5"></i></button>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <div class="p-3 rounded-2xl bg-[#f0f4f9] dark:bg-[#131314]">
            <div class="text-[11px] text-[#444746] dark:text-[#c4c7c5]">Fee</div>
            <div class="font-mono-num text-base font-bold mt-0.5">${formatINR(c.amount)}</div>
          </div>
          <div class="p-3 rounded-2xl bg-[#f0f4f9] dark:bg-[#131314]">
            <div class="text-[11px] text-[#444746] dark:text-[#c4c7c5]">Due Date</div>
            <div class="font-mono-num text-base font-semibold mt-0.5">${c.dueDate}</div>
          </div>
        </div>
        <div>
          <label class="block text-xs font-medium text-[#444746] dark:text-[#c4c7c5] mb-2">Update Status</label>
          <div class="flex flex-wrap gap-2">
            ${stages.map(st => `
              <button onclick="updateComplianceStatus('${c.id}', '${st}')" class="px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                c.status === st ? 'bg-[#1a73e8] text-white' : 'bg-[#f0f4f9] dark:bg-[#131314] text-[#444746] dark:text-[#c4c7c5] border border-[#e0e3e7] dark:border-[#333537]'
              }">${st}</button>
            `).join('')}
          </div>
        </div>
        <div class="flex gap-2.5 pt-2">
          <button onclick="openComplianceDrive('${c.id}')" class="flex-1 py-2.5 rounded-full border border-[#747775] dark:border-[#8e918f] text-xs font-semibold inline-flex items-center justify-center gap-1.5">
            <i data-lucide="folder-open" class="w-4 h-4"></i> Drive Docs
          </button>
          <button onclick="startDriveUpload('${c.id}')" class="flex-1 py-2.5 rounded-full bg-[#e8f0fe] dark:bg-[#1a73e8]/20 text-[#1a73e8] dark:text-[#8ab4f8] text-xs font-semibold inline-flex items-center justify-center gap-1.5">
            <i data-lucide="upload-cloud" class="w-4 h-4"></i> Upload File
          </button>
          <button onclick="openWhatsApp('${c.phone}', 'Hello ${c.client}, status update for ${c.service} (${c.id}): ${c.status}.')" class="flex-1 py-2.5 rounded-full bg-white dark:bg-[#1e1f20] border border-[#e0e3e7] dark:border-[#333537] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm">
            ${WHATSAPP_ICON_SVG} WhatsApp
          </button>
        </div>
      `;
      openModal('modal-compliance-detail');
    }

    function updateComplianceStatus(id, newStatus) {
      const idx = state.compliances.findIndex(c => c.id === id);
      if (idx !== -1) {
        state.compliances[idx].status = newStatus;
        saveState();
        pushSheetAction('compliances', 'update', {
          keyCol: 'complianceId',
          keyVal: id,
          fields: { complianceStatus: newStatus }
        });
        renderAll();
        openComplianceDetail(id);
        showToast(`Status updated to ${newStatus}`);
      }
    }

    function toggleGstStatus(idx) {
      if (!state.gstFilings || !state.gstFilings[idx]) return;
      const g = state.gstFilings[idx];
      g.status = g.status === 'Filed' ? 'Pending' : 'Filed';
      saveState();
      pushSheetAction('gst', 'update', {
        keyCol: 'ApplicationNo',
        keyVal: g.appNo,
        fields: { StatusAdmin: g.status }
      });
      renderAll();
      showToast(`GST status updated to ${g.status}`);
    }

    // ------------------------------------------------------------------
    // 9B. GOOGLE SHEETS LIVE SYNC ENGINE (TAXODIT-Admin Workspace)
    // ------------------------------------------------------------------
    function escapeHtmlText(value) {
      return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[character]);
    }

    const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
    const TAXODIT_DATA_HEADERS = ['module', 'recordId', 'updatedAt', 'deleted', 'payloadJson'];
    const SYNC_COLLECTIONS = ['clients', 'compliances', 'payments', 'invoices', 'recentFiles', 'gstFilings', 'notifications'];
    let googleAccessToken = '';
    let googleTokenExpiresAt = 0;
    let remoteFlushTimer = null;
    let remoteFlushInProgress = false;
    let suppressRemoteTracking = false;
    let lastRemoteSnapshot = null;
    let pendingSheetChanges = [];
    let pendingFirebaseChanges = [];
    let firebaseAuthUser = null;
    let firebaseAdminProfile = null;
    let firebaseCloudReady = false;
    let firebaseRecordCount = 0;
    let firebaseStatusMessage = '';
    let firebaseFlushTimer = null;
    let firebaseFlushInProgress = false;

    function normalizedSheetConfig() {
      if (!state.sheetConfig) state.sheetConfig = { ...SEED_DATA.sheetConfig };
      state.sheetConfig = { ...SEED_DATA.sheetConfig, ...state.sheetConfig, dataTab: 'TAXODIT_Data' };
      delete state.sheetConfig.webAppUrl;
      delete state.sheetConfig.clientsTab;
      delete state.sheetConfig.compliancesTab;
      delete state.sheetConfig.credentialsTab;
      delete state.sheetConfig.gstTab;
      return state.sheetConfig;
    }

    function remoteRecordId(collection, record, index) {
      if (record && record.id) return String(record.id);
      if (record && record.appNo) return String(record.appNo);
      if (record && record.driveFileId) return String(record.driveFileId);
      if (record && record.name) return String(record.name) + '|' + String(record.client || '') + '|' + String(index);
      return collection + '-' + String(index);
    }

    function buildRemoteSnapshot() {
      const snapshot = {};
      SYNC_COLLECTIONS.forEach(collection => {
        snapshot[collection] = {};
        const records = Array.isArray(state[collection]) ? state[collection] : [];
        records.forEach((record, index) => {
          if (collection === 'recentFiles' && !record.driveFileId) return;
          const id = remoteRecordId(collection, record, index);
          snapshot[collection][id] = JSON.parse(JSON.stringify(record));
        });
      });
      return snapshot;
    }

    function persistPendingSheetChanges() {
      try {
        localStorage.setItem('taxodit_sheet_outbox_v1', JSON.stringify(pendingSheetChanges));
      } catch (e) {
        console.warn('Could not save pending Google sync changes', e);
      }
    }

    function loadPendingSheetChanges() {
      try {
        const saved = JSON.parse(localStorage.getItem('taxodit_sheet_outbox_v1') || '[]');
        pendingSheetChanges = Array.isArray(saved)
          ? saved.filter(item => item && SYNC_COLLECTIONS.includes(item.collection) && item.id).map(item => (
              item.collection === 'payments' && item.payload
                ? { ...item, payload: sanitizeLegacyPaymentRecord(item.payload) }
                : item
            ))
          : [];
      } catch (e) {
        pendingSheetChanges = [];
      }
    }

    function persistPendingFirebaseChanges() {
      try {
        localStorage.setItem('taxodit_firebase_outbox_v1', JSON.stringify(pendingFirebaseChanges));
      } catch (e) {
        console.warn('Could not save pending Firebase changes', e);
      }
    }

    function loadPendingFirebaseChanges() {
      try {
        const saved = JSON.parse(localStorage.getItem('taxodit_firebase_outbox_v1') || '[]');
        pendingFirebaseChanges = Array.isArray(saved)
          ? saved.filter(item => item && SYNC_COLLECTIONS.includes(item.collection) && item.id).map(item => (
              item.collection === 'payments' && item.payload
                ? { ...item, payload: sanitizeLegacyPaymentRecord(item.payload) }
                : item
            ))
          : [];
      } catch (e) {
        pendingFirebaseChanges = [];
      }
    }

    function queueFirebaseChange(change) {
      const key = change.collection + '|' + change.id;
      const existing = pendingFirebaseChanges.findIndex(item => item.collection + '|' + item.id === key);
      if (existing >= 0) pendingFirebaseChanges[existing] = change;
      else pendingFirebaseChanges.push(change);
    }

    function queueSheetChange(change) {
      const key = change.collection + '|' + change.id;
      const existing = pendingSheetChanges.findIndex(item => item.collection + '|' + item.id === key);
      if (existing >= 0) pendingSheetChanges[existing] = change;
      else pendingSheetChanges.push(change);
    }

    function trackRemoteChanges() {
      const current = buildRemoteSnapshot();
      if (!lastRemoteSnapshot) {
        lastRemoteSnapshot = current;
        return;
      }
      const changes = [];
      SYNC_COLLECTIONS.forEach(collection => {
        const before = lastRemoteSnapshot[collection] || {};
        const after = current[collection] || {};
        Object.keys(after).forEach(id => {
          if (!Object.prototype.hasOwnProperty.call(before, id) || JSON.stringify(before[id]) !== JSON.stringify(after[id])) {
            changes.push({ collection: collection, id: id, updatedAt: new Date().toISOString(), deleted: false, payload: after[id] });
          }
        });
        Object.keys(before).forEach(id => {
          if (!Object.prototype.hasOwnProperty.call(after, id)) {
            changes.push({ collection: collection, id: id, updatedAt: new Date().toISOString(), deleted: true, payload: null });
          }
        });
      });
      lastRemoteSnapshot = current;
      if (!changes.length) return;
      changes.forEach(queueSheetChange);
      persistPendingSheetChanges();
      if (firebaseAdminProfile && firebaseAdminProfile.active === true && firebaseAdminProfile.role === 'admin' && firebaseCloudReady) {
        changes.forEach(queueFirebaseChange);
        persistPendingFirebaseChanges();
        scheduleFirebaseFlush();
      }
      const cfg = normalizedSheetConfig();
      if (googleAccessToken && Date.now() < googleTokenExpiresAt && cfg.spreadsheetId) scheduleRemoteFlush();
    }

    function handleHeroSyncClick() {
      const cfg = normalizedSheetConfig();
      if (cfg.spreadsheetId) pushAllToSheet();
      else {
        switchModule('settings');
        showToast('Select a Google Sheet in Settings first');
      }
    }

    function saveGoogleConfigFromForm() {
      const cfg = normalizedSheetConfig();
      const read = id => {
        const el = document.getElementById(id);
        return el ? el.value.trim() : '';
      };
      cfg.clientId = read('set-google-client-id');
      cfg.apiKey = read('set-google-api-key');
      cfg.projectNumber = read('set-google-project-number');
      saveState();
      renderSettings();
      return cfg;
    }

    function handleSaveSheetConfig(e) {
      e.preventDefault();
      saveGoogleConfigFromForm();
      showToast('Google connection settings saved');
    }

    function loadExternalGoogleScript(url, id, readyCheck) {
      if (readyCheck()) return Promise.resolve();
      return new Promise((resolve, reject) => {
        let script = document.getElementById(id);
        if (!script) {
          script = document.createElement('script');
          script.id = id;
          script.src = url;
          script.async = true;
          script.defer = true;
          document.head.appendChild(script);
        }
        const done = () => readyCheck() ? resolve() : reject(new Error('Google library did not initialize'));
        script.addEventListener('load', done, { once: true });
        script.addEventListener('error', () => reject(new Error('Google library could not be loaded')), { once: true });
        if (readyCheck()) resolve();
      });
    }

    async function ensureGoogleIdentity() {
      await loadExternalGoogleScript('https://accounts.google.com/gsi/client', 'google-identity-library', () => !!(window.google && google.accounts && google.accounts.oauth2));
    }

    async function getGoogleAccessToken() {
      const cfg = normalizedSheetConfig();
      if (!cfg.clientId) throw new Error('Enter a Google OAuth Web Client ID in Settings');
      if (googleAccessToken && Date.now() < googleTokenExpiresAt - 30000) return googleAccessToken;
      await ensureGoogleIdentity();
      return new Promise((resolve, reject) => {
        const tokenClient = google.accounts.oauth2.initTokenClient({
          client_id: cfg.clientId,
          scope: GOOGLE_DRIVE_SCOPE,
          callback: response => {
            if (!response || response.error || !response.access_token) {
              reject(new Error(response && response.error_description ? response.error_description : 'Google authorization was not completed'));
              return;
            }
            googleAccessToken = response.access_token;
            googleTokenExpiresAt = Date.now() + (Number(response.expires_in) || 3600) * 1000;
            renderSettings();
            resolve(googleAccessToken);
          },
          error_callback: error => reject(new Error(error && error.message ? error.message : 'Google authorization failed'))
        });
        tokenClient.requestAccessToken({ prompt: '' });
      });
    }

    async function googleApiRequest(url, options) {
      if (!googleAccessToken || Date.now() >= googleTokenExpiresAt - 5000) throw new Error('Google session expired. Tap Connect Google to reconnect.');
      const opts = options || {};
      const headers = Object.assign({}, opts.headers || {}, { Authorization: 'Bearer ' + googleAccessToken });
      const response = await fetch(url, { ...opts, headers: headers });
      const raw = await response.text();
      let result = {};
      try { result = raw ? JSON.parse(raw) : {}; } catch (e) { result = { message: raw }; }
      if (!response.ok) {
        const message = result && result.error && result.error.message ? result.error.message : (result.message || ('Google API error ' + response.status));
        throw new Error(message);
      }
      return result;
    }

    function quoteSheetRange(tabName, cellRange) {
      const safeTab = String(tabName || 'TAXODIT_Data').replace(/'/g, "''");
      return "'" + safeTab + "'!" + cellRange;
    }

    function sheetValuesUrl(spreadsheetId, range) {
      return 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(spreadsheetId) + '/values/' + encodeURIComponent(range);
    }

    async function ensureRemoteDataSheet() {
      const cfg = normalizedSheetConfig();
      if (!cfg.spreadsheetId) throw new Error('Select a Google Sheet first');
      const base = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(cfg.spreadsheetId);
      const meta = await googleApiRequest(base + '?fields=sheets.properties.title');
      const exists = (meta.sheets || []).some(item => item.properties && item.properties.title === cfg.dataTab);
      if (!exists) {
        await googleApiRequest(base + ':batchUpdate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ requests: [{ addSheet: { properties: { title: cfg.dataTab } } }] })
        });
      }
      const headerRange = quoteSheetRange(cfg.dataTab, 'A1:E1');
      const header = await googleApiRequest(sheetValuesUrl(cfg.spreadsheetId, headerRange));
      const values = header.values && header.values[0] ? header.values[0] : [];
      if (!values.length) {
        await googleApiRequest(sheetValuesUrl(cfg.spreadsheetId, headerRange) + '?valueInputOption=RAW', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ values: [TAXODIT_DATA_HEADERS] })
        });
      } else if (TAXODIT_DATA_HEADERS.some((name, index) => values[index] !== name)) {
        throw new Error('The TAXODIT_Data tab exists with different headers. Rename it or choose another spreadsheet.');
      }
    }

    async function openGooglePicker(kind) {
      try {
        return await openGooglePickerImpl(kind);
      } catch (e) {
        console.error('Google Picker error:', e);
        showToast(e.message || 'Could not open Google Picker');
        return null;
      }
    }

    async function openGooglePickerImpl(kind) {
      const cfg = saveGoogleConfigFromForm();
      if (!cfg.apiKey || !cfg.projectNumber) throw new Error('Enter the Google API key and Cloud project number in Settings');
      const token = await getGoogleAccessToken();
      await loadExternalGoogleScript('https://apis.google.com/js/api.js', 'google-api-library', () => !!window.gapi);
      if (!window.__taxoditPickerLoaded) {
        await new Promise((resolve, reject) => {
          try {
            gapi.load('picker', { callback: resolve, onerror: () => reject(new Error('Google Picker could not be loaded')) });
          } catch (e) { reject(e); }
        });
        window.__taxoditPickerLoaded = true;
      }
      return new Promise((resolve, reject) => {
        try {
          const view = kind === 'sheet'
            ? new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS).setSelectFolderEnabled(false)
            : new google.picker.DocsView(google.picker.ViewId.FOLDERS).setSelectFolderEnabled(true).setMimeTypes('application/vnd.google-apps.folder');
          const picker = new google.picker.PickerBuilder()
            .addView(view)
            .setOAuthToken(token)
            .setDeveloperKey(cfg.apiKey)
            .setAppId(cfg.projectNumber)
            .setOrigin(window.location.origin)
            .setTitle(kind === 'sheet' ? 'Select the TAXODIT data spreadsheet' : 'Select the TAXODIT Drive folder')
            .setCallback(data => {
              if (data.action === google.picker.Action.CANCEL) { resolve(null); return; }
              if (data.action !== google.picker.Action.PICKED || !data.docs || !data.docs[0]) return;
              const doc = data.docs[0];
              if (kind === 'sheet') {
                cfg.spreadsheetId = doc.id;
                cfg.spreadsheetName = doc.name || 'Selected spreadsheet';
              } else {
                cfg.driveFolderId = doc.id;
                cfg.driveFolderName = doc.name || 'Selected Drive folder';
              }
              saveState();
              renderSettings();
              resolve(doc);
            })
            .build();
          picker.setVisible(true);
        } catch (e) { reject(e); }
      });
    }

    async function connectGoogleWorkspace() {
      try {
        saveGoogleConfigFromForm();
        await getGoogleAccessToken();
        let cfg = normalizedSheetConfig();
        if (!cfg.spreadsheetId) {
          await openGooglePicker('sheet');
          cfg = normalizedSheetConfig();
        }
        if (!cfg.driveFolderId) {
          await openGooglePicker('folder');
          cfg = normalizedSheetConfig();
        }
        renderSettings();
        if (cfg.spreadsheetId && firebaseCloudReady) await pushAllToSheet();
        else showToast('Google connected. Sign in to Firebase and choose Back up to Sheet.');
      } catch (e) {
        console.error('Google connection error:', e);
        showToast(e.message || 'Could not connect Google Workspace');
      }
    }

    function disconnectGoogleWorkspace() {
      googleAccessToken = '';
      googleTokenExpiresAt = 0;
      renderSettings();
      showToast('Google disconnected; local records remain on this device');
    }

    function remoteCollectionKey(collection, id) {
      return collection + '|' + String(id);
    }

    function scheduleRemoteFlush() {
      clearTimeout(remoteFlushTimer);
      remoteFlushTimer = setTimeout(() => {
        flushPendingSheetChanges(true).catch(error => console.warn('Google Sheet sync is queued:', error));
      }, 700);
    }

    async function flushPendingSheetChanges(silent) {
      if (remoteFlushInProgress || !pendingSheetChanges.length) return false;
      const cfg = normalizedSheetConfig();
      if (!cfg.spreadsheetId || !googleAccessToken || Date.now() >= googleTokenExpiresAt - 5000) return false;
      remoteFlushInProgress = true;
      const sending = pendingSheetChanges.slice();
      try {
        await ensureRemoteDataSheet();
        const range = quoteSheetRange(cfg.dataTab, 'A2:E');
        const data = await googleApiRequest(sheetValuesUrl(cfg.spreadsheetId, range));
        const rows = data.values || [];
        const existingRows = new Map();
        rows.forEach((row, index) => {
          const collection = String(row[0] || '');
          const id = String(row[1] || '');
          if (collection && id) existingRows.set(remoteCollectionKey(collection, id), index + 2);
        });
        const updates = [];
        const appends = [];
        sending.forEach(change => {
          const row = [change.collection, change.id, change.updatedAt, change.deleted ? 'TRUE' : 'FALSE', change.deleted ? '' : JSON.stringify(change.payload || {})];
          const rowNumber = existingRows.get(remoteCollectionKey(change.collection, change.id));
          if (rowNumber) updates.push({ range: quoteSheetRange(cfg.dataTab, 'A' + rowNumber + ':E' + rowNumber), values: [row] });
          else appends.push(row);
        });
        if (updates.length) {
          await googleApiRequest('https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(cfg.spreadsheetId) + '/values:batchUpdate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ valueInputOption: 'RAW', data: updates })
          });
        }
        if (appends.length) {
          const appendUrl = sheetValuesUrl(cfg.spreadsheetId, quoteSheetRange(cfg.dataTab, 'A:E')) + ':append?valueInputOption=RAW&insertDataOption=INSERT_ROWS';
          await googleApiRequest(appendUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: appends })
          });
        }
        const sentChanges = new Map(sending.map(change => [remoteCollectionKey(change.collection, change.id), JSON.stringify(change)]));
        pendingSheetChanges = pendingSheetChanges.filter(change => sentChanges.get(remoteCollectionKey(change.collection, change.id)) !== JSON.stringify(change));
        persistPendingSheetChanges();
        cfg.lastSynced = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        saveState();
        renderSettings();
        if (!silent) showToast('App changes saved to Google Sheets');
        return true;
      } catch (e) {
        console.error('Google Sheets sync error:', e);
        if (!silent) showToast(e.message || 'Google Sheets sync failed');
        return false;
      } finally {
        remoteFlushInProgress = false;
      }
    }

    async function syncWithGoogleSheet() {
      const cfg = normalizedSheetConfig();
      if (!cfg.spreadsheetId) {
        switchModule('settings');
        showToast('Select a Google Sheet in Settings first');
        return;
      }
      if (firebaseCloudReady && !window.confirm('Restore records from Google Sheets into the app? This replaces the current app records and queues the restored data to Firebase.')) return;
      const icon = document.getElementById('hero-sync-icon');
      if (icon) icon.classList.add('animate-spin');
      try {
        await getGoogleAccessToken();
        await ensureRemoteDataSheet();
        const range = quoteSheetRange(cfg.dataTab, 'A2:E');
        const result = await googleApiRequest(sheetValuesUrl(cfg.spreadsheetId, range));
        const rows = result.values || [];
        const remote = new Map();
        rows.forEach(row => {
          const collection = String(row[0] || '');
          const id = String(row[1] || '');
          if (!SYNC_COLLECTIONS.includes(collection) || !id) return;
          const item = {
            collection: collection,
            id: id,
            updatedAt: String(row[2] || ''),
            deleted: String(row[3] || '').toLowerCase() === 'true',
            payload: null
          };
          try { item.payload = item.deleted ? null : JSON.parse(String(row[4] || '{}')); } catch (e) { return; }
          const key = remoteCollectionKey(collection, id);
          const prior = remote.get(key);
          if (!prior || Date.parse(item.updatedAt || '') >= Date.parse(prior.updatedAt || '')) remote.set(key, item);
        });
        if (remote.size) {
          const pulled = {};
          SYNC_COLLECTIONS.forEach(collection => { pulled[collection] = []; });
          remote.forEach(item => {
            const pending = pendingSheetChanges.find(change => remoteCollectionKey(change.collection, change.id) === remoteCollectionKey(item.collection, item.id));
            if (pending && Date.parse(pending.updatedAt || '') > Date.parse(item.updatedAt || '')) {
              if (!pending.deleted) pulled[item.collection].push(pending.payload);
              return;
            }
            if (pending) {
              pendingSheetChanges = pendingSheetChanges.filter(change => !(change.collection === pending.collection && change.id === pending.id));
            }
            if (!item.deleted && item.payload) pulled[item.collection].push(item.payload);
          });
          pendingSheetChanges.forEach(change => {
            const key = remoteCollectionKey(change.collection, change.id);
            if (remote.has(key)) return;
            if (!change.deleted) pulled[change.collection].push(change.payload);
          });
          persistPendingSheetChanges();
          SYNC_COLLECTIONS.forEach(collection => { state[collection] = pulled[collection]; });
          saveState();
        }
        if (pendingSheetChanges.length) await flushPendingSheetChanges(true);
        cfg.lastSynced = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        saveState();
        renderAll();
        renderSettings();
        showToast(remote.size ? 'Google Sheets data synced' : 'Sheet connected; no remote records yet');
      } catch (e) {
        suppressRemoteTracking = false;
        console.error('Google Sheets pull error:', e);
        showToast(e.message || 'Google Sheets sync failed');
      } finally {
        if (icon) icon.classList.remove('animate-spin');
      }
    }

    async function pushAllToSheet() {
      const cfg = normalizedSheetConfig();
      if (!cfg.spreadsheetId) {
        switchModule('settings');
        showToast('Select a Google Sheet in Settings first');
        return;
      }
      try {
        if (isFirebaseAdmin()) {
          if (!firebaseCloudReady) {
            showToast('Initialize Firebase first by uploading or loading its records');
            return;
          }
          await loadFirebaseRecords(true);
        }
        if (!window.confirm('Back up the current app records to the selected Google Sheet? Any sample or demo rows still visible will also be included.')) return;
        await getGoogleAccessToken();
        SYNC_COLLECTIONS.forEach(collection => {
          (Array.isArray(state[collection]) ? state[collection] : []).forEach((record, index) => {
            if (collection === 'recentFiles' && !record.driveFileId) return;
            queueSheetChange({
              collection: collection,
              id: remoteRecordId(collection, record, index),
              updatedAt: new Date().toISOString(),
              deleted: false,
              payload: record
            });
          });
        });
        persistPendingSheetChanges();
        await flushPendingSheetChanges(false);
      } catch (e) {
        console.error('Google Sheets backup error:', e);
        showToast(e.message || 'Google Sheets backup failed');
      }
    }

    async function driveListFiles(folderId) {
      const params = new URLSearchParams({
        q: "'" + String(folderId).replace(/'/g, "\\'") + "' in parents and trashed = false",
        fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,description,appProperties)',
        pageSize: '100',
        orderBy: 'modifiedTime desc'
      });
      return googleApiRequest('https://www.googleapis.com/drive/v3/files?' + params.toString());
    }

    async function refreshDriveFiles() {
      const cfg = normalizedSheetConfig();
      if (!cfg.driveFolderId) {
        switchModule('settings');
        showToast('Select a Drive folder in Settings first');
        return;
      }
      try {
        await getGoogleAccessToken();
        const result = await driveListFiles(cfg.driveFolderId);
        const files = (result.files || []).filter(file => file.mimeType !== 'application/vnd.google-apps.folder').map(file => {
          const ext = (String(file.name || '').split('.').pop() || '').toLowerCase();
          return {
            id: file.id,
            driveFileId: file.id,
            name: file.name || 'Drive file',
            client: (file.appProperties && file.appProperties.taxoditClient) || 'Drive',
            complianceId: (file.appProperties && file.appProperties.taxoditComplianceId) || '',
            size: file.size ? (Number(file.size) / (1024 * 1024)).toFixed(2) + ' MB' : 'Google file',
            date: file.modifiedTime ? new Date(file.modifiedTime).toLocaleDateString('en-IN') : '',
            type: ext === 'pdf' ? 'pdf' : 'file',
            url: file.webViewLink || ('https://drive.google.com/file/d/' + encodeURIComponent(file.id) + '/view')
          };
        });
        state.recentFiles = files;
        saveState();
        renderAll();
        showToast('Drive files refreshed');
      } catch (e) {
        console.error('Google Drive refresh error:', e);
        showToast(e.message || 'Google Drive refresh failed');
      }
    }

    function openComplianceDrive(complianceId) {
      const cfg = normalizedSheetConfig();
      const compliance = state.compliances.find(item => item.id === complianceId);
      const folderId = (compliance && compliance.driveFolderId) || cfg.driveFolderId;
      if (!folderId) {
        switchModule('settings');
        showToast('Select a Drive folder in Settings first');
        return;
      }
      window.open('https://drive.google.com/drive/folders/' + encodeURIComponent(folderId), '_blank', 'noopener');
    }

    function openDriveFile(fileId) {
      const file = state.recentFiles.find(item => item.id === fileId || item.driveFileId === fileId);
      if (!file || !file.url) {
        showToast('Select a real Drive file first');
        return;
      }
      window.open(file.url, '_blank', 'noopener');
    }

    let pendingDriveComplianceId = '';

    async function startDriveUpload(complianceId) {
      const cfg = normalizedSheetConfig();
      if (!cfg.driveFolderId) {
        switchModule('settings');
        showToast('Select a Drive folder in Settings first');
        return;
      }
      try {
        await getGoogleAccessToken();
        pendingDriveComplianceId = complianceId;
        const input = document.getElementById('drive-upload-input');
        if (input) { input.value = ''; input.click(); }
      } catch (e) {
        showToast(e.message || 'Connect Google before uploading');
      }
    }

    async function handleDriveUpload(event) {
      const file = event.target.files && event.target.files[0];
      event.target.value = '';
      if (!file) return;
      if (file.size > 25 * 1024 * 1024) {
        showToast('Choose a file smaller than 25 MB');
        return;
      }
      const compliance = state.compliances.find(item => item.id === pendingDriveComplianceId);
      if (!compliance) {
        showToast('Open a compliance record before uploading');
        return;
      }
      const cfg = normalizedSheetConfig();
      try {
        await getGoogleAccessToken();
        const mime = file.type || 'application/octet-stream';
        const boundary = 'taxodit_' + Date.now() + '_' + Math.random().toString(16).slice(2);
        const metadata = {
          name: compliance.id + ' - ' + compliance.client + ' - ' + file.name,
          mimeType: mime,
          parents: [cfg.driveFolderId],
          description: 'TAXODIT compliance document for ' + compliance.id,
          appProperties: {
            taxoditComplianceId: String(compliance.id),
            taxoditClient: String(compliance.client || '')
          }
        };
        const body = new Blob([
          '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(metadata) + '\r\n',
          '--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n',
          file,
          '\r\n--' + boundary + '--'
        ], { type: 'multipart/related; boundary=' + boundary });
        const created = await googleApiRequest('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink,modifiedTime,appProperties', {
          method: 'POST',
          headers: { 'Content-Type': body.type },
          body: body
        });
        const ext = (String(file.name).split('.').pop() || '').toLowerCase();
        const item = {
          id: created.id,
          driveFileId: created.id,
          name: created.name || file.name,
          client: compliance.client || '',
          complianceId: compliance.id,
          size: (file.size / (1024 * 1024)).toFixed(2) + ' MB',
          date: new Date().toLocaleDateString('en-IN'),
          type: ext === 'pdf' ? 'pdf' : 'file',
          url: created.webViewLink || ('https://drive.google.com/file/d/' + encodeURIComponent(created.id) + '/view')
        };
        state.recentFiles = [item, ...(state.recentFiles || []).filter(existing => existing.id !== item.id)];
        compliance.driveFolderId = cfg.driveFolderId;
        compliance.driveUrl = 'https://drive.google.com/drive/folders/' + encodeURIComponent(cfg.driveFolderId);
        saveState();
        renderAll();
        openComplianceDetail(compliance.id);
        showToast('File uploaded to Drive');
      } catch (e) {
        console.error('Google Drive upload error:', e);
        showToast(e.message || 'Drive upload failed');
      } finally {
        pendingDriveComplianceId = '';
      }
    }

    async function pushSheetAction(sheetKey, action, payload) {
      if (sheetKey === 'credentials') {
        showToast('Credentials Vault entries are not sent to Google Sheets');
        return;
      }
      if (googleAccessToken && Date.now() < googleTokenExpiresAt) scheduleRemoteFlush();
    }

    function isFirebaseAdmin() {
      return !!(firebaseAuthUser && firebaseAdminProfile && firebaseAdminProfile.active === true && firebaseAdminProfile.role === 'admin');
    }

    function updateFirebaseUi() {
      const statusEl = document.getElementById('firebase-auth-status');
      const userEl = document.getElementById('firebase-auth-user');
      const uidEl = document.getElementById('firebase-admin-uid');
      const setHidden = (id, hidden) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', !!hidden);
      };
      const signedIn = !!firebaseAuthUser;
      const admin = isFirebaseAdmin();

      setHidden('firebase-signin-btn', signedIn);
      setHidden('firebase-check-access-btn', !signedIn || admin);
      setHidden('firebase-refresh-btn', !admin);
      setHidden('firebase-upload-btn', !admin);
      setHidden('firebase-signout-btn', !signedIn);

      if (statusEl) {
        if (firebaseStatusMessage) statusEl.textContent = firebaseStatusMessage;
        else if (!signedIn) statusEl.textContent = 'Not connected';
        else if (!admin) statusEl.textContent = 'Signed in, but this account is not approved as the CMF admin.';
        else if (!firebaseCloudReady) statusEl.textContent = 'Admin approved. Firebase has no records yet; upload the local records to start.';
        else statusEl.textContent = 'Firebase primary data is connected' + (firebaseRecordCount ? ' · ' + firebaseRecordCount + ' cloud records' : '');
      }
      if (userEl) userEl.textContent = firebaseAuthUser ? (firebaseAuthUser.email || 'Google account signed in') : '';
      if (uidEl) uidEl.textContent = firebaseAuthUser ? 'UID: ' + firebaseAuthUser.uid : '';
      const heroLabel = document.getElementById('hero-sync-label');
      if (heroLabel) heroLabel.textContent = normalizedSheetConfig().spreadsheetId ? 'Back up to Sheet' : 'Connect Sheet';
    }

    async function firebaseSignIn() {
      if (!window.CMF_FIREBASE) {
        showToast('Firebase SDK is not available. Reload the app and check the setup.');
        return;
      }
      try {
        firebaseStatusMessage = 'Opening Google sign-in…';
        updateFirebaseUi();
        await window.CMF_FIREBASE.signIn();
        firebaseStatusMessage = '';
      } catch (error) {
        console.error('Firebase sign-in failed:', error);
        firebaseStatusMessage = error.message || 'Firebase sign-in failed';
        updateFirebaseUi();
        showToast(firebaseStatusMessage);
      }
    }

    async function firebaseSignOut() {
      try {
        if (firebaseCloudReady && pendingFirebaseChanges.length) await flushFirebaseChanges(false);
        await window.CMF_FIREBASE.signOut();
        firebaseStatusMessage = '';
        showToast('Signed out of Firebase');
      } catch (error) {
        console.error('Firebase sign-out failed:', error);
        showToast(error.message || 'Could not sign out');
      }
    }

    async function firebaseCheckAccess(silent) {
      if (!firebaseAuthUser || !window.CMF_FIREBASE) return;
      try {
        firebaseStatusMessage = 'Checking Firestore admin access…';
        updateFirebaseUi();
        const profile = await window.CMF_FIREBASE.getAdmin(firebaseAuthUser.uid);
        if (!profile || profile.active !== true || profile.role !== 'admin') {
          firebaseAdminProfile = null;
          firebaseCloudReady = false;
          firebaseStatusMessage = 'This UID is not authorized. Add cmf_admins/' + firebaseAuthUser.uid + ' in Firestore Console with active=true and role=admin.';
          updateFirebaseUi();
          if (!silent) showToast('Firebase admin access is not set up for this account yet');
          return;
        }
        firebaseAdminProfile = profile;
        firebaseStatusMessage = 'Admin approved. Loading Firebase records…';
        updateFirebaseUi();
        await loadFirebaseRecords(true);
      } catch (error) {
        console.error('Firebase access check failed:', error);
        firebaseAdminProfile = null;
        firebaseCloudReady = false;
        firebaseStatusMessage = error.message || 'Could not read the Firebase admin profile';
        updateFirebaseUi();
        if (!silent) showToast(firebaseStatusMessage);
      }
    }

    async function initFirebaseIntegration() {
      updateFirebaseUi();
      if (!window.CMF_FIREBASE) {
        firebaseStatusMessage = 'Firebase SDK could not load. Check network access and reload.';
        updateFirebaseUi();
        return;
      }
      window.CMF_FIREBASE.watchAuth(async user => {
        firebaseAuthUser = user || null;
        firebaseAdminProfile = null;
        firebaseCloudReady = false;
        firebaseStatusMessage = user ? 'Checking Firebase access…' : '';
        updateFirebaseUi();
        if (user) await firebaseCheckAccess(true);
      }, error => {
        console.error('Firebase auth state error:', error);
        firebaseStatusMessage = error.message || 'Firebase authentication error';
        updateFirebaseUi();
      });
    }

    function scheduleFirebaseFlush() {
      clearTimeout(firebaseFlushTimer);
      firebaseFlushTimer = setTimeout(() => {
        flushFirebaseChanges(true).catch(error => console.warn('Firebase sync is queued:', error));
      }, 700);
    }

    async function flushFirebaseChanges(silent) {
      if (firebaseFlushInProgress || !pendingFirebaseChanges.length || !isFirebaseAdmin() || !firebaseCloudReady) return false;
      firebaseFlushInProgress = true;
      const sending = pendingFirebaseChanges.slice();
      try {
        await window.CMF_FIREBASE.commitChanges(sending);
        const sent = new Map(sending.map(change => [change.collection + '|' + change.id, JSON.stringify(change)]));
        pendingFirebaseChanges = pendingFirebaseChanges.filter(change => sent.get(change.collection + '|' + change.id) !== JSON.stringify(change));
        persistPendingFirebaseChanges();
        firebaseStatusMessage = 'Firebase primary data is connected · ' + Math.max(0, firebaseRecordCount + sending.length) + ' records synced';
        if (!silent) showToast('Records saved to Firebase');
        updateFirebaseUi();
        return true;
      } catch (error) {
        console.error('Firebase write failed; changes remain queued:', error);
        firebaseStatusMessage = 'Firebase is offline or unavailable. ' + pendingFirebaseChanges.length + ' changes remain queued.';
        if (!silent) showToast(error.message || 'Firebase save failed; changes are queued on this device');
        updateFirebaseUi();
        return false;
      } finally {
        firebaseFlushInProgress = false;
      }
    }

    function applyPendingFirebaseOverlay(collections) {
      pendingFirebaseChanges.forEach(change => {
        const list = collections[change.collection];
        if (!Array.isArray(list)) return;
        const index = list.findIndex((record, rowIndex) => remoteRecordId(change.collection, record, rowIndex) === change.id);
        if (change.deleted) {
          if (index >= 0) list.splice(index, 1);
        } else if (change.payload) {
          if (index >= 0) list[index] = change.payload;
          else list.push(change.payload);
        }
      });
    }

    async function loadFirebaseRecords(silent) {
      if (!isFirebaseAdmin()) {
        if (!silent) showToast('Sign in with an approved Firebase admin account first');
        return false;
      }
      try {
        const records = await window.CMF_FIREBASE.loadRecords();
        firebaseRecordCount = records.length;
        if (!records.length && !pendingFirebaseChanges.length) {
          firebaseCloudReady = false;
          firebaseStatusMessage = 'Firebase is connected but empty. Upload local records to establish the cloud copy.';
          updateFirebaseUi();
          if (!silent) showToast('Firebase is empty; upload the current local records to start');
          return false;
        }

        const cloudCollections = {};
        SYNC_COLLECTIONS.forEach(collection => {
          cloudCollections[collection] = records.length
            ? []
            : (Array.isArray(state[collection]) ? state[collection].slice() : []);
        });
        records.forEach(item => {
          if (!item.deleted && item.payload && cloudCollections[item.collection]) {
            cloudCollections[item.collection].push(item.payload);
          } else if (item.deleted && SYNC_COLLECTIONS.includes(item.collection)) {
            queueSheetChange({
              collection: item.collection,
              id: item.id,
              updatedAt: item.updatedAt || new Date().toISOString(),
              deleted: true,
              payload: null
            });
          }
        });
        applyPendingFirebaseOverlay(cloudCollections);
        SYNC_COLLECTIONS.forEach(collection => { state[collection] = cloudCollections[collection]; });
        suppressRemoteTracking = true;
        saveState();
        suppressRemoteTracking = false;
        lastRemoteSnapshot = buildRemoteSnapshot();
        firebaseCloudReady = true;
        firebaseStatusMessage = 'Firebase primary data is connected';
        persistPendingSheetChanges();
        if (googleAccessToken && normalizedSheetConfig().spreadsheetId && pendingSheetChanges.length) scheduleRemoteFlush();
        if (pendingFirebaseChanges.length) scheduleFirebaseFlush();
        renderAll();
        renderSettings();
        updateFirebaseUi();
        if (!silent) showToast('Firebase records refreshed');
        return true;
      } catch (error) {
        suppressRemoteTracking = false;
        console.error('Firebase record load failed:', error);
        firebaseStatusMessage = error.message || 'Could not load Firebase records';
        updateFirebaseUi();
        if (!silent) showToast(firebaseStatusMessage);
        return false;
      }
    }

    async function refreshFirebaseRecords() {
      await loadFirebaseRecords(false);
    }

    function localFirebaseSnapshot() {
      const changes = [];
      SYNC_COLLECTIONS.forEach(collection => {
        const records = Array.isArray(state[collection]) ? state[collection] : [];
        records.forEach((record, index) => {
          if (collection === 'recentFiles' && !record.driveFileId) return;
          changes.push({
            collection: collection,
            id: remoteRecordId(collection, record, index),
            updatedAt: new Date().toISOString(),
            deleted: false,
            payload: record
          });
        });
      });
      return changes;
    }

    async function uploadLocalRecordsToFirebase() {
      if (!isFirebaseAdmin()) {
        showToast('Sign in with an approved Firebase admin account first');
        return;
      }
      if (!window.confirm('Upload the current local records to Firebase? This includes any sample or demo clients, compliances, payments and invoices still visible in the app. Matching cloud IDs will be replaced; other cloud records will remain.')) return;
      try {
        const changes = localFirebaseSnapshot();
        await window.CMF_FIREBASE.commitChanges(changes);
        firebaseRecordCount = Math.max(firebaseRecordCount, changes.length);
        firebaseCloudReady = true;
        pendingFirebaseChanges = [];
        persistPendingFirebaseChanges();
        lastRemoteSnapshot = buildRemoteSnapshot();
        firebaseStatusMessage = 'Firebase primary data is connected · local records uploaded';
        updateFirebaseUi();
        renderAll();
        if (googleAccessToken && normalizedSheetConfig().spreadsheetId) {
          changes.forEach(queueSheetChange);
          persistPendingSheetChanges();
          scheduleRemoteFlush();
        }
        showToast('Local records uploaded to Firebase');
      } catch (error) {
        console.error('Firebase initial upload failed:', error);
        firebaseStatusMessage = error.message || 'Could not upload local records to Firebase';
        updateFirebaseUi();
        showToast(firebaseStatusMessage);
      }
    }

    function copyPaymentLink(paymentId) {
      const payment = state.payments.find(item => item.id === paymentId);
      if (!payment || !payment.link) {
        showToast('This is a sample record. Create a new Razorpay link after setup.');
        return;
      }
      copyText(payment.link, 'Payment link copied');
    }

    function sendPaymentWhatsApp(paymentId) {
      const payment = state.payments.find(item => item.id === paymentId);
      if (!payment || !payment.link) {
        showToast('This is a sample record. Create a new Razorpay link after setup.');
        return;
      }
      openWhatsApp(payment.phone, 'Hello ' + payment.client + ', please pay ' + formatINR(payment.total) + ' for ' + payment.service + ' via Razorpay: ' + payment.link);
    }

    function handleSaveSettings(e) {
      e.preventDefault();
      state.settings = {
        companyName: document.getElementById('set-company-name').value.trim(),
        gstin: document.getElementById('set-gstin').value.trim().toUpperCase(),
        pan: document.getElementById('set-pan').value.trim().toUpperCase(),
        email: document.getElementById('set-email').value.trim(),
        phone: document.getElementById('set-phone').value.trim(),
        address: document.getElementById('set-address').value.trim(),
        upi: document.getElementById('set-upi').value.trim()
      };
      saveState();
      renderDashboard();
      showToast('Company settings saved');
    }

    function markAllNotifsRead() {
      state.notifications.forEach(n => n.unread = false);
      saveState();
      renderNotifications();
      showToast('All notifications marked read');
    }

    // ------------------------------------------------------------------
    // 10. INIT
    // ------------------------------------------------------------------
    window.addEventListener('DOMContentLoaded', () => {
      loadState();
      initFirebaseIntegration();
      updateHeroClock();
      setInterval(updateHeroClock, 1000);
      initSwipeSidebar();
      switchModule('dashboard');
    });

    window.addEventListener('load', () => {
      if (window.lucide) lucide.createIcons();
    });
