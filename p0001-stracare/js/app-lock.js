/* CARE ADMIN optional device-local app lock.
 * A PIN is salted and stretched with PBKDF2. WebAuthn platform assertions are
 * verified locally for user verification; this is not a substitute for Firebase auth.
 */
const STORE_PREFIX = 'care-admin-app-lock:v1:';
const PIN_ITERATIONS = 240000;
let userKey = '';
let config = null;
let unlocked = false;
let modal = null;
let pinFirst = '';
let mode = 'settings';
let busy = false;
let idleTimer;
let lastActivity = 0;
const DEFAULT_MINUTES = 5;
const allowedMinutes = [1, 5, 15, 30, 60];
function timeoutMinutes() { return allowedMinutes.includes(config?.timeoutMinutes) ? config.timeoutMinutes : DEFAULT_MINUTES; }
function sessionKey() { return storageKey() + ':session'; }
function forgetSession() { try { sessionStorage.removeItem(sessionKey()); } catch {} }
function rememberActivity() {
    if (!userKey || !hasLock() || !unlocked) return;
    lastActivity = Date.now();
    try { sessionStorage.setItem(sessionKey(), JSON.stringify({ at: lastActivity, salt: config.salt })); } catch {}
    scheduleIdle();
}
function scheduleIdle() {
    clearTimeout(idleTimer);
    if (!hasLock() || !unlocked) return;
    const left = lastActivity + timeoutMinutes() * 60000 - Date.now();
    if (left <= 0) showLocked();
    else idleTimer = setTimeout(checkIdle, left);
}
function checkIdle() { if (userKey && hasLock() && unlocked) scheduleIdle(); }
function restoreSession() {
    try {
        const s = JSON.parse(sessionStorage.getItem(sessionKey()) || 'null');
        if (s?.salt === config.salt && Number.isFinite(s.at) && s.at <= Date.now() && Date.now() - s.at < timeoutMinutes() * 60000) { lastActivity = s.at; return true; }
    } catch {}
    return false;
}

function storageKey() { return STORE_PREFIX + userKey; }
function readConfig() {
    try { return JSON.parse(localStorage.getItem(storageKey()) || 'null') || {}; }
    catch { return {}; }
}
function saveConfig() { localStorage.setItem(storageKey(), JSON.stringify(config)); }
const digits = value => /^[0-9]{6}$/.test(value);
const bytes = input => new Uint8Array(input);
const enc = input => new TextEncoder().encode(input);
function base64url(value) {
    const array = bytes(value);
    let binary = '';
    for (const value of array) binary += String.fromCharCode(value);
    return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}
