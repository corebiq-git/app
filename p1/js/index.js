import { exitCareApp } from './care-exit.mjs?v=20261228-exit1';
import { mountPullToRefresh } from './pull-to-refresh.mjs?v=20261227-ecg3';
import { applyLucideIcons } from './icons.js';
import { mountCareDates } from './care-form-dates.js';
import { careProfileKey, resolveCareAccess } from './care-access.js';
import './corebiq-locale.js';
import { modulePageTitle, mountModuleCard, mountModuleList, closeMobileListPopup } from './module-page.mjs';
import { auth } from './firebase-config.js';
import { initCareAppLock, clearCareAppLockSession } from './app-lock.js';
import { APP_METADATA } from './app-metadata.js';
import {
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

/* -------------------------------------------------------
   GLOBAL STATE
------------------------------------------------------- */
// Keyboard hints for static and dynamically mounted forms; never change validation or values.
function applyNumericKeyboard(input) {
    if (!(input instanceof HTMLInputElement) || input.readOnly || input.disabled) return;
    const type=input.type;
    if (!['text','tel','number'].includes(type)) return;
    const key=[input.id,input.name,input.placeholder,input.getAttribute('aria-label')].filter(Boolean).join(' ').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase();
    if (/search|filter|reference|remarks|address|email|password|account name/.test(key)) return;
    if(type==='tel'||/mobile|phone|whatsapp|contact number|10.digit/.test(key)) input.inputMode='numeric';
    else if(/amount|fee|salary|wage|advance|balance|dues|deduction|allowance|price|rate|gross|net pay|tax|discount|debit|credit/.test(key)) input.inputMode='decimal';
    else if(type==='number') input.inputMode=input.step==='any'||(Number(input.step)>0&&Number(input.step)%1!==0)?'decimal':'numeric';
}
function scanNumericKeyboards(root) {
    if(root instanceof HTMLInputElement) applyNumericKeyboard(root);
    root.querySelectorAll?.('input').forEach(applyNumericKeyboard);
}
scanNumericKeyboards(document);
new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)scanNumericKeyboards(node);}).observe(document.documentElement,{childList:true,subtree:true});
document.addEventListener('focusin',event=>applyNumericKeyboard(event.target),true);
window.currentUser = null;
window.allApts = [];
window.aptDatesSet = new Set();
window.apptChartInstance = null;

/* Local-date helper: avoids UTC date shifting in India/other timezones. */
window.getLocalDateString = function(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
};

/* -------------------------------------------------------
   MODULE MAP
------------------------------------------------------- */
document.title = `${APP_METADATA.name} | Clinic Management Dashboard`;
window.cmAppFileMap = APP_METADATA.moduleRoutes;
// Unconfigured integrations are hidden until their backend and privacy review are complete.
const unavailableCareViews = new Set(['view-razorpay']);

/* -------------------------------------------------------
   ERROR BANNER
------------------------------------------------------- */
window.onerror = function(message, source, lineno) {
    const errDiv = document.getElementById('dash-error-banner');
    const errText = document.getElementById('dash-error-text');

    if (errDiv && errText) {
        errDiv.style.display = 'flex';
        errText.innerText = `Error at Line ${lineno || '?'}: ${message}`;
    }
    return false;
};

/* -------------------------------------------------------
   LOGOUT / AUTH GATE
------------------------------------------------------- */
window.handleLogout = async function() {
    try {
        await signOut(auth);
    } catch (error) {
        console.error("Error signing out:", error);
        alert("Unable to sign out. Please try again.");
    }
};

window.deferredInstallPrompt = null;

window.isAppInstalled = function() {
    return window.matchMedia('(display-mode: standalone)').matches ||
        navigator.standalone === true;
};

window.updateInstallButton = function() {
    const button = document.getElementById('install-app-button');
    if (button) button.hidden = window.isAppInstalled();
};

window.installApp = async function() {
    if (window.isAppInstalled()) {
        window.updateInstallButton();
        return;
    }

    if (!window.deferredInstallPrompt) {
        const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
        window.alert(isIOS
            ? 'To install Care, tap the Share button in Safari and choose "Add to Home Screen".'
            : 'To install Care, use your browser menu and choose "Install app" or "Add to Home screen".');
        return;
    }

    const installPrompt = window.deferredInstallPrompt;
    window.deferredInstallPrompt = null;
    window.updateInstallButton();

    try {
        await installPrompt.prompt();
        await installPrompt.userChoice;
    } catch (error) {
        console.error('Unable to open the app installation prompt:', error);
        window.alert('The install prompt could not be opened. Please try again from your browser menu.');
    } finally {
        window.updateInstallButton();
    }
};

window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    window.deferredInstallPrompt = event;
    window.updateInstallButton();
});

window.addEventListener('appinstalled', () => {
    window.deferredInstallPrompt = null;
    window.updateInstallButton();
});

window.matchMedia('(display-mode: standalone)').addEventListener?.('change', window.updateInstallButton);
window.updateInstallButton();

onAuthStateChanged(auth, async (user) => {
    if (!user) {
        clearCareAppLockSession();
        window.currentUser = null;
        window.updateHeaderProfile?.();
        window.location.replace('./login.html');
        return;
    }

    try {
        const access = await resolveCareAccess(user);
        if (auth.currentUser?.uid !== user.uid) return;
        if (access.status !== 'approved') {
            window.location.replace('./login.html');
            return;
        }
        // Initialize the device-local lock before making patient data visible.
        initCareAppLock(user.uid);
        const userData = access.profile;
        const identity = user.email?.toLowerCase() || user.phoneNumber || careProfileKey(user);
        window.currentUser = {
            email: identity,
            name: userData.name || userData.fullName || user.displayName || identity,
            role: userData.role || "user",
            branch: userData.branch || "Unknown",
            branchId: userData.branchId || "",
            modulePermissions: userData.modulePermissions || null,
            isSuperAdmin: access.isSuperAdmin === true,
            googlePhotoURL: user.providerData.find(provider => provider.providerId === 'google.com')?.photoURL || ''
        };
        window.updateHeaderProfile();
        window.applyRoleVisibility();

        const app = document.getElementById('app-container');
        if (app) app.style.visibility = 'visible';
        // Missing ID counters are initialized on demand by authorized administrators.
        const homeView = window.currentUser.role === 'developer' ? 'view-privacy' : 'view-dashboard';
        const savedView = history.state?.corebiqCareUid === user.uid ? history.state.corebiqCareView : null;
        const initialView = savedView && !unavailableCareViews.has(savedView) && savedView !== 'view-invoice' && savedView !== 'view-calc' &&
            document.getElementById(savedView)?.classList.contains('view-section') &&
            window.canCarePerformAction(savedView, 'view') &&
            !(savedView === 'view-developer' && !['admin','developer'].includes(window.currentUser.role)) &&
            !(savedView === 'view-razorpay' && window.currentUser.role !== 'admin')
            ? savedView : homeView;
        const initialViewLoad = window.switchView(initialView);
        window.finishCareStartup?.();
        await initialViewLoad;

        /* Sidebar is loaded separately; hide the Users item after it appears too. */
        window.applyRoleVisibility();

    } catch (error) {
        window.finishCareStartup?.();
        console.error(error);
        await (window.careNotice ?? window.alert)(error.message || "Unable to authenticate.", "warning");
        window.location.replace('./login.html');
    }
});

/* -------------------------------------------------------
   ROLE VISIBILITY
------------------------------------------------------- */
const privateDeveloperViews = new Set(['view-developer','view-updates','view-licenceinfo','view-usage']);
const developerViews = new Set(['view-developer', 'view-privacy', 'view-licenceinfo', 'view-usage']);

window.canCarePerformAction = function(moduleId, action) {
    if(moduleId==='view-leave-requests')moduleId='view-attendance';
    if (unavailableCareViews.has(moduleId)) return false;
    const user = window.currentUser;
    if (!user) return false;
    if (privateDeveloperViews.has(moduleId)) {
        return user.isSuperAdmin === true ||
            (moduleId === 'view-developer' && user.role === 'developer' && action === 'view');
    }
    if (user.role === 'admin') return true;
    if (user.role === 'developer') return action === 'view' && developerViews.has(moduleId);
    const permissions = user.modulePermissions;
    if (!permissions || typeof permissions !== 'object') return false;
    const modulePermissions = permissions[moduleId];
    if (!modulePermissions || typeof modulePermissions !== 'object') return false;
    return modulePermissions[action] === true;
};

const permissionStyle = document.createElement('style');
permissionStyle.textContent = '.care-permission-hidden{display:none!important}';
document.head.append(permissionStyle);

