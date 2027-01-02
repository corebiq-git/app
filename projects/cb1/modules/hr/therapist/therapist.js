import { readBranches, resolveRegisteredBranchId } from '../../../js/firebase-reads.js';
import {tryLedgerMaster} from '../../../js/ledger-master-service.js';
// 1. Import from your central config instead of re-initializing Firebase
        import { auth, db } from '../../../js/firebase-config.js'; 
        import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";
        import { reserveNextDocumentIds } from "../../../js/document-ids.js";
        import { collection, getDocs, updateDoc, deleteDoc, doc, query, where, setDoc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

        window.therapistDataCache = {};

        // --- AUTHENTICATION GATEKEEPER ---
        onAuthStateChanged(auth, async (user) => {
            if (!user) {
                window.therapistDataCache = {};
                const root = document.getElementById('therapist-module');
                if (root) root.hidden = true;
                return;
            }
            const root = document.getElementById('therapist-module');
            if (root) root.hidden = false;

            // Wait for the application profile before selecting the Firestore scope.
            for (let i = 0; i < 100 && !window.currentUser; i++) {
                await new Promise(resolve => setTimeout(resolve, 100));
                if (auth.currentUser?.uid !== user.uid) return;
            }
            if (!window.currentUser) {
                const body = document.getElementById('therapistTableBody');
                if (body) body.textContent = 'User profile not loaded. Please sign in again.';
                return;
            }
            // User IS logged in. Proceed with bootstrapping the module.
            window.loadBranchesForDropdown();
            window.loadTherapists();
        });

        // --- 1. SAFE BRANCH LOADER (WITH RBAC) ---
        let loadBranchesForDropdownVersion = 0;
        window.loadBranchesForDropdown = async function() {
            const requestUid = auth.currentUser?.uid;
            const requestVersion = ++loadBranchesForDropdownVersion;
            const isCurrent = () => !!requestUid && auth.currentUser?.uid === requestUid && requestVersion === loadBranchesForDropdownVersion;
            if (!requestUid || !window.currentUser) return;
            const select = document.getElementById('therapistBranch');
            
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
                select.innerHTML = '<option value="">Select Branch</option>';
            }
        };

        // --- 2. LOAD THERAPISTS (WITH RBAC) ---
        let loadTherapistsVersion = 0;
        window.loadTherapists = async function() {
            const requestUid = auth.currentUser?.uid;
            const requestVersion = ++loadTherapistsVersion;
            const isCurrent = () => !!requestUid && auth.currentUser?.uid === requestUid && requestVersion === loadTherapistsVersion;
            if (!requestUid || !window.currentUser) return;
            const tableBody = document.getElementById('therapistTableBody');
            tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px;">Loading therapists...</td></tr>';

            try {
                let q;
                // Admin gets all, Branch users get only their branch
                if (window.currentUser && window.currentUser.role !== 'admin') {
                    q = query(collection(db, "therapists"), where("branch", "==", window.currentUser.branch));
                } else {
                    q = collection(db, "therapists");
                }

                const querySnapshot = await getDocs(q);
                if (!isCurrent()) return;
                
                tableBody.innerHTML = ''; 
                window.therapistDataCache = {};
                
                if (querySnapshot.empty) {
                    tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--text-muted);">No therapists found for your assigned branch. Ask your administrator to verify the exact branch name.</td></tr>';
                    return;
                }

                querySnapshot.forEach((docSnap) => {
                    const data = docSnap.data();
                    const docId = docSnap.id;
                    window.therapistDataCache[docId] = data;

                    // Fallbacks to prevent crashes
                    const safeName = data.name || 'Unknown';
                    const safeId = data.therapistId || 'THE-0000';
                    const safeSpec = data.specialisation || 'N/A';
                    const safeBranch = data.branch || 'N/A';
                    const safeContact = data.contact || data.mobile || 'N/A';

                    // HIDE DELETE ICON IF NOT ADMIN
                    let deleteIconHtml = '';
                    if (window.currentUser && window.currentUser.role === 'admin') {
                        deleteIconHtml = `<button type="button" class="material-symbols-rounded icon-action delete" title="Remove therapist" aria-label="Remove therapist" onclick="window.deleteTherapist('${docId}')">delete</button>`;
                    }

                    const tr = document.createElement('tr');
                    tr.dataset.recordId = data.therapistId || docId;
                    tr.innerHTML = `
                        <td data-label="Name">
                            <div style="display: flex; align-items: center; gap: 8px;">
                                <span class="t-id">${safeId}</span>
                                <strong>${safeName}</strong>
                            </div>
                        </td>
                        <td data-label="Specialisation">${safeSpec}</td>
                        <td data-label="Branch">${safeBranch}</td>
                        <td data-label="Contact">+91 ${safeContact}</td>
                        <td data-label="Actions" style="text-align: right;">
                            <button type="button" class="material-symbols-rounded icon-action" title="Edit therapist" aria-label="Edit therapist" onclick="window.editTherapist('${docId}')">edit</button>
                            ${deleteIconHtml}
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

        // --- 3. LIVE SEARCH ---
        window.searchTherapists = function() {
            const input = document.getElementById("therapistSearchInput").value.toLowerCase();
            const trs = document.getElementById("therapistTableBody").getElementsByTagName("tr");
            
            for (let i = 0; i < trs.length; i++) {
                if (trs[i].cells.length === 1) continue; 
                const text = trs[i].innerText.toLowerCase();
                trs[i].style.display = text.indexOf(input) > -1 ? "" : "none";
            }
        }

        // --- 4. EDIT & DELETE ---
        window.editTherapist = function(docId) {
            const data = window.therapistDataCache[docId];
            if(!data) return;

            document.getElementById('therapistDocId').value = docId;
            document.getElementById('therapistIdDisplay').value = data.therapistId || '';
            document.getElementById('therapistName').value = data.name || '';
            document.getElementById('therapistSpec').value = data.specialisation || '';
            document.getElementById('therapistBranch').value = data.branch || '';
            document.getElementById('therapistContact').value = data.contact || data.mobile || '';

            document.getElementById('saveTherapistBtn').innerHTML = '<span class="material-symbols-rounded">save</span> Update';
            
            const dialog=document.getElementById('therapist-dialog');if(dialog&&!dialog.open)dialog.showModal();
        }

        window.deleteTherapist = async function(docId) {
            if(await (window.careConfirm ?? window.confirm.bind(window))("Are you sure you want to remove this therapist?")) {
                try {
                    await deleteDoc(doc(db, "therapists", docId));
                    window.dispatchEvent(new Event('care:directory-changed'));
                    window.loadTherapists();
                } catch(e) {
                    alert("Error deleting record.");
                }
            }
        }

        window.clearTherapistForm = function() {
            document.getElementById('therapist-form').reset();
            document.getElementById('therapistDocId').value = '';
            document.getElementById('therapistIdDisplay').value = 'Auto-Generated';
            document.getElementById('saveTherapistBtn').innerHTML = '<span class="material-symbols-rounded">person_add</span> Save';
            
            // Ensure branch stays locked if user is not admin
            if (window.currentUser && window.currentUser.role !== 'admin') {
                document.getElementById('therapistBranch').value = window.currentUser.branch;
            }
        }

        // --- 5. SAVE / UPDATE ---
        window.saveTherapist = async function() {
            const saveBtn = document.getElementById('saveTherapistBtn');
            const docId = document.getElementById('therapistDocId').value;
            
            const name = document.getElementById('therapistName').value;
            const spec = document.getElementById('therapistSpec').value;
            const branch = document.getElementById('therapistBranch').value;
            const contact = document.getElementById('therapistContact').value;
            if(!/^[0-9]{10}$/.test(contact))return alert('Enter exactly 10 digits for mobile number.');

            if(!name || !spec || !branch || !contact) {
                return alert("Please fill all required fields!");
            }

            let branchId;
            try { branchId = await resolveRegisteredBranchId(branch); }
            catch (error) { return alert(error.message); }

            saveBtn.innerHTML = 'Saving...';
            saveBtn.disabled = true;

            const payload = {
                ...(docId ? { id: docId, therapistId: docId } : {}),
                name: name,
                specialisation: spec,
                branch: branch,
                branchId,
                contact: contact,
                mobile: contact,
                updatedAt: new Date()
            };

            try {
                if(docId) {
                    await updateDoc(doc(db, "therapists", docId), payload);
                    const masterId = await tryLedgerMaster('therapists', docId, payload.name);
                    alert(`Therapist updated successfully!\nTherapist ID: ${docId}` + (window.currentUser?.role === 'admin' && !masterId ? "\nLedger Master link pending." : ""));
                } else {
                    const [generatedId] = await reserveNextDocumentIds(
                        db, 'therapists', 'THE', 1, window.currentUser?.role === 'admin'
                    );
                    payload.id = generatedId;
                    payload.therapistId = generatedId;
                    payload.createdAt = new Date();
                    await setDoc(doc(db, 'therapists', generatedId), payload);
                    const masterId = await tryLedgerMaster('therapists', generatedId, payload.name);
                    alert(`New Therapist added successfully!\nTherapist ID: ${generatedId}` + (window.currentUser?.role === 'admin' && !masterId ? "\nLedger Master link pending." : ""));
                }

                window.clearTherapistForm();
                document.getElementById('therapist-dialog')?.close();
                window.dispatchEvent(new Event('care:directory-changed'));
                window.loadTherapists(); 

            } catch (error) {
                console.error("Firebase Save Error:", error);
                alert("Failed to save. Check database rules.");
            }

            saveBtn.innerHTML = '<span class="material-symbols-rounded">person_add</span> Save';
            saveBtn.disabled = false;
        }
