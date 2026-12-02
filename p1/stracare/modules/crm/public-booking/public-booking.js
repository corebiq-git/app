import { indianMobileDigits } from '../../../js/indian-phone.mjs';
import '../../../js/corebiq-locale.js';
import { db } from '../../../js/firebase-config.js';
import { addDoc, collection, getDocs, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';

const form = document.getElementById('publicBookingForm');
const branchSelect = document.getElementById('bookingBranch');
const submitButton = document.getElementById('submitBooking');
const submitLabel = document.getElementById('bookingSubmitLabel');
const branchHint = document.getElementById('branchHint');
const notice = document.getElementById('bookingNotice');
const mobileInput = document.getElementById('bookingMobile');
const dateInput = document.getElementById('bookingDate');
const bookingHelp = document.getElementById('bookingHelp');
const datePicker = document.getElementById('bookingCalendar');
const dateTrigger = document.getElementById('bookingDateTrigger');
const dateValue = document.getElementById('bookingDateValue');
const monthLabel = document.getElementById('bookingMonth');
const previousMonth = document.getElementById('bookingPreviousMonth');
const nextMonth = document.getElementById('bookingNextMonth');
const calendarDays = document.getElementById('bookingDays');
const timeInput = document.getElementById('bookingTime');
const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dayFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'UTC' });
let calendarMonth;

const clinicDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

function clinicToday() {
    const parts = clinicDate.formatToParts(new Date());
    const value = type => parts.find(part => part.type === type).value;
    return `${value('year')}-${value('month')}-${value('day')}`;
}

function monthStart(date) {
    return new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
}

function renderCalendar() {
    const today = clinicToday();
    const currentMonth = monthStart(today);
    if (calendarMonth < currentMonth) calendarMonth = currentMonth;
    const year = calendarMonth.getUTCFullYear();
    const month = calendarMonth.getUTCMonth();
    const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    monthLabel.textContent = monthFormat.format(calendarMonth);
    previousMonth.disabled = calendarMonth <= currentMonth;
    const cells = [];

    for (let offset = 0; offset < calendarMonth.getUTCDay(); offset++) {
        const blank = document.createElement('span');
        blank.setAttribute('aria-hidden', 'true');
        cells.push(blank);
    }
    for (let day = 1; day <= count; day++) {
        const dayDate = new Date(Date.UTC(year, month, day));
        const date = dayDate.toISOString().slice(0, 10);
        if (date < today) {
            const blank = document.createElement('span');
            blank.setAttribute('aria-hidden', 'true');
            cells.push(blank);
            continue;
        }
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.date = date;
        button.setAttribute('aria-label', dayFormat.format(dayDate));
        button.setAttribute('aria-pressed', String(date === dateInput.value));
        button.textContent = day;
        cells.push(button);
    }
    calendarDays.replaceChildren(...cells);
}

function moveMonth(offset) {
    calendarMonth = new Date(Date.UTC(calendarMonth.getUTCFullYear(), calendarMonth.getUTCMonth() + offset, 1));
    renderCalendar();
}

datePicker.addEventListener('toggle', () => {
    if (!datePicker.open) return;
    calendarMonth = monthStart(dateInput.value || clinicToday());
    renderCalendar();
});
previousMonth.addEventListener('click', () => moveMonth(-1));
nextMonth.addEventListener('click', () => moveMonth(1));
calendarDays.addEventListener('click', event => {
    const date = event.target.closest('button[data-date]')?.dataset.date;
    if (!date) return;
    if (date < clinicToday()) {
        renderCalendar();
        return;
    }
    dateInput.value = date;
    dateValue.textContent = date.split('-').reverse().join('-');
    datePicker.open = false;
    dateTrigger.focus();
});
datePicker.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !datePicker.open) return;
    event.preventDefault();
    datePicker.open = false;
    dateTrigger.focus();
});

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
        const snapshot = await getDocs(collection(db, 'branches'));
        const names = snapshot.docs.map(branch => branch.data().name)
            .filter(name => typeof name === 'string')
            .map(name => name.trim())
            .filter(name => name.length > 0 && name.length <= 100);
        const branches = [...new Set(names)].sort((a, b) => a.localeCompare(b));
        branchSelect.innerHTML = '<option value="">Select a branch</option>';
        branches.forEach(name => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            branchSelect.appendChild(option);
        });
        const hasBranches = branches.length > 0;
        branchSelect.disabled = !hasBranches;
        submitButton.disabled = !hasBranches;
        bookingHelp.hidden = hasBranches;
        if (hasBranches) {
            branchHint.textContent = 'Select the branch you would like to visit.';
        } else {
            branchSelect.options[0].textContent = 'No branches available';
            branchHint.textContent = 'No booking branches are currently available. Please contact the clinic.';
        }
    } catch (error) {
        console.error('Could not load public booking branches:', error);
        branchSelect.innerHTML = '<option value="">Branches could not be loaded</option>';
        branchSelect.disabled = true;
        submitButton.disabled = true;
        bookingHelp.hidden = false;
        branchHint.textContent = 'Please refresh the page or contact the clinic.';
    }
}
loadBranches();

form.addEventListener('submit', async event => {
    event.preventDefault();
    const today = clinicToday();
    if (submitButton.disabled || !form.reportValidity()) return;

    const name = document.getElementById('bookingName').value.trim();
    const mobile = indianMobileDigits(mobileInput.value);
    const branch = branchSelect.value;
    const date = dateInput.value;
    const time = timeInput.value;
    const notes = document.getElementById('bookingNotes').value.trim();
    if (!date || date < today) {
        datePicker.open = true;
        dateTrigger.focus();
        showNotice('Please choose today or a future date.', true);
        return;
    }
    if (name.length < 2 || !/^\d{10}$/.test(mobile) || !branch || !/^(09:[3-5]\d|1[0-7]:[0-5]\d|18:00)$/.test(time)) {
        showNotice('Please check the patient name, 10-digit mobile, branch, and time between 9:30 AM and 6:00 PM IST.', true);
        return;
    }

    submitButton.disabled = true;
    submitLabel.textContent = 'Sending…';
    try {
        await addDoc(collection(db, 'booking_requests'), {
            name,
            mobile,
            branch,
            date,
            time,
            notes,
            status: 'pending',
            createdAt: serverTimestamp()
        });
        form.reset();
        dateInput.value = '';
        dateValue.textContent = 'Select a date';
        datePicker.open = false;
        showNotice('Your request has been sent. Our team will contact you to confirm your appointment.');
    } catch (error) {
        console.error('Could not submit public appointment request:', error);
        bookingHelp.hidden = false;
        showNotice('We could not send your request. Please try again or contact the clinic.', true);
    } finally {
        submitButton.disabled = false;
        submitLabel.textContent = 'Send booking request';
    }
});