window.applyCareModulePermissions = function(container = document) {
    const view = container.matches?.('.view-section') ? container : container.closest?.('.view-section') || document.querySelector('.view-section.active');
    if (!view?.id) return;
    const labelAction = element => {
        const explicit = element.dataset.careAction || element.dataset.action;
        if (['view','add','edit','delete'].includes(explicit)) return explicit;
        if (element.matches('select.task-status-select') || /^status for\b/i.test(element.getAttribute('aria-label') || '')) return 'edit';
        if (element.hasAttribute('data-care-add') || element.classList.contains('care-module-add')) return 'add';
        const label = [element.getAttribute('aria-label'), element.getAttribute('title'), element.textContent, element.getAttribute('onclick')]
            .filter(Boolean).join(' ').toLowerCase();
        if (/\b(delete|remove|trash)\b/.test(label)) return 'delete';
        if (/\b(edit|update)\b/.test(label)) return 'edit';
        if (/^\s*\+?\s*(add|create|new)\b/.test(label)) return 'add';
        return '';
    };
    view.querySelectorAll('button, [role="button"], a, select.task-status-select').forEach(element => {
        const action = labelAction(element);
        if (!action) return;
        const allowed = window.canCarePerformAction(view.id, action);
        if (element.matches('select.task-status-select')) {
            if (!allowed && !element.hasAttribute('data-care-permission-disabled')) {
                element.dataset.carePermissionDisabled = element.disabled ? 'true' : 'false';
                element.disabled = true;
            } else if (allowed && element.hasAttribute('data-care-permission-disabled')) {
                element.disabled = element.dataset.carePermissionDisabled === 'true';
                delete element.dataset.carePermissionDisabled;
            }
        } else {
            element.classList.toggle('care-permission-hidden', !allowed);
        }
    });
};

if (document.body) {
    let permissionRefreshQueued = false;
    new MutationObserver(() => {
        if (permissionRefreshQueued) return;
        permissionRefreshQueued = true;
        requestAnimationFrame(() => {
            permissionRefreshQueued = false;
            const activeView = document.querySelector('.view-section.active');
            if (activeView) window.applyCareModulePermissions(activeView);
        });
    }).observe(document.body, { childList: true, subtree: true });
}

document.addEventListener('click', event => {
    const control = event.target.closest?.('button, [role="button"], a');
    if (!control) return;
    const view = control.closest('.view-section');
    if (!view) return;
    const explicit = control.dataset.careAction || control.dataset.action;
    const label = [explicit, control.getAttribute('aria-label'), control.getAttribute('title'), control.textContent, control.getAttribute('onclick')]
        .filter(Boolean).join(' ').toLowerCase();
    const action = ['view','add','edit','delete'].includes(explicit) ? explicit
        : control.hasAttribute('data-care-add') || control.classList.contains('care-module-add') || /\b(add|create|new)\b/.test(label) ? 'add'
            : /\b(delete|remove|trash)\b/.test(label) ? 'delete'
                : /\b(edit|update)\b/.test(label) ? 'edit' : '';
    if (action && !window.canCarePerformAction(view.id, action)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        window.careNotice?.(`Your account does not have ${action} access for this module.`, 'warning');
        return;
    }
    if (action === 'add' || action === 'edit') {
        view.querySelectorAll('form.care-entry-form, .care-entry-modal form').forEach(form => {
            form.dataset.careAction = action;
        });
    }
}, true);

document.addEventListener('submit', event => {
    const form = event.target.closest?.('form[data-care-action]');
    const view = form?.closest('.view-section');
    const action = form?.dataset.careAction;
    if (view && action && !window.canCarePerformAction(view.id, action)) {
        event.preventDefault();
        event.stopImmediatePropagation();
        window.careNotice?.(`Your account does not have ${action} access for this module.`, 'warning');
    }
}, true);

window.applyRoleVisibility = function() {
    const restrictedSelectors = [
        '#nav-users-btn',
        '#nav-usage-btn',
        '[data-target="view-users"]',
        '[data-target="view-razorpay"]',
        '[onclick*="view-users"]',
        '[onclick*="usage.html"]'
    ];
    const role = window.currentUser?.role;
    const isAdmin = role === 'admin';
    const isDeveloper = role === 'developer';
    document.getElementById('app-container')?.classList.toggle('care-developer-role', isDeveloper);
    document.querySelectorAll('#sidebar-nav .nav-link, #top-module-nav .top-nav-link').forEach(link => {
        const target = link.dataset.target;
        if (privateDeveloperViews.has(target) || link.getAttribute('onclick')?.includes('usage.html')) {
            link.style.display = window.currentUser?.isSuperAdmin === true || (target === 'view-developer' && isDeveloper) ? '' : 'none';
        } else if (isDeveloper) {
            const allowed = isDeveloper ? developerViews.has(target) : isAdmin;
            link.style.display = allowed ? '' : 'none';
        } else if (!isAdmin && role === 'user' && target && !window.canCarePerformAction(target, 'view')) {
            link.style.display = 'none';
        } else if (role === 'user' && target) {
            link.style.display = '';
        }
    });
    restrictedSelectors.forEach(selector => {
        document.querySelectorAll(selector).forEach(element => {
            element.style.display = (selector.includes('usage') ? window.currentUser?.isSuperAdmin === true : isAdmin) ? '' : 'none';
        });
    });
    document.querySelectorAll('#sidebar-nav .sidebar-nav-group, #sidebar-nav .sidebar-nav-subgroup').forEach(group => {
        const hasAvailableModules = [...group.querySelectorAll('.nav-link')]
            .some(link => link.style.display !== 'none');
        group.hidden = !hasAvailableModules;
    });
    document.querySelectorAll('#top-module-nav .top-nav-group:not([data-category="Dashboard"])').forEach(group => {
        const hasAvailableModules = [...group.querySelectorAll('.top-nav-link')]
            .some(link => link.style.display !== 'none');
        group.hidden = !hasAvailableModules;
    });
    document.querySelectorAll('#top-module-nav .top-nav-submenu-group').forEach(group => {
        const hasAvailableModules = [...group.querySelectorAll('.top-nav-link')]
            .some(link => link.style.display !== 'none');
        group.hidden = !hasAvailableModules;
    });
};