function unbase64url(value) {
    const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - value.length % 4) % 4);
    return Uint8Array.from(atob(padded), character => character.charCodeAt(0));
}
function ecdsaDerToRaw(signature) {
    const der = new Uint8Array(signature);
    // WebAuthn uses ASN.1 DER ECDSA signatures. WebCrypto requires 64-byte P1363.
    if (der.length < 8 || der[0] !== 0x30) throw Error('Unsupported authenticator signature.');
    let pos = 1;
    const readLength = () => {
        let count = der[pos++];
        if (count < 128) return count;
        const bytesCount = count & 0x7f;
        if (!bytesCount || bytesCount > 2) throw Error('Invalid signature length.');
        count = 0;
        for (let i = 0; i < bytesCount; i++) count = (count << 8) | der[pos++];
        return count;
    };
    const total = readLength(), end = pos + total;
    if (end !== der.length) throw Error('Invalid signature.');
    const parts = [];
    for (let i = 0; i < 2; i++) {
        if (der[pos++] !== 2) throw Error('Invalid signature.');
        const size = readLength();
        if (!size || pos + size > end) throw Error('Invalid signature.');
        let value = der.slice(pos, pos + size);
        pos += size;
        while (value.length > 32 && value[0] === 0) value = value.slice(1);
        if (value.length > 32) throw Error('Invalid signature.');
        const padded = new Uint8Array(32);
        padded.set(value, 32 - value.length);
        parts.push(padded);
    }
    if (pos !== end) throw Error('Invalid signature.');
    const raw = new Uint8Array(64);
    raw.set(parts[0]);
    raw.set(parts[1], 32);
    return raw;
}
async function rpIdValid(authData) {
    const expected = new Uint8Array(await crypto.subtle.digest('SHA-256', enc(location.hostname)));
    if (authData.length < 37) return false;
    let diff = 0;
    for (let i = 0; i < 32; i++) diff |= authData[i] ^ expected[i];
    return diff === 0;
}
async function pinHash(pin, salt) {
    const key = await crypto.subtle.importKey('raw', enc(pin), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({
        name: 'PBKDF2', salt: unbase64url(salt), iterations: PIN_ITERATIONS, hash: 'SHA-256'
    }, key, 256);
    return base64url(bits);
}
function same(a, b) {
    if (!a || !b || a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
}
function remaining() {
    return Math.max(0, (config?.blockedUntil || 0) - Date.now());
}
async function verifyPin(pin) {
    if (!config?.pinHash || !digits(pin)) return false;
    if (remaining()) throw Error('Too many attempts. Try again after the cooldown.');
    const match = same(await pinHash(pin, config.salt), config.pinHash);
    if (match) {
        config.failures = 0;
        config.blockedUntil = 0;
    } else {
        config.failures = (config.failures || 0) + 1;
        if (config.failures >= 5) {
            config.blockedUntil = Date.now() + (config.failures >= 10 ? 300000 : 60000);
        }
    }
    saveConfig();
    return match;
}
function hasLock() { return Boolean(config?.pinHash); }
function showLocked() {
    if (!hasLock() || !userKey) return;
    unlocked = false;
    clearTimeout(idleTimer);
    forgetSession();
    document.documentElement.classList.add('care-app-locked');
    show('unlock');
}
function releaseLock() {
    unlocked = true;
    rememberActivity();
    document.documentElement.classList.remove('care-app-locked');
    close();
}
function close() {
    if (!modal || (!unlocked && hasLock())) return;
    modal.remove();
    modal = null;
    pinFirst = '';
}
function message(value, error = true) {
    const field = modal?.querySelector('#care-lock-message');
    if (!field) return;
    field.textContent = value;
    field.classList.toggle('is-error', error);
    field.hidden = !value;
}
function rowButton(label, id, icon, description = '') {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'care-lock-option';
    button.dataset.action = id;
    const symbol = document.createElement('span');
    symbol.className = 'material-symbols-rounded';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = icon;
    const text = document.createElement('span');
    text.className = 'care-lock-option-text';
    const title = document.createElement('strong');
    title.textContent = label;
    text.append(title);
    if (description) {
        const detail = document.createElement('small');
        detail.textContent = description;
        text.append(detail);
    }
    button.append(symbol, text);
    return button;
}
function show(nextMode) {
    if (!userKey) return;
    mode = nextMode;
    modal?.remove();
    modal = document.createElement('div');
    modal.id = 'care-app-lock-overlay';
    modal.className = 'care-lock-backdrop';
    modal.setAttribute('role', 'presentation');
    const panel = document.createElement('section');
    panel.className = 'care-lock-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', nextMode === 'unlock' ? 'Unlock Care Administration' : 'App lock settings');
    panel.innerHTML = '<div class="care-lock-icon material-symbols-rounded" aria-hidden="true">lock</div><h2 id="care-lock-heading"></h2><p class="care-lock-description" id="care-lock-description"></p><div id="care-lock-content"></div><p id="care-lock-message" role="status" aria-live="polite" hidden></p><div class="care-lock-bottom" id="care-lock-bottom"></div>';
    modal.append(panel);
    document.body.append(modal);
    const heading = panel.querySelector('#care-lock-heading');
    const description = panel.querySelector('#care-lock-description');
    const area = panel.querySelector('#care-lock-content');
    const bottom = panel.querySelector('#care-lock-bottom');
    const button = (label, action, primary = false) => {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = 'care-lock-button' + (primary ? ' is-primary' : '');
        element.textContent = label;
        element.dataset.action = action;
        return element;
    };
    if (nextMode === 'settings') {
        heading.textContent = 'App Lock';
        description.textContent = 'Protect this device when returning to Care Administration.';
        area.append(rowButton(hasLock() ? 'Change security PIN' : 'Set 6-digit PIN', 'setup', 'pin', hasLock() ? 'Verify current PIN to change it' : 'Create your app lock PIN'));
        const bio = rowButton(config?.credentialId ? 'Disable biometrics' : 'Enable device biometrics', 'biometric', 'fingerprint',
            config?.credentialId ? 'Device authentication is enabled' : 'Requires PIN and supported device authentication');
        if (!hasLock()) bio.disabled = true;
        area.append(bio);
        if (hasLock()) {
            const label = document.createElement('label');
            label.className = 'care-lock-option';
            label.textContent = 'Auto-lock after inactivity';
            const select = document.createElement('select');
            select.setAttribute('aria-label', 'Auto-lock after inactivity');
            for (const minutes of allowedMinutes) {
                const option = document.createElement('option');
                option.value = String(minutes);
                option.textContent = minutes + ' min';
                option.selected = minutes === timeoutMinutes();
                select.append(option);
            }
            select.addEventListener('change', () => {
                if (!unlocked || !allowedMinutes.includes(Number(select.value))) return;
                config.timeoutMinutes = Number(select.value);
                saveConfig();
                rememberActivity();
            });
            label.append(select);
            area.append(label);
            area.append(rowButton('Lock now', 'lock', 'lock_clock', 'Require PIN or device authentication now'));
            area.append(rowButton('Remove App Lock', 'remove', 'lock_open', 'Verify PIN first'));
        }
        bottom.append(button('Done', 'close'));
    } else if (nextMode === 'unlock') {
        heading.textContent = 'Care Administration locked';
        description.textContent = 'Enter your 6-digit PIN to continue.';
        pinForm(area, 'Unlock', 'unlock-pin');
        if (config?.credentialId) bottom.append(button('Use device biometrics', 'verify-biometric', true));
        bottom.append(button('Sign out / Forgot PIN', 'signout'));
    } else {
        const descriptions = {
            setup: ['Set security PIN', 'Create a 6-digit PIN for this device.'],
            confirm: ['Confirm your PIN', 'Enter the same PIN once more.'],
            verifyChange: ['Verify existing PIN', 'Enter your current PIN before changing it.'],
            remove: ['Remove App Lock', 'Confirm your current PIN to disable this device lock.']
        };
        [heading.textContent, description.textContent] = descriptions[nextMode];
        pinForm(area, 'Continue', nextMode + '-pin');
        bottom.append(button('Back', hasLock() && !unlocked ? 'unlock' : 'settings'));
    }
    modal.addEventListener('click', onClick);
    modal.addEventListener('submit', onSubmit);
    modal.querySelector('input')?.focus();
}
function pinForm(parent, label, action) {
    const form = document.createElement('form');
    form.className = 'care-lock-form';
    form.dataset.action = action;
    const input = document.createElement('input');
    input.className = 'care-lock-pin';
    input.type = 'password';
    input.inputMode = 'numeric';
    input.pattern = '[0-9]{6}';
    input.maxLength = 6;
    input.minLength = 6;
    input.required = true;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Six-digit security PIN');
    input.placeholder = '••••••';
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'care-lock-button is-primary';
    submit.textContent = label;
    form.append(input, submit);
    parent.append(form);
}
async function onSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const action = event.target.dataset.action;
    const pin = event.target.querySelector('input')?.value || '';
    if (!digits(pin)) { message('Enter exactly six digits.'); return; }
    busy = true;
    try {
        if (action === 'setup-pin') {
            pinFirst = pin;
            show('confirm');
        } else if (action === 'confirm-pin') {
            if (pin !== pinFirst) {
                pinFirst = '';
                show('setup');
                message('PINs did not match. Try again.');
            } else {
                const salt = base64url(crypto.getRandomValues(new Uint8Array(16)));
                config = { salt, pinHash: await pinHash(pin, salt), failures: 0, blockedUntil: 0, timeoutMinutes: timeoutMinutes() };
                saveConfig();
                pinFirst = '';
                unlocked = true;
                rememberActivity();
                show('settings');
                message('Your security PIN is enabled.', false);
            }
        } else if (action === 'verifyChange-pin') {
            if (await verifyPin(pin)) { show('setup'); }
            else message(remaining() ? 'Too many attempts. Try again later.' : 'Incorrect PIN.');
        } else if (action === 'remove-pin') {
            if (await verifyPin(pin)) {
                forgetSession();
                clearTimeout(idleTimer);
                localStorage.removeItem(storageKey());
                config = {};
                unlocked = true;
                document.documentElement.classList.remove('care-app-locked');
                show('settings');
                message('App Lock removed.', false);
            } else message(remaining() ? 'Too many attempts. Try again later.' : 'Incorrect PIN.');
        } else if (action === 'unlock-pin') {
            if (await verifyPin(pin)) releaseLock();
            else message(remaining() ? 'Too many attempts. Try again later.' : 'Incorrect PIN.');
        }
    } catch (error) { message(error.message || 'Unable to verify PIN.'); }
    finally { busy = false; }
}
function platformSupported() {
    return Boolean(window.PublicKeyCredential && navigator.credentials?.create && navigator.credentials?.get && crypto?.subtle);
}
async function platformAvailable() {
    if (!platformSupported()) return false;
    try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
    catch { return false; }
}
async function enrollBiometric() {
    if (!await platformAvailable()) throw Error('Device biometrics are unavailable in this browser or Android WebView.');
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const credential = await navigator.credentials.create({
        publicKey: {
            challenge, rp: { name: 'CARE ADMIN' },
            user: { id: enc(userKey), name: 'Care Admin device user', displayName: 'Care Admin' },
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
            authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
            timeout: 60000, attestation: 'none'
        }
    });
    const publicKey = credential?.response?.getPublicKey?.();
    if (!publicKey || credential.response.getPublicKeyAlgorithm?.() !== -7) {
        throw Error('This device cannot provide a verifiable biometric credential.');
    }
    // Ensure registration really involved user verification.
    const authData = new Uint8Array(credential.response.getAuthenticatorData?.() || []);
    const clientData = JSON.parse(new TextDecoder().decode(credential.response.clientDataJSON));
    if (clientData.type !== 'webauthn.create' || clientData.origin !== location.origin ||
        clientData.challenge !== base64url(challenge) || !await rpIdValid(authData) || !(authData[32] & 4)) {
        throw Error('Device enrollment verification failed.');
    }
    config.credentialId = base64url(credential.rawId);
    config.credentialKey = base64url(publicKey);
    saveConfig();
}
async function verifyBiometric() {
    if (!config?.credentialId || !config?.credentialKey) return false;
    if (remaining()) throw Error('Too many PIN attempts. Try again after the cooldown.');
    if (!await platformAvailable()) throw Error('Device authentication is unavailable. Use your PIN.');
    const challenge = crypto.getRandomValues(new Uint8Array(32));
    const credential = await navigator.credentials.get({
        publicKey: {
            challenge, allowCredentials: [{ type: 'public-key', id: unbase64url(config.credentialId) }],
            userVerification: 'required', timeout: 60000
        }
    });
    if (!credential || base64url(credential.rawId) !== config.credentialId) return false;
    const data = JSON.parse(new TextDecoder().decode(credential.response.clientDataJSON));
    if (data.type !== 'webauthn.get' || data.origin !== location.origin || data.challenge !== base64url(challenge)) return false;
    const authData = new Uint8Array(credential.response.authenticatorData);
    if (!await rpIdValid(authData) || !(authData[32] & 4)) return false;
    const clientHash = new Uint8Array(await crypto.subtle.digest('SHA-256', credential.response.clientDataJSON));
    const signed = new Uint8Array(authData.length + clientHash.length);
    signed.set(authData);
    signed.set(clientHash, authData.length);
    const key = await crypto.subtle.importKey('spki', unbase64url(config.credentialKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    return crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, ecdsaDerToRaw(credential.response.signature), signed);
}
async function onClick(event) {
    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action || busy) return;
    busy = true;
    try {
        if (action === 'close') close();
        if (action === 'back') show(hasLock() && !unlocked ? 'unlock' : 'settings');
        if (action === 'settings') show('settings');
        if (action === 'setup') show(hasLock() ? 'verifyChange' : 'setup');
        if (action === 'remove') show('remove');
        if (action === 'lock') showLocked();
        if (action === 'unlock') show('unlock');
        if (action === 'biometric') {
            if (config.credentialId) {
                delete config.credentialId;
                delete config.credentialKey;
                saveConfig();
                show('settings');
                message('Device biometrics disabled.', false);
            } else {
                await enrollBiometric();
                show('settings');
                message('Device authentication enabled.', false);
            }
        }
        if (action === 'verify-biometric') {
            if (await verifyBiometric()) releaseLock();
            else message('Device verification failed. Use your PIN.');
        }
        if (action === 'signout') {
            await window.handleLogout?.();
        }
    } catch (error) {
        message(error?.name === 'NotAllowedError' ? 'Device authentication cancelled. Use your PIN.' : error.message || 'Authentication could not be completed.');
    } finally { busy = false; }
}
// A tab-scoped session survives reloads but normally ends when the tab closes.
// Check elapsed wall time on resume because mobile browsers suspend timers.
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkIdle(); });
window.addEventListener('pageshow', checkIdle);
for (const event of ['pointerdown', 'keydown', 'touchstart', 'wheel']) {
    document.addEventListener(event, () => {
        if (!userKey || !hasLock() || !unlocked || document.hidden) return;
        if (Date.now() - lastActivity >= timeoutMinutes() * 60000) { showLocked(); return; }
        rememberActivity();
    }, { capture: true, passive: true });
}
window.addEventListener('keydown', event => {
    if (!modal) return;
    if (event.key === 'Escape') {
        if (hasLock() && !unlocked) { event.preventDefault(); return; }
        close();
    }
    if (event.key === 'Tab') {
        const focusable = [...modal.querySelectorAll('button:not(:disabled),input:not(:disabled)')];
        if (!focusable.length) return;
        if (event.shiftKey && document.activeElement === focusable[0]) {
            event.preventDefault(); focusable[focusable.length - 1].focus();
        } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
            event.preventDefault(); focusable[0].focus();
        }
    }
}, true);
export function initCareAppLock(uid) {
    userKey = String(uid || '');
    config = readConfig();
    unlocked = !hasLock() || restoreSession();
    if (!unlocked) showLocked();
    else if (hasLock()) scheduleIdle();
    return hasLock();
}
export function clearCareAppLockSession() {
    clearTimeout(idleTimer);
    if (userKey) forgetSession();
    userKey = '';
    config = null;
    unlocked = false;
    modal?.remove();
    modal = null;
    document.documentElement.classList.remove('care-app-locked');
}
export function openCareAppLockSettings() {
    if (!userKey || !unlocked) return;
    show('settings');
}
window.openCareAppLockSettings = openCareAppLockSettings;
