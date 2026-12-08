import { db, app } from "../../../js/firebase-config.js";
        import { updateDoc, doc, deleteField } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

        import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-functions.js';
        import { branchDisplayId } from '../../../js/branch-identifiers.js';
import { readBranches } from '../../../js/firebase-reads.js';
        const createLicensedBranch = httpsCallable(getFunctions(app,'us-central1'),'createLicensedBranch');
        window.branchDataCache = {};

        // --- 0. CHECK SECURITY (RBAC) ---
        {
            const editBtn = document.getElementById('editBranchBtnForm');
            if (editBtn) editBtn.hidden = window.currentUser?.role !== 'admin';
        }

        // --- 1. UI TOGGLES ---
        window.toggleEditMode = function(forceEnable) {
            if (forceEnable && window.currentUser && window.currentUser.role !== 'admin') {
                return;
            }

            const inputs = document.querySelectorAll('#branch-details-form .readonly-input');
            const saveActions = document.getElementById('save-actions');
            
            let isEditing = forceEnable; 

            if(forceEnable === undefined || forceEnable === null) {
                isEditing = inputs.length > 0 && inputs[0].hasAttribute('readonly'); 
            }
            
            inputs.forEach(input => {
                if(isEditing) {
                    input.classList.add('editable');
                    input.removeAttribute('readonly');
                } else {
                    input.classList.remove('editable');
                    input.setAttribute('readonly', true);
                }
            });

            saveActions.style.display = isEditing ? 'flex' : 'none';
            const card = document.getElementById('branch-details-form').closest('.form-card');
            card.hidden = !isEditing;
            if(isEditing) card.scrollIntoView({block:'nearest'});
        }

        window.addBranch = function() {
            if (window.currentUser?.role !== 'admin' || document.getElementById('saveBranchBtn').disabled) return;
            document.getElementById('branch-details-form').reset();
            document.getElementById('branchDocId').value = '';
            document.getElementById('branchIdDisplay').value = 'Auto-Generated';
            document.getElementById('saveBranchBtn').innerText = 'Save Branch';
            window.toggleEditMode(true);
        };

        // --- 2. LIVE SEARCH ---
        window.searchBranches = function() {
            const input = document.getElementById("branchSearchInput").value.toLowerCase();
            const trs = document.getElementById("branchTableBody").getElementsByTagName("tr");
            
            for (let i = 0; i < trs.length; i++) {
                if (trs[i].cells.length === 1) continue; 
                const text = trs[i].innerText.toLowerCase();
                trs[i].style.display = text.indexOf(input) > -1 ? "" : "none";
            }
        }

        // --- 3. LOAD BRANCHES ---
        window.loadBranches = async function() {
            const tableBody = document.getElementById('branchTableBody');
            tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px;">Loading branches...</td></tr>';

            try {
                const querySnapshot = await readBranches();
                
                let branchesList = [];
                window.branchDataCache = {};
                
                if (querySnapshot.empty) {
                    tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--text-muted);">No branches registered yet.</td></tr>';
                    return;
                }

                // Legacy branch records duplicated their document ID in both
                // `id` and `branchId`. Strip those fields once for admins;
                // the Firestore document ID is now the sole canonical ID.
                if (window.currentUser?.role === 'admin') {
                    const legacyBranchDocs = querySnapshot.docs.filter(docSnap => {
                        const data = docSnap.data();
                        return Object.hasOwn(data, 'id') || Object.hasOwn(data, 'branchId');
                    });
                    const migrations = await Promise.allSettled(legacyBranchDocs.map(docSnap =>
                        updateDoc(doc(db, 'branches', docSnap.id), { id: deleteField(), branchId: deleteField() })
                    ));
                    migrations.forEach((result, index) => {
                        if (result.status === 'rejected') console.warn(`Could not normalize branch ID fields for ${legacyBranchDocs[index].id}:`, result.reason);
                    });
                }

                querySnapshot.forEach((docSnap) => {
                    const data = docSnap.data();
                    data.docId = docSnap.id;
                    window.branchDataCache[docSnap.id] = data;
                    branchesList.push(data);
                });

                branchesList.sort((a, b) => (a.name || "").localeCompare(b.name || ""));

                tableBody.innerHTML = ''; 

                const isAdmin = !(window.currentUser && window.currentUser.role !== 'admin');

                branchesList.forEach((data, index) => {
                    const displayBranchId = branchDisplayId(data, data.docId, index);
                    let mapHtml = data.mapLink ? `<a href="${data.mapLink}" target="_blank" rel="noopener noreferrer" class="branch-map-link"><span class="material-symbols-rounded">location_on</span>View Map</a>` : `<span style="color: #999; font-size: var(--font-xs);">N/A</span>`;

                    let actionHtml = '';
                    if (isAdmin) {
                        actionHtml = `<button type="button" class="branch-row-action" title="Edit Branch" aria-label="Edit ${data.name || 'branch'}" onclick="window.editBranch('${data.docId}')"><span class="material-symbols-rounded">edit</span></button>`;
                    } else {
                        actionHtml = `<span class="branch-row-action" title="Locked" aria-label="Branch editing locked" style="color:var(--grey-med);cursor:default"><span class="material-symbols-rounded">lock</span></span>`;
                    }

                    const tr = document.createElement('tr');
                    tr.dataset.recordId = docSnap.id;
                    tr.innerHTML = `
                        <td data-label="Branch"><div class="branch-info"><span class="bid">${displayBranchId}</span><strong>${data.name || 'Unknown'}</strong></div></td>
                        <td data-label="Contact">${data.contact || '--'}</td>
                        <td data-label="Email">${data.email || '--'}</td>
                        <td data-label="Maps">${mapHtml}</td>
                        <td data-label="Actions">${actionHtml}</td>
                    `;
                    tableBody.appendChild(tr);
                });
            } catch (error) {
                console.error("Firebase Read Error:", error);
                tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--danger);">Error loading branches.</td></tr>';
            }
        }

        window.loadBranches();

        // --- 4. EDIT BRANCH ---
        window.editBranch = function(docId) {
            if (window.currentUser?.role !== 'admin') return;

            const data = window.branchDataCache[docId];
            if(!data) return;

            document.getElementById('branchDocId').value = docId;
            document.getElementById('branchIdDisplay').value = branchDisplayId(data, docId);
            document.getElementById('branchName').value = data.name || '';
            document.getElementById('branchAddress').value = data.address || '';
            document.getElementById('branchContact').value = data.contact || '';
            document.getElementById('branchEmail').value = data.email || '';
            document.getElementById('branchMap').value = data.mapLink || '';

            document.getElementById('saveBranchBtn').innerText = 'Save Updates';
            window.toggleEditMode(true);
            
            const mainContent = document.getElementById('main-content');
            if(mainContent) mainContent.scrollTo({ top: 0, behavior: 'smooth' });
        }

        // --- 5. SAVE UPDATED BRANCH ---
        window.saveBranch = async function() {
            if (window.currentUser?.role !== 'admin') return;

            const saveBtn = document.getElementById('saveBranchBtn');
            if (saveBtn.disabled) return;
            let docId = document.getElementById('branchDocId').value;
            const creating = !docId;
            
            const name = document.getElementById('branchName').value;
            const address = document.getElementById('branchAddress').value;
            const contact = document.getElementById('branchContact').value;
            const email = document.getElementById('branchEmail').value;
            const mapLink = document.getElementById('branchMap').value;

            if(!name || !address) {
                return alert("Branch Name and Address are required!");
            }

            if (!document.getElementById('branch-details-form').reportValidity()) return;

            saveBtn.innerText = "Saving...";
            saveBtn.disabled = true;

            try {

            const payload = {
                name: name,
                address: address,
                contact: contact,
                email: email,
                mapLink: mapLink,
                updatedAt: new Date()
            };

                if (creating) await createLicensedBranch({name,address,contact,email,mapLink});
                else await updateDoc(doc(db,'branches',docId), { ...payload, id: deleteField(), branchId: deleteField() });
                alert(creating ? 'Branch created successfully!' : 'Branch updated successfully!');

                window.toggleEditMode(false);
                document.getElementById('branch-details-form').reset();
                window.loadBranches();

            } catch (error) {
                console.error("Firebase Save Error:", error);
                alert("Failed to save branch: " + error.message);
            }

            saveBtn.innerText = creating ? "Save Branch" : "Save Updates";
            saveBtn.disabled = false;
        }