function updateSidebarSelection(targetId) {
    document.querySelectorAll('#sidebar-nav .nav-link[data-target]').forEach(link => {
        const selected = link.dataset.target === targetId;
        link.classList.toggle('active', selected);
        if (selected) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
    const selectedLink = document.querySelector(`#sidebar-nav .nav-link[data-target="${targetId}"]`);
    const selectedGroups = new Set();
    let selectedGroup = selectedLink?.closest('.sidebar-nav-subgroup, .sidebar-nav-group');
    while (selectedGroup) {
        selectedGroups.add(selectedGroup);
        selectedGroup = selectedGroup.parentElement?.closest('.sidebar-nav-subgroup, .sidebar-nav-group');
    }
    document.querySelectorAll('#sidebar-nav .sidebar-nav-group, #sidebar-nav .sidebar-nav-subgroup').forEach(group => {
        const shouldOpen = selectedGroups.has(group);
        group.classList.toggle('open', shouldOpen);
        group.querySelector(':scope > .sidebar-nav-trigger, :scope > .sidebar-nav-submenu-trigger')
            ?.setAttribute('aria-expanded', String(shouldOpen));
    });
}

window.buildSidebarNavigation = function() {
    const nav = document.querySelector('#sidebar-container #sidebar-nav');
    if (!nav || nav.dataset.grouped === 'true') return;

    const categoryByTarget = {
        'view-contacts': 'CRM',
        'view-my-tasks': 'CRM',
        'view-patients': 'CRM',
        'view-appointments': 'CRM',
        'view-public-booking': 'CRM',
        'view-voucher': 'Accounts',
        'view-transaction': 'Accounts',
        'view-razorpay': 'Accounts',
        'view-cash-ledger': 'Accounts',
        'view-bank-ledger': 'Accounts',
        'view-ledger-master': 'Accounts',
        'view-ledgers': 'Accounts',
        'view-qr': 'Tools',
        'view-therapist': 'HR',
        'view-staff': 'HR',
        'view-attendance': 'HR',
        'view-leave-requests': 'HR',
        'view-payroll': 'HR',
        'view-calc': 'Tools',
        'view-invoice': 'Templates',
        'view-letterhead': 'Templates',
        'view-bank-card': 'Templates',
        'view-report': 'Templates',
        'view-payroll-template': 'Templates',
        'view-backup': 'Export & Backup',
        'view-branches': 'Settings',
        'view-company': 'Settings',
        'view-users': 'Settings',
        'view-developer': 'Developer Workspace',
        'view-usage': 'Developer Workspace',
        'view-updates': 'Developer Workspace',
        'view-licenceinfo': 'Developer Workspace',
        'view-aboutapp': 'App Info',
        'view-privacy': 'App Info'
    };
    const icons = {
        CRM: 'groups',
        Accounts: 'account_balance_wallet',
        HR: 'badge',
        Templates: 'description',
        Tools: 'build',
        Settings: 'settings',
        'Developer Workspace': 'code',
        'App Info': 'info',
        'Export & Backup': 'cloud_download'
    };
    const sourceLinks = [...nav.querySelectorAll('.nav-link')];
    const dashboard = sourceLinks.find(link => link.dataset.target === 'view-dashboard');
    const email = sourceLinks.find(link => link.dataset.target === 'view-email');
    const entries = new Map();
    if (dashboard) dashboard.dataset.iconCategory = '';
    if (email) email.dataset.iconCategory = '';

    sourceLinks.forEach(link => {
        if (link === dashboard || link === email) return;
        const category = categoryByTarget[link.dataset.target] ||
            (link.id === 'nav-usage-btn' ? 'Developer Workspace' : 'Export & Backup');
        link.dataset.iconCategory = ['CRM', 'Accounts', 'HR'].includes(category) ? category : '';
        if (!entries.has(category)) entries.set(category, []);
        entries.get(category).push(link);
    });

    const createGroup = (label, icon, links, groupClass, contentClass) => {
        const group = document.createElement('div');
        group.className = groupClass;
        group.dataset.category = label;

        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = groupClass === 'sidebar-nav-group'
            ? 'sidebar-nav-trigger'
            : 'sidebar-nav-submenu-trigger';
        trigger.setAttribute('aria-expanded', 'false');
        trigger.setAttribute('aria-haspopup', 'true');
        trigger.onclick = () => window.toggleSidebarNavGroup(trigger);

        const iconElement = document.createElement('span');
        iconElement.className = 'material-symbols-rounded';
        iconElement.setAttribute('aria-hidden', 'true');
        iconElement.textContent = icon;

        const labelElement = document.createElement('span');
        labelElement.textContent = label;

        const chevron = document.createElement('span');
        chevron.className = `material-symbols-rounded ${groupClass === 'sidebar-nav-group' ? 'sidebar-nav-chevron' : 'sidebar-nav-submenu-chevron'}`;
        chevron.setAttribute('aria-hidden', 'true');
        chevron.textContent = 'expand_more';
        trigger.append(iconElement, labelElement, chevron);

        const content = document.createElement('div');
        content.className = contentClass;
        links.forEach(link => content.appendChild(link));
        group.append(trigger, content);
        return group;
    };

    const allOriginalLinks = sourceLinks;
    nav.replaceChildren();
    if (dashboard) nav.appendChild(dashboard);

    ['CRM', 'Accounts', 'HR', 'Templates', 'Tools', 'Settings', 'Developer Workspace', 'App Info', 'Export & Backup'].forEach(category => {
        const links = entries.get(category) || [];
        if (links.length) {
            const voucherLinks = category === 'Accounts' ? links.filter(link => link.dataset.voucherTab) : [];
            const regularLinks = voucherLinks.length ? links.filter(link => !link.dataset.voucherTab) : links;
            const group = createGroup(category, icons[category], regularLinks, 'sidebar-nav-group', 'sidebar-nav-content');
            if (voucherLinks.length) {
                const voucherGroup = createGroup('Vouchers', 'receipt_long', voucherLinks, 'sidebar-nav-subgroup', 'sidebar-submenu-content');
                group.querySelector('.sidebar-nav-content').prepend(voucherGroup);
            }
            nav.appendChild(group);
        }
    });
    if (email) nav.appendChild(email);

    nav.dataset.grouped = 'true';
    updateSidebarSelection(document.querySelector('.view-section.active')?.id || 'view-dashboard');
    allOriginalLinks.forEach(link => {
        if (link !== dashboard && link !== email && !nav.contains(link)) {
            console.error('A sidebar module link was not assigned to a navigation group:', link);
        }
    });
};

window.buildTopNavigation = function() {
    const source = document.querySelector('#sidebar-container #sidebar-nav');
    const nav = document.getElementById('top-module-nav');
    if (!source || !nav) return;

    const categoryByTarget = {
        'view-contacts': 'CRM',
        'view-my-tasks': 'CRM',
        'view-patients': 'CRM',
        'view-appointments': 'CRM',
        'view-public-booking': 'CRM',
        'view-voucher': 'Accounts',
        'view-transaction': 'Accounts',
        'view-razorpay': 'Accounts',
        'view-cash-ledger': 'Accounts',
        'view-bank-ledger': 'Accounts',
        'view-ledger-master': 'Accounts',
        'view-ledgers': 'Accounts',
        'view-qr': 'Tools',
        'view-therapist': 'HR',
        'view-staff': 'HR',
        'view-attendance': 'HR',
        'view-leave-requests': 'HR',
        'view-payroll': 'HR',
        'view-email': 'Email',
        'view-calc': 'Tools',
        'view-invoice': 'Templates',
        'view-letterhead': 'Templates',
        'view-bank-card': 'Templates',
        'view-report': 'Templates',
        'view-payroll-template': 'Templates',
        'view-branches': 'Settings',
        'view-company': 'Settings',
        'view-users': 'Settings',
        'view-developer': 'Developer Workspace',
        'view-usage': 'Developer Workspace',
        'view-updates': 'Developer Workspace',
        'view-licenceinfo': 'Developer Workspace',
        'view-aboutapp': 'App Info',
        'view-backup': 'Export & Backup',
        'view-privacy': 'App Info'
    };
    const menus = new Map([...nav.querySelectorAll('.top-nav-group[data-category]')]
        .map(group => [group.dataset.category, group]));
    menus.forEach(group => {
        const menu = group.querySelector('.top-nav-menu');
        menu?.querySelectorAll('.top-nav-link').forEach(link => link.remove());
    });

    const voucherLinks = [];
    source.querySelectorAll('.nav-link').forEach(sourceLink => {
        if (sourceLink.dataset.voucherTab) {
            voucherLinks.push(sourceLink);
            return;
        }
        const target = sourceLink.dataset.target;
        const category = categoryByTarget[target] || (sourceLink.id === 'nav-usage-btn' ? 'Developer Workspace' : '');
        if (category === 'Email') return;
        const group = menus.get(category);
        const menu = group?.querySelector('.top-nav-menu');
        if (!menu) return;

        const link = sourceLink.cloneNode(true);
        link.removeAttribute('id');
        link.removeAttribute('title');
        link.removeAttribute('aria-label');
        link.className = 'top-nav-link';
        link.setAttribute('role', 'menuitem');
        menu.appendChild(link);
    });

    if (voucherLinks.length) {
        const accountsMenu = menus.get('Accounts')?.querySelector('.top-nav-menu');
        if (accountsMenu) {
            const group = document.createElement('div');
            group.className = 'top-nav-submenu-group';
            const trigger = document.createElement('button');
            trigger.type = 'button';
            trigger.className = 'top-nav-submenu-trigger';
            trigger.setAttribute('aria-expanded', 'false');
            trigger.setAttribute('aria-haspopup', 'true');
            trigger.innerHTML = '<span class="material-symbols-rounded" aria-hidden="true">receipt_long</span><span>Vouchers</span><span class="material-symbols-rounded top-nav-submenu-chevron" aria-hidden="true">expand_more</span>';
            const submenu = document.createElement('div');
            submenu.className = 'top-nav-submenu-menu';
            voucherLinks.forEach(sourceLink => {
                const link = sourceLink.cloneNode(true);
                link.removeAttribute('id');
                link.removeAttribute('title');
                link.removeAttribute('aria-label');
                link.className = 'top-nav-link';
                link.setAttribute('role', 'menuitem');
                submenu.appendChild(link);
            });
            trigger.addEventListener('click', () => window.toggleTopNavSubmenu(trigger));
            group.append(trigger, submenu);
            accountsMenu.prepend(group);
        }
    }

    const appInfoMenu = menus.get('App Info')?.querySelector('.top-nav-menu');
    ['#notification-button', '#install-app-button', '.top-nav-support-actions'].forEach(selector => {
        const action = appInfoMenu?.querySelector(selector);
        if (action) appInfoMenu.appendChild(action);
    });

    window.applyRoleVisibility();
};

window.closeTopNavMenus = function() {
    document.querySelectorAll('#top-module-nav .top-nav-menu.open').forEach(menu => menu.classList.remove('open'));
    document.querySelectorAll('#top-module-nav .top-nav-trigger[aria-expanded="true"]').forEach(button => button.setAttribute('aria-expanded', 'false'));
    document.querySelectorAll('#top-module-nav .top-nav-submenu-menu.open').forEach(menu => menu.classList.remove('open'));
    document.querySelectorAll('#top-module-nav .top-nav-submenu-trigger[aria-expanded="true"]').forEach(button => button.setAttribute('aria-expanded', 'false'));
};

window.toggleSidebarNavGroup = function(trigger) {
    const group = trigger.closest('.sidebar-nav-group, .sidebar-nav-subgroup');
    if (!group) return;
    const shouldOpen = !group.classList.contains('open');
    const parent = group.parentElement;
    [...parent.children].forEach(sibling => {
        if (!sibling.matches('.sidebar-nav-group, .sidebar-nav-subgroup') || sibling === group) return;
        sibling.classList.remove('open');
        sibling.querySelector(':scope > .sidebar-nav-trigger, :scope > .sidebar-nav-submenu-trigger')
            ?.setAttribute('aria-expanded', 'false');
    });
    group.classList.toggle('open', shouldOpen);
    trigger.setAttribute('aria-expanded', String(shouldOpen));
};

window.toggleTopNavMenu = function(category, trigger) {
    const group = [...document.querySelectorAll('#top-module-nav .top-nav-group[data-category]')]
        .find(item => item.dataset.category === category);
    const menu = group?.querySelector('.top-nav-menu');
    if (!menu) return;
    const shouldOpen = !menu.classList.contains('open');
    window.closeTopNavMenus();
    if (shouldOpen) {
        menu.classList.add('open');
        trigger.setAttribute('aria-expanded', 'true');
        const triggerRect = trigger.getBoundingClientRect();
        const menuWidth = menu.getBoundingClientRect().width;
        const left = Math.max(8, Math.min(triggerRect.left, window.innerWidth - menuWidth - 8));
        menu.style.left = `${left}px`;
        menu.style.top = `${triggerRect.bottom + 6}px`;
    }
};

window.toggleTopNavSubmenu = function(trigger) {
    const submenu = trigger.parentElement?.querySelector('.top-nav-submenu-menu');
    if (!submenu) return;
    const shouldOpen = !submenu.classList.contains('open');
    const parentMenu = trigger.closest('.top-nav-menu');
    parentMenu?.querySelectorAll('.top-nav-submenu-menu.open').forEach(menu => {
        menu.classList.remove('open');
        menu.previousElementSibling?.setAttribute('aria-expanded', 'false');
    });
    submenu.classList.toggle('open', shouldOpen);
    trigger.setAttribute('aria-expanded', String(shouldOpen));
};

document.addEventListener('click', event => {
    if (!(event.target instanceof Element) ||
        !event.target.closest('#top-module-nav') ||
        event.target.closest('.top-nav-link')) {
        window.closeTopNavMenus();
    }
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') window.closeTopNavMenus();
});
window.addEventListener('resize', window.closeTopNavMenus);

window.updateSidebarCollapseControl = function() {
    const sidebar = document.getElementById('sidebar-container');
    const button = document.getElementById('sidebar-toggle-button');
    if (!sidebar || !button) return;

    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    const isExpanded = isMobile
        ? sidebar.classList.contains('open')
        : !sidebar.classList.contains('is-collapsed');
    const icon = button.querySelector('.material-symbols-rounded');
    button.setAttribute('aria-expanded', String(isExpanded));
    const actionLabel = isMobile
        ? (isExpanded ? 'Close navigation' : 'Open navigation')
        : (isExpanded ? 'Collapse navigation' : 'Expand navigation');
    button.setAttribute('aria-label', actionLabel);
    button.title = actionLabel;
    if (icon) {
        icon.textContent = isMobile
            ? (isExpanded ? 'menu_open' : 'menu')
            : (isExpanded ? 'left_panel_close' : 'left_panel_open');
    }

    sidebar.querySelectorAll('.nav-link[data-target]').forEach(link => {
        const label = link.cloneNode(true);
        label.querySelectorAll('.material-symbols-rounded').forEach(item => item.remove());
        const text = label.textContent.trim().replace(/\s+/g, ' ');
        link.setAttribute('aria-label', text);
        if (!isMobile && sidebar.classList.contains('is-collapsed')) {
            link.title = text;
        } else {
            link.removeAttribute('title');
        }
    });
};

window.toggleSidebarCollapse = function() {
    const sidebar = document.getElementById('sidebar-container');
    if (!sidebar) return;

    if (window.matchMedia('(max-width: 768px)').matches) {
        sidebar.classList.toggle('open');
    } else {
        sidebar.classList.toggle('is-collapsed');
    }
    window.updateSidebarCollapseControl();
};

/* -------------------------------------------------------
   MENU
------------------------------------------------------- */
window.toggleMobileNavigationMenu = function(forceOpen) {
    const sidebar = document.getElementById('sidebar-container');
    const backdrop = document.getElementById('mobile-nav-backdrop');
    const menuButtons = document.querySelectorAll('.bottom-nav-menu-button');
    if (!sidebar) return;

    if (!window.matchMedia('(max-width: 768px)').matches) {
        sidebar.classList.toggle('is-collapsed');
        window.updateSidebarCollapseControl();
        return;
    }

    const isOpen = typeof forceOpen === 'boolean'
        ? forceOpen
        : !sidebar.classList.contains('open');
    sidebar.classList.toggle('open', isOpen);
    backdrop?.classList.toggle('visible', isOpen);
    menuButtons.forEach(button => {
        button.setAttribute('aria-expanded', String(isOpen));
        button.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
        const icon = button.querySelector('.material-symbols-rounded');
        if (icon instanceof SVGElement) {
            icon.innerHTML = isOpen
                ? '<path d="m18 6-12 12M6 6l12 12"/>'
                : '<path d="M4 6h16M4 12h16M4 18h16"/>';
        } else if (icon) {
            icon.textContent = isOpen ? 'close' : 'menu';
        }
    });
};
window.toggleSidebar = window.toggleMobileNavigationMenu;

// Native-feeling mobile navigation: an edge swipe opens the sidebar, and a
// leftward swipe closes it while open. Ignore controls and horizontal scrollers.
(() => {
    let gestureStart = null;
    const ignoredSwipeTarget = target => target instanceof Element && Boolean(target.closest(
        'input, textarea, select, button, a, [role="button"], [data-no-sidebar-swipe], .table-responsive, .horizontal-scroll, [data-horizontal-scroll]'
    ));

    document.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'touch' || !window.matchMedia('(max-width: 768px)').matches) return;
        const sidebar = document.getElementById('sidebar-container');
        if (!sidebar) return;
        const isOpen = sidebar.classList.contains('open');
        if ((!isOpen && event.clientX > 28) || (isOpen && event.clientX > Math.min(sidebar.getBoundingClientRect().right + 24, window.innerWidth))) return;
        if (ignoredSwipeTarget(event.target)) return;
        gestureStart = { x: event.clientX, y: event.clientY, pointerId: event.pointerId, isOpen };
    }, { passive: true });

    document.addEventListener('pointerup', event => {
        const start = gestureStart;
        gestureStart = null;
        if (!start || event.pointerId !== start.pointerId || !window.matchMedia('(max-width: 768px)').matches) return;
        const deltaX = event.clientX - start.x;
        const deltaY = Math.abs(event.clientY - start.y);
        if (deltaY > Math.max(52, Math.abs(deltaX) * 0.55) || Math.abs(deltaX) < 72) return;
        if (!start.isOpen && deltaX > 0) window.toggleMobileNavigationMenu(true);
        else if (start.isOpen && deltaX < 0) window.toggleMobileNavigationMenu(false);
    }, { passive: true });

    document.addEventListener('pointercancel', () => { gestureStart = null; }, { passive: true });
})();

