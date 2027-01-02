import { formatDisplayDate, normalizeDateKey } from '../../js/date-utils.js';
import { readBranches, readEmployees, sharedRead } from '../../js/firebase-reads.js';
import { normalizePatientName } from '../../js/patient-search.mjs';
import { auth, db } from '../../js/firebase-config.js';
import { reserveNextDocumentIds } from '../../js/document-ids.js';
import { doc, getDoc, collection, getDocs, query, where, limit, runTransaction, setDoc } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';


// Share concurrent reads only; never retain stale financial or patient snapshots.
function sharedDashboardRead(key, loader) {
    return sharedRead(['dashboard', key], loader);
}

window.selectedDashboardDate = window.getLocalDateString();

function dashboardDateFromKey(dateKey) {
    const [year, month, day] = dateKey.split('-').map(Number);
    return new Date(year, month - 1, day);
}

function renderDashboardWeek() {
    const selectedDate = dashboardDateFromKey(window.selectedDashboardDate);
    const weekStart = new Date(selectedDate);
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const label = document.getElementById('dashboardWeekLabel');
    const days = document.getElementById('dashboardWeekDays');
    if (!label || !days) return;

    const dateLabel = formatDisplayDate;
    const startYear = String(weekStart.getFullYear()).slice(-2);
    const endYear = String(weekEnd.getFullYear()).slice(-2);
    if (weekStart.getFullYear() === weekEnd.getFullYear()) {
        const sameMonth = weekStart.getMonth() === weekEnd.getMonth();
        label.textContent = sameMonth
            ? `${weekStart.getDate()}–${weekEnd.getDate()} ${weekEnd.toLocaleDateString('en-IN', { month: 'short' })} '${endYear}`
            : `${dateLabel(weekStart)}–${dateLabel(weekEnd)} '${endYear}`;
    } else {
        label.textContent = `${dateLabel(weekStart)} '${startYear}–${dateLabel(weekEnd)} '${endYear}`;
    }
    days.replaceChildren();
    for (let index = 0; index < 7; index++) {
        const date = new Date(weekStart);
        date.setDate(weekStart.getDate() + index);
        const dateKey = window.getLocalDateString(date);
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'dashboard-week-day';
        if (dateKey === window.getLocalDateString()) button.classList.add('dashboard-week-day-today');
        button.setAttribute('aria-pressed', String(dateKey === window.selectedDashboardDate));
        button.setAttribute('aria-label', date.toLocaleDateString('en-IN', {
            weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
        }));
        const dayName = document.createElement('span');
        dayName.className = 'dashboard-week-day-name';
        dayName.textContent = date.toLocaleDateString('en-IN', { weekday: 'short' });
        const dayNumber = document.createElement('span');
        dayNumber.className = 'dashboard-week-day-number';
        dayNumber.textContent = String(date.getDate());
        button.append(dayName, dayNumber);
        button.addEventListener('click', () => {
            window.selectedDashboardDate = dateKey;
            renderDashboardWeek();
            window.fetchDashboardData();
        });
        days.appendChild(button);
    }
}

document.getElementById('dashboardPreviousWeek')?.addEventListener('click', () => {
    const date = dashboardDateFromKey(window.selectedDashboardDate);
    date.setDate(date.getDate() - 7);
    window.selectedDashboardDate = window.getLocalDateString(date);
    renderDashboardWeek();
    window.fetchDashboardData();
});
document.getElementById('dashboardNextWeek')?.addEventListener('click', () => {
    const date = dashboardDateFromKey(window.selectedDashboardDate);
    date.setDate(date.getDate() + 7);
    window.selectedDashboardDate = window.getLocalDateString(date);
    renderDashboardWeek();
    window.fetchDashboardData();
});
document.getElementById('dashboardCurrentWeek')?.addEventListener('click', () => {
    window.selectedDashboardDate = window.getLocalDateString();
    renderDashboardWeek();
    window.fetchDashboardData();
});
renderDashboardWeek();

const dashboardEscapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
}[character]));
let dashboardEmployees = [];
let dashboardTherapists = [];

function dashboardFillSelect(select, records, placeholder) {
    select.innerHTML = `<option value="">${dashboardEscapeHtml(placeholder)}</option>`;
    records.forEach(record => {
        const option = document.createElement('option');
        option.value = record.id;
        option.textContent = record.name;
        if (record.type) option.dataset.type = record.type;
        if (record.branch) option.dataset.branch = record.branch;
        select.appendChild(option);
    });
}

function dashboardEmployeeIds(employee) {
    return new Set([employee.id, ...(employee.legacyIds || [])].filter(Boolean).map(String));
}

function dashboardAttendanceEmployeeKey(data, employees = dashboardEmployees) {
    const candidates = employees.filter(candidate =>
        String(candidate.type || '').toLowerCase() === String(data.empType || '').toLowerCase()
        && (!data.branch || candidate.branch === data.branch)
    );
    const employee = candidates.find(candidate =>
        dashboardEmployeeIds(candidate).has(String(data.empId || ''))
    ) || (() => {
        const name = String(data.empName || '').trim().toLocaleLowerCase();
        const matches = name
            ? candidates.filter(candidate => String(candidate.name || '').trim().toLocaleLowerCase() === name)
            : [];
        return matches.length === 1 ? matches[0] : null;
    })();
    return `${data.empType || ''}:${employee?.id || data.empId || ''}:${data.date || ''}`;
}

function dashboardAttendanceMatchesEmployee(records, employee) {
    const matchesById = records.filter(record =>
        String(record.data().empType || '').toLowerCase() === employee.type.toLowerCase()
        && dashboardEmployeeIds(employee).has(String(record.data().empId || ''))
    );
    if (matchesById.length) return matchesById[0];

    const matchingNames = records.filter(record =>
        String(record.data().empType || '').toLowerCase() === employee.type.toLowerCase()
        && String(record.data().empName || '').trim().toLocaleLowerCase() === employee.name.trim().toLocaleLowerCase()
    );
    return matchingNames.length === 1 ? matchingNames[0] : null;
}

function refreshDashboardEntryDirectories() {
    const attendanceBranch = document.getElementById('dashboardAttendanceBranch').value;
    const appointmentBranch = document.getElementById('dashboardAppointmentBranch').value;
    const employees = dashboardEmployees.filter(employee => !attendanceBranch || employee.branch === attendanceBranch);
    const therapists = dashboardTherapists.filter(therapist => !appointmentBranch || therapist.branch === appointmentBranch);
    dashboardFillSelect(document.getElementById('dashboardAttendanceEmployee'), employees, 'Select staff or therapist');
    dashboardFillSelect(document.getElementById('dashboardAppointmentTherapist'), therapists, 'Select therapist');
}

