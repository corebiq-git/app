import { formatDisplayDate } from './date-utils.js';

export function mountCareDates(root) {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    for (const input of root.querySelectorAll('input[type="date"]')) {
        if (input.closest('.care-date-display,.apt-date-display') || input.parentElement?.querySelector(':scope > span[style*="pointer-events:none"]')) continue;
        const wrapper = document.createElement('span');
        wrapper.className = 'care-date-display';
        const label = document.createElement('span');
        label.className = 'care-date-text';
        label.setAttribute('aria-hidden', 'true');
        input.before(wrapper);
        wrapper.append(input, label);
        const refresh = () => { label.textContent = formatDisplayDate(input.value) || 'dd-mm-yyyy'; };
        if (descriptor?.get && descriptor?.set && !Object.hasOwn(input, 'value')) {
            Object.defineProperty(input, 'value', {
                configurable: true,
                get() { return descriptor.get.call(this); },
                set(value) { descriptor.set.call(this, value); refresh(); }
            });
        }
        input.addEventListener('input', refresh);
        input.addEventListener('change', refresh);
        input.form?.addEventListener('reset', () => queueMicrotask(refresh));
        refresh();
    }
}