document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && document.getElementById('sidebar-container')?.classList.contains('open')) {
        window.toggleMobileNavigationMenu(false);
        document.querySelector('.bottom-nav-menu-button')?.focus();
    }
});

/* -------------------------------------------------------
   DATE FORMATTERS
   Internal values remain YYYY-MM-DD.
   Display values are DD-MM-YYYY.
------------------------------------------------------- */
window.formatIndianDate = function(dateStr) {
    if (!dateStr) return '';

    if (dateStr instanceof Date) {
        const d = dateStr;
        return `${String(d.getDate()).padStart(2,'0')}-${String(d.getMonth()+1).padStart(2,'0')}-${d.getFullYear()}`;
    }

    if (typeof dateStr?.toDate === 'function') return window.formatIndianDate(dateStr.toDate());
    const value = String(dateStr).trim();

    const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
        return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
    }

    const slashMatch = value.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if (slashMatch) {
        return `${slashMatch[1].padStart(2,'0')}-${slashMatch[2].padStart(2,'0')}-${slashMatch[3]}`;
    }

    const monthMatch = value.match(/^(\d{1,2})[\s-]+([A-Za-z]{3,9})[\s,-]+(\d{4})$/);
    if (monthMatch) {
        const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
        const month = months.indexOf(monthMatch[2].slice(0,3).toLowerCase());
        if (month >= 0) return monthMatch[1].padStart(2,'0') + '-' + String(month+1).padStart(2,'0') + '-' + monthMatch[3];
    }
    return value;
};

/* -------------------------------------------------------
   COMPONENT LOADER
   Stable release URL permits conditional HTTP revalidation.
   Bump COREBIQ_APP_VERSION when publishing a release.
------------------------------------------------------- */
window.fetchFresh = async function(filename) {
    const separator = filename.includes('?') ? '&' : '?';
    const url = `${filename}${separator}v=${encodeURIComponent(window.COREBIQ_APP_VERSION || 'v1.2')}`;

    return fetch(url, {
        cache: 'no-cache',
        signal: globalThis.AbortSignal?.timeout?.(12000)
    });
};

