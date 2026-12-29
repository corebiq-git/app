import { readBranches, resolveRegisteredBranchId } from '../../../js/firebase-reads.js';
import {tryLedgerMaster} from '../../../js/ledger-master-service.js';
import { auth, db } from "../../../js/firebase-config.js";
        import { reserveNextDocumentIds } from "../../../js/document-ids.js";
        import { collection, getDocs, updateDoc, deleteDoc, doc, query, where, setDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
        
        window.staffDataCache = {};

        // --- 1. SAFE BRANCH LOADER (WITH RBAC) ---
        let loadBranchesForStaffVersion = 0;
        window.loadBranchesForStaff = async function() {
            const requestUid = auth.currentUser?.uid;
            const requestVersion = ++loadBranchesForStaffVersion;
            const isCurrent = () => !!requestUid && auth.currentUser?.uid === requestUid && requestVersion === loadBranchesForStaffVersion;
            if (!requestUid || !window.currentUser) return;
            const select = document.getElementById('staffBranch');
            
            // SECURITY: If standard user, lock the dropdown to their branch only
            if (window.currentUser && window.currentUser.role !== 'admin') {
                const userBranch = window.currentUser.branch;
                select.replaceChildren(new Option(userBranch.trim(), userBranch));
                select.disabled = true;
                select.style.pointerEvents = 'none';
                select.style.background = 'var(--grey-med)';
                return; 
            }

            try {
                select.disabled = false;
                const snap = await readBranches();
                if (!isCurrent()) return;
                let branchList = [];
                
                snap.forEach(doc => {
                    const bName = doc.data().name;
                    if(bName) branchList.push(bName);
                });

                branchList.sort();

                select.innerHTML = '<option value="">Select Branch</option>';
                branchList.forEach(bName => {
                    const option = document.createElement('option');
                    option.value = bName;
                    option.text = bName;
                    select.appendChild(option);
                });
            } catch(e) {
                if (!isCurrent()) return;
                console.error("Error loading branches", e);
                select.replaceChildren(new Option('Unable to load registered branches', ''));
            }
        };

        window.loadBranchesForStaff();

        // --- 2. LOAD STAFF (WITH RBAC) ---
        let loadStaffVersion = 0;
        window.loadStaff = async function() {
            const requestUid = auth.currentUser?.uid;
            const requestVersion = ++loadStaffVersion;
            const isCurrent = () => !!requestUid && auth.currentUser?.uid === requestUid && requestVersion === loadStaffVersion;
            if (!requestUid || !window.currentUser) return;
            const tableBody = document.getElementById('staffTableBody');
            tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px;">Loading staff...</td></tr>';

            try {
                let q;
                // Admin gets all, Branch users get only their branch
                if (window.currentUser && window.currentUser.role !== 'admin') {
                    q = query(collection(db, "staff"), where("branch", "==", window.currentUser.branch));
                } else {
                    q = collection(db, "staff");
                }

                const querySnapshot = await getDocs(q);
                if (!isCurrent()) return;
                
                tableBody.innerHTML = ''; 
                window.staffDataCache = {};
                
                if (querySnapshot.empty) {
                    tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--text-muted);">No staff added yet.</td></tr>';
                    return;
                }

                querySnapshot.forEach((docSnap) => {
                    const data = docSnap.data();
                    const docId = docSnap.id;
                    window.staffDataCache[docId] = data;

                    // Fallbacks to prevent crashes
                    const safeName = data.name || 'Unknown';
                    const safeId = data.empId || docId;
                    const safeRole = data.role || 'N/A';
                    const safeBranch = data.branch || 'N/A';
                    const safeContact = data.mobile || data.contact || 'N/A';

                    const tr = document.createElement('tr');
                    tr.dataset.recordId = safeId;
                    tr.innerHTML = `
                        <td data-label="Name">
                            <div style="display: flex; align-items: center; gap: 8px;">
                                <span class="t-id">${safeId}</span>
                                <strong>${safeName}</strong>
                            </div>
                        </td>
                        <td data-label="Role">${safeRole}</td>
                        <td data-label="Branch">${safeBranch}</td>
                        <td data-label="Contact">+91 ${safeContact}</td>
                        <td data-label="Actions" style="text-align: right;">
                            <button type="button" class="material-symbols-rounded icon-action" title="Edit staff member" aria-label="Edit staff member" onclick="window.editStaff('${docId}')">edit</button>
                            <button type="button" class="material-symbols-rounded icon-action delete" title="Remove staff member" aria-label="Remove staff member" onclick="window.deleteStaff('${docId}')">delete</button>
                        </td>
                    `;
                    tableBody.appendChild(tr);
                });
            } catch (error) {
                if (!isCurrent()) return;
                console.error("Firebase Read Error:", error);
                tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--danger);">Error loading data. Check Firestore rules.</td></tr>';
            }
        }

        window.loadStaff();

        // --- 3. LIVE SEARCH ---
        window.searchStaff = function() {
            const input = document.getElementById("staffSearchInput").value.toLowerCase();
            const trs = document.getElementById("staffTableBody").getElementsByTagName("tr");
            
            for (let i = 0; i < trs.length; i++) {
                if (trs[i].cells.length === 1) continue; 
                const text = trs[i].innerText.toLowerCase();
                trs[i].style.display = text.indexOf(input) > -1 ? "" : "none";
            }
        }

        // --- 4. EDIT & DELETE ---
        window.editStaff = function(docId) {
            const data = window.staffDataCache[docId];
            if(!data) return;

            document.getElementById('staffDocId').value = docId;
            document.getElementById('staffIdDisplay').value = data.empId || '';
            document.getElementById('staffName').value = data.name || '';
            document.getElementById('staffRole').value = data.role || '';
            document.getElementById('staffBranch').value = data.branch || '';
            document.getElementById('staffContact').value = data.mobile || data.contact || '';

            document.getElementById('saveStaffBtn').innerHTML = '<span class="material-symbols-rounded">save</span> Update';
            
            const dialog=document.getElementById('staff-dialog');if(dialog&&!dialog.open)dialog.showModal();
        }

        window.deleteStaff = async function(docId) {
            if(await (window.careConfirm ?? window.confirm.bind(window))("Are you sure you want to remove this staff member?")) {
                try {
                    await deleteDoc(doc(db, "staff", docId));
                    window.loadStaff();
                } catch(e) {
                if (!isCurrent()) return;
                    alert("Error deleting record.");
                }
            }
        }

        window.clearStaffForm = function() {
            document.getElementById('staff-form').reset();
            document.getElementById('staffDocId').value = '';
            document.getElementById('staffIdDisplay').value = 'Auto-Generated';
            document.getElementById('saveStaffBtn').innerHTML = '<span class="material-symbols-rounded">person_add</span> Save';
            
            // Re-lock branch for standard users
            if (window.currentUser && window.currentUser.role !== 'admin') {
                document.getElementById('staffBranch').value = window.currentUser.branch;
            }
        }

        // --- 5. SAVE / UPDATE ---
        window.saveStaff = async function() {
            const saveBtn = document.getElementById('saveStaffBtn');
            const docId = document.getElementById('staffDocId').value;
            
            const name = document.getElementById('staffName').value;
            const role = document.getElementById('staffRole').value;
            const branch = document.getElementById('staffBranch').value;
            const contact = document.getElementById('staffContact').value;
            if(!/^[0-9]{10}$/.test(contact))return alert('Enter exactly 10 digits for mobile number.');

            if(!name || !role || !branch || !contact) {
                return alert("Please fill all required fields!");
            }

            let branchId;
            try { branchId = await resolveRegisteredBranchId(branch); }
            catch (error) { return alert(error.message); }

            saveBtn.innerHTML = 'Saving...';
            saveBtn.disabled = true;

            const payload = {
                ...(docId ? { id: docId, empId: docId } : {}),
                name: name,
                role: role,
                branch: branch,
                branchId,
                mobile: contact,
                contact: contact,
                updatedAt: new Date()
            };

            try {
                if(docId) {
                    await updateDoc(doc(db, "staff", docId), payload);
                    const masterId = await tryLedgerMaster('staff', docId, payload.name);
                    alert(`Staff updated successfully!\nStaff ID: ${docId}` + (window.currentUser?.role === 'admin' && !masterId ? "\nLedger Master link pending." : ""));
                } else {
                    const [generatedId] = await reserveNextDocumentIds(
                        db, 'staff', 'STF', 1, window.currentUser?.role === 'admin'
                    );
                    payload.id = generatedId;
                    payload.empId = generatedId;
                    payload.createdAt = new Date();
                    await setDoc(doc(db, 'staff', generatedId), payload);
                    const masterId = await tryLedgerMaster('staff', generatedId, payload.name);
                    alert(`New Staff added successfully!\nStaff ID: ${generatedId}` + (window.currentUser?.role === 'admin' && !masterId ? "\nLedger Master link pending." : ""));
                }

                window.clearStaffForm();
                document.getElementById('staff-dialog')?.close();
                window.loadStaff(); 

            } catch (error) {
                console.error("Firebase Save Error:", error);
                alert("Failed to save. Check database rules.");
            }

            saveBtn.innerHTML = '<span class="material-symbols-rounded">person_add</span> Save';
            saveBtn.disabled = false;
        }
