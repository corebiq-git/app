const careLucidePaths = {
        dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
        contact_page: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M6 16c.8-1.6 1.8-2.4 3-2.4s2.2.8 3 2.4M15 9h3M15 13h3"/>',
        contacts: '<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1zM16 5.2a3 3 0 0 1 0 5.6M18 14a5 5 0 0 1 3 4.6V20"/>',
        task_alt: '<path d="m3 7 2 2 4-4M13 7h8M3 17l2 2 4-4M13 17h8"/>',
        groups: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
        event_note: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M8 15h3M8 18h7"/>',
        calendar_month: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M8 15h.01M12 15h.01M16 15h.01M8 18h.01M12 18h.01"/>',
        calendar_today: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
        event_available: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18m2 3-4 4-2-2"/>',
        event_busy: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18m5 3 4 4m0-4-4 4"/>',
        language: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
        receipt_long: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1zM8 8h8M8 12h8M8 16h5"/>',
        payments: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="12" cy="14" r="2"/><path d="M7 15h.01M17 13h.01"/>',
        account_balance_wallet: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 9h18M16 14h2"/><path d="M7 5V3h11"/>',
        account_balance: '<path d="m3 10 9-7 9 7M4 10h16M6 10v9M10 10v9M14 10v9M18 10v9M3 21h18"/>',
        account_tree: '<rect x="3" y="3" width="6" height="5" rx="1"/><rect x="15" y="16" width="6" height="5" rx="1"/><rect x="3" y="16" width="6" height="5" rx="1"/><path d="M6 8v4h12v4M6 12v4"/>',
        qr_code_scanner: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><rect x="7" y="7" width="4" height="4" rx=".5"/><path d="M17 7h-2v4h4M7 17h4v-2M15 15h2v2h-2zM19 19h.01"/>',
        qr_code_2: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="3" width="6" height="6" rx="1"/><rect x="3" y="15" width="6" height="6" rx="1"/><path d="M15 15h2v2h-2zM21 15v2m0 4v.01M17 21h-2m-4-9h2m-1-8v5m5 3h4M3 12h5m4 4v5"/>',
        book_open: '<path d="M12 7v14M3 4h4a5 5 0 0 1 5 5 5 5 0 0 1 5-5h4v14h-4a5 5 0 0 0-5 3 5 5 0 0 0-5-3H3z"/>',
        medical_services: '<path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M4 7h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><path d="M12 11v6M9 14h6"/>',
        badge: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="12" cy="10" r="2.5"/><path d="M7.5 17a5 5 0 0 1 9 0"/>',
        how_to_reg: '<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
        calculate: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
        mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
        description: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
        cloud_download: '<path d="M20 16.2A4.5 4.5 0 0 0 18 7.5 6 6 0 0 0 6 9a4 4 0 0 0 0 8h2"/><path d="M12 12v9m-4-4 4 4 4-4"/>',
        monitoring: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-5 5"/>',
        apartment: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 21V9h6v12M7 7h.01M11 7h.01M15 7h.01M7 11h.01M17 11h.01M17 15h.01"/>',
        domain: '<path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4"/><path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01"/>',
        manage_accounts: '<circle cx="10" cy="8" r="4"/><path d="M3 21v-2a7 7 0 0 1 11-5.7M19 16v6M16 19h6"/><path d="M17.5 11.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>',
        campaign: '<path d="m3 11 18-5v12L3 13v-2zM11.6 15.8 13 21l4-1-2-5.5M5 14v4a2 2 0 0 0 2 2h2"/>',
        workspace_premium: '<path d="m12 15 3.5 2 1-4 3-2.5-3-2.5-1-4-3.5 2-3.5-2-1 4-3 2.5 3 2.5 1 4z"/><path d="m8 16-1 6 5-2 5 2-1-6"/>',
        info: '<circle cx="12" cy="12" r="10"/><path d="M12 11v5M12 8h.01"/>',
        schedule: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
        auto_awesome: '<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3zM19 14l1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14z"/>',
        grid_view: '<rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="8" rx="1"/><rect x="13" y="13" width="8" height="8" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/>',
        open_in_new: '<path d="M14 3h7v7M10 14 21 3"/><path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/>',
        south_west: '<path d="M7 7 17 17M17 7v10H7"/>',
        north_east: '<path d="M7 17 17 7M7 7h10v10"/>',
        today: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M8 15h3"/>',
        arrow_forward: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
        error: '<circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/>',
        checklist: '<path d="m3 6 2 2 3-3M11 7h10M3 13l2 2 3-3m3 1h10M3 20l2 2 3-3m3 1h10"/>',
        menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
        privacy_tip: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m9 12 2 2 4-4"/>',
        business: '<path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4"/><path d="M9 9v.01M9 12v.01M9 15v.01M9 18v.01"/>',
        build: '<path d="M14.7 6.3a5 5 0 0 0-6.4 6.4L3 18l3 3 5.3-5.3a5 5 0 0 0 6.4-6.4L14 13l-3-3z"/>',
        settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8z" transform="translate(-1 -1) scale(.92)"/>',
        more_horiz: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
        more_vert: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>',
        search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>',
        person: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
        event: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/>',
        wc: '<circle cx="8" cy="5" r="2"/><path d="M8 8v5M4 12l4-4 4 4M6 21l2-8 2 8"/><circle cx="17" cy="5" r="2"/><path d="m17 8-4 8h8l-4-8M15 16v5M19 16v5"/>',
        location_on: '<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
        call: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 3.09 5.18 2 2 0 0 1 5.08 3h3a2 2 0 0 1 2 1.72l.54 3.27a2 2 0 0 1-.57 2.11l-1.27 1.27a16 16 0 0 0 5.85 5.85l1.27-1.27a2 2 0 0 1 2.11-.57l3.27.54A2 2 0 0 1 22 16.92z"/>',
        currency_rupee: '<path d="M6 3h12M6 8h12M6 13l8 8M6 13h3a5 5 0 0 0 0-10"/>',
        edit: '<path d="m16 3 5 5M4 20l4-1 13-13-4-4L4 15z"/>',
        visibility: '<path d="M2 12s3.5-8 10-8 10 8 10 8-3.5 8-10 8-10-8-10-8Z"/><circle cx="12" cy="12" r="3"/>',
        sort: '<path d="M3 6h18M3 12h12M3 18h6"/>',
        tune: '<path d="M4 6h16M4 12h16M4 18h16M8 4v4M16 10v4M10 16v4"/>',
        content_copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
        delete: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
        upload: '<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',
        download: '<path d="M12 4v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
        file_download: '<path d="M12 4v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
        deselect: '<path d="M3 3l18 18M4 8v-4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/>',
        picture_as_pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8"/>',
        print: '<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 15h12v6H6zM18 12h.01"/>',
        expand_more: '<path d="m6 9 6 6 6-6"/>',
        close: '<path d="m18 6-12 12M6 6l12 12"/>',
        add: '<path d="M12 5v14M5 12h14"/>',
        chevron_left: '<path d="m15 18-6-6 6-6"/>',
        chevron_right: '<path d="m9 18 6-6-6-6"/>',
        notifications: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0"/>',
        account_circle: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="10" r="3"/><path d="M6 18a6 6 0 0 1 12 0"/>',
        logout: '<path d="M10 17l5-5-5-5m5 5H3m9-8h6a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-6"/>',
        install_mobile: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M12 6v9m-3-3 3 3 3-3M11 18h2"/>',
        support_agent: '<path d="M3 14v-2a9 9 0 0 1 18 0v2m0 2v2a3 3 0 0 1-3 3h-4"/><rect x="3" y="12" width="4" height="6" rx="1"/><rect x="17" y="12" width="4" height="6" rx="1"/>',
        chat: '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3h.5a8.5 8.5 0 0 1 8 8z"/>',
        apps: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/>'
};
const careModuleHeaderSelector = [
        '.patients-title-icon',
        '.contacts-title-icon',
        '.task-title-icon',
        '.company-page-icon .material-symbols-rounded',
        '.ledger-title-icon .material-symbols-rounded',
        '.page-title-icon .material-symbols-rounded',
        '.title-icon .material-symbols-rounded',
        '.hero-icon .material-symbols-rounded',
        '.bank-card-title .material-symbols-rounded'
    ].map(selector => `.module-container ${selector}`).join(',');