window.loadDashboardEntryOptions = async function() {
    const isAdmin = window.currentUser?.role === 'admin';
    const branch = window.currentUser?.branch || '';
    const branchSelects = [
        document.getElementById('dashboardAttendanceBranch'),
        document.getElementById('dashboardAppointmentBranch')
    ];
    const branchesRequest = isAdmin
        ? readBranches()
        : Promise.resolve(null);
    const [branchesSnapshot, staffSnapshot, therapistsSnapshot] = await Promise.all([
        branchesRequest,
        readEmployees('staff', isAdmin, branch),
        readEmployees('therapists', isAdmin, branch)
    ]);
    const branches = isAdmin
        ? [...new Set(branchesSnapshot.docs.map(item => item.data().name).filter(Boolean))].sort()
        : [branch];

    branchSelects.forEach(select => {
        select.innerHTML = '';
        if (isAdmin) {
            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = 'Select branch';
            select.appendChild(placeholder);
        }
        branches.forEach(name => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            select.appendChild(option);
        });
        if (!isAdmin) {
            select.value = branch;
            select.disabled = true;
        }
    });

    dashboardEmployees = [
        ...staffSnapshot.docs.map(item => ({
            id: item.id,
            legacyIds: [item.data().id, item.data().empId],
            name: item.data().name || 'Unnamed staff',
            type: 'Staff',
            branch: item.data().branch || ''
        })),
        ...therapistsSnapshot.docs.map(item => ({
            id: item.id,
            legacyIds: [item.data().id, item.data().therapistId],
            name: item.data().name || 'Unnamed therapist',
            type: 'Therapist',
            branch: item.data().branch || ''
        }))
    ].sort((a, b) => a.name.localeCompare(b.name));
    dashboardTherapists = therapistsSnapshot.docs.map(item => ({
        id: item.id,
        legacyIds: [item.data().id, item.data().therapistId],
        name: item.data().name || 'Unnamed therapist',
        branch: item.data().branch || ''
    })).sort((a, b) => a.name.localeCompare(b.name));
    refreshDashboardEntryDirectories();
};

function setDashboardFeedback(id, message, state = '') {
    const feedback = document.getElementById(id);
    feedback.textContent = message;
    feedback.className = `dashboard-entry-feedback${state ? ` ${state}` : ''}`;
}

window.saveDashboardAttendance = async function(event) {
    event.preventDefault();
    const form = document.getElementById('dashboardAttendanceForm');
    const button = document.getElementById('dashboardAttendanceSubmit');
    if (button.disabled) return;
    const employeeSelect = document.getElementById('dashboardAttendanceEmployee');
    const employee = dashboardEmployees.find(item => item.id === employeeSelect.value && item.type === employeeSelect.selectedOptions[0]?.dataset.type);
    const branch = window.currentUser?.role === 'admin'
        ? document.getElementById('dashboardAttendanceBranch').value
        : window.currentUser?.branch;
    const date = document.getElementById('dashboardAttendanceDate').value;
    if (!employee || !branch || !date) {
        setDashboardFeedback('dashboardAttendanceFeedback', 'Select an employee, branch, and date.', 'error');
        return;
    }

    button.disabled = true;
    button.textContent = 'Saving...';
    setDashboardFeedback('dashboardAttendanceFeedback', '');
    try {
        const attendanceQuery = await getDocs(query(
            collection(db, 'daily_attendance'),
            where('branch', '==', branch),
            where('date', '==', date)
        ));
        const existingAttendance = dashboardAttendanceMatchesEmployee(attendanceQuery.docs, employee);
        const attendanceId = existingAttendance?.id || (
            await reserveNextDocumentIds(db, 'daily_attendance', 'ATT', 1, window.currentUser?.role === 'admin')
        )[0];
        const attendanceRef = doc(db, 'daily_attendance', attendanceId);
        await setDoc(attendanceRef, {
            id: attendanceId,
            date,
            empId: employee.id,
            empName: employee.name,
            empType: employee.type,
            branch,
            status: document.getElementById('dashboardAttendanceStatus').value,
            notes: document.getElementById('dashboardAttendanceNotes').value.trim(),
            updatedAt: new Date(),
            createdAt: existingAttendance?.data().createdAt || new Date()
        }, { merge: true });
        form.reset();
        document.getElementById('dashboardAttendanceDate').value = window.getLocalDateString();
        if (window.currentUser?.role !== 'admin') document.getElementById('dashboardAttendanceBranch').value = window.currentUser.branch;
        refreshDashboardEntryDirectories();
        setDashboardFeedback('dashboardAttendanceFeedback', 'Attendance saved.', 'success');
        await window.fetchDashboardData();
    } catch (error) {
        console.error('Dashboard attendance save failed:', error);
        setDashboardFeedback('dashboardAttendanceFeedback', 'Could not save attendance. Check your access and try again.', 'error');
    } finally {
        button.disabled = false;
        button.textContent = 'Save Attendance';
    }
};

