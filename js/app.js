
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
        { id: 'TXD-1041', client: 'Malabar Spice Exports Pvt Ltd', service: 'GSTR-9 & 9C Annual Return', status: 'In Progress', amount: 14500, dueDate: '2026-12-10', phone: '919847011223', driveUrl: 'https://drive.google.com/drive/folders/txd-1041' },
        { id: 'TXD-1042', client: 'Kochi TechLabs LLP', service: 'LLP Form 8 & Form 11 ROC', status: 'New', amount: 8500, dueDate: '2026-12-12', phone: '919895044556', driveUrl: 'https://drive.google.com/drive/folders/txd-1042' },
        { id: 'TXD-1043', client: 'Dr. Arun Krishnan', service: 'ITR-3 Revised & Tax Audit', status: 'Quoted', amount: 9000, dueDate: '2026-12-15', phone: '919447188990', driveUrl: 'https://drive.google.com/drive/folders/txd-1043' },
        { id: 'TXD-1044', client: 'Calicut Brews & Roasters', service: 'Trademark Class 30 & 43', status: 'Paid', amount: 11800, dueDate: '2026-12-09', phone: '919745233445', driveUrl: 'https://drive.google.com/drive/folders/txd-1044' },
        { id: 'TXD-1045', client: 'Zamorin Logistics Pvt Ltd', service: 'AOC-4 & MGT-7 Annual Filing', status: 'Filed', amount: 9500, dueDate: '2026-12-02', phone: '919846512340', driveUrl: 'https://drive.google.com/drive/folders/txd-1045' }
      ],
      credentials: [
        { id: 'CR-01', client: 'Malabar Spice Exports Pvt Ltd', portal: 'GST Portal (gst.gov.in)', user: 'malabar_spice32', pass: 'Spice@2026#GST' },
        { id: 'CR-02', client: 'Kochi TechLabs LLP', portal: 'MCA V3 Portal', user: 'kochitechlabs@mca.in', pass: 'KochiLLP$889' },
        { id: 'CR-03', client: 'Dr. Arun Krishnan', portal: 'Income Tax e-Filing', user: 'BCPPK9182D', pass: 'ArunTax#4410' },
        { id: 'CR-04', client: 'Zamorin Logistics Pvt Ltd', portal: 'TRACES (TDS)', user: 'COCH09482F', pass: 'ZamTDS@9021' }
      ],
      payments: [
        { id: 'PL-8821', client: 'Dr. Arun Krishnan', phone: '919447188990', service: 'ITR-3 Revised & Tax Audit', total: 9000, status: 'Pending', date: '2026-12-05', link: 'https://rzp.io/l/taxodit-8821' },
        { id: 'PL-8819', client: 'Calicut Brews & Roasters', phone: '919745233445', service: 'Trademark Class 30 & 43', total: 11800, status: 'Paid', date: '2026-12-03', link: 'https://rzp.io/l/taxodit-8819' }
      ],
      invoices: [
        { id: 'INV-2026-089', client: 'Malabar Spice Exports Pvt Ltd', desc: 'GSTR-9 & 9C Reconciliation (SAC 998221)', taxable: 12288, gst: 2212, total: 14500, status: 'Paid', date: '2026-12-01' },
        { id: 'INV-2026-090', client: 'Zamorin Logistics Pvt Ltd', desc: 'ROC Annual Filing AOC-4 & MGT-7', taxable: 8051, gst: 1449, total: 9500, status: 'Paid', date: '2026-12-04' },
        { id: 'INV-2026-091', client: 'Kochi TechLabs LLP', desc: 'LLP Statutory Compliance Retainer', taxable: 7203, gst: 1297, total: 8500, status: 'Unpaid', date: '2026-12-06' }
      ],
      recentFiles: [
        { name: 'GSTR9C_MalabarSpice_FY26.pdf', client: 'Malabar Spice Exports', size: '1.4 MB', date: 'Today, 2:15 PM', type: 'pdf', url: 'https://drive.google.com/drive/folders/txd-1041' },
        { name: 'ITR3_Computation_ArunK.xlsx', client: 'Dr. Arun Krishnan', size: '420 KB', date: 'Yesterday', type: 'xls', url: 'https://drive.google.com/drive/folders/txd-1043' },
        { name: 'TM_Receipt_CalicutBrews.pdf', client: 'Calicut Brews', size: '680 KB', date: '05 Dec 2026', type: 'pdf', url: 'https://drive.google.com/drive/folders/txd-1044' },
        { name: 'AOC4_SRN_ZamorinLog.pdf', client: 'Zamorin Logistics', size: '910 KB', date: '02 Dec 2026', type: 'pdf', url: 'https://drive.google.com/drive/folders/txd-1045' }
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
        webAppUrl: '',
        clientsTab: 'Clients',
        compliancesTab: 'Compliances',
        credentialsTab: 'Credentials',
        gstTab: 'GST Filings',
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
        rzpKey: 'rzp_live_taxodit99x'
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
      applyTheme(state.theme);
    }

    function saveState() {
      try {
        const { revealedCreds, ...toSave } = state;
        localStorage.setItem('taxodit_admin_v3', JSON.stringify(toSave));
      } catch (e) {
        console.warn('Could not save state', e);
      }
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
        syncLabel.textContent = (state.sheetConfig && state.sheetConfig.webAppUrl)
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
              <div class="text-[13px] font-medium truncate">${f.name}</div>
              <div class="text-[11px] text-[#444746] dark:text-[#c4c7c5] truncate">${f.client} • ${f.size} • ${f.date}</div>
            </div>
          </div>
          <button onclick="window.open('${f.url}', '_blank', 'noopener')" class="w-8 h-8 rounded-full border border-[#e0e3e7] dark:border-[#333537] flex items-center justify-center text-[#444746] dark:text-[#c4c7c5] hover:bg-black/5 dark:hover:bg-white/10 shrink-0">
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
            <button onclick="togglePaymentStatus('${p.id}')" class="px-2.5 py-1 rounded-full text-[11px] font-semibold ${getStatusClasses(p.status)}">${p.status}</button>
          </div>
          <div class="flex items-center justify-between px-3 py-2 rounded-xl bg-[#f0f4f9] dark:bg-[#131314]">
            <span class="font-mono-num text-xs text-[#1a73e8] dark:text-[#8ab4f8] truncate mr-2">${p.link}</span>
            <span class="font-mono-num text-sm font-bold shrink-0">${formatINR(p.total)}</span>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="copyText('${p.link}', 'Payment link copied')" class="flex-1 py-2 rounded-full border border-[#747775] dark:border-[#8e918f] text-xs font-medium inline-flex items-center justify-center gap-1.5 active:scale-95 transition">
              <i data-lucide="copy" class="w-3.5 h-3.5"></i> Copy Link
            </button>
            <button onclick="openWhatsApp('${p.phone}', 'Hello ${p.client}, please pay ${formatINR(p.total)} for ${p.service} via Razorpay: ${p.link}')" class="flex-1 py-2 rounded-full bg-white dark:bg-[#1e1f20] hover:bg-gray-50 dark:hover:bg-white/5 border border-[#e0e3e7] dark:border-[#333537] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition">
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
      document.getElementById('set-rzp').value = state.settings.rzpKey || '';

      // Populate Google Sheet Sync fields
      const cfg = state.sheetConfig || SEED_DATA.sheetConfig;
      const urlEl = document.getElementById('set-sheet-url');
      if (urlEl) {
        urlEl.value = cfg.webAppUrl || '';
        document.getElementById('set-tab-clients').value = cfg.clientsTab || 'Clients';
        document.getElementById('set-tab-compliances').value = cfg.compliancesTab || 'Compliances';
        document.getElementById('set-tab-credentials').value = cfg.credentialsTab || 'Credentials';
        document.getElementById('set-tab-gst').value = cfg.gstTab || 'GST Filings';
        document.getElementById('sheet-sync-status-text').textContent = cfg.webAppUrl
          ? (cfg.lastSynced ? `Connected • Last synced ${cfg.lastSynced}` : 'URL saved • Tap Sync')
          : 'TAXODIT-Admin Workspace (Local Mode)';
      }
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
        driveUrl: 'https://drive.google.com/drive/my-drive'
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

    function handleAddPaymentLink(e) {
      e.preventDefault();
      const prof = Number(document.getElementById('p-prof-fee').value || 0);
      const govt = Number(document.getElementById('p-govt-fee').value || 0);
      const gstOn = document.getElementById('p-gst-toggle').checked;
      const total = prof + govt + (gstOn ? Math.round(prof * 0.18) : 0);
      const code = Math.floor(1000 + Math.random() * 9000);

      state.payments.unshift({
        id: `PL-${code}`,
        client: document.getElementById('p-client').value.trim(),
        phone: document.getElementById('p-phone').value.trim(),
        service: document.getElementById('p-service').value.trim(),
        total,
        status: 'Pending',
        date: new Date().toISOString().slice(0, 10),
        link: `https://rzp.io/l/taxodit-${code}`
      });
      saveState();
      e.target.reset();
      document.getElementById('p-prof-fee').value = 3500;
      document.getElementById('p-govt-fee').value = 1000;
      document.getElementById('p-gst-toggle').checked = true;
      closeAllModals();
      switchModule('payments');
      showToast('Razorpay payment link generated');
    }

    function togglePaymentStatus(id) {
      const idx = state.payments.findIndex(p => p.id === id);
      if (idx !== -1) {
        state.payments[idx].status = state.payments[idx].status === 'Paid' ? 'Pending' : 'Paid';
        saveState();
        renderAll();
        showToast(`Marked as ${state.payments[idx].status}`);
      }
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
          <button onclick="window.open('${c.driveUrl}', '_blank', 'noopener')" class="flex-1 py-2.5 rounded-full border border-[#747775] dark:border-[#8e918f] text-xs font-semibold inline-flex items-center justify-center gap-1.5">
            <i data-lucide="folder-open" class="w-4 h-4"></i> Drive Docs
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
    function handleHeroSyncClick() {
      if (state.sheetConfig && state.sheetConfig.webAppUrl) {
        syncWithGoogleSheet();
      } else {
        switchModule('settings');
        showToast('Paste your Google Apps Script URL to connect');
      }
    }

    function handleSaveSheetConfig(e) {
      e.preventDefault();
      state.sheetConfig = {
        webAppUrl: document.getElementById('set-sheet-url').value.trim(),
        clientsTab: document.getElementById('set-tab-clients').value.trim() || 'Clients',
        compliancesTab: document.getElementById('set-tab-compliances').value.trim() || 'Compliances',
        credentialsTab: document.getElementById('set-tab-credentials').value.trim() || 'Credentials',
        gstTab: document.getElementById('set-tab-gst').value.trim() || 'GST Filings',
        lastSynced: state.sheetConfig?.lastSynced || ''
      };
      saveState();
      renderSettings();
      if (state.sheetConfig.webAppUrl) {
        syncWithGoogleSheet();
      } else {
        showToast('Switched to Local Mode');
      }
    }

    async function syncWithGoogleSheet() {
      const cfg = state.sheetConfig;
      if (!cfg || !cfg.webAppUrl) {
        switchModule('settings');
        showToast('Add your Google Sheet Web App URL first');
        return;
      }

      const icon = document.getElementById('hero-sync-icon');
      if (icon) icon.classList.add('animate-spin');
      showToast('Syncing with TAXODIT-Admin Workspace...');

      try {
        const params = new URLSearchParams({
          action: 'readAll',
          clientsTab: cfg.clientsTab || 'Clients',
          compliancesTab: cfg.compliancesTab || 'Compliances',
          credentialsTab: cfg.credentialsTab || 'Credentials',
          gstTab: cfg.gstTab || 'GST Filings'
        });

        const res = await fetch(`${cfg.webAppUrl}?${params.toString()}`);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();

        if (Array.isArray(data.clients)) {
          state.clients = data.clients.map((r, i) => ({
            id: r.clientId || `CL-${100 + i}`,
            name: r.clientName || 'Unnamed Client',
            type: r.constitution || 'Proprietorship',
            gstin: r.gstin || 'Unregistered',
            pan: r.pan || 'N/A',
            phone: String(r.clientMobile || '').replace(/\D/g, '')
          }));
        }

        if (Array.isArray(data.compliances)) {
          state.compliances = data.compliances.map((r, i) => ({
            id: r.complianceId || `TXD-${1000 + i}`,
            client: r.clientName || 'Unknown Client',
            service: [r.complianceName, r.CompliancePeriod].filter(Boolean).join(' — ') || 'Compliance Task',
            status: r.complianceStatus || 'Pending',
            amount: Number(r.complianceFee || 0) + Number(r.complianceGovtFee || 0),
            dueDate: String(r.dueDate || '').slice(0, 10) || '—',
            phone: '',
            driveUrl: r.taskFolderLink || 'https://drive.google.com/drive/my-drive'
          }));
        }

        if (Array.isArray(data.credentials)) {
          state.credentials = data.credentials.map((r, i) => ({
            id: r.credentialId || `CR-${i + 1}`,
            client: r.clientName || 'Unknown Client',
            portal: r.PortalName || 'Portal',
            user: r.UserName || '—',
            pass: r.Password || '—'
          }));
        }

        if (Array.isArray(data.gstFilings)) {
          state.gstFilings = data.gstFilings.map(r => ({
            appNo: r.ApplicationNo || '',
            name: r.Name || '',
            mobile: String(r.Mobile || ''),
            gstin: r.GSTIN || '',
            fy: r.FY || '',
            returnMonth: r.ReturnMonth || '',
            status: r.StatusAdmin || 'Pending',
            fee: Number(r.PaymentStatusAdmin || 0),
            aknNo: r.AknNoAdmin || '',
            salesUrl: r.SalesStatementUrl || '',
            bankUrl: r.BankStatementUrl || '',
            purchaseUrl: r.PurchaseStatementUrl || '',
            othersUrl: r.OthersUrl || ''
          }));
        }

        state.sheetConfig.lastSynced = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        saveState();
        renderAll();
        showToast('Synced with Google Sheet!');
      } catch (err) {
        console.error('Sheet sync error:', err);
        showToast('Sync failed. Check Web App URL & Access = Anyone');
      } finally {
        if (icon) icon.classList.remove('animate-spin');
      }
    }

    async function pushSheetAction(sheetKey, action, payload) {
      const cfg = state.sheetConfig;
      if (!cfg || !cfg.webAppUrl) return;
      const tabMap = {
        clients: cfg.clientsTab || 'Clients',
        compliances: cfg.compliancesTab || 'Compliances',
        credentials: cfg.credentialsTab || 'Credentials',
        gst: cfg.gstTab || 'GST Filings'
      };
      try {
        await fetch(cfg.webAppUrl, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action,
            tabName: tabMap[sheetKey] || sheetKey,
            payload
          })
        });
      } catch (err) {
        console.warn('Background sheet push failed:', err);
      }
    }

    function copyAppsScriptCode() {
      const code = [
        '// TAXODIT-Admin Workspace — Google Apps Script Bridge (Code.gs)',
        '// Deploy: Extensions -> Apps Script -> Deploy -> New deployment -> Web app (Who has access: Anyone)',
        '',
        'function readSheetAsObjects_(ss, tabName, fallbackIndex) {',
        '  var sheet = ss.getSheetByName(tabName) || ss.getSheets()[fallbackIndex];',
        '  if (!sheet) return [];',
        '  var values = sheet.getDataRange().getValues();',
        '  if (values.length < 2) return [];',
        '  var headers = values[0];',
        '  var out = [];',
        '  for (var r = 1; r < values.length; r++) {',
        '    var obj = {};',
        '    var hasVal = false;',
        '    for (var c = 0; c < headers.length; c++) {',
        '      var h = headers[c];',
        '      if (!h) continue;',
        '      var v = values[r][c];',
        '      if (v instanceof Date) v = Utilities.formatDate(v, Session.getScriptTimeZone(), "yyyy-MM-dd");',
        '      if (v !== "" && v !== null) hasVal = true;',
        '      obj[h] = v;',
        '    }',
        '    if (hasVal) out.push(obj);',
        '  }',
        '  return out;',
        '}',
        '',
        'function doGet(e) {',
        '  var ss = SpreadsheetApp.getActiveSpreadsheet();',
        '  var p = (e && e.parameter) ? e.parameter : {};',
        '  var result = {',
        '    clients: readSheetAsObjects_(ss, p.clientsTab || "Clients", 0),',
        '    compliances: readSheetAsObjects_(ss, p.compliancesTab || "Compliances", 1),',
        '    credentials: readSheetAsObjects_(ss, p.credentialsTab || "Credentials", 2),',
        '    gstFilings: readSheetAsObjects_(ss, p.gstTab || "GST Filings", 3)',
        '  };',
        '  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);',
        '}',
        '',
        'function doPost(e) {',
        '  var ss = SpreadsheetApp.getActiveSpreadsheet();',
        '  var req = JSON.parse(e.postData.contents);',
        '  var sheet = ss.getSheetByName(req.tabName);',
        '  if (!sheet) return ContentService.createTextOutput(JSON.stringify({ ok: false, error: "Sheet not found" })).setMimeType(ContentService.MimeType.JSON);',
        '  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];',
        '  if (req.action === "insert") {',
        '    var row = headers.map(function(h) { return req.payload.hasOwnProperty(h) ? req.payload[h] : ""; });',
        '    sheet.appendRow(row);',
        '  } else if (req.action === "update") {',
        '    var keyColIdx = headers.indexOf(req.payload.keyCol);',
        '    if (keyColIdx >= 0) {',
        '      var data = sheet.getDataRange().getValues();',
        '      for (var r = 1; r < data.length; r++) {',
        '        if (String(data[r][keyColIdx]) === String(req.payload.keyVal)) {',
        '          var fields = req.payload.fields || {};',
        '          Object.keys(fields).forEach(function(k) {',
        '            var colIdx = headers.indexOf(k);',
        '            if (colIdx >= 0) sheet.getRange(r + 1, colIdx + 1).setValue(fields[k]);',
        '          });',
        '          break;',
        '        }',
        '      }',
        '    }',
        '  }',
        '  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);',
        '}'
      ].join('\n');

      copyText(code, 'Apps Script Code.gs copied!');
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
        upi: document.getElementById('set-upi').value.trim(),
        rzpKey: document.getElementById('set-rzp').value.trim()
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
      updateHeroClock();
      setInterval(updateHeroClock, 1000);
      initSwipeSidebar();
      switchModule('dashboard');
    });

    window.addEventListener('load', () => {
      if (window.lucide) lucide.createIcons();
    });
  