const careLucideSelector = [
        '#sidebar-container .material-symbols-rounded',
        '#header-container .material-symbols-rounded',
        '#view-dashboard .material-symbols-rounded',
        '#top-module-nav .top-nav-category-icon',
        '#top-module-nav .top-nav-link > .material-symbols-rounded:first-child',
        '#top-module-nav .top-nav-submenu-trigger > .material-symbols-rounded:first-child',
        '#bottomnav-container .bottom-nav-icon.material-symbols-rounded',
        '#appointment-module .appointment-toolbar .material-symbols-rounded',
        '#appointment-module .appointment-mobile-list .material-symbols-rounded',
        '#appointment-module .therapist-report-header .material-symbols-rounded',
        careModuleHeaderSelector
    ].join(',');
export function applyLucideIcons(root = document) {
    if (!root) return;
    const selector = careLucideSelector;
    const targets = [];
    if (root instanceof Element && root.matches(selector)) targets.push(root);
    targets.push(...root.querySelectorAll(selector));
    targets.forEach(icon => {
        const color = icon.closest('#sidebar-container, #header-container, #view-dashboard, #bottomnav-container')
            ? 'var(--care-navigation-icon)'
            : 'var(--care-icon)';
        icon.style.setProperty('color', color, 'important');
        if (!(icon instanceof SVGElement)) {
            icon.style.setProperty('font-variation-settings', '"FILL" 0, "wght" 400, "GRAD" 0, "opsz" 24', 'important');
        }
        if (icon instanceof SVGElement || icon.dataset.lucideIcon === 'true') return;
        const paths = careLucidePaths[icon.textContent.trim()];
        if (!paths) return;
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '1em');
        svg.setAttribute('height', '1em');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.8');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        svg.dataset.lucideIcon = 'true';
        svg.setAttribute('class', icon.getAttribute('class') || '');
        if (icon.id) svg.id = icon.id;
        if (icon.hidden) svg.setAttribute('hidden', '');
        svg.style.setProperty('color', color, 'important');
        svg.innerHTML = paths;
        icon.replaceWith(svg);
    });
};