window.saveDashboardAppointment = async function(event) {
    event.preventDefault();
    const form = document.getElementById('dashboardAppointmentForm');
    const button = document.getElementById('dashboardAppointmentSubmit');
    if (button.disabled) return;
    const mobile = document.getElementById('dashboardAppointmentMobile').value.trim();
    const name = document.getElementById('dashboardAppointmentName').value.trim();
    const date = document.getElementById('dashboardAppointmentDate').value;
    const time = document.getElementById('dashboardAppointmentTime').value;
    const branch = window.currentUser?.role === 'admin'
        ? document.getElementById('dashboardAppointmentBranch').value
        : window.currentUser?.branch;
    const therapist = document.getElementById('dashboardAppointmentTherapist').selectedOptions[0]?.textContent || '';
    if (!/^\d{10}$/.test(mobile) || !name || !date || !branch || !therapist || !/^(0[9]|1\d|20):[0-5]\d$|^21:00$/.test(time)) {
        setDashboardFeedback('dashboardAppointmentFeedback', 'Enter valid patient details, branch, therapist, date, and a time between 9 AM and 9 PM.', 'error');
        return;
    }

    button.disabled = true;
    button.textContent = 'Saving...';
    setDashboardFeedback('dashboardAppointmentFeedback', '');
    const appointment = {
        mobile, name, age: '', gender: '', category: 'Normal', location: '', patientNotes: '',
        branch, date, time, previousDate: '', previousTime: '', duration: '',
        sessionsPerDay: '', therapist, status: 'Pending', fee: 0, advance: 0,
        balance: 0, prevDues: 0, notes: '', paymentMode: 'Cash',
        paymentReference: '', paymentRemarks: '', createdAt: new Date(), updatedAt: new Date()
    };
    try {
        const matchingAppointments = await getDocs(query(
            collection(db, 'appointments'),
            where('branch', '==', branch),
            where('date', '==', date),
            where('time', '==', time),
            where('therapist', '==', therapist),
            where('mobile', '==', mobile)
        ));
        if (matchingAppointments.docs.some(item => String(item.data().status || '').toLowerCase() !== 'cancelled')) {
            throw new Error('An appointment already exists for this patient, therapist, branch, date, and time.');
        }

        const patientMatches = await getDocs(query(
            collection(db, 'patients'),
            where('mobile', '==', mobile),
            where('branch', '==', branch),
            limit(1)
        ));
        const [appointmentId] = await reserveNextDocumentIds(
            db, 'appointments', 'APT', 1, window.currentUser?.role === 'admin'
        );
        appointment.id = appointmentId;
        const patientId = patientMatches.empty
            ? (await reserveNextDocumentIds(db, 'patients', 'PAT', 1, window.currentUser?.role === 'admin'))[0]
            : null;
        const patientRef = patientId ? doc(db, 'patients', patientId) : null;
        const appointmentRef = doc(db, 'appointments', appointmentId);
        await runTransaction(db, async transaction => {
            const appointmentSnapshot = await transaction.get(appointmentRef);
            if (appointmentSnapshot.exists() && String(appointmentSnapshot.data().status || '').toLowerCase() !== 'cancelled') {
                throw new Error('An appointment already exists for this patient, therapist, branch, date, and time.');
            }
            const patientSnapshot = patientRef ? await transaction.get(patientRef) : null;
            transaction.set(appointmentRef, appointment);
            if (patientRef && patientSnapshot && !patientSnapshot.exists()) {
                transaction.set(patientRef, {
                    id: patientId,
                    patientId,
                    mobile,
                    name,
                    nameSearch: normalizePatientName(name),
                    category: 'Normal',
                    branch,
                    location: '',
                    notes: '',
                    createdAt: new Date()
                });
            }
        });
        form.reset();
        document.getElementById('dashboardAppointmentDate').value = window.getLocalDateString();
        if (window.currentUser?.role !== 'admin') document.getElementById('dashboardAppointmentBranch').value = window.currentUser.branch;
        refreshDashboardEntryDirectories();
        setDashboardFeedback('dashboardAppointmentFeedback', 'Appointment saved.', 'success');
        await window.fetchDashboardData();
    } catch (error) {
        console.error('Dashboard appointment save failed:', error);
        const message = error.message.includes('already exists')
            ? error.message
            : 'Could not save appointment. Check your access and try again.';
        setDashboardFeedback('dashboardAppointmentFeedback', message, 'error');
    } finally {
        button.disabled = false;
        button.textContent = 'Save Appointment';
    }
};

window.formatTime12Hour = function(value) {
    const match = String(value || '').trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
    if (!match) return value || '--:--';

    let hours = Number(match[1]);
    const minutes = match[2];
    const meridiem = match[3]?.toUpperCase();
    if (meridiem) {
        if (hours < 1 || hours > 12) return value;
        return `${String(hours).padStart(2, '0')}:${minutes} ${meridiem}`;
    }
    if (hours > 23) return value;

    const period = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${String(hours).padStart(2, '0')}:${minutes} ${period}`;
};

window.selectedDateStr = window.getLocalDateString();

window.pendingInvoicePayload = null;
window.dispatchInvoicePayload = function() {
    const frame = document.getElementById('invoice-frame');
    if (!frame || frame.dataset.ready !== 'true' || !window.pendingInvoicePayload) return;

    frame.contentWindow.postMessage({
        type: 'corebiq:invoice',
        payload: window.pendingInvoicePayload.payload,
        action: window.pendingInvoicePayload.action
    }, window.location.origin === 'null' ? '*' : window.location.origin);
    window.pendingInvoicePayload = null;
};

window.openBlankInvoiceTemplate = function(element) {
    window.pendingInvoicePayload = null;
    const frame = document.getElementById('invoice-frame');
    if (frame) {
        frame.dataset.ready = 'false';
        frame.src = 'modules/templates/template-invoice/template-invoice.html';
    }
    window.switchView('view-invoice', element);
};

window.addEventListener('message', event => {
    const invoiceFrame = document.getElementById('invoice-frame');
    if (event.source !== invoiceFrame?.contentWindow) return;
    if (event.data?.type === 'corebiq:invoice:ready') {
        invoiceFrame.dataset.ready = 'true';
        window.dispatchInvoicePayload();
        return;
    }
    if (event.data?.type === 'corebiq:invoice:back') {
        window.switchView('view-appointments', null);
    }
});

document.getElementById('invoice-frame')?.addEventListener('load', event => {
    event.currentTarget.dataset.ready = 'true';
    window.dispatchInvoicePayload();
});


window.loadDashboardCompanyName = async function() {
    const companyElement = document.getElementById('dash-company-name');
    if (!companyElement || !window.currentUser) return;

    // Use the authenticated users profile for the greeting, not company settings.
    const displayName = String(window.currentUser.name || '').trim();
    companyElement.textContent = displayName || 'User';

    try {
        const companySnapshot = await getDoc(doc(db, 'settings', 'company_profile'));
        if (!companySnapshot.exists()) return;

        const companyProfile = companySnapshot.data();
        window.applyCorebiqSettings?.(companyProfile);
        try {
            localStorage.setItem('corebiq-company-bank-card-profile', JSON.stringify({
                clinicName: companyProfile.name || '',
                accountName: companyProfile.accName || '',
                bankName: companyProfile.bankName || '',
                accountNumber: companyProfile.accNo || '',
                ifsc: companyProfile.ifsc || '',
                upi: companyProfile.upi || '',
                phone: companyProfile.phone1 || ''
            }));
        } catch (storageError) {
            console.warn('Unable to cache company bank details locally:', storageError);
        }
        const companyName = companyProfile.name;
        if (typeof companyName === 'string' && companyName.trim()) {
            const normalizedName = companyName.trim();
            try {
                localStorage.setItem('corebiq-company-name', normalizedName);
            } catch (storageError) {
                console.warn('Unable to cache the dashboard company name:', storageError);
            }
        }
    } catch (error) {
        console.error('Unable to load dashboard company profile:', error);
    }
};


/* -------------------------------------------------------
   CALENDAR
------------------------------------------------------- */
window.renderCalendar = function() {
    const title = document.getElementById('calMonthDisplay');
    const grid = document.getElementById('calendarGrid');

    if (!title || !grid) return;

    const today = new Date();
    const weekStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay());
    const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6);
    const formatRangeDate = formatDisplayDate;
    title.textContent = `${formatRangeDate(weekStart)} – ${formatRangeDate(weekEnd)}`;

    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    grid.innerHTML = weekdays.map((weekday, index) => {
        const date = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + index);
        const dateKey = window.getLocalDateString(date);
        const classes = [
            'cal-day',
            dateKey === window.selectedDateStr ? 'active' : '',
            dateKey === window.getLocalDateString(today) ? 'today' : '',
            window.aptDatesSet.has(dateKey) ? 'has-event' : ''
        ].filter(Boolean).join(' ');
        const ariaLabel = new Intl.DateTimeFormat('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        }).format(date);
        return `<button type="button" class="${classes}" onclick="window.selectDate('${dateKey}')" aria-label="${ariaLabel}" aria-pressed="${dateKey === window.selectedDateStr}">
            <span class="cal-day-name">${weekday}</span>
            <span class="cal-day-number">${date.getDate()}</span>
        </button>`;
    }).join('');
};

window.selectDate = function(dateStr) {
    window.selectedDateStr = dateStr;
    window.renderCalendar();
    window.renderLiveTable();
};

window.setCalToToday = function() {
    const today = new Date();
    window.selectDate(window.getLocalDateString(today));
};

/* -------------------------------------------------------
   BALANCE DISPLAY
   0  => No Due
   >0 => Due ₹...
   <0 => Excess ₹...
------------------------------------------------------- */
window.getBalanceDisplay = function(value) {
    const balance = Number(value || 0);

    if (Math.abs(balance) < 0.005) {
        return {
            text: 'No Due',
            className: 'balance-no-due'
        };
    }

    if (balance > 0) {
        return {
            text: `Due ₹${balance.toFixed(2)}`,
            className: 'balance-due'
        };
    }

    return {
        text: `Excess ₹${Math.abs(balance).toFixed(2)}`,
        className: 'balance-excess'
    };
};

/* -------------------------------------------------------
   LIVE DASHBOARD TABLE
------------------------------------------------------- */
window.renderLiveTable = function() {

    const tableBody =
        document.getElementById('dashAptTableBody');

    if (!tableBody) return;

    const todayStr =
        window.getLocalDateString();

    const title =
        document.getElementById('dashListTitle');

    if (title) {
        title.innerText =
            window.selectedDateStr === todayStr
                ? "Today"
                : window.formatIndianDate(window.selectedDateStr);
    }

    const dayApts =
        window.allApts.filter(
            a => a.date === window.selectedDateStr
        );

    if (dayApts.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5"
                    style="text-align:center;padding:40px;color:var(--text-muted);font-size:var(--font-sm);display:block;width:100%">
                    No appointments scheduled for this date.
                </td>
            </tr>
        `;
        return;
    }

    let rowsHtml = '';

    dayApts.forEach(data => {

        let badgeClass = 'badge-pending';

        const st =
            (data.status || '').toLowerCase();

        if (st === 'completed') {
            badgeClass = 'badge-completed';
        } else if (st === 'rescheduled') {
            badgeClass = 'badge-rescheduled';
        } else if (st === 'cancelled') {
            badgeClass = 'badge-cancelled';
        }

        const balance =
            window.getBalanceDisplay(data.balance);

        rowsHtml += `
            <tr>
                <td>
                    <strong style="color:var(--text-main);font-size:var(--font-button)">
                        ${window.formatTime12Hour(data.time)}
                    </strong>
                </td>

                <td>
                    <strong style="font-size:var(--font-button);display:block;margin-bottom:2px">
                        ${data.name || 'Unknown'}
                    </strong>
                    <span style="font-size:var(--font-xs);color:var(--text-muted);font-weight:600">
                        +91 ${data.mobile || ''}
                    </span>
                </td>

                <td>
                    <strong style="font-size:var(--font-sm);color:var(--primary);display:block;margin-bottom:2px">
                        ${data.branch || ''}
                    </strong>
                    <span style="font-size:var(--font-xs);color:var(--text-muted);font-weight:600">
                        Dr. ${data.therapist || 'N/A'}
                    </span>
                </td>

                <td>
                    <span style="font-size:var(--font-xs);color:var(--text-muted);font-weight:600">
                        Fee: ₹${Number(data.fee || 0).toFixed(2)}
                    </span>
                    <br>
                    <strong class="${balance.className}" style="font-size:var(--font-sm)">
                        ${balance.text}
                    </strong>
                </td>

                <td>
                    <span class="badge ${badgeClass}">
                        ${data.status || 'Pending'}
                    </span>
                </td>
            </tr>
        `;
    });

    tableBody.innerHTML = rowsHtml;
};