window.applyLucideIcons = applyLucideIcons;

window.moduleHtmlCache = new Map();
window.getModuleHtml = function(filename) {
    if (!window.moduleHtmlCache.has(filename)) {
        const request = window.fetchFresh(filename)
            .then(response => {
                if (!response.ok) {
                    throw new Error(`File fetch failed: HTTP ${response.status}`);
                }
                return response.text();
            })
            .catch(error => {
                window.moduleHtmlCache.delete(filename);
                throw error;
            });
        window.moduleHtmlCache.set(filename, request);
    }
    return window.moduleHtmlCache.get(filename);
};

window.prefetchModule = function(targetId) {
    const filename = window.cmAppFileMap[targetId];
    if (filename && !window.moduleHtmlCache.has(filename)) {
        window.getModuleHtml(filename).catch(error => {
            console.error(`Error preloading ${filename}:`, error);
        });
    }
};

// Prefetch only after sustained navigation intent.
let prefetchTimer;
let prefetchLink;
function cancelModulePrefetch() {
    clearTimeout(prefetchTimer);
    prefetchLink = null;
}
function scheduleModulePrefetch(event) {
    const link = event.target.closest('#top-module-nav [data-target^="view-"]');
    if (!link || link === prefetchLink) return;
    cancelModulePrefetch();
    if (navigator.connection?.saveData) return;
    prefetchLink = link;
    prefetchTimer = setTimeout(() => {
        if (link.isConnected) window.prefetchModule(link.dataset.target);
        prefetchLink = null;
    }, 350);
}
document.addEventListener('pointerover', event => {
    if (event.pointerType !== 'touch') scheduleModulePrefetch(event);
});
document.addEventListener('focusin', scheduleModulePrefetch);
for (const type of ['pointerout', 'focusout']) {
    document.addEventListener(type, event => {
        if (prefetchLink?.contains(event.target) &&
            !prefetchLink.contains(event.relatedTarget)) cancelModulePrefetch();
    });
}
document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelModulePrefetch();
});

window.loadComponent = async function(elementId, filename) {
    try {
        const response = await window.fetchFresh(filename);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const element = document.getElementById(elementId);
        if (!element) return;

        element.innerHTML = await response.text();
        window.applyRoleVisibility();

        if (filename === 'components/header.html') {
            window.buildTopNavigation();
            window.applyLucideIcons(document);
            window.updateGlobalClock?.();
            window.updateHeaderProfile();
            window.updateSidebarCollapseControl();
            window.updateNotificationBell();
            window.updateInstallButton();
        }

        if (filename === 'components/bottomnav.html') {
            window.applyLucideIcons(document);
        }

        if (filename === 'components/sidebar.html') {
            window.buildSidebarNavigation();
            window.buildTopNavigation();
            window.applyLucideIcons(document);
            window.updateSidebarCollapseControl();
        }
    } catch (error) {
        console.error(`Error loading ${filename}:`, error);
    }
};

window.COREBIQ_APP_VERSION = 'v1.2';
window.COREBIQ_UPDATES_READ_KEY = 'corebiq-updates-viewed-version';
window.updateNotificationBell = function() {
 const button=document.getElementById('notification-button'), badge=document.getElementById('notif-badge');
 if(!button||!badge)return;
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const selected=window.selectedDashboardDate || today;
 const count=window.careActivityDate===selected ? (Number(window.careActivityCount)||0) : 0;
 badge.textContent=String(count);badge.hidden=!count;
 button.classList.toggle('has-unread',count>0);
 button.setAttribute('aria-label',count+' activity records for '+selected);button.title='Activity · '+selected.split('-').reverse().join('-');
};
setInterval(()=>window.updateNotificationBell(),60000);
window.openAppUpdates = async function(){
 if(window.currentUser?.role==='developer')return window.switchView('view-developer',null);
 await window.switchView('view-dashboard',null);
 document.getElementById('dashboardActivityList')?.scrollIntoView({behavior:'smooth',block:'center'});
};
window.addEventListener('storage', event => {
    if (event.key === window.COREBIQ_UPDATES_READ_KEY) {
        window.updateNotificationBell();
    }
});

window.updateHeaderProfile = function() {
    const user = window.currentUser;
    const button = document.getElementById('profile-button');
    const fallback = document.getElementById('profile-avatar-fallback');
    if (button && fallback) {
        const previous = button.querySelector('.profile-avatar');
        let photoURL = '';
        try {
            const url = new URL(user?.googlePhotoURL || '');
            if (url.protocol === 'https:') photoURL = url.href;
        } catch { /* No usable Google profile photo. */ }
        if (!photoURL || previous?.src !== photoURL) {
            previous?.remove();
            fallback.removeAttribute('hidden');
            if (photoURL) {
                const photo = document.createElement('img');
                photo.className = 'profile-avatar';
                photo.alt = '';
                photo.hidden = true;
                photo.referrerPolicy = 'no-referrer';
                photo.addEventListener('load', () => {
                    if (!photo.isConnected) return;
                    photo.hidden = false;
                    fallback.setAttribute('hidden', '');
                }, { once: true });
                photo.addEventListener('error', () => {
                    if (!photo.isConnected) return;
                    photo.remove();
                    fallback.removeAttribute('hidden');
                }, { once: true });
                button.append(photo);
                photo.src = photoURL;
            }
        }
    }
    if (!user) return;

    const values = {
        'profile-name': user.name || user.email,
        'profile-email': user.email,
        'profile-role': user.role,
        'profile-branch': user.branch
    };

    Object.entries(values).forEach(([id, value]) => {
        const element = document.getElementById(id);
        if (element) element.textContent = value || '—';
    });
};

window.toggleProfileMenu = function(forceOpen) {
    const menu = document.getElementById('profile-menu');
    const button = document.getElementById('profile-button');
    if (!menu || !button) return;

    const shouldOpen = typeof forceOpen === 'boolean'
        ? forceOpen
        : !menu.classList.contains('open');
    menu.classList.toggle('open', shouldOpen);
    button.setAttribute('aria-expanded', String(shouldOpen));
};

window.searchModules = function(query) {
    const results = document.getElementById('module-search-results');
    const input = document.getElementById('module-search-input');
    if (!results || !input) return;

    const normalizedQuery = query.trim().toLocaleLowerCase();
    results.replaceChildren();

    if (!normalizedQuery) {
        results.classList.remove('open');
        input.setAttribute('aria-expanded', 'false');
        return;
    }

    const links = Array.from(
        document.querySelectorAll('#top-module-nav [data-target^="view-"]')
    ).filter(link => link.style.display !== 'none' && !link.closest('.top-nav-group')?.hidden);
    const matches = links.map(link => {
        const labelElement = link.cloneNode(true);
        labelElement.querySelectorAll('.material-symbols-rounded').forEach(icon => icon.remove());

        return {
            id: link.getAttribute('data-target'),
            label: labelElement.textContent.trim().replace(/\s+/g, ' '),
            icon: link.querySelector('.material-symbols-rounded')?.textContent.trim() || 'apps'
        };
    }).filter(item => item.id && item.label.toLocaleLowerCase().includes(normalizedQuery));

    if (!matches.length) {
        const empty = document.createElement('div');
        empty.className = 'module-search-empty';
        empty.textContent = 'No matching modules found.';
        results.appendChild(empty);
    } else {
        matches.forEach(item => {
            const option = document.createElement('button');
            option.type = 'button';
            option.className = 'module-search-result';
            option.setAttribute('role', 'option');

            const icon = document.createElement('span');
            icon.className = 'material-symbols-rounded';
            icon.setAttribute('aria-hidden', 'true');
            icon.textContent = item.icon;

            const label = document.createElement('span');
            label.textContent = item.label;

            option.append(icon, label);
            option.addEventListener('click', () => window.openModuleFromSearch(item.id));
            results.appendChild(option);
        });
    }

    results.classList.add('open');
    input.setAttribute('aria-expanded', 'true');
};

window.toggleModuleSearch = function(forceOpen) {
    const container = document.querySelector('.module-search');
    const button = document.getElementById('module-search-toggle');
    const input = document.getElementById('module-search-input');
    if (!container || !button || !input) return;

    const shouldOpen = typeof forceOpen === 'boolean'
        ? forceOpen
        : !container.classList.contains('open');
    container.classList.toggle('open', shouldOpen);
    button.setAttribute('aria-expanded', String(shouldOpen));

    if (shouldOpen) {
        input.focus();
    } else {
        input.value = '';
        window.searchModules('');
        input.blur();
    }
};

window.clearModuleSearch = function() {
    const input = document.getElementById('module-search-input');
    if (!input) return;

    input.value = '';
    window.searchModules('');
    input.focus();
};

