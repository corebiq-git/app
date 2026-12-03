import { auth, db } from '../../../js/firebase-config.js';
import { collection, getDocs, query, where, orderBy, documentId, startAfter, limit } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-functions.js';

import { readBranches } from '../../../js/firebase-reads.js';
const moduleContainer = document.getElementById('editUserRole')?.closest('.module-container');
const functions = getFunctions(undefined, 'us-central1');
const createManagedUser = httpsCallable(functions, 'createManagedUser');
const updateManagedUser = httpsCallable(functions, 'updateManagedUser');
const deleteManagedUser = httpsCallable(functions, 'deleteManagedUser');
let editingEmail = null;
let usersByEmail = new Map();
const USER_PAGE_SIZE = 100;

if (!window.currentUser || window.currentUser.role !== 'admin') {
    moduleContainer.innerHTML = '<div style="padding: 40px; text-align: center; color: var(--danger);"><h3>Access Denied. Admins Only.</h3></div>';
} else {
    const emailInput = document.getElementById('editUserEmail');
    const passwordInput = document.getElementById('editUserPassword');
    const roleInput = document.getElementById('editUserRole');
    const branchInput = document.getElementById('editUserBranch');
    const saveButton = document.getElementById('saveUserBtn');
    const message = document.getElementById('userMsg');
    const editor = document.getElementById('userEditor');
    const loadMoreUsersButton = document.getElementById('loadMoreUsers');
    let usersCursor = null;
    let usersHasMore = false;
    let usersLoading = false;
    const closeEditor = () => { if (!saveButton.disabled) { window.clearUserForm(); editor.close(); } };
    document.getElementById('addUserPopup').onclick = () => { if (!saveButton.disabled) { window.clearUserForm(); if (!editor.open) editor.showModal(); } };
    document.getElementById('closeUserPopup').onclick = closeEditor;
    editor.addEventListener('cancel', event => { event.preventDefault(); closeEditor(); });

    function escapeHtml(value) {
        return String(value).replace(/[&<>"']/g, character => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
        })[character]);
    }

    function showMessage(text, isError = false) {
        message.textContent = text;
        message.style.color = isError ? 'var(--danger)' : 'var(--success)';
        if (text) void window.careNotice?.(text, isError ? 'warning' : 'success');
    }

    let branchNames = [];
    async function loadBranchOptions() {
        try {
            const snapshot = await readBranches();
            branchNames = [...new Set(snapshot.docs.map(d=>d.data().name).filter(n=>typeof n==='string' && n.trim()))].sort((a,b)=>a.localeCompare(b));
            branchInput.replaceChildren(new Option(branchNames.length ? 'Select branch' : 'No branches registered',''), new Option('All Branches','ALL'), ...branchNames.filter(n=>n!=='ALL').map(n=>new Option(n,n)));
            window.toggleBranchInput();
        } catch(error) { branchInput.replaceChildren(new Option('Unable to load branches',''),new Option('All Branches','ALL')); window.toggleBranchInput(); }
    }
    window.toggleBranchInput = function() {
        const isBranchUser = roleInput.value === 'user';
        const scope = 'ALL';
        const allOption = [...branchInput.options].find(o=>o.value==='ALL');
        if(allOption) allOption.disabled = isBranchUser;
        if (!isBranchUser) branchInput.value = scope;
        else if (['ALL', 'DEVELOPER'].includes(branchInput.value)) branchInput.value = '';
        branchInput.disabled = !isBranchUser;
        branchInput.style.background = isBranchUser ? 'white' : '#f0f0f0';
    };

    window.clearUserForm = function() {
        editingEmail = null;
        emailInput.value = '';
        emailInput.disabled = false;
        passwordInput.value = '';
        passwordInput.disabled = false;
        roleInput.disabled = false;
        passwordInput.required = true;
        passwordInput.placeholder = 'Required for new users';
        roleInput.value = 'user';
        branchInput.value = '';
        document.getElementById('userFormTitle').textContent = 'Add User';
        saveButton.textContent = 'Create User';
        window.toggleBranchInput();
        showMessage('');
    };

    window.loadUsers = async function(loadMore = false) {
        if (usersLoading) return;
        usersLoading = true;
        const tbody = document.getElementById('usersTableBody');
        if (!loadMore) {
            usersCursor = null;
            usersHasMore = false;
            usersByEmail = new Map();
            tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 20px;">Loading users...</td></tr>';
        }
        loadMoreUsersButton.disabled = true;
        loadMoreUsersButton.hidden = !loadMore && !usersHasMore;
        try {
            const querySnapshot = await getDocs(query(
                collection(db, 'users'),
                where('role', 'in', ['admin', 'user']),
                orderBy(documentId()),
                limit(USER_PAGE_SIZE),
                ...(loadMore && usersCursor ? [startAfter(usersCursor)] : [])
            ));
            usersCursor = querySnapshot.docs.at(-1) || usersCursor;
            usersHasMore = querySnapshot.size === USER_PAGE_SIZE;
            querySnapshot.forEach(snapshot => usersByEmail.set(snapshot.id, snapshot.data()));
            if (querySnapshot.empty && !usersByEmail.size) {
                tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 20px;">No users found.</td></tr>';
                return;
            }

            if (!loadMore) tbody.replaceChildren();
            querySnapshot.forEach(snapshot => {
                const data = snapshot.data();
                const email = snapshot.id;
                const isSelf = email.toLowerCase() === auth.currentUser?.email?.toLowerCase();
                const badgeStyle = data.role === 'admin'
                    ? 'background: #ECFDF5; color: #10B981;'
                    : 'background: #E8EEF7; color: #0B1F4B;';
                tbody.insertAdjacentHTML('beforeend', `
                    <tr style="border-bottom: 1px solid var(--border);">
                        <td data-label="Email" style="padding: 12px; font-weight: bold;">${escapeHtml(data.phone || email)}</td>
                        <td data-label="Role" style="padding: 12px;"><span style="padding: 4px 8px; border-radius: 6px; font-size: 11px; text-transform: uppercase; font-weight: bold; ${badgeStyle}">${escapeHtml(data.role || 'user')}</span></td>
                        <td data-label="Branch" style="padding: 12px; font-weight: 600;">${escapeHtml(data.role === 'admin' ? 'All Branches' : data.branch || '-')}</td>
                        <td data-label="Actions" class="users-actions-cell" style="padding: 12px; text-align: right;">
                            ${isSelf ? '<span style="color: var(--text-muted);">Signed-in account</span>' : `
                                <div class="users-actions">
                                    <button type="button" data-action="edit" data-email="${escapeHtml(email)}" aria-label="Edit ${escapeHtml(email)}"><span class="material-symbols-rounded" aria-hidden="true">edit</span>Edit</button>
                                    <button type="button" data-action="delete" data-email="${escapeHtml(email)}" aria-label="Delete ${escapeHtml(email)}"><span class="material-symbols-rounded" aria-hidden="true">delete</span>Delete</button>
                                </div>
                            `}
                        </td>
                    </tr>
                `);
            });
            loadMoreUsersButton.hidden = !usersHasMore;
        } catch (error) {
            console.error('Unable to load users:', error);
            if (!loadMore) {
                tbody.innerHTML = `<tr><td colspan="4" style="color: var(--danger); padding: 20px;">Error loading users: ${escapeHtml(error.message || 'Please try again.')}</td></tr>`;
            } else {
                showMessage(`Could not load more users: ${error.message || 'Please try again.'}`, true);
            }
        } finally {
            usersLoading = false;
            loadMoreUsersButton.disabled = false;
        }
    };

    window.editUserRow = function(email) {
        const user = usersByEmail.get(email);
        if (!user) {
            showMessage('This user could not be found. Refresh the list and try again.', true);
            return;
        }
        editingEmail = email;
        const phoneOnly = email.startsWith('phone_') && !email.includes('@');
        emailInput.value = phoneOnly ? user.phone || '' : email;
        emailInput.disabled = phoneOnly;
        passwordInput.value = '';
        passwordInput.disabled = phoneOnly;
        roleInput.disabled = phoneOnly;
        passwordInput.required = false;
        passwordInput.placeholder = 'Leave blank to keep current password';
        roleInput.value = user.role || 'user';
        branchInput.value = user.branch || '';
        document.getElementById('userFormTitle').textContent = `Edit ${email}`;
        saveButton.textContent = 'Save Changes';
        window.toggleBranchInput();
        showMessage('');
        if (!editor.open) editor.showModal();
    };

    async function saveUser() {
        const phoneOnly = editingEmail?.startsWith('phone_') && !editingEmail.includes('@');
        const email = phoneOnly ? editingEmail : emailInput.value.trim().toLowerCase();
        const password = passwordInput.value;
        const role = roleInput.value;
        const branch = role === 'admin' ? 'ALL' : role === 'developer' ? 'DEVELOPER' : branchInput.value.trim();

        if (!phoneOnly && (!email || !emailInput.checkValidity())) {
            showMessage('Enter a valid email address.', true);
            emailInput.focus();
            return;
        }
        if (!editingEmail && password.length < 6) {
            showMessage('Password must be at least 6 characters.', true);
            passwordInput.focus();
            return;
        }
        if (password && password.length < 6) {
            showMessage('Password must be at least 6 characters.', true);
            passwordInput.focus();
            return;
        }
        if (!['admin','user'].includes(role) || !branch || (role==='user' && (!branchNames.includes(branch) || branch==='ALL'))) {
            showMessage('Branch assignment cannot be empty.', true);
            branchInput.focus();
            return;
        }

        saveButton.disabled = true;
        saveButton.textContent = editingEmail ? 'Saving...' : 'Creating...';
        try {
            let successMessage;
            if (editingEmail) {
                await updateManagedUser({ currentEmail: editingEmail, email, password, role, branch });
                successMessage = `Successfully updated ${phoneOnly ? emailInput.value : email}.`;
            } else {
                await createManagedUser({ email, password, role, branch });
                successMessage = `Successfully created ${email}.`;
            }
            window.clearUserForm();
            editor.close();
            showMessage(successMessage);
            await window.loadUsers();
        } catch (error) {
            console.error('Unable to save user:', error);
            const warning = error.message || 'Unable to save this user. Please try again.';
            showMessage(warning, true);
        } finally {
            saveButton.disabled = false;
            saveButton.textContent = editingEmail ? 'Save Changes' : 'Create User';
        }
    }

    async function removeUser(email) {
        const identity = usersByEmail.get(email)?.phone || email;
        if (!await (window.careConfirm ?? window.confirm.bind(window))(`Delete ${identity} and their sign-in account? This cannot be undone.`)) return;
        try {
            await deleteManagedUser({ email });
            showMessage(`Successfully deleted ${identity}.`);
            if (editingEmail === email) window.clearUserForm();
            await window.loadUsers();
        } catch (error) {
            console.error('Unable to delete user:', error);
            showMessage(error.message || 'Unable to delete this user. Please try again.', true);
        }
    }

    document.getElementById('usersTableBody').addEventListener('click', event => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        if (button.dataset.action === 'edit') window.editUserRow(button.dataset.email);
        if (button.dataset.action === 'delete') removeUser(button.dataset.email);
    });
    loadMoreUsersButton.addEventListener('click', () => window.loadUsers(true));
    roleInput.addEventListener('change', window.toggleBranchInput);
    saveButton.addEventListener('click', saveUser);
    document.getElementById('clearUserBtn').addEventListener('click', closeEditor);

    window.toggleBranchInput();
    loadBranchOptions().then(()=>window.loadUsers());
}
