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

dateInput.min = clinicToday();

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
    dateInput.min = today;
    if (submitButton.disabled || !form.reportValidity()) return;

    const name = document.getElementById('bookingName').value.trim();
    const mobile = indianMobileDigits(mobileInput.value);
    const branch = branchSelect.value;
    const date = dateInput.value;
    const time = document.getElementById('bookingTime').value;
    const notes = document.getElementById('bookingNotes').value.trim();
    if (name.length < 2 || !/^\d{10}$/.test(mobile) || !branch || date < today || !time || !/^(0[9]|1\d|20):[0-5]\d$|^21:00$/.test(time)) {
        showNotice('Please check the patient name, 10-digit mobile, branch, date (today or later), and time between 9:00 AM and 9:00 PM IST.', true);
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
        dateInput.min = clinicToday();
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