window.openModuleFromSearch = function(targetId) {
    const navElement = document.querySelector(
        `#top-module-nav [data-target="${targetId}"]`
    );

    if (navElement && (navElement.style.display === 'none' || navElement.closest('.top-nav-group')?.hidden)) return;

    window.switchView(targetId, navElement || null);
    window.toggleModuleSearch(false);
};

// Voucher submenu links can be used before the voucher module has been mounted.
// Switch the view first, then let voucher.js activate the requested tab.
window.openVoucherTab = async function(tabName) {
    await window.switchView('view-voucher', null);
    const tab = document.getElementById(`voucher-${tabName}`);
    tab?.click();
};

window.handleModuleSearchKeydown = function(event) {
    if (event.key === 'Escape') {
        window.toggleModuleSearch(false);
        return;
    }

    if (event.key === 'Enter') {
        event.preventDefault();
        const firstResult = document.querySelector(
            '#module-search-results .module-search-result'
        );
        firstResult?.click();
    }
};

/* -------------------------------------------------------
   CALCULATOR POPUP
------------------------------------------------------- */
window.toggleCalculator = function() {
    const popup = document.getElementById('calc-popup-container');
    if (!popup) return;

    if (popup.style.display === 'flex') {
        popup.style.display = 'none';
        document.querySelector('[data-nav-action="calculator"]')?.setAttribute('aria-pressed', 'false');
        return;
    }

    popup.style.display = 'flex';
    document.querySelector('[data-nav-action="calculator"]')?.setAttribute('aria-pressed', 'true');

    const contentDiv = document.getElementById('calc-popup-content');

    if (contentDiv && contentDiv.innerHTML.trim() === '') {
        contentDiv.innerHTML =
            '<iframe src="modules/tools/calc/calc.html?v=' + encodeURIComponent(window.COREBIQ_APP_VERSION || 'v1.2') +
            '" style="width:100%;height:100%;border:none;background:transparent"></iframe>';
    }
};

window.toggleSupportMenu = function(event) {
    event?.stopPropagation();
    const button = document.getElementById('support-button');
    const menu = document.getElementById('support-menu');
    if (!button || !menu) return;
    const isOpen = menu.classList.toggle('open');
    button.setAttribute('aria-expanded', String(isOpen));
};

window.openDashboardPendingDues = async function() {
    window.dashboardPendingDuesRequested = true;
    await window.switchView(
        'view-appointments',
        document.querySelector('#top-module-nav [data-target="view-appointments"]')
    );
    if (
        window.dashboardPendingDuesRequested &&
        typeof window.showPendingDues === 'function'
    ) {
        window.dashboardPendingDuesRequested = false;
        window.showPendingDues();
    }
};

function dragElement(elmnt) {
    if (!elmnt) return;

    let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
    const header = document.getElementById(elmnt.id + "-header");

    if (!header) return;

    header.onmousedown = dragMouseDown;

    function dragMouseDown(e) {
        if (window.innerWidth <= 768) return;

        e = e || window.event;
        e.preventDefault();

        pos3 = e.clientX;
        pos4 = e.clientY;

        document.onmouseup = closeDragElement;
        document.onmousemove = elementDrag;
    }

    function elementDrag(e) {
        e = e || window.event;
        e.preventDefault();

        pos1 = pos3 - e.clientX;
        pos2 = pos4 - e.clientY;

        pos3 = e.clientX;
        pos4 = e.clientY;

        elmnt.style.top = (elmnt.offsetTop - pos2) + "px";
        elmnt.style.left = (elmnt.offsetLeft - pos1) + "px";
        elmnt.style.bottom = "auto";
        elmnt.style.right = "auto";
    }

    function closeDragElement() {
        document.onmouseup = null;
        document.onmousemove = null;
    }
}

/* -------------------------------------------------------
   DYNAMIC MODULE LOADER
   Loads module HTML on demand and reuses its in-memory fetch cache.
   Keeps relative imports working from /development/.
------------------------------------------------------- */
document.addEventListener('click', event => {
    if (!event.target.closest('.care-hero-add')) {
        document.querySelector('.care-hero-add[open]')?.removeAttribute('open');
    }
});
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    const menu = document.querySelector('.care-hero-add[open]');
    if (!menu) return;
    menu.removeAttribute('open');
    menu.querySelector('summary')?.focus();
});

const careQuickActions = {
    appointment: ['view-appointments', 'openAppointmentForm'],
    transaction: ['view-transaction', 'openTxnForm'],
    attendance: ['view-attendance', 'openAttModal']
};

window.openCareQuickAction = async function(action, button) {
    const [viewId, form] = careQuickActions[action] || [];
    if (!viewId || button.disabled) return;
    button.disabled = true;
    button.closest('details')?.removeAttribute('open');
    try {
        await window.switchView(viewId);
        const view = document.getElementById(viewId);
        if (view?.dataset.loaded === 'true' && view.classList.contains('active')) window[form]?.();
    } finally {
        button.disabled = false;
    }
};

// Mobile/PWA browser back follows app navigation rather than leaving abruptly.
// A duplicate home state is the exit guard. Web browsers may not permit closing
// a tab programmatically; confirmed exit therefore returns to browser history.
let careHistoryInitialized = false;
let careRestoringHistory = false;
let careExiting = false;
let careExitPrompt = false;
function careHomeView() { return window.currentUser?.role === 'developer' ? 'view-developer' : 'view-dashboard'; }
window.goToCareHome = function() { return window.switchView(careHomeView(), null); };
function ensureCareHistory() {
    if (careHistoryInitialized || typeof history.pushState !== 'function') return;
    careHistoryInitialized = true;
    const home = careHomeView();
    if (history.state?.corebiqCareUid === auth.currentUser?.uid && history.state?.corebiqCareView && !history.state.corebiqCareRoot) return;
    history.replaceState({ ...(history.state || {}), corebiqCareView: home, corebiqCareUid: auth.currentUser?.uid, corebiqCareRoot: true }, '', location.href);
    history.pushState({ corebiqCareView: home, corebiqCareUid: auth.currentUser?.uid, corebiqGuard: true }, '', location.href);
}
window.addEventListener('popstate', async event => {
    closeMobileListPopup();
    window.closeAppointmentActions?.();
    if (!careHistoryInitialized || !window.currentUser || careExiting) return;
    const home = careHomeView();
    const target = event.state?.corebiqCareView || home;
    if (event.state?.corebiqCareRoot || !event.state?.corebiqCareView) {
        history.pushState({ corebiqCareView: home, corebiqCareUid: auth.currentUser?.uid, corebiqGuard: true }, '', location.href);
        if (careExitPrompt) return;
        careRestoringHistory = true;
        try {
            if (document.querySelector('.view-section.active')?.id !== home) await window.switchView(home);
        } finally { careRestoringHistory = false; }
        careExitPrompt = true;
        try {
            const confirmed = await (window.careConfirm
                ? window.careConfirm('Do you want to exit COREBIQ Care?', { title: 'Exit application?', action: 'Exit' })
                : Promise.resolve(window.confirm('Do you want to exit COREBIQ Care?')));
            if (confirmed) {
                careExiting = true;
                exitCareApp(() => {
                    careExiting = false;
                    careHistoryInitialized = false;
                });
            }
        } finally { careExitPrompt = false; }
        return;
    }
    if (careExitPrompt) return;
    careRestoringHistory = true;
    try {
        await window.switchView(document.getElementById(target) ? target : home);
    } finally { careRestoringHistory = false; }
});

// Invoice navigation belongs to the shell, not the lazy appointment module.
window.dispatchInvoicePayload = function() {
    const frame = document.getElementById('invoice-frame');
    const pending = window.pendingInvoicePayload;
    if (!frame?.contentWindow || frame.dataset.ready !== 'true' || !pending) return;
    frame.contentWindow.postMessage({type:'corebiq:invoice',payload:pending.payload,action:pending.action},location.origin);
    window.pendingInvoicePayload = null;
};
window.addEventListener('message', event => {
    const frame = document.getElementById('invoice-frame');
    if (event.origin !== location.origin || event.source !== frame?.contentWindow || event.data?.type !== 'corebiq:invoice:ready') return;
    frame.dataset.ready = 'true';
    window.dispatchInvoicePayload();
});
window.openBlankInvoiceTemplate = function(navElement) {
    if (!window.currentUser || !window.canCarePerformAction('view-invoice','view')) return;
    const frame = document.getElementById('invoice-frame');
    if (!frame) return;
    window.pendingInvoicePayload = null;
    try { sessionStorage.removeItem('bizodit.invoicePayload'); } catch {}
    const url = new URL('../modules/templates/template-invoice/template-invoice.html',import.meta.url);
    url.searchParams.set('blank',String(Date.now()));
    frame.dataset.ready = 'false';
    frame.src = url.href;
    return window.switchView('view-invoice',navElement);
};