/* -------------------------------------------------------
   GLOBAL CLOCK
------------------------------------------------------- */
function renderTodayHero(now = new Date()) {
    const hero = document.querySelector('#view-dashboard .care-dashboard-hero');
    if (!hero) return;
    let panel = hero.querySelector('.care-today-panel');
    if (!panel) {
        panel = document.createElement('div');
        panel.className = 'care-today-panel';
        panel.innerHTML = '<div class="care-today-top"><div><time class="care-today-date"></time><div class="care-today-weekday"></div></div></div><div class="care-today-count"><span>Appointments completed</span><strong aria-live="polite">— / —</strong></div><div class="completion-line"><progress class="care-today-progress" max="100" value="0" aria-label="Today appointment completion"></progress><output class="completion-pct">—</output></div>';
        const add=hero.querySelector('.care-hero-add');
        if(add){
            add.querySelector('summary').textContent='+ Add';
            panel.querySelector('.care-today-top').append(add);
        }
        hero.append(panel);
        hero.classList.add('care-today-hero');
    }
    const key = window.getLocalDateString();
    const date = panel.querySelector('time');
    date.dateTime = key;
    date.textContent = new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric'}).format(now).replace(/ /g,' - ');
    panel.querySelector('.care-today-weekday').textContent = new Intl.DateTimeFormat('en-IN',{weekday:'long'}).format(now);
    const data = window.careTodayHeroCounts;
    const valid = data && data.key === key && data.uid === auth.currentUser?.uid && data.profile === window.currentUser;
    panel.querySelector('strong').textContent = valid ? data.completed + ' / ' + data.total : '— / —';
    const percent=valid && data.total ? Math.min(100,100*data.completed/data.total) : 0;
    panel.querySelector('progress').value=percent;
    const label=valid ? percent.toLocaleString('en-IN',{maximumFractionDigits:1})+'%' : '—';
    const output=panel.querySelector('.completion-pct');
    if(output.textContent!==label)output.textContent=label;
}
window.updateGlobalClock = function() {
    renderTodayHero();
    const now = new Date();
    const dateElement = document.getElementById('dashboard-as-of-date');
    const timeElement = document.getElementById('dashboard-as-of-time');
    if (!dateElement || !timeElement) return;

    dateElement.textContent = new Intl.DateTimeFormat('en-IN', {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
    }).format(now);
    dateElement.dateTime = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0')
    ].join('-');
    timeElement.textContent = new Intl.DateTimeFormat('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
    }).format(now);
    timeElement.dateTime = now.toISOString();
};

window.dashboardTransactions = [];

