import { readEmployees, readBranches, sharedRead, resolveRegisteredBranchId } from '../../../js/firebase-reads.js';
import { auth, db } from "../../../js/firebase-config.js";
        import { reserveNextDocumentIds } from "../../../js/document-ids.js";
        import { chunkValues, legacyDateValues, normalizeDateKey, formatDisplayDate } from "../../../js/date-utils.js";
        import { collection, getDocs, updateDoc, deleteDoc, doc, query, where, setDoc, writeBatch, runTransaction, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
        
        window.attDataCache = {};
        let allEmployees = [];
        const attendanceMonthCache = new Map();
        let attendanceLogLoadVersion = 0;
        let dailyReportLimit = 10, dailyReportDates = [], dailyReportHasMore = false, dailyReportLoadingMore = false;
        const dailyReportMonths = new Map();
        function reportDateOffset(key, offset) {
            const date = new Date(key + 'T12:00:00');
            date.setDate(date.getDate() + offset);
            return window.getLocalDateString(date);
        }
        function reportDates(period, monthValue) {
            const anchor = selectedAttendanceDate;
            let end = anchor, start = anchor;
            if (period === 'recent') start = reportDateOffset(anchor, 1 - dailyReportLimit);
            if (period === 'this-week') {
                start = reportDateOffset(anchor, -((new Date(anchor+'T12:00:00').getDay()+6)%7));
                end = reportDateOffset(start, 6);
            }
            if (period === 'this-month' || period === 'selected-month') {
                if (!monthValue) return [];
                const [y,m] = monthValue.split('-').map(Number);
                start = monthValue+'-01';
                end = monthValue+'-'+String(new Date(y,m,0).getDate()).padStart(2,'0');
            }
            if (end > todayString) end = todayString;
            const result = [];
            for (let key=end; key>=start; key=reportDateOffset(key,-1)) result.push(key);
            return result;
        }
        async function readDailyReportMonths(dates) {
            const months = [...new Set(dates.map(key=>key.slice(0,7)))];
            return (await Promise.all(months.map(month=>{
                if (!dailyReportMonths.has(month)) dailyReportMonths.set(month,getAttendanceMonth(month));
                return dailyReportMonths.get(month);
            }))).flat();
        }
        function resetDailyReport() { dailyReportLimit=10; dailyReportLoadingMore=false; }
        function reportMessage(message) {
            const report=document.getElementById('dailyAttendanceReport');
            const more=document.getElementById('dailyAttendanceMore');
            report.replaceChildren();
            const p=document.createElement('p');p.className='daily-report-message';p.textContent=message;report.append(p);
            more.hidden=true;
        }
        function openDailyAttendanceDetails(key, rows) {
            const dialog=document.createElement('dialog');
            dialog.className='attendance-detail-dialog daily-report-dialog';
            const title=document.createElement('h3');
            title.textContent='Attendance · '+formatDisplayDate(key);
            dialog.append(title);
            const list=document.createElement('div');list.className='daily-report-detail-list';
            for (const row of rows) {
                const data=window.attDataCache[row.dataset.docId];
                if (!data) continue;
                const item=document.createElement('div');item.className='daily-report-detail-row';
                const info=document.createElement('div');
                const name=document.createElement('strong');name.textContent=data.empName||'Employee';
                const meta=document.createElement('small');meta.textContent=[data.empType,data.branch].filter(Boolean).join(' · ');
                const status=document.createElement('span');status.textContent=data.status||'Unknown';status.className='daily-report-status';
                info.append(name,meta,status);
                if (data.notes && data.notes!=='--') {const note=document.createElement('small');note.textContent=data.notes;info.append(note);}
                item.append(info);
                if (canEditSavedAttendance(data)) {
                    const edit=document.createElement('button');edit.type='button';edit.className='attendance-expand';
                    edit.setAttribute('aria-label','Edit attendance for '+(data.empName||'employee'));
                    edit.innerHTML='<span class="material-symbols-rounded" aria-hidden="true">edit</span>';
                    edit.onclick=()=>{dialog.close();window.editAtt(row.dataset.docId);};
                    item.append(edit);
                }
                list.append(item);
            }
            if (!rows.length) {const p=document.createElement('p');p.textContent='No saved attendance records.';list.append(p);}
            dialog.append(list);
            const footer=document.createElement('div');footer.className='attendance-detail-actions';
            const close=document.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>dialog.close();footer.append(close);dialog.append(footer);
            dialog.addEventListener('close',()=>dialog.remove(),{once:true});
            document.body.append(dialog);dialog.showModal();
        }
        function renderDailyAttendanceReport() {
            const report=document.getElementById('dailyAttendanceReport');
            const more=document.getElementById('dailyAttendanceMore');
            if (!dailyReportDates.length) {reportMessage('No dates in this period.');return;}
            const rows=[...document.querySelectorAll('#attTableBody tr[data-date]')].filter(row=>row.style.display!=='none');
            const grouped=new Map();
            for (const row of rows) {
                const key=row.dataset.date;
                if (!grouped.has(key)) grouped.set(key,[]);
                grouped.get(key).push(row);
            }
            const filtered=Boolean(document.getElementById('attSearchInput').value.trim()||document.getElementById('filterAttStatus').value);
            report.replaceChildren();
            for (const key of dailyReportDates) {
                const dayRows=grouped.get(key)||[];
                if (filtered&&!dayRows.length) continue;
                const counts={present:0,absent:0,'half-day':0,leave:0};
                for (const row of dayRows) {const status=row.dataset.status;if (Object.hasOwn(counts,status))counts[status]++;}
                const card=document.createElement('section');card.className='daily-report-row';
                const header=document.createElement('div');header.className='daily-report-heading';
                const date=document.createElement('div');
                const title=document.createElement('strong');title.textContent=formatDisplayDate(key);
                const sub=document.createElement('small');sub.textContent=new Date(key+'T12:00:00').toLocaleDateString('en-IN',{weekday:'long'})+' · '+(dayRows.length?dayRows.length+' marked':isAttendanceSunday(key)?'Holiday':'No records');
                if(isAttendanceSunday(key))sub.classList.add('daily-report-sunday');
                date.append(title,sub);header.append(date);
                const expand=document.createElement('button');expand.type='button';expand.className='attendance-expand no-print';expand.setAttribute('aria-label','View attendance for '+formatDisplayDate(key));expand.innerHTML='<span class="material-symbols-rounded" aria-hidden="true">open_in_full</span>';
                expand.onclick=()=>openDailyAttendanceDetails(key,dayRows);header.append(expand);card.append(header);
                const metrics=document.createElement('div');metrics.className='daily-report-metrics';
                for (const [status,label] of [['present','Present'],['absent','Absent'],['half-day','Half-day'],['leave','Leave']]) {
                    const metric=document.createElement('div');metric.className='daily-report-metric '+status;
                    const value=document.createElement('strong');value.textContent=counts[status];
                    const caption=document.createElement('small');caption.textContent=label;metric.append(value,caption);metrics.append(metric);
                }
                card.append(metrics);report.append(card);
            }
            if (!report.childElementCount) {const p=document.createElement('p');p.className='daily-report-message';p.textContent='No matching attendance in the displayed days.';report.append(p);}
            more.hidden=!dailyReportHasMore;
        }
        let monthlyReportVersion = 0;
        let bulkAttendanceLoadVersion = 0;

        function attendanceRecordKey(data, fallbackId) {
            if (!data.empId || !data.date) return fallbackId;
            return JSON.stringify([data.branch,data.empType,data.empId,normalizeDateKey(data.date)||data.date]);
        }

        function employeeIds(employee) {
            return new Set([employee.id, ...(employee.legacyIds || [])].filter(Boolean).map(String));
        }

        function findAttendanceEmployee(empId, empType, branch, empName = '') {
            const id = String(empId || '');
            const candidates = allEmployees.filter(employee =>
                employee.type === empType
                && (!branch || normalizeAttendanceBranch(employee.branch) === normalizeAttendanceBranch(branch))
            );
            const matchedId = candidates.find(employee => employeeIds(employee).has(id));
            if (matchedId) return matchedId;
            const normalizedName = String(empName || '').trim().toLocaleLowerCase();
            if (!normalizedName) return null;
            const nameMatches = candidates.filter(employee =>
                String(employee.name || '').trim().toLocaleLowerCase() === normalizedName
            );
            return nameMatches.length === 1 ? nameMatches[0] : null;
        }

        function attendanceEmployeeKey(data) {
            const employee = findAttendanceEmployee(data.empId, data.empType, data.branch, data.empName);
            return `${data.empType || ''}:${employee?.id || data.empId || ''}`;
        }

        function timestampValue(value) {
            if (value && typeof value.toMillis === 'function') return value.toMillis();
            const parsed = value instanceof Date ? value.getTime() : Date.parse(value || '');
            return Number.isFinite(parsed) ? parsed : 0;
        }

        function deduplicateAttendance(records) {
            const recordsByKey = new Map();
            records.forEach(record => {
                const key = attendanceRecordKey(record.data, record.id);
                const existing = recordsByKey.get(key);
                const recordTime = timestampValue(record.data.updatedAt) || timestampValue(record.data.createdAt);
                const existingTime = existing
                    ? timestampValue(existing.data.updatedAt) || timestampValue(existing.data.createdAt)
                    : -1;
                if (!existing || recordTime >= existingTime) recordsByKey.set(key, record);
            });
            return Array.from(recordsByKey.values());
        }

        function normalizeAttendanceBranch(value) {
            return String(value || '').trim().toLocaleLowerCase();
        }

        function getAttendanceMonth(monthValue) {
            const uid = auth.currentUser?.uid;
            const profile = window.currentUser;
            if (!uid || !profile || (profile.role !== 'admin' && (!profile.branch || profile.branch === 'Unknown')) || isAdmin !== (profile.role === 'admin') || (!isAdmin && currentUserBranch !== profile.branch)) return Promise.reject(new Error('Attendance account scope unavailable.'));
            const cacheKey = JSON.stringify([uid, profile.role, currentUserBranch, monthValue]);
            if (attendanceMonthCache.has(cacheKey)) return attendanceMonthCache.get(cacheKey);

            const [year, month] = monthValue.split('-').map(Number);
            const paddedMonth = String(month).padStart(2, '0');
            const firstDay = `${year}-${paddedMonth}-01`;
            const lastDay = `${year}-${paddedMonth}-${String(new Date(year, month, 0).getDate()).padStart(2, '0')}`;
            const constraints = [];
            if (!isAdmin) constraints.push(where('branch', '==', currentUserBranch));
            constraints.push(where('date', '>=', firstDay), where('date', '<=', lastDay));

            const requests = [getDocs(query(collection(db, 'daily_attendance'), ...constraints))];
            chunkValues(legacyDateValues(firstDay, lastDay)).forEach(dateChunk => {
                requests.push(getDocs(query(
                    collection(db, 'daily_attendance'),
                    ...(!isAdmin ? [where('branch', '==', currentUserBranch)] : []),
                    where('date', 'in', dateChunk)
                )));
            });
            const monthRequest = Promise.all(requests)
                .then(snapshots => {
                    const records = new Map();
                    snapshots.forEach(snapshot => snapshot.docs.forEach(docSnap => {
                        records.set(docSnap.id, { id: docSnap.id, data: docSnap.data() });
                    }));
                    return deduplicateAttendance([...records.values()].filter(record => {
                        const date = normalizeDateKey(record.data.date);
                        return date >= firstDay && date <= lastDay;
                    }));
                });
            attendanceMonthCache.set(cacheKey, monthRequest);
            const release = () => {
                if (attendanceMonthCache.get(cacheKey) === monthRequest) attendanceMonthCache.delete(cacheKey);
            };
            monthRequest.then(release, release);
            return monthRequest;
        }

        // Saving one day must not download an entire month or require a range index.
        // Query the ISO date and its two supported legacy representations, scoped
        // to the exact employee branch. The caller may still use month views for reports.
        const activeDays=new Map();
        async function getAttendanceForDate(date, branch) {
            const key=JSON.stringify([auth.currentUser?.uid,date,branch]);
            if(activeDays.has(key))return activeDays.get(key);
            const pending=readAttendanceDay(date,branch);
            activeDays.set(key,pending);
            try{return await pending;}finally{activeDays.delete(key);}
        }
        async function readAttendanceDay(date, branch) {
            const dateKey = normalizeDateKey(date);
            if (!dateKey || dateKey !== date || (!isAdmin && !branch)) throw new Error('Select a valid attendance date and registered branch.');
            const profile = window.currentUser;
            const uid = auth.currentUser?.uid;
            if (!uid || !profile || (!isAdmin && (profile.branch !== branch || profile.role !== 'user'))) {
                throw new Error('Attendance access is limited to your assigned branch.');
            }
            const dateFormats = [dateKey, ...legacyDateValues(dateKey, dateKey)];
            const collectionRef = collection(db, 'daily_attendance');
            const branchConstraint = branch ? [where('branch', '==', branch)] : [];
            const snapshots = await Promise.all(dateFormats.map(value =>
                getDocs(query(collectionRef, ...branchConstraint, where('date', '==', value)))
            ));
            if (!auth.currentUser || auth.currentUser.uid !== uid || window.currentUser !== profile) {
                throw new Error('Your sign-in session changed. Reload attendance and try again.');
            }
            const records = new Map();
            snapshots.forEach(snapshot => snapshot.docs.forEach(item =>
                records.set(item.id, { id: item.id, data: item.data() })
            ));
            return deduplicateAttendance([...records.values()]);
        }

        function canWriteAttendance(action) {
            if (isAdmin) return true;
            return window.currentUser?.role === 'user'
                && window.currentUser?.branch === currentUserBranch
                && window.currentUser?.modulePermissions?.['view-attendance']?.[action] === true;
        }

        function attendanceWriteAccessMessage(action) {
            return 'Your branch account has Attendance viewing access but not '
                + (action === 'edit' ? 'Edit' : 'Add') + ' permission. '
                + 'Ask the administrator to enable Users → Attendance → '
                + (action === 'edit' ? 'Edit' : 'Add') + ' for this account.';
        }

        function attendanceSaveFailure(error) {
            const code = String(error?.code || '');
            const message = String(error?.message || '');
            if (/Sequential IDs.*not initialized|ID counter.*unavailable/i.test(message))
                return 'Attendance ID counter is not initialized. An administrator must initialize the daily_attendance counter before branch users can create records.';
            if (code === 'permission-denied' || code === 'firestore/permission-denied')
                return 'Firestore denied attendance access. Confirm your user has Attendance Add/Edit permission, an active licence, and the correct assigned branch. Check that the published Firestore rules match the app.';
            if (code === 'failed-precondition' || code === 'firestore/failed-precondition')
                return 'An attendance database query requires an index or a valid rule. Ask the administrator to verify the named Firestore database indexes and rules.';
            if (code === 'resource-exhausted' || code === 'firestore/resource-exhausted')
                return 'Firestore quota has been reached. Check Firebase usage and retry when capacity is available.';
            if (code === 'unavailable' || code === 'firestore/unavailable')
                return 'Unable to connect to Firebase. Check your internet connection and retry.';
            return 'Attendance could not be saved: ' + (message || 'Unknown database error.') + (code ? ' (' + code + ')' : '');
        }

        function invalidateAttendanceMonthCache() {
            attendanceMonthCache.clear();
        }

        // Formatting Helpers
        window.formatDateToDDMMMYYYY = formatDisplayDate;

        // --- UI Modal Controls ---
        window.closeAttModal = function() {
            document.getElementById('attModal').style.display = 'none';
            window.resetAttForm();
        }
        window.openLeaveModal = async function() {
            try {
                await window.loadDropdowns();
                if (!allEmployees.length) {
                    alert(isAdmin ? 'No staff or therapists registered. Add an employee in HR before requesting leave.' : 'No employees available in your branch. Contact your administrator.');
                    return;
                }
                if (!Array.from(document.getElementById('leaveBranch').options).some(o=>o.value)) {
                    alert('No branch registered. Add a branch before requesting leave.');
                    return;
                }
                document.getElementById('leave-form').reset();
                const search=document.querySelector('#leaveModal .attendance-employee-search');
                if(search){search.value='';search.dispatchEvent(new Event('input'));}
                document.getElementById('leaveDate').value = normalizeDateKey(new Date());
                document.getElementById('leaveModal').style.display = 'flex';
            } catch(e) { alert('Unable to load leave request directory: '+e.message); }
        }
        window.closeLeaveModal = function() {
            document.getElementById('leaveModal').style.display = 'none';
            document.getElementById('leave-form').reset();
        }

        // Set Default Date to Today
        const now = new Date();
        const todayString = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().split('T')[0];
        const isAttendanceSunday = key => /^\d{4}-\d{2}-\d{2}$/.test(key || '') && new Date(key+'T12:00:00').getDay() === 0;
        let selectedAttendanceDate=todayString;
        function renderAttendanceWeek(){
          const start=new Date(selectedAttendanceDate+'T12:00:00');start.setDate(start.getDate()-((start.getDay()+6)%7));const end=new Date(start);end.setDate(end.getDate()+6);
          document.getElementById('attWeekLabel').textContent=formatDisplayDate(window.getLocalDateString(start))+' – '+formatDisplayDate(window.getLocalDateString(end));
          const days=document.getElementById('attWeekDays');days.replaceChildren();
          for(let i=0;i<7;i++){const d=new Date(start);d.setDate(d.getDate()+i);const key=window.getLocalDateString(d),btn=document.createElement('button');btn.type='button';btn.className='dashboard-week-day';btn.setAttribute('aria-pressed',String(key===selectedAttendanceDate));btn.setAttribute('aria-label',key);if(key===todayString)btn.classList.add('dashboard-week-day-today');for(const [cls,value] of [['name',d.toLocaleDateString('en-IN',{weekday:'short'})],['number',String(d.getDate()).padStart(2,'0')],['year',"'"+String(d.getFullYear()).slice(-2)]]){const span=document.createElement('span');span.className='dashboard-week-day-'+cls;span.textContent=value;btn.append(span);}if(isAttendanceSunday(key)){btn.disabled=true;btn.classList.add('attendance-sunday');btn.setAttribute('aria-label',key+' — Sunday holiday');btn.setAttribute('aria-pressed','false');btn.title='Sunday holiday';}else{btn.onclick=()=>window.selectAttendanceDate(key);}days.append(btn);}
        }
        window.selectAttendanceDate=key=>chooseDay(key,clinic.value);
        window.shiftAttendanceWeek=offset=>{const d=new Date(selectedAttendanceDate+'T12:00:00');d.setDate(d.getDate()+offset);window.selectAttendanceDate(window.getLocalDateString(d));};
        renderAttendanceWeek();
        document.getElementById("attDate").value = todayString;
        document.getElementById("filterAttMonth").value = todayString.slice(0, 7);

        // Ensure Admin UI checks
        const isAdmin = window.currentUser?.role === 'admin';
        const currentUserBranch = typeof window.currentUser?.branch === 'string' ? window.currentUser.branch : '';
        const canAccessAttendance = isAdmin || Boolean(window.currentUser && currentUserBranch.trim() && currentUserBranch !== 'Unknown');
        const repairAttendanceButton = document.getElementById('repairAttendanceCounterBtn');
        if (repairAttendanceButton) {repairAttendanceButton.hidden = !isAdmin;repairAttendanceButton.closest('details').hidden=!isAdmin;}
        window.repairAttendanceCounter = async function() {
            if (!isAdmin || window.currentUser?.role !== 'admin') {
                return alert('Only a clinic administrator may initialize attendance IDs.');
            }
            if (!window.confirm('Repair the attendance ID counter only if new records cannot be created. If it is missing, this scans historical attendance once. Pause attendance imports and new submissions before continuing. Continue?')) return;
            const button = document.getElementById('repairAttendanceCounterBtn');
            if (button) { button.disabled = true; button.textContent = 'Checking Attendance IDs…'; }
            try {
                const {initializeMissingDocumentIdCounter} = await import('../../../js/document-ids.js');
                await initializeMissingDocumentIdCounter(db, 'daily_attendance');
                if (window.careNotice) void window.careNotice('Attendance ID counter is ready. Branch users with Attendance Add permission can retry saving.', 'success');
                else alert('Attendance ID counter is ready.');
            } catch (error) {
                console.error('Unable to repair attendance ID counter:', error);
                const message = attendanceSaveFailure(error);
                if (window.careNotice) void window.careNotice(message, 'error');
                else alert(message);
            } finally {
                if (button) { button.disabled = false; button.innerHTML = '<span class="material-symbols-rounded" aria-hidden="true">wrench</span> Repair Attendance IDs'; }
            }
        };

        if (!isAdmin) {
            const style = document.createElement('style');
            style.innerHTML = `.admin-only-col { display: none !important; }`;
            document.head.appendChild(style);
        }

        function canManageAttendanceRecord(data) {
            return isAdmin || (canAccessAttendance && data?.branch === currentUserBranch);
        }

        function canEditSavedAttendance(data) {
            const date=normalizeDateKey(data?.date);
            return Boolean(data?.branch && date && date<=todayString && !isAttendanceSunday(date) && canManageAttendanceRecord(data) && canWriteAttendance('edit'));
        }

        function escapeAttendanceText(value) {
            return String(value).replace(/[&<>"']/g, character => ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            })[character]);
        }

        // Explicit role dropdown and branch-aware employee directory.
        const employeeType = document.createElement('select');
        employeeType.id = 'attEmployeeType';
        employeeType.className = 'form-input';
        employeeType.setAttribute('aria-label', 'Employee type');
        employeeType.innerHTML = '<option value="">All staff / therapists</option><option value="Staff">Staff</option><option value="Therapist">Therapist</option>';
        const typeLabel = document.createElement('label');
        typeLabel.className = 'form-label';
        typeLabel.htmlFor = employeeType.id;
        typeLabel.textContent = 'Employee Type';
        const employeeSelect = document.getElementById('attEmployee');
        employeeSelect.parentElement.prepend(typeLabel, employeeType);
        employeeType.style.marginBottom = '8px';
        function renderAttendanceEmployees(preferredId = '', preferredType = '') {
            const branch = document.getElementById('attBranch').value;
            const type = employeeType.value;
            const search = employeeSelect.parentElement.querySelector('.attendance-employee-search');
            if (search) search.value = '';
            const employees = allEmployees.filter(emp =>
                (!type || emp.type === type) &&
                (!branch || normalizeAttendanceBranch(emp.branch) === normalizeAttendanceBranch(branch)));
            employeeSelect.replaceChildren(new Option(employees.length ? 'Select Employee' : 'No matching staff or therapists', ''));
            for (const role of ['Staff', 'Therapist']) {
                const group = document.createElement('optgroup');
                group.label = role;
                for (const emp of employees.filter(item => item.type === role)) {
                    const option = new Option(emp.name, emp.id);
                    Object.assign(option.dataset, {name: emp.name, type: emp.type, branch: emp.branch || ''});
                    group.append(option);
                    if (emp.id === preferredId && (!preferredType || emp.type === preferredType)) option.selected = true;
                }
                if (group.children.length) employeeSelect.append(group);
            }
            if (preferredId) {
                const match = [...employeeSelect.options].find(o => o.value === preferredId && (!preferredType || o.dataset.type === preferredType));
                if (match) match.selected = true;
            }
        }
        employeeType.addEventListener('change', () => renderAttendanceEmployees());
        document.getElementById('attBranch').addEventListener('change', () => renderAttendanceEmployees());
        // Search filters the native select without changing saved employee identifiers.
        for (const id of ['attEmployee','leaveEmployee']) {
            const select = document.getElementById(id);
            const search = document.createElement('input');
            search.type = 'search';
            search.className = 'form-input attendance-employee-search';
            search.placeholder = 'Search staff or therapist...';
            search.setAttribute('aria-label','Search staff or therapist');
            search.style.marginBottom = '8px';
            select.before(search);
            search.addEventListener('input', () => {
                const term = search.value.trim().toLowerCase();
                for (const option of select.options) {
                    option.hidden = !!option.value && !option.textContent.toLowerCase().includes(term) && !option.selected;
                    option.disabled = option.hidden;
                }
            });
        }
        // --- 1. LOAD DROPDOWNS (WITH RBAC) ---
        window.loadDropdowns = async function() {
            try {
                if (!canAccessAttendance) {
                    throw new Error('Your account does not have an assigned branch for attendance access.');
                }
                const branchSelect = document.getElementById('attBranch');
                const leaveBranchSelect = document.getElementById('leaveBranch');
                const filterBranchSelect = document.getElementById('filterAttBranch');
                const reportBranchSelect = document.getElementById('reportBranch');
                const bulkBranchSelect = document.getElementById('bulkAttendanceBranch');
                let branchesRequest = Promise.resolve(null);

                if (!isAdmin) {
                    [branchSelect, leaveBranchSelect, filterBranchSelect, reportBranchSelect].forEach((select, index) => {
                        select.replaceChildren(new Option(currentUserBranch, currentUserBranch));
                        select.disabled = true;
                        if (index < 2) select.style.background = 'var(--grey-med)';
                    });
                    bulkBranchSelect.replaceChildren(new Option(currentUserBranch, currentUserBranch));
                    bulkBranchSelect.disabled = true;
                } else {
                    branchesRequest = readBranches(true);
                }

                const [bSnap, tSnap, sSnap] = await Promise.all([
                    branchesRequest,
                    readEmployees('therapists', isAdmin, isAdmin ? '' : currentUserBranch),
                    readEmployees('staff', isAdmin, isAdmin ? '' : currentUserBranch)
                ]);

                if (bSnap) {
                    let bHtml = '<option value="">Select Branch</option>';
                    let fHtml = '<option value="">All Branches</option>';
                    bSnap.forEach(branchDoc => {
                        const bName = escapeAttendanceText(branchDoc.data().name || '');
                        if(!bName)return;
                        bHtml += `<option value="${bName}">${bName}</option>`;
                        fHtml += `<option value="${bName}">${bName}</option>`;
                    });
                    branchSelect.innerHTML = bHtml;
                    leaveBranchSelect.innerHTML = bHtml;
                    filterBranchSelect.innerHTML = fHtml;
                    reportBranchSelect.innerHTML = fHtml;
                    const current=bulkBranchSelect.value;
                    bulkBranchSelect.innerHTML = fHtml;
                    bulkBranchSelect.value=current || (bulkBranchSelect.options.length===2?bulkBranchSelect.options[1].value:'');
                }

                allEmployees = [];
                tSnap.forEach(doc => allEmployees.push({
                    id: doc.id,
                    legacyIds: [doc.data().id, doc.data().therapistId],
                    name: doc.data().name,
                    type: 'Therapist',
                    branch: doc.data().branch
                }));
                sSnap.forEach(doc => allEmployees.push({
                    id: doc.id,
                    legacyIds: [doc.data().id, doc.data().empId],
                    name: doc.data().name,
                    type: 'Staff',
                    branch: doc.data().branch
                }));
                allEmployees = allEmployees.filter(emp => typeof emp.name === 'string' && emp.name.trim());
                allEmployees.sort((a, b) => a.name.localeCompare(b.name));

                let empHtml = allEmployees.length ? '<option value="">Select Employee</option>' : '<option value="">No staff or therapists registered</option>';
                allEmployees.forEach(emp => {
                    empHtml += `<option value="${escapeAttendanceText(emp.id)}" data-name="${escapeAttendanceText(emp.name)}" data-type="${escapeAttendanceText(emp.type)}" data-branch="${escapeAttendanceText(emp.branch || "")}">${escapeAttendanceText(emp.name)} (${emp.type})</option>`;
                });
                
                renderAttendanceEmployees();
                document.getElementById('leaveEmployee').innerHTML = empHtml;

            } catch(e) {
                console.error("Error loading attendance dropdowns:", e);
                throw e;
            }
        };

        window.handleEmployeeSelect = function() {
            const select = document.getElementById('attEmployee');
            const selectedOption = select.options[select.selectedIndex];
            if(selectedOption && selectedOption.value && isAdmin) {
                const empBranch = selectedOption.getAttribute('data-branch');
                if(empBranch) document.getElementById('attBranch').value = empBranch;
            }
        };

        const ba = id => document.getElementById(id);
        const panel=ba('bulkAttendanceModal'), day=ba('bulkAttendanceDate'), clinic=ba('bulkAttendanceBranch');
        const options=['Present','Leave','Half-Day'];
        let busy=false, loadedDay='', loadedBranch='';
        const marks=()=>[...panel.querySelectorAll('.bulk-attendance-status')];
        const changedMark=m=>!m.disabled&&Boolean(m.value)&&m.value!==m.dataset.original;
        const dirty=()=>marks().some(changedMark);
        function showRoster(open){
            panel.classList.toggle('ba-editing',open);
            if(open){
                if(!panel.open)panel.showModal();
                panel.querySelector('.ba-roster').scrollTop=0;
            }else panel.close();
        }
        function dismissRoster(){
            if(busy || (dirty()&&!confirm('Discard unsaved attendance changes?')))return;
            bulkAttendanceLoadVersion++;
            ba('bulkAttendanceBody').replaceChildren();
            showRoster(false);
        }
        ba('baToggle').onclick=dismissRoster;
        panel.addEventListener('cancel',event=>{event.preventDefault();dismissRoster();});
        function showTotals(values){
            const present=values.filter(x=>x==='Present').length;
            const leave=values.filter(x=>x==='Leave').length;
            const absent=values.filter(x=>x==='Absent').length+leave;
            const half=values.filter(x=>x==='Half-Day').length;
            ba('baSummary').innerHTML=[['Present',present],['Absent',absent],['Half-day',half]]
                .map(([name,n])=>`<span><b>${n}</b>${name}</span>`).join('');
            ba('baRecorded').textContent=(present+absent+half)+' marked'+(leave?' · Includes '+leave+' on leave':'')+(dirty()?' · Unsaved':'');
        }
        function syncMarks(){
            const rows=marks(), count=rows.filter(m=>m.value).length;
            showTotals(rows.map(m=>m.value));
            ba('baToggle').disabled=busy;
            ba('baCount').textContent=rows.length+' employees';
            ba('baProgress').textContent=count+' of '+rows.length+' marked';
            ba('baAll').disabled=busy||!rows.some(m=>!m.disabled && m.value!=='Present');
            ba('submitBulkAttendanceBtn').disabled=busy||!dirty();
            ba('baNext').disabled=busy||day.value>=todayString;
            ba('baPrev').disabled=busy;
            day.disabled=busy;clinic.disabled=busy||!isAdmin;
            for(const m of rows)for(const btn of m.closest('tr').querySelectorAll('button')){
                btn.disabled=busy||m.disabled;
                btn.setAttribute('aria-pressed',String(m.value===btn.dataset.mark));
            }
        }
        panel.addEventListener('click',event=>{
            const btn=event.target.closest('[data-mark]');
            if(!btn||busy||btn.disabled)return;
            btn.closest('tr').querySelector('input').value=btn.dataset.mark;
            syncMarks();
        });
        ba('baAll').onclick=()=>{
            if(busy)return;
            const editable=marks().filter(m=>!m.disabled);
            if(isAdmin&&!clinic.value&&!confirm('Mark all displayed employees across all branches present?'))return;
            if(editable.some(m=>m.value&&m.value!=='Present')&&!confirm('Replace leave and half-day marks with Present?'))return;
            editable.forEach(m=>m.value='Present');syncMarks();
        };
        day.max=todayString;
        function chooseDay(date,branch){
            if(busy||!date||date>todayString||(dirty()&&!confirm('Discard unsaved attendance changes?'))){
                day.value=loadedDay;clinic.value=loadedBranch;return;
            }
            day.value=date;clinic.value=branch;
            selectedAttendanceDate=date;renderAttendanceWeek();
            if(panel.open)window.renderBulkAttendance();
            window.setAttendanceView('today');
        }
        for(const [id,delta] of [['baPrev',-1],['baNext',1]])ba(id).onclick=()=>{
            const date=new Date(day.value+'T12:00:00');date.setDate(date.getDate()+delta);
            chooseDay(window.getLocalDateString(date),clinic.value);
        };
        window.openBulkAttendance = function(date=selectedAttendanceDate,branch=clinic.value){
            if(panel.open)return;
            day.value=date;
            clinic.value=isAdmin?branch:currentUserBranch;
            if(date!==selectedAttendanceDate){selectedAttendanceDate=date;renderAttendanceWeek();window.setAttendanceView('today');}
            showRoster(true);
            window.renderBulkAttendance();
        };
        window.openAttModal=()=>window.openBulkAttendance();

        window.renderBulkAttendance = async function() {
            const requestVersion = ++bulkAttendanceLoadVersion;
            const date = document.getElementById('bulkAttendanceDate').value;
            const branch = document.getElementById('bulkAttendanceBranch').value;
            const body = document.getElementById('bulkAttendanceBody');
            const message = document.getElementById('bulkAttendanceMessage');
            loadedDay=date;loadedBranch=branch;body.replaceChildren();
            panel.querySelector('.ba-roster').scrollTop=0;

            syncMarks();message.textContent='';
            body.innerHTML = '<tr><td colspan="4" style="text-align:center;">Loading attendance...</td></tr>';
            if (!date || (!isAdmin && !branch)) {
                body.innerHTML = '<tr><td colspan="4" style="text-align:center;">Choose a date and branch.</td></tr>';

                message.textContent = 'Select a date and an authorised branch.';
                return;
            }

            const employees = allEmployees
                .filter(employee => branch ? employee.branch===branch : isAdmin && employee.branch?.trim())
                .sort((left, right) => left.name.localeCompare(right.name));
            if (!employees.length) {
                body.innerHTML = '<tr><td colspan="4" style="text-align:center;">No staff or therapists are assigned to this branch in the directory.</td></tr>';
                message.textContent = 'Check the Staff and Therapist directories and confirm their branch is set to the selected branch.';
                return;
            }

            try {
                const monthRecords = await getAttendanceForDate(date, branch);
                if (requestVersion !== bulkAttendanceLoadVersion) return;
                const existingByEmployee = new Map();
                monthRecords.forEach(record => {
                    if (normalizeDateKey(record.data.date) === date && ((isAdmin && !branch) || record.data.branch===branch)) {
                        existingByEmployee.set(JSON.stringify([record.data.branch,attendanceEmployeeKey(record.data)]), record);
                    }
                });
                const locked=isAttendanceSunday(date)||date>todayString;
                body.innerHTML = employees.map(employee => {
                    const prior=existingByEmployee.get(JSON.stringify([employee.branch,`${employee.type}:${employee.id}`]))?.data;
                    const status=[...options,'Absent'].includes(prior?.status)?prior.status:'';
                    const name=escapeAttendanceText(employee.name);
                    const disabled=locked||!canWriteAttendance(prior?'edit':'add');
                    return `<tr><td><strong>${name}</strong><small>${employee.type}${!branch?' · '+escapeAttendanceText(employee.branch):''}${status==='Absent'?' · Absent':''}</small>
                        <input type="hidden" class="bulk-attendance-status" data-branch="${escapeAttendanceText(employee.branch)}" data-employee-id="${escapeAttendanceText(employee.id)}" data-employee-type="${employee.type}" data-original="${status}" value="${status}" ${disabled?'disabled':''}></td>
                        ${options.map(value=>`<td><button type="button" data-mark="${value}" aria-label="${name} — ${value}">${value[0]}</button></td>`).join('')}</tr>`;
                }).join('');
                message.textContent=locked?'Sunday is a weekly holiday. Attendance is read-only.':'';
                syncMarks();
            } catch (error) {
                if (requestVersion !== bulkAttendanceLoadVersion) return;
                console.error('Unable to load attendance for bulk posting:', error);
                body.innerHTML = '<tr><td colspan="4" role="alert" style="text-align:center;color:var(--danger);">Unable to load saved attendance for this date.</td></tr>';
                message.textContent = error?.message || 'Check attendance access and try again.';
            }
        };

        window.submitBulkAttendance = async function() {
            const button = document.getElementById('submitBulkAttendanceBtn');
            if(button.disabled||busy)return;
            const notify=message=>{if(panel.open)ba('bulkAttendanceMessage').textContent=message;else window.alert(message);};
            const date = document.getElementById('bulkAttendanceDate').value;
            const branch = document.getElementById('bulkAttendanceBranch').value;
            let statuses = [...document.querySelectorAll('#bulkAttendanceBody .bulk-attendance-status')];
            if (!date || (!isAdmin && !branch)) return notify('Select an attendance date and branch.');
            if(isAttendanceSunday(date))return notify('Sunday is a weekly holiday. Attendance cannot be added or edited.');
            if(date>todayString)return notify('Future attendance cannot be posted.');
            if(!canAccessAttendance||(!isAdmin&&branch!==currentUserBranch))return notify('Branch access denied.');
            if (!statuses.length) return notify('No staff or therapists are available for this branch.');
            if(date!==loadedDay||branch!==loadedBranch)return;
            const missing = statuses.filter(select => !select.disabled && !select.value);
            if (missing.length) {
                if (!window.confirm(`Save the marked attendance only? ${missing.length} employee${missing.length===1?' is':'s are'} unmarked and will remain unchanged.`)) return;
            }

            busy=true;syncMarks();
            button.textContent = 'Saving…';
            let savedCount = 0, stage='checking existing attendance';
            notify('');
            try {

                const monthRecords = await getAttendanceForDate(date, branch);
                const existingByEmployee = new Map();
                monthRecords.forEach(record => {
                    if (normalizeDateKey(record.data.date) === date && ((isAdmin && !branch) || record.data.branch===branch)) {
                        existingByEmployee.set(JSON.stringify([record.data.branch,attendanceEmployeeKey(record.data)]), record);
                    }
                });
                // Recheck against the latest saved marks before requiring Edit.
                statuses = statuses.filter(select => {
                    const prior = existingByEmployee.get(JSON.stringify([select.dataset.branch,`${select.dataset.employeeType}:${select.dataset.employeeId}`]));
                    if(!changedMark(select))return false;
                    if(prior?.data.status===select.value)return false;
                    if((prior?.data.status||'')!==select.dataset.original)throw Error('Attendance changed elsewhere. Reload before saving.');
                    return true;
                });
                if (!statuses.length) return notify('All selected attendance marks are already saved.');
                const newRecordCount = statuses.filter(select => {
                    const employee = allEmployees.find(item =>
                        item.id === select.dataset.employeeId
                        && item.type === select.dataset.employeeType
                        && item.branch===select.dataset.branch && (branch ? item.branch===branch : isAdmin)
                    );
                    return employee && !existingByEmployee.has(JSON.stringify([employee.branch,`${employee.type}:${employee.id}`]));
                }).length;
                const editedRecordCount = statuses.length - newRecordCount;
                if (newRecordCount && !canWriteAttendance('add')) throw new Error(attendanceWriteAccessMessage('add'));
                if (editedRecordCount && !canWriteAttendance('edit')) throw new Error(attendanceWriteAccessMessage('edit'));
                stage='verifying the registered branch';
                const branchIds=new Map();
                for(const name of new Set(statuses.map(m=>m.dataset.branch))){
                    if(!name || (branch && name!==branch) || (!isAdmin && name!==currentUserBranch))throw Error('Branch selection changed. Reopen attendance.');
                    // A status correction preserves the original branch identity;
                    // resolve a registered ID only when creating a new record.
                    const hasNew=statuses.some(m=>m.dataset.branch===name&&!existingByEmployee.has(JSON.stringify([name,`${m.dataset.employeeType}:${m.dataset.employeeId}`])));
                    if(hasNew)branchIds.set(name,await resolveRegisteredBranchId(name));
                }
                stage='reserving attendance IDs';
                const newRecordIds = isAdmin && newRecordCount
                    ? await reserveNextDocumentIds(db, 'daily_attendance', 'ATT', newRecordCount, isAdmin)
                    : [];
                let nextNewRecordId = 0;
                const writes = statuses.map(select => {
                    const employee = allEmployees.find(item =>
                        item.id === select.dataset.employeeId
                        && item.type === select.dataset.employeeType
                        && item.branch===select.dataset.branch && (branch ? item.branch===branch : isAdmin)
                    );
                    if (!employee) throw new Error('The staff directory changed. Reload attendance and try again.');
                    const existingRecord = existingByEmployee.get(JSON.stringify([employee.branch,`${employee.type}:${employee.id}`]));
                    const existing = existingRecord?.data;
                    const attendanceId = existingRecord?.id || (isAdmin ? newRecordIds[nextNewRecordId++] : null);
                    return {
                        id:attendanceId, original:select.dataset.original, select,
                        ref: attendanceId ? doc(db, 'daily_attendance', attendanceId) : null,
                        data: {
                            id: attendanceId,
                            date,
                            empId: employee.id,
                            empName: employee.name,
                            empType: employee.type,
                            branch:employee.branch,
                            branchId:branchIds.get(employee.branch)||existing?.branchId||null,
                            status: select.value,
                            notes: existing?.notes || '',
                            createdAt: existing?.createdAt || new Date(),
                            updatedAt: new Date()
                        }
                    };
                });
                function committed(group){
                    savedCount+=group.length;
                    group.forEach(({select})=>{select.dataset.original=select.value;select.disabled=!canWriteAttendance('edit');});
                    invalidateAttendanceMonthCache();
                    button.textContent='Saving '+savedCount+' / '+writes.length;
                }
                if(!isAdmin){
                    const {saveBranchRoster}=await import('./create-attendance.mjs?v=status-correction2');
                    await saveBranchRoster(db,writes,{doc,runTransaction,serverTimestamp},value=>{stage=value;},committed);
                }else{
                    stage='saving administrator attendance';
                    for(let offset=0;offset<writes.length;offset+=450){
                        const group=writes.slice(offset,offset+450);
                        const batch=writeBatch(db);
                        group.forEach(write=>{
                            if(write.original)batch.update(write.ref,{status:write.data.status,updatedAt:serverTimestamp()});
                            else batch.set(write.ref,write.data,{merge:true});
                        });
                        await batch.commit();
                        committed(group);
                    }
                }
                showRoster(false);
                statuses.forEach(m=>{m.dataset.original=m.value;m.disabled=!canWriteAttendance('edit');});
                try {
                    await window.loadAttendanceLog();
                } catch (refreshError) {
                    console.error('Bulk attendance was saved, but the attendance views could not be refreshed:', refreshError);
                    notify(`Attendance was saved for ${savedCount} employees, but the views could not be refreshed. Reload the page to see the records.`);
                    return;
                }
                notify(`Attendance saved for ${savedCount} on ${window.formatDateToDDMMMYYYY(date)}.`);
            } catch (error) {
                console.error('Bulk attendance submit failed:', error);
                const detail=error.code==='permission-denied' ? 'Firestore denied access while '+stage+'.' : attendanceSaveFailure(error);
                notify(savedCount+' of '+statuses.length+' changes confirmed. '+detail+' Your remaining selections are still here.');
            } finally {
                busy=false;syncMarks();
                button.textContent = 'Save Attendance';
            }
        };

        window.handleLeaveEmployeeSelect = function() {
            const select = document.getElementById('leaveEmployee');
            const selectedOption = select.options[select.selectedIndex];
            if(selectedOption && selectedOption.value && isAdmin) {
                const empBranch = selectedOption.getAttribute('data-branch');
                if(empBranch) document.getElementById('leaveBranch').value = empBranch;
            }
        };

        // --- 2. LEAVE REQUESTS LOGIC ---
        window.submitLeaveRequest = async function() {
            const btn = document.getElementById('submitLeaveBtn');
            if (btn.disabled) return;
            const date = document.getElementById('leaveDate').value;
            const selectEmp = document.getElementById('leaveEmployee');
            const empId = selectEmp.value;
            const branch = document.getElementById('leaveBranch').value;
            const reason = document.getElementById('leaveReason').value.trim();

            if(!date || !empId || !branch || !reason) {
                return alert("All fields are required to submit a leave request.");
            }

            if(selectEmp.selectedOptions[0]?.dataset.branch !== branch) return alert('Select the employee’s registered branch.');
            const empName = selectEmp.options[selectEmp.selectedIndex].getAttribute('data-name');
            const empType = selectEmp.options[selectEmp.selectedIndex].getAttribute('data-type');
            let branchId;
            try { branchId = await resolveRegisteredBranchId(branch); }
            catch (error) { return alert(error.message); }

            btn.innerText = 'Submitting...';
            btn.disabled = true;

            const payload = {
                date: date, empId: empId, empName: empName, empType: empType, branch: branch, branchId, reason: reason,
                status: 'Pending', createdAt: serverTimestamp()
            };

            try {
                const [leaveId] = await reserveNextDocumentIds(db, "leave_requests", "LEV", 1, isAdmin);
                const ref = doc(db, "leave_requests", leaveId);
                await runTransaction(db, async transaction => {
                    if ((await transaction.get(ref)).exists()) throw new Error("Leave request ID already exists.");
                    transaction.set(ref, { ...payload, leaveId });
                });
                window.closeLeaveModal();
                if(window.careNotice) void window.careNotice('Leave request submitted successfully!\nLeave Request ID: '+leaveId,'success');
                else alert('Leave request submitted successfully!\nLeave Request ID: '+leaveId);
                window.loadLeaveRequests();
            } catch(e) {
                console.error("Leave submission failed:", e);
                alert(e.message || "Failed to submit request.");
            }

            btn.innerText = 'Submit Request';
            btn.disabled = false;
        }

        let loadLeaveRequestsVersion = 0;
        window.loadLeaveRequests = async function() {
            const requestUid = auth.currentUser?.uid;
            const requestVersion = ++loadLeaveRequestsVersion;
            const isCurrent = () => !!requestUid && auth.currentUser?.uid === requestUid && requestVersion === loadLeaveRequestsVersion;
            if (!requestUid) return;
            const tableBody = document.getElementById('leaveReqBody');
            try {
                let q;
                if (!isAdmin) {
                    q = query(collection(db, "leave_requests"), where("branch", "==", window.currentUser.branch));
                } else {
                    q = collection(db, "leave_requests");
                }
                
                const snap = await sharedRead(['attendance-leave-requests', requestUid, window.currentUser?.role, window.currentUser?.branch || ''], () => getDocs(q));
                if (!isCurrent()) return;
                tableBody.innerHTML = '';
                
                if(snap.empty) {
                    tableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color: var(--text-muted);">No leave requests found.</td></tr>';
                    return;
                }

                let reqs = [];
                snap.forEach(docSnap => reqs.push({id: docSnap.id, data: docSnap.data()}));
                reqs.sort((a,b) => new Date(b.data.date) - new Date(a.data.date));

                reqs.forEach(req => {
                    const data = req.data;
                    let badgeCls = 'badge-pending';
                    if(data.status === 'Approved') badgeCls = 'badge-present';
                    if(data.status === 'Rejected') badgeCls = 'badge-rejected';

                    const tr = document.createElement('tr');
                    const cell = (label, value) => {
                        const td = tr.insertCell();
                        td.dataset.label = label;
                        td.textContent = String(value ?? '');
                        return td;
                    };
                    tr.dataset.recordId = data.leaveId || req.id;
                    const dateCell = cell('Date', window.formatDateToDDMMMYYYY(data.date));
                    const idLabel = document.createElement('small');
                    idLabel.style.display = 'block';
                    idLabel.textContent = data.leaveId || req.id;
                    dateCell.appendChild(idLabel);
                    cell('Employee', [data.empName, data.empType].filter(Boolean).join(' · '));
                    cell('Branch', data.branch);
                    cell('Reason', data.reason);
                    const statusCell = cell('Status', '');
                    const badge = document.createElement('span');
                    badge.className = 'badge ' + badgeCls;
                    badge.textContent = data.status || '';
                    statusCell.appendChild(badge);
                    const actions = cell('Actions', '--');
                    actions.className = 'no-print admin-only-col';
                    if (isAdmin && data.status === 'Pending') {
                        actions.textContent = '';
                        for (const [label, handler] of [
                            ['Approve', () => window.approveLeave(req.id, data.date, data.empId, data.empName, data.empType, data.branch, data.reason)],
                            ['Reject', () => window.rejectLeave(req.id)]
                        ]) {
                            const button = document.createElement('button');
                            button.type = 'button';
                            button.className = 'btn-outline';
                            button.textContent = label;
                            button.addEventListener('click', handler);
                            actions.appendChild(button);
                        }
                    }
                    tableBody.appendChild(tr);
                });
            } catch(e) {
                if (!isCurrent()) return;
                console.error("Error loading leave requests:", e);
                tableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color: var(--danger);">Error loading leave requests.</td></tr>';
            }
        }

        window.approveLeave = async function(reqId, rDate, rEmpId, rEmpName, rEmpType, rBranch, rReason) {
            if(!await (window.careConfirm ?? window.confirm.bind(window))(`Approve leave for ${rEmpName} on ${rDate}?`)) return;
            try {
                const monthRecords = await getAttendanceMonth(rDate.slice(0, 7));
                const existingRecord = monthRecords.find(record =>
                    normalizeDateKey(record.data.date) === rDate
                    && record.data.empType === rEmpType
                    && normalizeAttendanceBranch(record.data.branch) === normalizeAttendanceBranch(rBranch)
                    && attendanceEmployeeKey(record.data) === attendanceEmployeeKey({
                        empId: rEmpId, empType: rEmpType, empName: rEmpName, branch: rBranch
                    })
                );
                const employee = findAttendanceEmployee(rEmpId, rEmpType, rBranch, rEmpName);
                const linkedEmployeeId = employee?.id || rEmpId;
                const attendanceId = existingRecord?.id || (
                    await reserveNextDocumentIds(db, 'daily_attendance', 'ATT', 1, isAdmin)
                )[0];
                const batch = writeBatch(db);
                batch.update(doc(db, "leave_requests", reqId), { status: 'Approved' });
                batch.set(doc(db, "daily_attendance", attendanceId), {
                    id: attendanceId,
                    date: rDate, empId: linkedEmployeeId, empName: rEmpName, empType: rEmpType, branch: rBranch,
                    status: 'Leave', notes: 'Approved Leave: ' + rReason, createdAt: new Date(), updatedAt: new Date()
                }, { merge: true });
                await batch.commit();

                alert("Leave approved and attendance marked.");
                invalidateAttendanceMonthCache();
                await Promise.all([
                    window.loadLeaveRequests(),
                    window.loadAttendanceLog(),
                    window.generateMonthlyReport()
                ]);
            } catch(e) {
                if (!isCurrent()) return;
                console.error("Error approving leave:", e);
                alert("Failed to approve leave.");
            }
        }

        window.rejectLeave = async function(reqId) {
            if(!await (window.careConfirm ?? window.confirm.bind(window))("Reject this leave request?")) return;
            try {
                await updateDoc(doc(db, "leave_requests", reqId), { status: 'Rejected' });
                window.loadLeaveRequests();
            } catch(e) {
                if (!isCurrent()) return;
                alert("Failed to reject leave.");
            }
        }

        // Period selector: daily summary is the first view; monthly matrix remains available.
        window.setAttendanceView = function(view = 'today') {
            resetDailyReport();
            const period = ['today', 'week', 'month'].includes(view) ? view : 'today';
            const isMonth = period === 'month';
            const matrix = document.getElementById('monthlyReportContainer');
            const dailyLog = document.getElementById('daily-log-container');
            if (!matrix || !dailyLog) return;
            matrix.hidden = !isMonth;
            dailyLog.hidden = isMonth;
            const choices = {today:'attTodayViewBtn',week:'attWeekViewBtn',month:'attMonthViewBtn'};
            Object.entries(choices).forEach(([key,id]) => {
                const button = document.getElementById(id);
                button?.classList.toggle('active',key===period);
                button?.setAttribute('aria-pressed',String(key===period));
            });
            const hint = document.getElementById('attendanceViewHint');
            if (hint) hint.textContent = {
                today:"Daily reports ending "+formatDisplayDate(selectedAttendanceDate),
                week:"Monday to Sunday attendance records",
                month:"Full month attendance matrix"
            }[period];
            const filter = document.getElementById('filterAttPeriod');
            if(filter) filter.value = period === 'week' ? 'this-week' : period === 'today' ? 'recent' : 'this-month';
            if (!isMonth) window.loadAttendanceLog?.();
            else window.generateMonthlyReport?.();
        };

        // --- 3. MONTHLY REPORT LOGIC (DEFAULT ON LOAD) ---
        window.initializeMonthlyMatrix = function() {
            const d = new Date();
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            document.getElementById('reportMonth').value = `${yyyy}-${mm}`;
            return window.generateMonthlyReport();
        }

        window.generateMonthlyReport = async function() {
            const requestVersion = ++monthlyReportVersion;
            const monthVal = document.getElementById('reportMonth').value; // YYYY-MM
            const branchFilter = document.getElementById('reportBranch').value.toLowerCase();
            
            if(!monthVal) return;

            const [year, month] = monthVal.split('-');
            const daysInMonth = new Date(year, month, 0).getDate();
            const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
            
            document.getElementById('reportPrintMonthTxt').innerText = `${monthNames[parseInt(month)-1]} ${year}`;
            document.getElementById('monthlyEmptyMsg').style.display = 'none';

            // Build Header
            let headHtml = `<tr><th style="width: 150px;">Branch</th><th style="width: 150px;">Name</th><th>Role</th>`;
            for(let i=1; i<=daysInMonth; i++) {
                const day = new Date(year, month - 1, i);
                const weekday = day.toLocaleDateString('en-IN', { weekday: 'short' });
                headHtml += `<th class="attendance-month-day${day.getDay() === 0 ? ' attendance-month-sunday' : ''}" aria-label="${weekday} ${i}"><span class="attendance-month-weekday">${weekday}</span><span class="attendance-month-date">${i}</span></th>`;
            }
            headHtml += `<th>Total P</th></tr>`;
            document.getElementById('monthlyHead').innerHTML = headHtml;

            let attData;
            try {
                attData = await getAttendanceMonth(monthVal);
            } catch (error) {
                console.error("Error loading monthly attendance:", error);
                if (requestVersion !== monthlyReportVersion) return;
                const detail = error?.code === 'failed-precondition'
                    ? 'A Firestore composite index is required. Deploy firestore.indexes.json, then wait for the index to finish building.'
                    : error?.code === 'permission-denied'
                        ? 'Firestore denied this query. Check the deployed daily_attendance rule and confirm your user branch matches the attendance records.'
                        : error?.message || 'An unexpected error occurred.';
                document.getElementById('monthlyBody').innerHTML =
                    `<tr><td colspan="${daysInMonth + 4}" role="alert" style="padding: 20px; color: var(--danger);">Unable to load attendance records: ${escapeAttendanceText(detail)}${error?.code ? ` (${escapeAttendanceText(error.code)})` : ''}</td></tr>`;
                return;
            }
            if (requestVersion !== monthlyReportVersion) return;

            const recordsByEmployeeDate = new Map();
            attData.forEach(record => {
                const data = record.data;
                recordsByEmployeeDate.set(`${attendanceEmployeeKey(data)}:${normalizeDateKey(data.date) || data.date}`, data);
            });

            // Filter Employees and Sort by Branch, then Name
            let filteredEmps = allEmployees;
            if (branchFilter && branchFilter !== 'all branches') {
                filteredEmps = filteredEmps.filter(e => (e.branch || '').toLowerCase() === branchFilter);
            }
            
            let bodyHtml = '';
            filteredEmps.forEach(emp => {
                let presentCount = 0;
                let rowHtml = `<tr>
                    <td>${emp.branch || '--'}</td>
                    <td>${emp.name}</td>
                    <td><span style="font-size:var(--font-size-9px); color:#888;">${emp.type}</span></td>`;
                
                for(let i=1; i<=daysInMonth; i++) {
                    let dStr = `${year}-${month}-${String(i).padStart(2, '0')}`;
                    const record = recordsByEmployeeDate.get(`${emp.type}:${emp.id}:${dStr}`);
                    
                    let mark = '-';
                    let cls = 'm-st-none';
                    
                    if(record) {
                        if(record.status === 'Present') { mark = 'P'; cls = 'm-st-P'; presentCount++; }
                        else if(record.status === 'Half-Day') { mark = 'H'; cls = 'm-st-H'; presentCount += 0.5; }
                        else if(record.status === 'Leave') { mark = 'L'; cls = 'm-st-L'; }
                    }
                    rowHtml += `<td class="${cls}">${mark}</td>`;
                }
                rowHtml += `<td style="color:var(--primary); font-weight:800;">${presentCount}</td></tr>`;
                bodyHtml += rowHtml;
            });

            if (filteredEmps.length === 0) {
                bodyHtml = `<tr><td colspan="${daysInMonth + 4}" style="padding: 20px; color: var(--text-muted);">No employees found.</td></tr>`;
            }

            document.getElementById('monthlyBody').innerHTML = bodyHtml;
        }

        window.printMonthlyReport = async function() {
            const table = document.getElementById('monthTable');
            if (!table || !document.getElementById('monthlyBody')?.rows.length) return alert('Report is empty.');
            const frame = document.createElement('iframe');
            frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0';
            document.body.append(frame);
            const doc = frame.contentDocument;
            doc.open();
            doc.write('<!doctype html><html><head><title>Monthly Attendance</title><style>@page{size:A4 landscape;margin:8mm}body{margin:0;font:var(--font-size-9px) var(--font-family);color:#24364b}h2{font-size:var(--font-md);margin:0 0 12px}table{width:100%;table-layout:fixed;border-collapse:collapse}th,td{position:static!important;width:auto!important;min-width:0!important;max-width:none!important;padding:3px 1px;border:1px solid #cbd5e1;text-align:center;overflow-wrap:anywhere}th{background:#eef3f8}th:nth-child(1),td:nth-child(1){width:23mm}th:nth-child(2),td:nth-child(2){width:28mm}th:nth-child(3),td:nth-child(3){width:16mm}th:last-child,td:last-child{width:10mm}thead{display:table-header-group}tr{break-inside:avoid} .m-st-P{color:#08765c}.m-st-L{color:#205da8}</style></head><body></body></html>');
            doc.close();
            const theme = doc.createElement('link');
            theme.rel = 'stylesheet';
            theme.href = new URL('../../../css/care-theme.css', import.meta.url).href;
            const themed = new Promise((resolve, reject) => {
                theme.onload = resolve;
                theme.onerror = reject;
            });
            doc.head.appendChild(theme);
            const title=doc.createElement('h2');
            title.textContent=document.getElementById('reportPrintTitle')?.textContent.trim() || 'STRA CARE - Monthly Attendance';
            doc.body.append(title);
            const copy=doc.importNode(table,true);
            copy.querySelectorAll('[style]').forEach(el=>el.removeAttribute('style'));
            doc.body.append(copy);
            const win=frame.contentWindow;
            win.addEventListener('afterprint',()=>frame.remove(),{once:true});
            try {
                await themed;
                await doc.fonts.ready;
                win.focus();
                win.print();
            } catch (error) {
                frame.remove();
                alert('Unable to print attendance report.');
            }
        }

        window.exportMonthlyCSV = function() {
            const table = document.getElementById("monthTable");
            let csvData = [];
            for (let i = 0; i < table.rows.length; i++) {
                let rowData = [];
                let cols = table.rows[i].querySelectorAll("td, th");
                for (let j = 0; j < cols.length; j++) {
                    let text = cols[j].innerText.replace(/(\r\n|\n|\r)/gm, " ").trim();
                    if (/^[=+@-]/.test(text)) text = "'" + text;
                    rowData.push('"' + text.replace(/"/g,'""') + '"');
                }
                csvData.push(rowData.join(","));
            }
            
            let monthLabel = document.getElementById('reportMonth').value || "Report";
            let csvContent = "data:text/csv;charset=utf-8," + csvData.join("\n");
            let encodedUri = encodeURI(csvContent);
            let link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", `Monthly_Attendance_Matrix_${monthLabel}.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }

        // --- 4. DAILY ATTENDANCE LOG ---
        window.loadAttendanceLog = async function() {
            const requestVersion = ++attendanceLogLoadVersion;
            if (!dailyReportLoadingMore) dailyReportMonths.clear();
            dailyReportLoadingMore=false;
            dailyReportDates=[];
            reportMessage('Loading daily attendance…');
            const tableBody = document.getElementById('attTableBody');
            tableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px;">Loading records...</td></tr>';

            try {
                const period = document.getElementById("filterAttPeriod").value;
                const monthValue = period === 'selected-month'
                    ? document.getElementById("filterAttMonth").value
                    : todayString.slice(0, 7);
                // Selected-day filter keeps the existing branch-scoped equality reads.
                // Recent reports reuse monthly reads while loading older dates.
                const dates = reportDates(period,monthValue);
                const shownDates=dates.slice(0,dailyReportLimit);
                const allowedDates=new Set(shownDates);
                const attList = (period === 'today'
                    ? await getAttendanceForDate(selectedAttendanceDate, isAdmin ? '' : currentUserBranch)
                    : await readDailyReportMonths(shownDates)).filter(item=>allowedDates.has(normalizeDateKey(item.data.date)));
                if (requestVersion !== attendanceLogLoadVersion) return;
                tableBody.innerHTML = ''; 
                window.attDataCache = {};
                dailyReportDates=shownDates;
                dailyReportHasMore=period==='recent'||dates.length>shownDates.length;

                if (attList.length === 0) {
                    tableBody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding: 20px; color: var(--text-muted);">No attendance records found.</td></tr>';
                    window.calculateTotals();
                    renderDailyAttendanceReport();
                    return;
                }

                attList.sort((a, b) => (normalizeDateKey(b.data.date) || '').localeCompare(normalizeDateKey(a.data.date) || ''));

                attList.forEach((item) => {
                    const data = item.data;
                    const docId = item.id;
                    window.attDataCache[docId] = data;

                    let badgeClass = 'badge-present';
                    if (data.status === 'Leave' || data.status === 'Half-Day') badgeClass = 'badge-leave';

                    const tr = document.createElement('tr');
                    tr.dataset.recordId = data.attId || data.attendanceId || docId;
                    tr.dataset.docId = docId;
                    tr.classList.toggle("attendance-no-notes", !String(data.notes || "").trim() || String(data.notes).trim() === "--");
                    tr.setAttribute("data-date", normalizeDateKey(data.date) || data.date);
                    tr.setAttribute("data-branch", (data.branch || '').toLowerCase());
                    tr.setAttribute("data-status", String(data.status||"").toLowerCase());
                    tr.setAttribute("data-search", `${data.empName} ${data.empType}`.toLowerCase());

                    const formattedDate = window.formatDateToDDMMMYYYY(data.date);

                    tr.innerHTML = `
                        <td data-label="Date"><strong>${formattedDate}</strong></td>
                        <td data-label="Employee">
                            <strong style="font-size: var(--font-base);">${escapeAttendanceText(data.empName||"")}</strong><br>
                            <span style="font-size: var(--font-xs); color: var(--text-muted);">${escapeAttendanceText(data.empType||"")}</span>
                        </td>
                        <td data-label="Branch">${escapeAttendanceText(data.branch || '--')}</td>
                        <td data-label="Status"><span class="badge ${badgeClass}">${escapeAttendanceText(data.status||"")}</span></td>
                        <td data-label="Notes"><span style="font-size: var(--font-sm); color: var(--text-muted);">${escapeAttendanceText(data.notes || '--')}</span></td>
                        <td class="no-print" data-label="Actions" style="text-align: right;">
                                <button type="button" class="attendance-expand" aria-label="View attendance details" title="View details"><span class="material-symbols-rounded" aria-hidden="true">open_in_full</span></button>                            </td>
                        `;
                    tr.querySelector('.attendance-expand').addEventListener('click', () => {
                        const dialog = document.createElement('dialog');
                        dialog.className = 'attendance-detail-dialog';
                        const title = document.createElement('h3');
                        title.textContent = 'Attendance details';
                        dialog.append(title);
                        const fields = [['Employee',data.empName],['Employee type',data.empType],['Date',formattedDate],['Branch',data.branch],['Status',data.status],['Notes',data.notes]];
                        for (const [label,value] of fields) {
                            const row = document.createElement('div');
                            row.className = 'attendance-detail-field';
                            const caption = document.createElement('small');
                            caption.textContent = label;
                            const content = document.createElement('div');
                            content.textContent = value || '—';
                            row.append(caption,content);
                            dialog.append(row);
                        }
                        const footer = document.createElement('div');
                        footer.className = 'attendance-detail-actions';
                        const close = document.createElement('button');
                        close.type = 'button'; close.textContent = 'Close';
                        close.addEventListener('click', () => dialog.close());
                        footer.append(close);
                        if (canEditSavedAttendance(data)) {
                            const edit = document.createElement('button');
                            edit.type = 'button'; edit.className = 'attendance-detail-edit';
                            edit.innerHTML = '<span class="material-symbols-rounded" aria-hidden="true">edit</span> Edit';
                            edit.addEventListener('click', () => { dialog.close(); window.editAtt(docId); });
                            footer.append(edit);
                        }
                        dialog.append(footer);
                        dialog.addEventListener('close', () => dialog.remove(), {once:true});
                        document.body.append(dialog);
                        dialog.showModal();
                    });
                    tableBody.appendChild(tr);
                });
                
                window.filterAttTable();

            } catch (error) {
                if (requestVersion !== attendanceLogLoadVersion) return;
                console.error("Firebase Read Error:", error);
                reportMessage("Unable to load daily attendance. "+(error?.message||"Please retry."));
                const detail = error?.code === 'permission-denied'
                    ? 'Firestore denied this query. Confirm the deployed attendance rule allows your assigned branch and that users.branch exactly matches daily_attendance.branch.'
                    : error?.code === 'failed-precondition'
                        ? 'Firestore requires a query index. Deploy firestore.indexes.json or use the index link in the browser console.'
                        : error?.message || 'An unexpected error occurred.';
                tableBody.innerHTML = `<tr><td colspan="6" role="alert" style="text-align:center; padding: 20px; color: var(--danger);">Unable to load attendance: ${escapeAttendanceText(detail)}${error?.code ? ` (${escapeAttendanceText(error.code)})` : ''}</td></tr>`;
            }
        };

        // --- 5. DYNAMIC FILTERING & COUNT CALCULATION ---
        window.filterAttTable = function() {
            const period = document.getElementById("filterAttPeriod").value;
            const dateQuery = selectedAttendanceDate;
            const monthQuery = document.getElementById("filterAttMonth").value;
            const branchQuery = document.getElementById("filterAttBranch").value.toLowerCase();
            const statusQuery = document.getElementById("filterAttStatus").value.toLowerCase();
            const textQuery = document.getElementById("attSearchInput").value.toLowerCase();
            
            const trs = document.getElementById("attTableBody").getElementsByTagName("tr");

            for (let i = 0; i < trs.length; i++) {
                if (trs[i].cells.length === 1) continue; 
                
                const rowDate = trs[i].getAttribute("data-date");
                const rowBranch = trs[i].getAttribute("data-branch");
                const rowStatus = trs[i].getAttribute("data-status");
                const rowSearch = trs[i].getAttribute("data-search");

                let show = true;
                const normalizedDate = normalizeDateKey(rowDate);
                if (period === 'today' && normalizedDate !== dateQuery) show = false;
                if (period === 'this-week') {
                    const date = new Date(selectedAttendanceDate+"T12:00:00");
                    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
                    const start = window.getLocalDateString(date);
                    date.setDate(date.getDate() + 6);
                    const end = window.getLocalDateString(date);
                    if (!normalizedDate || normalizedDate < start || normalizedDate > end) show = false;
                }
                if (period === 'this-month' && !normalizedDate.startsWith(todayString.slice(0, 7))) show = false;
                if (period === 'selected-month' && (!monthQuery || !normalizedDate.startsWith(monthQuery))) show = false;
                if (branchQuery && rowBranch !== branchQuery) show = false;
                if (statusQuery && rowStatus !== statusQuery) show = false;
                if (textQuery && rowSearch.indexOf(textQuery) === -1) show = false;

                trs[i].style.display = show ? "" : "none";
            }
            
            window.calculateTotals();
            if (dailyReportDates.length) renderDailyAttendanceReport();
        }

        window.calculateTotals = function() {
            const trs = document.getElementById("attTableBody").getElementsByTagName("tr");
            let total = 0, present = 0, leave = 0, half = 0;

            for (let i = 0; i < trs.length; i++) {
                if (trs[i].style.display !== "none" && trs[i].cells.length > 1 && (document.getElementById("filterAttPeriod").value!=="recent"||trs[i].dataset.date===selectedAttendanceDate)) {
                    total++;
                    const status = trs[i].getAttribute("data-status");
                    if (status === 'present') present++;
                    if (status === 'half-day') half++;
                    if (status === 'leave' || status === 'absent') leave++;
                }
            }

            document.getElementById('countTotal').innerText = total;
            document.getElementById('countPresent').innerText = present;
            document.getElementById('countLeave').innerText = leave;
            document.getElementById('countHalf').innerText = half;
        }

        window.handleAttPeriodChange = function() {
            const period = document.getElementById("filterAttPeriod").value;
            document.getElementById("filterAttMonth").style.display = period === 'selected-month' ? '' : 'none';
            resetDailyReport();
            window.loadAttendanceLog();
        }

        window.clearAttFilters = function() {
            resetDailyReport();
            document.getElementById("filterAttPeriod").value = "recent";
            document.getElementById("filterAttMonth").value = todayString.slice(0, 7);
            document.getElementById("filterAttMonth").style.display = "none";
            if (isAdmin) document.getElementById("filterAttBranch").value = "";
            document.getElementById("filterAttStatus").value = "";
            document.getElementById("attSearchInput").value = "";
            window.loadAttendanceLog();
        }

        // --- 6. CRUD OPERATIONS ---
        window.saveAttendance = async function() {
            const saveBtn = document.getElementById('saveAttBtn');
            if (saveBtn.disabled) return;
            const docId = document.getElementById('attDocId').value;
            
            const date = document.getElementById('attDate').value;
            const selectEmp = document.getElementById('attEmployee');
            const empId = selectEmp.value;
            const branch = document.getElementById('attBranch').value;
            const status = document.getElementById('attStatus').value;
            const notes = document.getElementById('attNotes').value;

            const selectedEmployee = selectEmp.options[selectEmp.selectedIndex];
            const recordBeingEdited = docId ? window.attDataCache[docId] : null;
            if (!canAccessAttendance || (!isAdmin && (
                branch !== currentUserBranch
                || selectedEmployee?.getAttribute('data-branch') !== currentUserBranch
                || (docId && (!recordBeingEdited || !canManageAttendanceRecord(recordBeingEdited)))
            ))) {
                return alert('You can only manage attendance for your assigned branch.');
            }
            if(!date || !empId || !branch || !status) {
                return alert("Date, Employee, Branch, and Status are required!");
            }

            if(date>todayString)return alert('Future attendance cannot be posted.');
            if(selectedEmployee?.getAttribute('data-branch')!==branch)return alert('Select the employee’s assigned branch.');
            if(!['Present','Leave','Half-Day'].includes(status))return alert('Invalid attendance status.');
            const empName = selectedEmployee.getAttribute('data-name');
            const empType = selectedEmployee.getAttribute('data-type');
            const attendanceAction = docId ? 'edit' : 'add';
            if (!canWriteAttendance(attendanceAction)) {
                const message = attendanceWriteAccessMessage(attendanceAction);
                if (window.careNotice) void window.careNotice(message, 'warning');
                else alert(message);
                return;
            }
            let branchId;
            try { branchId = await resolveRegisteredBranchId(branch); }
            catch (error) { return alert(error.message); }

            saveBtn.innerHTML = 'Saving...';
            saveBtn.disabled = true;

            const payload = {
                ...(docId ? { id: docId } : {}),
                date: date, empId: empId, empName: empName, empType: empType, branch: branch, branchId, status: status, notes: notes, updatedAt: new Date()
            };

            let saveStage = 'checking existing attendance for this date';
            try {
                const records=await getAttendanceForDate(date,branch);
                const duplicate=records.find(r=>r.id!==docId&&normalizeDateKey(r.data.date)===date&&normalizeAttendanceBranch(r.data.branch)===normalizeAttendanceBranch(branch)&&attendanceEmployeeKey(r.data)===`${empType}:${empId}`);
                if(duplicate){alert('Attendance already exists for this employee and date. Edit the existing record or use Bulk Post Attendance.');return;}
                let savedAttendanceId = docId;
                if(docId) {
                    saveStage = 'updating existing attendance';
                    await updateDoc(doc(db, "daily_attendance", docId), payload); 
                } else if (!isAdmin) {
                    const {createBranchAttendance} = await import('./create-attendance.mjs');
                    savedAttendanceId = await createBranchAttendance(db, payload,
                        {doc, runTransaction, serverTimestamp}, value => { saveStage = value; });
                } else {
                    const [attendanceId] = await reserveNextDocumentIds(db, 'daily_attendance', 'ATT', 1, isAdmin);
                    payload.id = attendanceId;
                    payload.createdAt = new Date();
                    await setDoc(doc(db, "daily_attendance", attendanceId), payload);
                    savedAttendanceId = attendanceId;
                }

                window.closeAttModal();
                invalidateAttendanceMonthCache();
                const successMessage = (docId ? 'Attendance updated successfully!' : 'Attendance saved successfully!') + `\nAttendance ID: ${savedAttendanceId}`;
                if (window.careNotice) void window.careNotice(successMessage, 'success');
                else alert(successMessage);
                try {
                    await Promise.all([window.loadAttendanceLog(), window.generateMonthlyReport()]);
                } catch (refreshError) {
                    console.error('Attendance saved but refresh failed:', refreshError);
                    const message = 'Attendance was saved. Refresh the page to view the updated records.';
                    if (window.careNotice) void window.careNotice(message, 'warning');
                    else alert(message);
                }

            } catch (error) {
                console.error("Firebase Save Error:", error);
                const message = error?.code === 'permission-denied'
                    ? 'Firestore denied access while ' + saveStage + '. No attendance was saved.'
                    : attendanceSaveFailure(error);
                if (window.careNotice) void window.careNotice(message, 'error');
                else alert(message);
            } finally {
                saveBtn.innerHTML = '<span class="material-symbols-rounded" style="font-size: var(--font-lg);">how_to_reg</span> Save Attendance';
                saveBtn.disabled = false;
            }
        }

        window.editAtt = function(docId) {
            const data = window.attDataCache[docId];
            if(!data || !canManageAttendanceRecord(data)) {
                return alert('You can only edit attendance for your assigned branch.');
            }

            if(isAttendanceSunday(normalizeDateKey(data.date)))return alert('Sunday attendance is read-only.');
            if(!canEditSavedAttendance(data))return alert('This attendance record cannot be edited with your current permissions or date.');
            window.openBulkAttendance(normalizeDateKey(data.date),data.branch);
        };

        window.resetAttForm = function() {
            document.getElementById('attendance-form').reset();
            employeeType.value = '';
            renderAttendanceEmployees();
            document.getElementById('attDocId').value = '';
            document.getElementById('attDate').value = selectedAttendanceDate;
            document.getElementById('saveAttBtn').innerHTML = '<span class="material-symbols-rounded" style="font-size: var(--font-lg);">how_to_reg</span> Save Attendance';
            
            if (!isAdmin && canAccessAttendance) {
                document.getElementById('attBranch').value = currentUserBranch;
            }
        }

        window.exportDailyAttCSV = function() {
            const table = document.getElementById("attendanceTable");
            let csvData = [];
            for (let i = 0; i < table.rows.length; i++) {
                if (table.rows[i].style.display === "none") continue; 
                let rowData = [];
                let cols = table.rows[i].querySelectorAll("td, th");
                let colCount = cols.length - 1; 
                for (let j = 0; j < colCount; j++) {
                    let text = cols[j].innerText.replace(/(\r\n|\n|\r)/gm, " | ").trim();
                    rowData.push('"' + text + '"');
                }
                csvData.push(rowData.join(","));
            }
            let csvContent = "data:text/csv;charset=utf-8," + csvData.join("\n");
            let encodedUri = encodeURI(csvContent);
            let link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", `Attendance_Daily_Log.csv`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }

        document.getElementById('dailyAttendanceMore').addEventListener('click',()=>{
            dailyReportLimit+=10;dailyReportLoadingMore=true;window.loadAttendanceLog();
        });
        document.getElementById('reportMonth').addEventListener('change', window.generateMonthlyReport);
        document.getElementById('reportBranch').addEventListener('change', window.generateMonthlyReport);
                document.getElementById("filterAttMonth").addEventListener("change", () => {
            if (document.getElementById("filterAttPeriod").value === 'selected-month') {
                resetDailyReport();
                window.loadAttendanceLog();
            }
        });
        document.getElementById('bulkAttendanceDate').addEventListener('change', ()=>chooseDay(day.value,clinic.value));
        document.getElementById('bulkAttendanceBranch').addEventListener('change', ()=>chooseDay(day.value,clinic.value));

        // Leave requests are independent of staff directory initialization.
        Promise.resolve()
            .then(() => window.loadDropdowns())
            .then(() => {
                document.getElementById('reportMonth').value = todayString.slice(0, 7);
                day.value=selectedAttendanceDate;
                if(panel.open)window.renderBulkAttendance();
                window.setAttendanceView('today');
                // Recent daily reports load on startup. Month matrix loads on demand.
            })
            .catch(error => {
                console.error("Unable to initialize attendance module:", error);
                document.getElementById('attTableBody').innerHTML =
                    `<tr><td colspan="6" role="alert" style="text-align:center; padding:20px; color:var(--danger);">Attendance could not be loaded: ${escapeAttendanceText(error?.message || error?.code || 'Unknown error')}</td></tr>`;
            });

window.setAttendanceWorkspaceMode=function(mode){const root=document.getElementById('attendance-module');if(!root)return;root.dataset.mode=mode;const header=root.closest('.view-section')?.querySelector('.care-module-card');if(header){const title=mode==='leave'?'Leave Requests':'Attendance';const heading=header.querySelector('h1 span:last-child');if(heading)heading.textContent=title;const path=header.querySelector('.care-module-path');if(path?.lastChild)path.lastChild.textContent=' / '+title;const add=header.querySelector('.care-module-add');if(add){add.onclick=()=>mode==='leave'?window.openLeaveModal():window.openBulkAttendance();add.setAttribute('aria-label',mode==='leave'?'Request leave':'Mark attendance');}}if(mode==='leave')window.loadLeaveRequests();};