function syncCareModuleStyles(view) {
    const active = view.classList.contains('active');
    view.querySelectorAll('link[data-module-style]').forEach(link => { link.disabled = !active; });
    view.querySelectorAll('style[data-module-inline]').forEach(style => { style.media = active ? (style.dataset.moduleOriginalMedia || 'all') : 'not all'; });
}
window.switchView = async function(targetId, navElement) {
    if(targetId==='view-leave-requests'){
        if(!window.canCarePerformAction(targetId,'view'))return;
        await window.switchView('view-attendance',navElement);
        if(document.getElementById('view-attendance')?.classList.contains('active'))window.setAttendanceWorkspaceMode?.('leave');
        return;
    }
    if(targetId==='view-attendance')window.setAttendanceWorkspaceMode?.('attendance');
    document.querySelector('#payroll-template-module')?.clearPayrollRecord?.();
    if (unavailableCareViews.has(targetId)) {
        window.careNotice?.('This feature is not configured yet.', 'warning');
        targetId = window.currentUser?.role === 'developer' ? 'view-developer' : 'view-dashboard';
        navElement = null;
    }
    closeMobileListPopup();
    window.closeAppointmentActions?.();
    window.closeTopNavMenus();
    const role = window.currentUser?.role;
    if (window.currentUser && !window.canCarePerformAction(targetId, 'view')) {
        window.careNotice?.('Your account does not have view access for this module.', 'warning');
        return;
    }
    if (role === 'developer' && !developerViews.has(targetId)) {
        targetId = 'view-developer';
        navElement = null;
    }
    if (targetId === 'view-developer' && role !== 'developer' && role !== 'admin') return;
    if (targetId === 'view-razorpay' && role !== 'admin') return;


    if (targetId === 'view-calc') {
        window.toggleCalculator();
        return;
    }
    const previouslyActiveView = document.querySelector('.view-section.active')?.id;
    if (!document.getElementById(targetId)) return;
    if (window.currentUser) {
        ensureCareHistory();
        if (!careRestoringHistory && previouslyActiveView && previouslyActiveView !== targetId && history.state?.corebiqCareView !== targetId) {
            history.pushState({ corebiqCareView: targetId, corebiqCareUid: auth.currentUser?.uid }, '', location.href);
        } else if (history.state?.corebiqCareView !== targetId) {
            history.replaceState({ ...(history.state || {}), corebiqCareView: targetId, corebiqCareUid: auth.currentUser?.uid }, '', location.href);
        }
    }


    document
        .querySelectorAll('.nav-link.active, .top-nav-link.active, .nav-item.active, .bottom-nav-item.active')
        .forEach(el => {
            el.classList.remove('active');
        });

    if (
        navElement &&
        !navElement.classList.contains('close-menu-btn')
    ) {
        navElement.classList.add('active');
    }
    updateSidebarSelection(targetId);
    document.querySelectorAll('#top-module-nav [data-target]').forEach(link => {
        if (link.dataset.target === targetId) {
            link.setAttribute('aria-current', 'page');
        } else {
            link.removeAttribute('aria-current');
        }
    });
    const activeTopModule = document.querySelector(`#top-module-nav [data-target="${targetId}"]`);
    document.querySelectorAll('#top-module-nav .top-nav-trigger.active').forEach(button => button.classList.remove('active'));
    const activeGroup = navElement?.closest('.top-nav-group');
    const activeCategoryTrigger = activeGroup?.querySelector('.top-nav-trigger[aria-haspopup="true"]');
    if (activeCategoryTrigger) activeCategoryTrigger.classList.add('active');
    if (activeTopModule?.closest('.top-nav-group')?.dataset.category === 'Email') {
        activeTopModule.classList.add('active');
    }
    document.querySelectorAll('.bottom-nav-item').forEach(item => {
        const target = item.getAttribute('onclick')?.match(/switchView\('([^']+)'/)?.[1];
        const isActive = target === targetId;
        item.classList.toggle('active', isActive);
        if (isActive) {
            item.setAttribute('aria-current', 'page');
        } else {
            item.removeAttribute('aria-current');
        }
    });
    window.applyLucideIcons(document.getElementById('bottomnav-container'));

    document
        .querySelectorAll('.view-section')
        .forEach(el => {
            el.classList.remove('active');
            el.querySelectorAll('dialog[open]').forEach(dialog => dialog.close());
            syncCareModuleStyles(el);
        });

    const targetDiv = document.getElementById(targetId);
    if (!targetDiv) return;
    targetDiv.querySelectorAll('link[data-module-style]').forEach(link => { link.disabled = false; });
    targetDiv.querySelectorAll('style[data-module-inline]').forEach(style => { style.media = style.dataset.moduleOriginalMedia || 'all'; });
    const mainContent = document.getElementById('main-content');
    mainContent?.classList.toggle('dashboard-main-active', targetId === 'view-dashboard');
    mainContent?.classList.toggle('patient-main-active', targetId === 'view-patients');

    if (
        window.innerWidth <= 768 &&
        document.getElementById('sidebar-container')?.classList.contains('open')
    ) {
        window.toggleMobileNavigationMenu();
    }

    if (targetId === 'view-invoice') {
        targetDiv.classList.add('active');
        // The invoice iframe owns its heading and export toolbar.
        targetDiv.querySelector(':scope > .care-module-card')?.remove();
        window.dispatchInvoicePayload();
        return;
    }

    if (targetDiv.querySelector('iframe')) {
        targetDiv.classList.add('active');
        if(targetId==='view-public-booking') { try { await import(new URL('./../modules/crm/public-booking/booking-review.js', import.meta.url).href); if(targetDiv.classList.contains('active')) await window.loadPublicBookingRequests(); } catch(error) { console.error('Booking review unavailable',error); } }
        mountModuleCard(targetDiv, modulePageTitle(targetId), () => window.switchView('view-dashboard'));
        return;
    }

    const filename = window.cmAppFileMap[targetId];

    if (!filename) {
        targetDiv.innerHTML =
            '<div style="padding:40px;text-align:center;color:var(--danger)">Module mapping not found.</div>';
        targetDiv.classList.add('active');
        return;
    }

    /* First load: fetch the module. Do not render an empty view while a
       previous navigation is still loading this module. */
    if (targetDiv.dataset.loading === 'true') {
        targetDiv.classList.add('active');
        return;
    }
    if (targetDiv.dataset.loaded !== 'true') {

        const loader = window.createCareLoader?.('Loading ' + modulePageTitle(targetId));
        targetDiv.replaceChildren(...(loader ? [loader] : []));

        targetDiv.classList.add('active');
        targetDiv.dataset.loading = 'true';

        let moduleStage = 'HTML fetch';
        try {
            const htmlText = await window.getModuleHtml(filename);
            moduleStage = 'HTML parsing';

            // Complete the in-flight mount even when navigation changes.

            const parser = new DOMParser();
            const doc = parser.parseFromString(htmlText, 'text/html');
            const moduleUrl = new URL(filename, document.baseURI);
            if (moduleUrl.origin !== location.origin || !moduleUrl.pathname.startsWith(new URL('.', document.baseURI).pathname)) {
                throw new Error('Module route escaped the Care Admin base path.');
            }
            doc.querySelectorAll('[src], [href], [poster], [action]').forEach(element => {
                ['src', 'href', 'poster', 'action'].forEach(attribute => {
                    const value = element.getAttribute(attribute);
                    if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(value)) return;
                    element.setAttribute(attribute, new URL(value, moduleUrl).href);
                });
            });

            const moduleContent =
                doc.querySelector('.module-container') || doc.body;

            // Keep the loading indicator visible until module styles are ready.
            const stylesheetReady = [];
            // The shell already loads the shared CSS and fonts. Only mount the
            // stylesheets explicitly marked as belonging to this module.
            const moduleStyles = new Set();
            doc.querySelectorAll('link[rel~="stylesheet"]').forEach(stylesheet => {
                const href = stylesheet.getAttribute('href');
                if (href && stylesheet.hasAttribute('data-module-style') && !moduleStyles.has(href)) {
                    moduleStyles.add(href);
                    stylesheetReady.push(new Promise((resolve, reject) => {
                        const cleanup = () => {
                            clearTimeout(timer);
                            stylesheet.removeEventListener('load', onLoad);
                            stylesheet.removeEventListener('error', onError);
                        };
                        const onLoad = () => { cleanup(); stylesheet.media = 'all'; syncCareModuleStyles(targetDiv); resolve(); };
                        const onError = () => { cleanup(); reject(new Error('Module stylesheet failed: ' + href)); };
                        const timer = setTimeout(() => {
                            cleanup();
                            reject(new Error('Module stylesheet timed out: ' + href));
                        }, 15000);
                        stylesheet.addEventListener('load', onLoad);
                        stylesheet.addEventListener('error', onError);
                        targetDiv.appendChild(stylesheet);
                        if (!targetDiv.classList.contains('active')) stylesheet.media = 'not all';
                    }));
                } else {
                    stylesheet.remove();
                }
            });

            moduleStage = 'Stylesheet loading';
            await Promise.all(stylesheetReady);
            // Keep the module visually hidden until its shared layout is mounted.
            /* Move children instead of accidentally losing body content. */
            if (moduleContent === doc.body) {
                Array.from(moduleContent.childNodes).forEach(node => {
                    targetDiv.appendChild(node);
                });
            } else {
                targetDiv.appendChild(moduleContent);
            }
            moduleStage = 'Icon initialization';
            window.applyLucideIcons(targetDiv);

            /* Preserve module-specific styles declared in the fetched page head. */
            doc.head.querySelectorAll('style').forEach(style => {
                const clone = style.cloneNode(true);
                clone.dataset.moduleInline = 'true';
                clone.dataset.moduleOriginalMedia = clone.media || 'all';
                if (!targetDiv.classList.contains('active')) clone.media = 'not all';
                targetDiv.prepend(clone);
            });

            targetDiv.querySelectorAll('style:not([data-module-inline])').forEach(style => { style.dataset.moduleInline = 'true'; style.dataset.moduleOriginalMedia = style.media || 'all'; });
            syncCareModuleStyles(targetDiv);
            const moduleRoot = targetDiv.querySelector('.module-container');
            const isInteractiveDataModule = /\/modules\/(?:accounts|crm|hr|settings)\//i.test(moduleUrl.pathname);
            const formViewRoot = moduleRoot || targetDiv;
            if (isInteractiveDataModule && formViewRoot.querySelector('form, table, .form-card, input:not([type="hidden"]), select, textarea')) {
                formViewRoot.classList.add('form-view');
            }

            /* Re-create scripts so dynamically inserted modules execute. */
            for (const oldScript of targetDiv.querySelectorAll('script')) {
                if (oldScript.type === 'module' && oldScript.src) {
                    // Resolve and version the ES module so a failed cached import
                    // from an older release does not remain stuck in this tab.
                    const scriptUrl = new URL(oldScript.src, document.baseURI);
                    scriptUrl.searchParams.set('careRelease', window.COREBIQ_APP_VERSION || 'v1.2');
                    moduleStage = 'JavaScript import';
                    await import(scriptUrl.href);
                    syncCareModuleStyles(targetDiv);
                    oldScript.remove();
                    continue;
                }

                const newScript = document.createElement('script');

                Array.from(oldScript.attributes).forEach(attr => {
                    newScript.setAttribute(attr.name, attr.value);
                });
                if (newScript.src && newScript.type !== 'module') {
                    newScript.async = false;
                }

                newScript.appendChild(
                    document.createTextNode(oldScript.innerHTML)
                );

                oldScript.parentNode.replaceChild(newScript, oldScript);
            }

            moduleStage = 'Shared layout initialization';
            mountModuleCard(targetDiv, modulePageTitle(targetId), () => window.switchView('view-dashboard'));
            mountModuleList(targetDiv);
            if (isInteractiveDataModule) mountCareDates(formViewRoot);
            if (!targetDiv.classList.contains('active')) {
                targetDiv.querySelectorAll('link[data-module-style]').forEach(link => { link.disabled = true; });
                targetDiv.querySelectorAll('style[data-module-inline]').forEach(style => { style.media = 'not all'; });
            }
            targetDiv.dataset.loaded = 'true';
            loader?.remove();
            delete targetDiv.dataset.loading;

        } catch (error) {

            delete targetDiv.dataset.loading;
            console.error(`Error loading ${filename}:`, error);

            const message = String(error?.message || 'Unexpected module initialization error');
            const routeError = /permission-denied|insufficient permissions/i.test(String(error?.code || '') + ' ' + message)
                ? 'Access denied while initializing this module. Check branch permissions.'
                : /HTTP 404|Failed to fetch dynamically imported module/i.test(message)
                    ? 'A module file could not be found. Check the deployed version.'
                    : /timed out|AbortError/i.test(message)
                        ? 'The module request timed out. Retry when the connection is stable.'
                        : 'The module could not initialize. Retry or report this error to support.';
            targetDiv.innerHTML = `
                <div style="
                    text-align:center;
                    padding:40px;
                    color:var(--danger);
                    background:#FEF2F2;
                    border-radius:12px;
                    border:1px solid #FEE2E2;
                ">
                    <span class="material-symbols-rounded" style="font-size:var(--icon-size-xl);margin-bottom:8px">error</span>
                    <br>
                    <b>Unable to load this module.</b>
                    <br>
                    ${routeError}
                    <br><br>
                    <button
                        onclick="window.switchView('${targetId}',null)"
                        style="
                            border:1px solid var(--border);
                            background:#fff;
                            border-radius:8px;
                            padding:8px 14px;
                            cursor:pointer;
                            font-weight:600;
                        ">
                        Retry
                    </button>
                </div>
            `;
            const diagnostic = document.createElement('p');
            diagnostic.style.fontSize = '12px';
            diagnostic.textContent = 'Diagnostic: ' + moduleStage + ' · ' + String(error?.name || 'Error') + ' · ' + message.slice(0, 240);
            targetDiv.firstElementChild?.appendChild(diagnostic);
        }

    } else {
        targetDiv.classList.add('active');
    }

    if (targetId === 'view-dashboard' && targetDiv.dataset.loaded === 'true' && targetDiv.classList.contains('active')) {
        window.fetchDashboardData?.();
    }
    syncCareModuleStyles(targetDiv);
    if (targetDiv.classList.contains('active')) window.applyCareModulePermissions(targetDiv);
};