window.getDashboardSalesPeriod = function(period, now = new Date()) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let start = new Date(today);
    let end = new Date(today);

    if (period === 'this-week') {
        start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    } else if (period === 'this-month') {
        start = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (period === 'this-fy') {
        const fiscalYearStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
        start = new Date(fiscalYearStart, 3, 1);
    } else if (period === 'this-year') {
        start = new Date(now.getFullYear(), 0, 1);
    }

    end = new Date(today);
    return { start, end, period };
};

window.getDashboardDateKey = function(value) {
    return normalizeDateKey(value);
};

window.renderSalesTrend = function(transactions, period, range, total) {
    if (typeof Chart === 'undefined') return;
    const canvas = document.getElementById('salesTrendChart');
    if (!canvas) return;

    const pad = value => String(value).padStart(2, '0');
    const start = range.start;
    const end = range.end;
    let chartEnd = new Date(end);
    const labels = [];
    const values = [];
    const totalsByBucket = new Map();
    const todayMode = period === 'today';
    const fiscalOrAnnual = period === 'this-fy' || period === 'this-year';

    if (todayMode) {
        for (let hour = 0; hour < 24; hour++) {
            labels.push(hour % 3 === 0 ? `${pad(hour)}:00` : '');
            values.push(0);
        }
    } else if (fiscalOrAnnual) {
        chartEnd = period === 'this-fy'
            ? new Date(start.getFullYear() + 1, 2, 31)
            : new Date(start.getFullYear(), 11, 31);
        let month = new Date(start.getFullYear(), start.getMonth(), 1);
        while (month <= chartEnd) {
            labels.push(month.toLocaleString(window.corebiqLocale?.() || 'en-IN', { month: 'short' }));
            values.push(0);
            month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
        }
    } else {
        if (period === 'this-week') {
            chartEnd.setDate(chartEnd.getDate() + (6 - ((chartEnd.getDay() + 6) % 7)));
        } else if (period === 'this-month') {
            chartEnd = new Date(end.getFullYear(), end.getMonth() + 1, 0);
        }
        const day = new Date(start);
        while (day <= chartEnd) {
            labels.push(`${pad(day.getDate())} ${day.toLocaleString(window.corebiqLocale?.() || 'en-IN', { month: 'short' })}`);
            values.push(0);
            day.setDate(day.getDate() + 1);
        }
    }

    transactions.forEach(transaction => {
        if (String(transaction.type || '').toLowerCase() !== 'sales') return;
        const dateKey = window.getDashboardDateKey(transaction.date);
        if (!dateKey) return;

        const [year, month, day] = dateKey.split('-').map(Number);
        const transactionDay = new Date(year, month - 1, day);
        if (transactionDay < start || transactionDay > end) return;

        const amount = Number(transaction.cashOut) || 0;
        let bucket;
        if (todayMode) {
            let createdAt = transaction.createdAt;
            if (createdAt && typeof createdAt.toDate === 'function') createdAt = createdAt.toDate();
            const hour = createdAt instanceof Date && !Number.isNaN(createdAt.getTime())
                ? createdAt.getHours()
                : 12;
            bucket = hour;
        } else if (fiscalOrAnnual) {
            bucket = `${transactionDay.getFullYear()}-${transactionDay.getMonth()}`;
        } else {
            bucket = dateKey;
        }
        totalsByBucket.set(bucket, (totalsByBucket.get(bucket) || 0) + amount);
    });

    if (todayMode) {
        totalsByBucket.forEach((amount, hour) => { values[hour] += amount; });
    } else if (fiscalOrAnnual) {
        const month = new Date(start.getFullYear(), start.getMonth(), 1);
        values.forEach((_, index) => {
            const key = `${month.getFullYear()}-${month.getMonth()}`;
            values[index] = totalsByBucket.get(key) || 0;
            month.setMonth(month.getMonth() + 1);
        });
    } else {
        let day = new Date(start);
        values.forEach((_, index) => {
            const key = `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`;
            values[index] = totalsByBucket.get(key) || 0;
            day.setDate(day.getDate() + 1);
        });
    }

    const currency = value => window.formatCorebiqCurrency
        ? window.formatCorebiqCurrency(value)
        : `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const typography = getComputedStyle(canvas);
    const tickFont = {
        family: typography.getPropertyValue('--font-family'),
        size: Number.parseFloat(typography.getPropertyValue('--font-size-10px'))
    };
    window.salesTrendChartInstance?.destroy();
    window.salesTrendChartInstance = new Chart(canvas.getContext('2d'), {
        type: 'line',
        data: {
            labels,
            datasets: [{
                label: 'Sales',
                data: values,
                borderColor: '#0B1F4B',
                backgroundColor: 'rgba(11, 87, 208, .10)',
                borderWidth: 2,
                pointRadius: todayMode ? 0 : 2,
                pointHoverRadius: 4,
                pointBackgroundColor: '#0B1F4B',
                fill: true,
                tension: .35
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { intersect: false, mode: 'index' },
            plugins: {
                legend: { display: false },
                tooltip: { titleFont: tickFont, bodyFont: tickFont, callbacks: { label: context => ` Sales: ${currency(context.parsed.y)}` } }
            },
            scales: {
                x: { grid: { display: false }, ticks: { maxTicksLimit: 8, color: '#6B7280', font: tickFont } },
                y: {
                    beginAtZero: true,
                    grid: { color: 'rgba(107, 114, 128, .12)' },
                    ticks: {
                        maxTicksLimit: 5,
                        color: '#6B7280',
                        font: tickFont,
                        callback: value => window.formatCorebiqCurrency
                            ? window.formatCorebiqCurrency(value)
                            : `₹${Number(value).toLocaleString('en-IN')}`
                    }
                }
            }
        }
    });
    canvas.setAttribute('aria-label', `Sales trend. Total sales for selected period: ${currency(total)}.`);
};

window.updateDashboardSales = function() {
    const periodSelect = document.getElementById('dashboard-period');
    const period = periodSelect ? periodSelect.value : 'today';
    const range = window.getDashboardSalesPeriod(period);
    const isToday = period === 'today';
    const label = periodSelect ? periodSelect.options[periodSelect.selectedIndex].text : 'Today';
    const currency = value => window.formatCorebiqCurrency
        ? window.formatCorebiqCurrency(value)
        : `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const rangeTransactions = window.dashboardTransactions.filter(transaction => {
        const dateKey = window.getDashboardDateKey(transaction.date);
        if (!dateKey) return false;
        const [year, month, day] = dateKey.split('-').map(Number);
        const date = new Date(year, month - 1, day);
        return date >= range.start && date <= range.end;
    });
    const salesTransactions = rangeTransactions.filter(transaction =>
        String(transaction.type || '').toLowerCase() === 'sales'
    );
    const total = salesTransactions.reduce((sum, transaction) => sum + (Number(transaction.cashOut) || 0), 0);
    const received = rangeTransactions
        .filter(transaction => String(transaction.type || '').toLowerCase() === 'receipt' && !transaction.linkedPayrollId && Boolean(transaction.linkedAptId))
        .reduce((sum, transaction) => sum + (Number(transaction.cashIn) || 0), 0);
    const totalElement = document.getElementById('dashboard-sales-total');
    const periodLabel = document.getElementById('dashboard-sales-period-label');
    const caption = document.getElementById('sales-trend-caption');
    const financeLabel = document.getElementById('dashboard-finance-period-label');
    const revenueElement = document.getElementById('dashboard-revenue-total');
    const receivedElement = document.getElementById('dashboard-received-total');
    const dueElement = document.getElementById('dashboard-due-total');
    if (revenueElement) revenueElement.textContent = currency(total);
    if (receivedElement) receivedElement.textContent = currency(received);
    if (dueElement) {
        // Period cash receipts are not a receivables balance; do not present an unreconciled difference.
        dueElement.textContent = '—';
        dueElement.title = 'Outstanding requires reconciliation against linked sales and receipts across periods.';
    }
    if (receivedElement) receivedElement.title = 'Appointment-linked receipts recorded in the selected period; excludes payroll-linked receipts.';
    if (financeLabel) financeLabel.textContent = label;
    if (totalElement) totalElement.textContent = currency(total);
    if (periodLabel) periodLabel.textContent = label;
    if (caption) caption.textContent = `${isToday ? 'Hourly' : (period === 'this-fy' || period === 'this-year' ? 'Monthly' : 'Daily')} billed sales for ${label.toLowerCase()}`;
    window.renderSalesTrend(salesTransactions, period, range, total);
    window.updateDashboardAppointmentSummary(range);
};

