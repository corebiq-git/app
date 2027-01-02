import { db, app, auth } from "../../../js/firebase-config.js";
        import { updateDoc, doc } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";

        import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-functions.js';
        import { branchDisplayId } from '../../../js/branch-identifiers.js';
import { readBranches } from '../../../js/firebase-reads.js';
import { resolveCareAccess } from '../../../js/care-access.js';
        const createLicensedBranch = httpsCallable(getFunctions(app,'us-central1'),'createLicensedBranch');
        const auditCareBranchConsistency = httpsCallable(getFunctions(app,'us-central1'),'auditCareBranchConsistency',{timeout:190000});
        window.branchDataCache = {};

        // --- 0. CHECK SECURITY (RBAC) ---
        {
            const editBtn = document.getElementById('editBranchBtnForm');
            if (editBtn) editBtn.hidden = window.currentUser?.role !== 'admin';
            const addBtn = document.getElementById('addBranchBtn');
            if (addBtn) addBtn.hidden = window.currentUser?.role !== 'admin';
        }

        // The audit requires a signed-in administrator, enforced again by the
        // callable's trusted Firebase profile checks.
        const branchAuditPanel=document.getElementById('branchConsistencyPanel');
        const auditButton=document.getElementById('auditBranchNamesBtn');
        const repairButton=document.getElementById('repairBranchNamesBtn');
        const auditStatus=document.getElementById('branchAuditStatus');
        const auditSummary=document.getElementById('branchAuditSummary');
        const auditTable=document.getElementById('branchAuditResultTable');
        const auditRows=document.getElementById('branchAuditResults');
        let auditPreview=null;
        branchAuditPanel.hidden=window.currentUser?.role!=='admin';
        function renderBranchAudit(report) {
            auditRows.replaceChildren();
            const counts=Object.values(report.collections||{});
            const total=(name)=>counts.reduce((sum,c)=>sum+Number(c[name]||0),0);
            auditSummary.textContent =
              'Scanned: '+report.scannedCount+' · Exact matches: '+total('exact')+
              ' · Safe records: '+report.safeCount+
              ' · Branch IDs to backfill: '+Number(report.safeIdCount||0)+
              ' · Names to correct: '+Number(report.safeNameCount||0)+
              ' · Unknown: '+total('unknown')+
              ' · ID conflicts: '+total('id-conflict')+
              ' · Ambiguous: '+total('ambiguous')+
              ' · Incomplete collections: '+counts.filter(c=>c.truncated).length;
            for (const finding of report.mismatches||[]) {
                const tr=document.createElement('tr');
                const cells=[finding.collection,finding.status,
                    JSON.stringify(finding.from||''),JSON.stringify(finding.to||''),String(finding.count)];
                for (const content of cells) {
                    const cell=document.createElement('td');
                    cell.textContent=content;
                    tr.appendChild(cell);
                }
                auditRows.appendChild(tr);
            }
            auditTable.hidden=!(report.mismatches||[]).length;
            repairButton.disabled=!report.safeCount||!!(report.duplicateNames||[]).length||
              counts.some(c=>c.truncated)||report.safeCount>1000;
        }
        if (window.currentUser?.role==='admin') {
            auditButton.addEventListener('click',async()=>{
                auditButton.disabled=true;repairButton.disabled=true;auditPreview=null;
                auditStatus.textContent='Scanning live clinic records (read only)…';
                try {
                    const response=await auditCareBranchConsistency({mode:'audit'});
                    auditPreview=response.data;
                    renderBranchAudit(auditPreview);
                    auditStatus.textContent='Scan complete. Review the findings below before applying any safe corrections.';
                } catch(error) {
                    auditStatus.textContent='Audit failed: '+(error.message||'Unable to inspect clinic records.');
                } finally {auditButton.disabled=false;}
            });
            repairButton.addEventListener('click',async()=>{
                if (!auditPreview?.safeCount||repairButton.disabled) return;
                if (!window.confirm('Update '+auditPreview.safeCount+' verified records? This fills permanent branch IDs and corrects unambiguous name spacing only. Conflicting IDs and unknown branches are excluded.')) return;
                auditButton.disabled=true;repairButton.disabled=true;
                auditStatus.textContent='Repairing verified differences…';
                try {
                    const response=await auditCareBranchConsistency({mode:'apply',previewToken:auditPreview.previewToken});
                    const updated=response.data.updated||0;
                    auditPreview=null;
                    auditStatus.textContent='Repaired '+updated+' records. Run another scan to verify results.';
                    auditSummary.textContent='';
                    auditRows.replaceChildren();auditTable.hidden=true;
                    window.dispatchEvent(new Event('care:directory-changed'));
                } catch(error) {
                    auditPreview=null;
                    auditStatus.textContent='Repair stopped: '+(error.message||'Scan again before retrying.');
                } finally {auditButton.disabled=false;}
            });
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
            const term = document.getElementById('branchSearchInput').value.trim().toLowerCase();
            const body = document.getElementById('branchTableBody');
            const rows = [...body.rows].filter(row => row.cells.length > 1);
            const direction = document.getElementById('branchSortSelect').value === 'nameDesc' ? -1 : 1;
            const sorted = rows.slice().sort((a,b) => direction * (a.dataset.branchName || '').localeCompare(b.dataset.branchName || ''));
            if (sorted.some((row,i) => row !== rows[i])) sorted.forEach(row => body.append(row));
            let count = 0;
            for (const row of sorted) {
                const match = row.textContent.toLowerCase().includes(term);
                row.style.display = match ? '' : 'none';
                if (match) count++;
            }
            document.getElementById('branchSearchEmpty').hidden = !rows.length || count > 0;
        };

        function updateBranchKpis(records) {
            document.getElementById('branchTotalCount').textContent = records.length;
            document.getElementById('branchMappedCount').textContent = records.filter(record => {
                try { return ['http:', 'https:'].includes(new URL(record.mapLink).protocol); }
                catch { return false; }
            }).length;
        }
        let branchLoading = false;

        // --- 3. LOAD BRANCHES ---
        window.loadBranches = async function() {
            if (branchLoading) return;
            branchLoading = true;
            const refresh = document.getElementById('refreshBranchBtn');
            if (refresh) refresh.disabled = true;
            document.getElementById('branchSearchEmpty').hidden = true;
            const tableBody = document.getElementById('branchTableBody');
            tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px;">Loading branches...</td></tr>';

            try {
                let querySnapshot;
                try {
                    querySnapshot = await readBranches();
                } catch (error) {
                    // An active legacy licence may have been approved by the callable
                    // before its Firestore-readable expiry timestamp was repaired.
                    // Refresh the trusted profile once, then retry the scoped read.
                    if (error?.code !== 'permission-denied' || !auth.currentUser) throw error;
                    const access = await resolveCareAccess(auth.currentUser);
                    if (access.status !== 'approved') {
                        throw new Error('Your account is no longer approved. Sign in again or contact an administrator.');
                    }
                    if (access.profile && (access.profile.role !== window.currentUser?.role ||
                        (access.profile.role === 'user' && access.profile.branch !== window.currentUser?.branch))) {
                        throw new Error('Your branch or role has changed. Sign out and sign in again to refresh access.');
                    }
                    querySnapshot = await readBranches();
                }
                
                let branchesList = [];
                window.branchDataCache = {};
                
                if (querySnapshot.empty) {
                    updateBranchKpis([]);
                    tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--text-muted);">No branches registered yet.</td></tr>';
                    return;
                }

                // Never mutate persisted branch records during a read. Historic IDs
                // remain visible; migrations must be separate, audited actions.
                querySnapshot.forEach((docSnap) => {
                    const data = docSnap.data();
                    data.docId = docSnap.id;
                    window.branchDataCache[docSnap.id] = data;
                    branchesList.push(data);
                });

                branchesList.sort((a, b) => (a.name || "").localeCompare(b.name || ""));

                tableBody.innerHTML = ''; 

                const isAdmin = window.currentUser?.role === 'admin';

                branchesList.forEach((data, index) => {
                    const displayBranchId = branchDisplayId(data, data.docId, index);
                    const tr = document.createElement('tr');
                    tr.dataset.recordId = data.docId;
                    tr.dataset.branchName = data.name || '';
                    const cell = (label, text) => {
                        const td = document.createElement('td');
                        td.dataset.label = label;
                        td.textContent = String(text ?? '--');
                        return td;
                    };
                    const branchCell = document.createElement('td');
                    branchCell.dataset.label = 'Branch';
                    const branchInfo = document.createElement('div');
                    branchInfo.className = 'branch-info';
                    const idSpan = document.createElement('span');
                    idSpan.className = 'bid';
                    idSpan.textContent = displayBranchId;
                    const branchName = document.createElement('strong');
                    branchName.textContent = data.name || 'Unknown';
                    branchInfo.append(idSpan, branchName);
                    branchCell.append(branchInfo);
                    const mapCell = cell('Maps', 'N/A');
                    if (data.mapLink) {
                        try {
                            const map = new URL(data.mapLink);
                            if (map.protocol === 'https:' || map.protocol === 'http:') {
                                const link = document.createElement('a');
                                link.href = map.href;
                                link.target = '_blank';
                                link.rel = 'noopener noreferrer';
                                link.className = 'branch-map-link';
                                link.textContent = 'View Map';
                                mapCell.replaceChildren(link);
                            }
                        } catch {
                            // A malformed historical map URL is display-only.
                        }
                    }
                    const actionCell = document.createElement('td');
                    actionCell.dataset.label = 'Actions';
                    if (isAdmin) {
                        const button = document.createElement('button');
                        button.type = 'button';
                        button.className = 'branch-row-action';
                        button.title = 'Edit Branch';
                        button.setAttribute('aria-label', 'Edit branch');
                        const icon = document.createElement('span');
                        icon.className = 'material-symbols-rounded';
                        icon.textContent = 'edit';
                        button.append(icon);
                        button.addEventListener('click', () => window.editBranch(data.docId));
                        actionCell.append(button);
                    } else {
                        const lock = document.createElement('span');
                        lock.className = 'material-symbols-rounded';
                        lock.setAttribute('aria-label', 'Branch editing locked');
                        lock.textContent = 'lock';
                        actionCell.append(lock);
                    }
                    tr.append(branchCell, cell('Contact', data.contact || '--'),
                        cell('Email', data.email || '--'), mapCell, actionCell);
                    tableBody.appendChild(tr);
                });
                updateBranchKpis(branchesList);
                window.searchBranches();
            } catch (error) {
                document.getElementById('branchTotalCount').textContent = '—';
                document.getElementById('branchMappedCount').textContent = '—';
                console.error("Firebase Read Error:", error);
                const code = String(error?.code || '').replace('firestore/', '');
                const detail = code === 'permission-denied'
                    ? window.currentUser?.role === 'admin'
                        ? 'Firestore denied the administrator read. Verify the deployed named-database rules, users profile UID and active licence timestamp.'
                        : 'Firestore denied this branch query. Verify your assigned branch exactly matches the registered branch name.'
                    : code === 'failed-precondition'
                        ? 'Firestore requires a query index or an updated configuration.'
                        : error?.message || 'Check your connection and try again.';
                const tr = document.createElement('tr');
                const td = document.createElement('td');
                td.colSpan = 5;
                td.style.cssText = 'text-align:center;padding:20px;color:var(--danger)';
                td.textContent = 'Unable to load saved branches. ' + detail;
                tr.append(td);
                tableBody.replaceChildren(tr);
            } finally {
                branchLoading = false;
                if (refresh) refresh.disabled = false;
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
            document.getElementById('branchContact').value = String(data.contact || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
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
            if(!/^[0-9]{10}$/.test(contact))return alert('Enter exactly 10 digits for branch mobile number.');
            const email = document.getElementById('branchEmail').value;
            const mapLink = document.getElementById('branchMap').value;

            if(!name || !address) {
                return alert("Branch Name and Address are required!");
            }

            if (!creating) {
                const persisted = window.branchDataCache[docId];
                if (!persisted || name !== persisted.name) {
                    return alert('Branch names are locked because changing one would disconnect existing records. Contact the administrator to perform a verified branch migration.');
                }
            }

            if (!document.getElementById('branch-details-form').reportValidity()) return;

            saveBtn.innerText = "Saving...";
            saveBtn.disabled = true;

            try {

            const payload = {
                name: name,
                address: address,
                contact: '+91 ' + contact,
                email: email,
                mapLink: mapLink,
                updatedAt: new Date()
            };

                let savedBranchId = docId;
                if (creating) {
                    const result = await createLicensedBranch({name,address,contact,email,mapLink});
                    savedBranchId = result.data?.id;
                } else await updateDoc(doc(db,'branches',docId), payload);
                alert((creating ? 'Branch created successfully!' : 'Branch updated successfully!') + (savedBranchId ? `\nBranch ID: ${savedBranchId}` : '\nBranch ID unavailable; refresh the branch list.'));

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