/* -------------------------------------------------------
   BOOTSTRAP
------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
    window.addEventListener('resize', window.updateSidebarCollapseControl);

    document.addEventListener('click', event => {
        if (!event.target.closest('.support-actions')) {
            const supportMenu = document.getElementById('support-menu');
            const supportButton = document.getElementById('support-button');
            supportMenu?.classList.remove('open');
            supportButton?.setAttribute('aria-expanded', 'false');
        }

        if (!event.target.closest('.header-actions')) {
            window.toggleProfileMenu(false);
        }

        if (!event.target.closest('.module-search')) {
            window.toggleModuleSearch(false);
        }
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            document.getElementById('support-menu')?.classList.remove('open');
            document.getElementById('support-button')?.setAttribute('aria-expanded', 'false');
            window.toggleProfileMenu(false);
            window.toggleModuleSearch(false);
        }

    });

    dragElement(
        document.getElementById(
            "calc-popup-container"
        )
    );

    /*
       Load shared components with cache-busting.
       These do NOT render the appointment module.
       modules/crm/appointments/appointments.html is loaded only by switchView().
    */
    window.loadComponent(
        'header-container',
        'components/header.html'
    );

    window.loadComponent(
        'sidebar-container',
        'components/sidebar.html'
    );

    window.loadComponent(
        'bottomnav-container',
        'components/bottomnav.html'
    );

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
        navigator.serviceWorker.register('./sw.js').catch(error => {
            console.error('Service worker registration failed:', error);
        });
    }

    /* If sidebar finishes after authentication, apply role again. */
    setTimeout(
        window.applyRoleVisibility,
        300
    );
    setTimeout(
        window.applyRoleVisibility,
        1000
    );
});
let careRefreshPending = false;
window.hardRefreshApp = async function(){
 const button=document.getElementById('hard-refresh-button');
 if(careRefreshPending||button?.disabled)return;
 if(!navigator.onLine){alert('Connect to the internet before refreshing.');return;}
 careRefreshPending = true;
 let confirmed;
 try {
   try { navigator.vibrate?.([35,45,35]); } catch {}
   const message = 'Refresh app files? You will return to the current module. Unsaved form changes may be lost.';
   confirmed = await (window.careConfirm ? window.careConfirm(message,{title:'Refresh application?',action:'Refresh'}) : Promise.resolve(window.confirm(message)));
 } finally { careRefreshPending = false; }
 if(!confirmed)return;
 careRefreshPending = true;
 if(button){button.disabled=true;button.setAttribute('aria-busy','true');}
 const refreshLoader=window.createCareLoader?.('Refreshing Workspace','module');
 if(refreshLoader){
  const overlay=document.createElement('div');overlay.className='care-startup';
  overlay.append(refreshLoader);document.body.append(overlay);
 }
 try{const reg='serviceWorker' in navigator?await navigator.serviceWorker.getRegistration():null;if(reg)await reg.update();if('caches' in window){const scope=reg?.scope||new URL('./',location.href).href;const prefix='stracare:'+scope+':';const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith(prefix)).map(k=>caches.delete(k)));}}catch(error){console.warn('App cache refresh:',error);}
 const url=new URL(location.href);url.searchParams.set('_refresh',Date.now().toString());history.replaceState(history.state,'',url.href);location.reload();
};

mountPullToRefresh(
    document.getElementById('main-content'),
    document.getElementById('care-pull-refresh'),
    () => window.hardRefreshApp()
);