window.updateDashboardAppointmentSummary = function(range) {
    if (!range || !Array.isArray(window.allApts)) return;

    const counts = { pending: 0, completed: 0, rescheduled: 0, cancelled: 0 };
    window.allApts.forEach(appointment => {
        const dateKey = window.getDashboardDateKey(appointment.date);
        if (!dateKey) return;
        const [year, month, day] = dateKey.split('-').map(Number);
        const appointmentDate = new Date(year, month - 1, day);
        if (appointmentDate < range.start || appointmentDate > range.end) return;

        const status = String(appointment.status || '').toLowerCase();
        if (Object.prototype.hasOwnProperty.call(counts, status)) counts[status]++;
    });

    document.getElementById('dashPending').innerText = counts.pending;
    document.getElementById('dashCompleted').innerText = counts.completed;
    window.renderChart(counts.pending, counts.completed, counts.rescheduled, counts.cancelled);
};

/* -------------------------------------------------------
   DASHBOARD FIRESTORE DATA
------------------------------------------------------- */
let dashboardRequestSequence = 0;
const dashboardInFlightRequests = new Map();
window.addEventListener('care:transactions-changed', () => {
    dashboardInFlightRequests.clear();
    ++dashboardRequestSequence;
});
window.fetchDashboardData = async function() {
    const uid = auth.currentUser?.uid;
    const profile = window.currentUser;
    if (!uid || !profile || (profile.role !== 'admin' && !profile.branch)) return;

    const errorBanner = document.getElementById('dash-error-banner');
    const errorText = document.getElementById('dash-error-text');
    const selectedDate = window.selectedDashboardDate || window.getLocalDateString();
    const requestSequence = ++dashboardRequestSequence;
    const selectedLabel = selectedDate.split('-').reverse().join('-');
    const branch = window.currentUser.role === 'admin' ? '' : window.currentUser.branch;
    const date = dashboardDateFromKey(selectedDate);
    const legacyDates = [
        `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`,
        `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`
    ];
    const appointmentConstraints = [where('date', 'in', [selectedDate, ...legacyDates])];
    const attendanceConstraints = [where('date', 'in', [selectedDate, ...legacyDates])];
    if (branch) {
        appointmentConstraints.push(where('branch', '==', branch));
        attendanceConstraints.push(where('branch', '==', branch));
    }

    const requestKey = JSON.stringify([uid, window.currentUser.role, selectedDate, branch]);
    let request = dashboardInFlightRequests.get(requestKey);
    if (!request) {
        request = Promise.all([
            getDocs(query(collection(db, 'appointments'), ...appointmentConstraints)),
            getDocs(query(collection(db, 'daily_attendance'), ...attendanceConstraints)),
            getDocs(query(collection(db, 'transactions'), ...appointmentConstraints)).catch(error => { console.warn('Activity transactions unavailable', error); return null; })
        ]);
        dashboardInFlightRequests.set(requestKey, request);
        request.then(
            () => { if (dashboardInFlightRequests.get(requestKey) === request) dashboardInFlightRequests.delete(requestKey); },
            () => { if (dashboardInFlightRequests.get(requestKey) === request) dashboardInFlightRequests.delete(requestKey); }
        );
    }

    try {
        if (errorBanner) errorBanner.style.display = 'none';
        document.getElementById('dashboardAttendanceCountHeading').textContent = selectedLabel;
        document.getElementById('dashboardAppointmentCountHeading').textContent = selectedLabel;
        document.getElementById('dashboardFeeSummaryHeading').textContent = selectedLabel;
        
        
        for (const id of ['dashboardAttendancePresent','dashboardAttendanceAbsent','dashboardAttendanceHalfDay','dashboardAttendanceTotal','dashboardAppointmentTotal','dashboardAppointmentPending','dashboardAppointmentCompleted','dashboardAppointmentDonutTotal','dashboardFeeRevenue','dashboardFeeReceived','dashboardFeeDue']) { const el=document.getElementById(id); if(el)el.textContent='—'; }
        document.getElementById('dashboardActivityDate').textContent=selectedLabel;
        document.getElementById('dashboardActivityList').textContent='Loading selected date…';const feeWarning=document.getElementById('dashboardFeeWarning');if(feeWarning)feeWarning.hidden=true;const activityCount=document.getElementById('dashboardActivityCount');if(activityCount)activityCount.textContent='';
        window.careActivityDate=selectedDate;window.careActivityCount=0;window.updateNotificationBell?.();
        const [appointmentsSnapshot, attendanceSnapshot, transactionsSnapshot] = await request;
        if (requestSequence !== dashboardRequestSequence || auth.currentUser?.uid !== uid || window.currentUser !== profile) return;

        const appointmentRecords = appointmentsSnapshot.docs.map(item => {
            const data = item.data();
            return {
                id: item.id,
                data: { ...data, id: item.id, date: normalizeDateKey(data.date) || data.date }
            };
        });
        const appointmentMap = new Map();
        appointmentRecords.forEach(record => {
            const data = record.data;
            const identityParts = [data.branch, data.date, data.time, data.therapist, data.mobile]
                .map(value => String(value || '').trim().toLowerCase());
            const key = identityParts.every(Boolean) ? identityParts.join('|') : record.id;
            const existing = appointmentMap.get(key);
            const isActive = String(data.status || '').toLowerCase() !== 'cancelled';
            const existingIsActive = existing && String(existing.status || '').toLowerCase() !== 'cancelled';
            const timestamp = value => value && typeof value.toMillis === 'function'
                ? value.toMillis()
                : (Date.parse(value || '') || 0);
            const dataTime = timestamp(data.updatedAt) || timestamp(data.createdAt);
            const existingTime = existing
                ? timestamp(existing.updatedAt) || timestamp(existing.createdAt)
                : -1;
            if (!existing || (isActive && !existingIsActive) || (isActive === existingIsActive && dataTime >= existingTime)) {
                appointmentMap.set(key, { ...data, id: record.id });
            }
        });
        const appointments = [...appointmentMap.values()];
        const completed = appointments.filter(item => String(item.status || '').toLowerCase() === 'completed').length;
        if (selectedDate === window.getLocalDateString()) {
            window.careTodayHeroCounts = { key:selectedDate, uid, profile, completed, total:appointments.length };
            renderTodayHero();
        }
        const attendanceByEmployee = new Map();
        attendanceSnapshot.docs.forEach(item => {
            const data = { ...item.data(), date: normalizeDateKey(item.data().date) || item.data().date };
            const key = dashboardAttendanceEmployeeKey({ ...data, empId: data.empId || item.id, date: data.date || selectedDate });
            const existing = attendanceByEmployee.get(key);
            const timestamp = value => value && typeof value.toMillis === 'function'
                ? value.toMillis()
                : Date.parse(value || '') || 0;
            const dataTime = timestamp(data.updatedAt) || timestamp(data.createdAt);
            const existingTime = existing
                ? timestamp(existing.updatedAt) || timestamp(existing.createdAt)
                : -1;
            if (!existing || dataTime >= existingTime) attendanceByEmployee.set(key, data);
        });

        let attendancePresent = 0;
        let attendanceAbsent = 0;
        let attendanceHalfDay = 0;
        attendanceByEmployee.forEach(item => {
            const status = String(item.status || '').toLowerCase();
            if (status === 'present') attendancePresent++;
            else if (status === 'absent' || status === 'leave') attendanceAbsent++;
            else if (status === 'half-day') attendanceHalfDay++;
        });

        document.getElementById('dashboardAttendancePresent').textContent = attendancePresent;
        document.getElementById('dashboardAttendanceAbsent').textContent = attendanceAbsent;
        document.getElementById('dashboardAttendanceHalfDay').textContent = attendanceHalfDay;
        document.getElementById('dashboardAttendanceTotal').textContent = attendanceByEmployee.size;
        const attendanceTotal = attendanceByEmployee.size;
        const attendanceBarPercent = count => attendanceTotal ? `${(count / attendanceTotal) * 100}%` : '0%';
        document.getElementById('dashboardAttendancePresentBar').style.width = attendanceBarPercent(attendancePresent);
        document.getElementById('dashboardAttendanceAbsentBar').style.width = attendanceBarPercent(attendanceAbsent);
        document.getElementById('dashboardAttendanceHalfDayBar').style.width = attendanceBarPercent(attendanceHalfDay);
        document.getElementById('dashboardAppointmentTotal').textContent = appointments.length;
        const pending = appointments.filter(item =>
            String(item.status || 'Pending').toLowerCase() === 'pending'
        ).length;
        document.getElementById('dashboardAppointmentPending').textContent = pending;
        document.getElementById('dashboardAppointmentCompleted').textContent = completed;
        document.getElementById('dashboardAppointmentDonutTotal').textContent = appointments.length;
        const appointmentStatusTotal = pending + completed;
        const appointmentDonut = document.getElementById('dashboardAppointmentDonut');
        if (appointmentStatusTotal) {
            const completedAngle = (completed / appointmentStatusTotal) * 360;
            appointmentDonut.style.setProperty('--completed-angle', `${completedAngle}deg`);
            appointmentDonut.classList.remove('is-empty');
        } else {
            appointmentDonut.classList.add('is-empty');
        }
        const billableAppointments = appointments.filter(item =>
            !['cancelled', 'canceled'].includes(String(item.status || '').trim().toLowerCase())
        );

        // Reconcile the selected appointment cohort against linked receipts across all dates.
        const paise=value=>{if(value===null||value===undefined||value==='')return null;const n=Number(value);return Number.isFinite(n)&&n>=0&&Number.isSafeInteger(Math.round(n*100))&&Math.abs(n*100-Math.round(n*100))<=0.000001?Math.round(n*100):null;};
        let revenue=0,received=0,due=0,invalid=0,issues=0;
        const linked=new Map(), ids=billableAppointments.map(x=>x.id);
        let receiptsAvailable=true;
        try{
            for(let i=0;i<ids.length;i+=30){
                const batch=ids.slice(i,i+30);
                const snap=await sharedDashboardRead(['fee-reconcile',batch],()=>getDocs(query(collection(db,'transactions'),where('linkedAptId','in',batch),...(branch ? [where('branch', '==', branch)] : []))));
                if(requestSequence!==dashboardRequestSequence || auth.currentUser?.uid !== uid || window.currentUser !== profile)return;
                for(const doc of snap.docs){const d=doc.data();if(d.linkedPayrollId)continue;const records=linked.get(d.linkedAptId)||[];records.push(d);linked.set(d.linkedAptId,records);}
            }
        }catch(e){receiptsAvailable=false;console.error('Fee reconciliation unavailable',e);}
        if(requestSequence!==dashboardRequestSequence)return;
        for(const item of billableAppointments){
            const fee=paise(item.fee??item.totalFee);if(fee===null){invalid++;continue;}revenue+=fee;
            const records=linked.get(item.id)||[],sales=records.filter(d=>d.type==='Sales'),receipts=records.filter(d=>d.type==='Receipt');
            const advance=paise(item.advance??0),amounts=receipts.map(d=>paise(d.cashIn));
            if(records.some(d=>d.branch!==item.branch)||sales.length>1||(fee>0&&sales.length!==1)||receipts.length>1||amounts.some(n=>n===null)||advance===null||(!receipts.length&&advance>0)||sales.some(d=>paise(d.cashOut)!==fee)){issues++;continue;}
            const paid=amounts.reduce((a,b)=>a+b,0);
            if(paid>fee||paid!==advance){issues++;continue;}
            received+=paid;due+=fee-paid;
        }
        const formatDashboardMoney=amount=>window.formatCorebiqCurrency?window.formatCorebiqCurrency(amount/100):'₹'+(amount/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
        document.getElementById('dashboardFeeRevenue').textContent=invalid===billableAppointments.length&&invalid>0?'—':formatDashboardMoney(revenue);
        for(const [id,value] of [['dashboardFeeReceived',received],['dashboardFeeDue',due]])document.getElementById(id).textContent=!receiptsAvailable||(billableAppointments.length>0&&invalid+issues===billableAppointments.length)?'—':formatDashboardMoney(value);
        const warning=document.getElementById('dashboardFeeWarning');
        if(warning){warning.hidden=false;warning.textContent=!receiptsAvailable?'Revenue shows valid appointment fees only; linked receipts unavailable. Received and due unavailable.':invalid||issues?(invalid+issues)+' appointment(s) require reconciliation. Revenue includes valid fees; received and due include only '+(billableAppointments.length-invalid-issues)+' reconciled appointment(s). Partial totals, not final accounts.':'Received and due reflect linked receipts for appointments on this date, including receipts recorded on other dates.';}
        const activity = [
            ...appointments.map(x=>({title:'Appointment · '+(x.status||'Pending'), branch:x.branch, time:x.updatedAt||x.createdAt, target:'view-appointments', icon:'calendar-check'})),
            ...[...attendanceByEmployee.values()].map(x=>({title:'Attendance · '+(x.status||'Recorded'), branch:x.branch, time:x.updatedAt||x.createdAt, target:'view-attendance', icon:'user-check'})),
            ...(transactionsSnapshot?.docs||[]).map(d=>{const x=d.data();return {title:'Transaction · '+(x.type||'Recorded'),branch:x.branch,time:x.updatedAt||x.createdAt,target:'view-transaction',icon:'wallet'};})
        ];
        const millis=v=>v?.toMillis?.() || (Date.parse(v||'')||0);
        activity.sort((a,b)=>millis(b.time)-millis(a.time));
        const list=document.getElementById('dashboardActivityList');
        document.getElementById('dashboardActivityDate').textContent=selectedDate.split('-').reverse().join('-');
        list.replaceChildren();
        const countEl=document.getElementById('dashboardActivityCount');if(countEl)countEl.textContent=activity.length+' records';
        let visible=5;
        const renderActivity=()=>{
        list.replaceChildren();
        for(const item of activity.slice(0,visible)){
            const row=document.createElement('button');row.type='button';row.className='dashboard-activity-bar';
            const icon=document.createElement('span');icon.className='activity-icon';const glyph=document.createElementNS('http://www.w3.org/2000/svg','svg');glyph.setAttribute('viewBox','0 0 24 24');glyph.setAttribute('fill','none');glyph.setAttribute('stroke','currentColor');glyph.setAttribute('stroke-width','1.7');glyph.setAttribute('stroke-linecap','round');glyph.setAttribute('stroke-linejoin','round');glyph.setAttribute('aria-hidden','true');const shape=document.createElementNS(glyph.namespaceURI,'path');shape.setAttribute('d',item.icon==='wallet'?'M4 6h15a2 2 0 0 1 2 2v12H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h13 M21 11h-6v5h6':item.icon==='user-check'?'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M16 11l2 2 4-4':'M8 2v4 M16 2v4 M3 10h18 M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2 M8 15l3 3 5-5');glyph.append(shape);icon.append(glyph);row.dataset.kind=item.icon;
            const copy=document.createElement('span');copy.style.cssText='display:grid;grid-template-columns:minmax(0,1fr) minmax(0,auto);column-gap:8px;row-gap:3px;align-items:center';
            const [kind,...parts]=item.title.split(' · ');const title=document.createElement('strong');title.textContent=kind;
            const status=document.createElement('strong');status.textContent=parts.join(' · ');status.style.cssText='text-align:right;overflow-wrap:anywhere';
            const meta=document.createElement('small');meta.textContent=item.branch||'—';
            const time=document.createElement('small');time.textContent=millis(item.time)?new Date(millis(item.time)).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}):'—';time.style.cssText='text-align:right;white-space:nowrap';
            copy.append(title,status,meta,time);const arrow=document.createElement('span');arrow.className='activity-chevron';arrow.setAttribute('aria-hidden','true');arrow.textContent='›';row.append(icon,copy,arrow);row.onclick=()=>window.switchView(item.target,null);list.append(row);
        }
        if(!activity.length)list.textContent='No activity for the selected date.';
        if(!transactionsSnapshot){const note=document.createElement('p');note.textContent='Transaction activity unavailable.';list.append(note);}
        if(activity.length>5){const more=document.createElement('button');more.type='button';more.className='activity-more';more.textContent=visible===5?'Show more activity':'Show less';more.onclick=()=>{visible=visible===5?activity.length:5;renderActivity();};list.append(more);}
        };
        renderActivity();
        window.careActivityDate=selectedDate;window.careActivityCount=activity.length;window.updateNotificationBell?.();
    } catch (error) {
        if (requestSequence !== dashboardRequestSequence) return;
        console.error('Dashboard Load Error:', error);
        if (errorBanner) errorBanner.style.display = 'flex';
        if (errorText) errorText.textContent = 'Couldn’t load dashboard data. Refresh to try again.';
        document.getElementById('dashboardActivityList').replaceChildren();
    }
};

