import { indianMobileDigits } from '../../../js/indian-phone.mjs';
import '../../../js/corebiq-locale.js';
import { app } from '../../../js/firebase-config.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-functions.js';

const functions = getFunctions(app, 'us-central1');
const getPublicBranches = httpsCallable(functions, 'getPublicBranches');
const createPublicBooking = httpsCallable(functions, 'createPublicBooking');

const form = document.getElementById('publicBookingForm');
const branchSelect = document.getElementById('bookingBranch');
const submitButton = document.getElementById('submitBooking');
const submitLabel = document.getElementById('bookingSubmitLabel');
const branchHint = document.getElementById('branchHint');
const notice = document.getElementById('bookingNotice');
const mobileInput = document.getElementById('bookingMobile');

const localToday = () => {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
};
const localTime = () => new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
}).format(new Date());
const bookingDateInput = document.getElementById('bookingDate');
const bookingTimeInput = document.getElementById('bookingTime');
function updateBookingDateLimits() {
    const today = localToday();
    bookingDateInput.min = today;
    bookingTimeInput.min = bookingDateInput.value === today
        ? (localTime() > '09:00' ? localTime() : '09:00')
        : '09:00';
}
updateBookingDateLimits();
bookingDateInput.addEventListener('change', updateBookingDateLimits);

function showNotice(message, isError = false) {
    if (typeof window.careNotice === 'function') {
        notice.textContent = '';
        notice.className = 'notice';
        void window.careNotice(message, isError ? 'error' : 'success');
        return;
    }
    notice.textContent = message;
    notice.className = `notice show ${isError ? 'error' : 'success'}`;
}

mobileInput.addEventListener('input', () => {
    mobileInput.value = indianMobileDigits(mobileInput.value);
});

async function loadBranches() {
    try {
        const { data } = await getPublicBranches();
        const branches = Array.isArray(data.branches) ? [...new Set(data.branches
            .map(name => String(name || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)) : [];
        branchSelect.innerHTML = '<option value="">Select a branch</option>';
        branches.forEach(name => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            branchSelect.appendChild(option);
        });
        if (branches.length) {
            branchSelect.disabled = false;
            submitButton.disabled = false;
            branchHint.textContent = 'Select the branch you would like to visit.';
        } else {
            branchSelect.options[0].textContent = 'No branches available';
            branchHint.textContent = 'No booking branches are currently available. Please contact the clinic.';
        }
    } catch (error) {
        console.error('Could not load public booking branches:', error);
        branchSelect.innerHTML = '<option value="">Branches could not be loaded</option>';
        branchSelect.disabled = true;
        branchHint.textContent = 'Please refresh the page or contact the clinic.';
    }
}
loadBranches();

form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submitButton.disabled || !form.reportValidity()) return;

    const name = document.getElementById('bookingName').value.trim();
    const mobile = mobileInput.value.trim();
    const branch = branchSelect.value;
    const date = document.getElementById('bookingDate').value;
    const time = document.getElementById('bookingTime').value;
    const notes = document.getElementById('bookingNotes').value.trim();
    if (name.length < 2 || !/^\d{10}$/.test(mobile) || !branch || !date || date < localToday() || !time || (date === localToday() && time <= localTime()) || !/^(0[9]|1\d|20):[0-5]\d$|^21:00$/.test(time)) {
        showNotice('Please check the patient name, 10-digit mobile, branch, today or a future date, and time between 9:00 AM and 9:00 PM.', true);
        return;
    }

    submitButton.disabled = true;
    submitLabel.textContent = 'Sending…';
    try {
        await createPublicBooking({
            name,
            mobile,
            branch,
            date,
            time,
            notes
        });
        form.reset();
        updateBookingDateLimits();
        showNotice('Your request has been sent. Our team will contact you to confirm your appointment.');
    } catch (error) {
        console.error('Could not submit public appointment request:', error);
        const code = String(error?.code || '').replace(/^functions\//, '');
        const errorMessage = code === 'resource-exhausted'
            ? 'Too many booking requests were sent recently. Please try again later.'
            : code === 'failed-precondition'
                ? 'That branch or requested time is no longer available. Choose another date, time, or branch.'
                : code === 'invalid-argument'
                    ? 'Please choose a future time and check the name, mobile number, branch, and message.'
                    : 'We could not send your request. Please check your connection and try again.';
        showNotice(errorMessage, true);
    } finally {
        submitButton.disabled = false;
        submitLabel.textContent = 'Send booking request';
    }
});
