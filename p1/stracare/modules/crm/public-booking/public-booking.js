import { indianMobileDigits } from '../../../js/indian-phone.mjs';
import '../../../js/corebiq-locale.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-functions.js';
const bookingApp = getApps().find(a=>a.name==='care-public-booking') || initializeApp({apiKey:'AIzaSyD2ekpdv6XH-gr-554EElnuYak4qJGMoas',projectId:'cmp0001-stracare',appId:'1:749447165602:web:226a94d5c2abe61d5cc9fb'},'care-public-booking');
const functions=getFunctions(bookingApp,'us-central1');
const createPublicBooking=httpsCallable(functions,'createPublicBooking',{timeout:25000});
const getPublicBranches=httpsCallable(functions,'getPublicBranches',{timeout:15000});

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
const notesInput = document.getElementById('bookingNotes');
const homeCareLocation = document.getElementById('homeCareLocation');
const useLocation = document.getElementById('useHomeCareLocation');
const removeLocation = document.getElementById('removeHomeCareLocation');
const locationStatus = document.getElementById('homeCareLocationStatus');
const notesLimit = notesInput.maxLength;
let locationRequest = 0;
let locationNote = '';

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
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = day;
        button.setAttribute('aria-label', dayFormat.format(dayDate));
        button.disabled = date < today;
        if (!button.disabled) {
            button.dataset.date = date;
            button.setAttribute('aria-pressed', String(date === dateInput.value));
        }
        if (date === today) button.setAttribute('aria-current', 'date');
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

const bookableBranches = new Set();
branchSelect.disabled = submitButton.disabled = true;
branchHint.textContent='Loading available branches…';
getPublicBranches().then(({data})=>{
    for(const name of (Array.isArray(data?.branches)?data.branches:[])){
        if(typeof name!=='string'||!name.trim()||bookableBranches.has(name))continue;
        bookableBranches.add(name);
        const option=document.createElement('option');option.value=name;option.textContent=name;branchSelect.appendChild(option);
    }
    branchSelect.options[0].textContent=bookableBranches.size?'Select a branch':'No branches available';
    branchSelect.disabled=submitButton.disabled=!bookableBranches.size;
    bookingHelp.hidden=!!bookableBranches.size;
    branchHint.textContent=bookableBranches.size?'Choose a branch or Home Care.':'Contact the clinic.';
}).catch(()=>{branchHint.textContent='Could not load branches. Refresh or contact the clinic.';bookingHelp.hidden=false;});

function clearHomeCareLocation() {
    locationRequest++;
    locationNote = '';
    locationStatus.textContent = '';
    useLocation.disabled = false;
    removeLocation.hidden = true;
}

function updateHomeCareLocation() {
    homeCareLocation.hidden = branchSelect.value !== 'Home Care';
    clearHomeCareLocation();
}

branchSelect.addEventListener('change', updateHomeCareLocation);
updateHomeCareLocation();
removeLocation.addEventListener('click', () => {
    clearHomeCareLocation();
    useLocation.focus();
});

useLocation.addEventListener('click', () => {
    if (branchSelect.value !== 'Home Care') return;
    if (!navigator.geolocation) {
        locationStatus.textContent = 'Location is unavailable in this browser. Enter the visit address in the message.';
        return;
    }
    const request = ++locationRequest;
    useLocation.disabled = true;
    removeLocation.hidden = false;
    locationStatus.textContent = 'Getting your location…';

    navigator.geolocation.getCurrentPosition(({ coords }) => {
        if (request !== locationRequest) return;
        const coordinates = `${coords.latitude.toFixed(6)},${coords.longitude.toFixed(6)}`;
        locationNote = `Home visit location: https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(coordinates)}`;
        locationStatus.textContent = 'Location added. It will be sent with your booking request.';
        useLocation.disabled = false;
    }, () => {
        if (request !== locationRequest) return;
        locationStatus.textContent = locationNote
            ? 'Could not update the location. The previously attached location is still included.'
            : 'Could not get your location. Enter the visit address in the message.';
        useLocation.disabled = false;
        removeLocation.hidden = !locationNote;
    }, { enableHighAccuracy: true, timeout: 12000 });
});

form.addEventListener('submit', async event => {
    event.preventDefault();
    const today = clinicToday();
    if (submitButton.disabled || !form.reportValidity()) return;

    const name = document.getElementById('bookingName').value.trim();
    const mobile = indianMobileDigits(mobileInput.value);
    const branch = branchSelect.value;
    const date = dateInput.value;
    const time = timeInput.value;
    const message = notesInput.value.trim();
    const attachedLocation = branch === 'Home Care' ? locationNote : '';
    const notes = [message, attachedLocation].filter(Boolean).join('\n\n');
    if (!date || date < today) {
        datePicker.open = true;
        dateTrigger.focus();
        showNotice('Please choose today or a future date.', true);
        return;
    }
    if (name.length < 2 || !/^\d{10}$/.test(mobile) || !bookableBranches.has(branch) || !/^(09:[3-5]\d|1[0-7]:[0-5]\d|18:00)$/.test(time)) {
        showNotice('Please check the patient name, 10-digit mobile, branch, and time between 9:30 AM and 6:00 PM IST.', true);
        return;
    }

    if (branch === 'Home Care' && useLocation.disabled) {
        showNotice('Wait for the location check to finish or tap Remove location to continue.', true);
        return;
    }
    if (notes.length > notesLimit) {
        const messageLimit = notesLimit - (attachedLocation ? attachedLocation.length + 2 : 0);
        showNotice(`Please shorten your message to ${messageLimit} characters.`, true);
        return;
    }

    submitButton.disabled = true;
    submitLabel.textContent = 'Sending…';
    try {
        const result=await createPublicBooking({name,mobile,branch,date,time,notes:branch==='Home Care'?'':notes,homeCareAddress:branch==='Home Care'?notes:''});
        const reference=result?.data?.id;
        if(!reference)throw new Error('Missing booking confirmation');
        form.reset();
        updateHomeCareLocation();
        dateInput.value = '';
        dateValue.textContent = 'Select a date';
        datePicker.open = false;
        showNotice('Your request has been sent. Reference ID: '+reference+'. Our team will contact you to confirm your appointment.');
    } catch (error) {
        console.error('Could not submit public appointment request:', error);
        bookingHelp.hidden = false;
        showNotice('Booking could not be confirmed. Contact the clinic to check whether it was received before retrying. '+(error.code==='functions/invalid-argument'?'Check your date, time and Home Care address.':''), true);
    } finally {
        submitButton.disabled = false;
        submitLabel.textContent = 'Send booking request';
    }
});