/* -------------------------------------------------------
   CHART
------------------------------------------------------- */
window.renderChart = function(
    pending,
    completed,
    rescheduled,
    cancelled
) {
    try {
        if (typeof Chart === 'undefined') return;

        const canvas = document.getElementById('apptDonutChart');
        if (!canvas) return;

        const ctx = canvas.getContext('2d');

        const total =
            pending +
            completed +
            rescheduled +
            cancelled;

        const dataValues =
            total === 0
                ? [1]
                : [pending, completed, rescheduled, cancelled];

        const bgColors =
            total === 0
            ? ['#E8EAF0']
            : ['#AAB9D0', '#0B1F4B', '#0B1F4B', '#6B7280'];

        const labels =
            total === 0
                ? ['No Data']
                : ['Pending', 'Completed', 'Rescheduled', 'Cancelled'];

        const existing = window.apptChartInstance;
        if (existing?.canvas === canvas) {
            existing.data.labels = labels;
            existing.data.datasets[0].data = dataValues;
            existing.data.datasets[0].backgroundColor = bgColors;
            existing.options.plugins.tooltip.enabled = total > 0;
            existing.update('none');
            return;
        }
        existing?.destroy();
        window.apptChartInstance = new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels,
                datasets: [{
                    data: dataValues,
                    backgroundColor: bgColors,
                    borderWidth: 0,
                    hoverOffset: 4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '75%',
                plugins: {
                    legend: { display: false },
                    tooltip: { enabled: total > 0 }
                }
            }
        });

    } catch (e) {
        console.warn("Chart rendering skipped:", e);
    }
};



window.loadDashboardCompanyName?.();
window.updateGlobalClock?.();
window.dashboardClockInterval ??= window.setInterval(() => window.updateGlobalClock?.(), 1000);
window.applyLucideIcons?.(document.getElementById('view-dashboard'));
// Dashboard fetch is initiated by switchView(); avoid a duplicate startup query.
