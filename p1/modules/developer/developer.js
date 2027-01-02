import { getAuth } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js';
import { readAuditMetrics } from '../../js/firebase-reads.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.1/firebase-functions.js';

const root = document.getElementById('developer-module');
const byId = id => root.querySelector('#developer-' + id);
const functions = getFunctions(undefined, 'us-central1');
const load = httpsCallable(functions, 'getDeveloperWorkspace');
const loadMetrics = httpsCallable(functions, 'getDeveloperWorkspaceMetrics');
const save = httpsCallable(functions, 'saveDeveloperWorkspaceSettings');
const saveLicence = httpsCallable(functions, 'saveLicence');
const createInitialAdmin = httpsCallable(functions, 'createInitialAdmin');
const number = new Intl.NumberFormat('en-IN');
const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
const form = byId('settings-form');
const refresh = byId('refresh');
let workspace;

function put(id, value) { byId(id).textContent = value; }

function renderPairs(id, values) {
    const list = document.createElement('dl');
    for (const [label, value] of values) {
        const row = document.createElement('div');
        const term = document.createElement('dt');
        const detail = document.createElement('dd');
        term.textContent = label;
        detail.textContent = value;
        row.append(term, detail);
        list.append(row);
    }
    byId(id).replaceChildren(list);
}

function renderWorkspace(data) {
    workspace = data;
    const accessPanel = byId('access-diagnostics');
    if (accessPanel) {
        const allowed = data.isSuperAdmin === true && window.currentUser?.role === 'admin';
        accessPanel.hidden = !allowed;
        byId('access-users').onclick = () => {
            if (workspace?.isSuperAdmin === true && window.currentUser?.role === 'admin') {
                window.switchView('view-users');
            }
        };
    }

    byId('reconciliation').hidden = data.canAudit !== true || window.currentUser?.role !== 'admin';
    byId('system-audit').hidden = data.canAudit !== true;
    byId('integrity').hidden = data.canAudit !== true;
    byId('approval-panel').hidden = data.isSuperAdmin !== true;
    root.querySelectorAll('[data-section]').forEach(section => {
        section.hidden = data.sections[section.dataset.section] !== true;
    });
    if (data.subscription) {
        const formatDay = value => {
            if (typeof value !== 'string' || !value) return 'Not set';
            const day = value.slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'Not set';
            const parsed = new Date(day + 'T00:00:00Z');
            return Number.isNaN(parsed.getTime())
                ? 'Not set'
                : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' }).format(parsed);
        };
        put('plan', data.subscription.plan);
        put('purchase-date', formatDay(data.subscription.purchaseDate));
        put('valid-until', formatDay(data.subscription.validUntil));
    }
    put('version', window.COREBIQ_APP_VERSION || 'Unavailable');
    const provisioning = byId('provisioning');
    if (provisioning) {
        provisioning.hidden = data.isSuperAdmin !== true;
        const provisioningForm = byId('provisioning-form');
        if (data.subscription) {
            provisioningForm.elements.namedItem('maxUsers').value = data.subscription.maxUsers || 20;
            provisioningForm.elements.namedItem('maxAdmins').value = data.subscription.maxAdmins || 5;
            provisioningForm.elements.namedItem('maxBranches').value = data.subscription.maxBranches || 5;
            provisioningForm.elements.namedItem('validUntil').value = data.subscription.validUntil || '';
        }
        put('admin-count', `${number.format(data.adminCount || 0)} / ${number.format(data.subscription?.maxAdmins || 5)}`);
        put('user-count', number.format(data.userCount || 0));
        put('licensed-user-count', `${number.format(data.licensedUserCount || 0)} / ${number.format(data.subscription?.maxUsers || 20)}`);
        put('branch-count', `${number.format(data.branchCount || 0)} / ${number.format(data.subscription?.maxBranches || 5)}`);
        const hasAdmin = (data.adminCount || 0) > 0;
        provisioningForm.elements.namedItem('adminEmail').closest('label').hidden = hasAdmin;
        provisioningForm.elements.namedItem('adminPassword').closest('label').hidden = hasAdmin;
    }
    put('notice', data.notice || 'No workspace notice has been posted.');
    if (data.projectId) {
        const url = new URL('https://console.cloud.google.com/billing');
        url.searchParams.set('project', data.projectId);
        byId('billing-console').href = url;
    }
    byId('refresh-panel').hidden = !data.sections.usage && !data.sections.billing;
    byId('admin-panel').hidden = data.role !== 'admin';
    if (data.role === 'admin') {
        Object.keys(data.sections).forEach(key => {
            form.elements.namedItem(key).checked = data.sections[key];
        });
        form.elements.namedItem('notice').value = data.adminNotice || '';
    }
    byId('sections').hidden = false;
    mountDateMigration();
    if (data.role !== 'admin') byId('date-migration')?.remove();
}

function showUsage(usage) {
    if (!usage || usage.error) {
        byId('usage-data').replaceChildren();
        put('usage-status', usage?.error || 'Usage unavailable for this account.');
        return;
    }
    const totals = usage.daily.reduce((sum, day) => ({
        reads: sum.reads + day.reads, writes: sum.writes + day.writes, deletes: sum.deletes + day.deletes
    }), { reads: 0, writes: 0, deletes: 0 });
    renderPairs('usage-data', [
        ['Reads today', number.format(usage.current.reads)], ['Writes today', number.format(usage.current.writes)],
        ['Deletes today', number.format(usage.current.deletes)],
        ['Storage (MiB)', number.format(usage.current.storageBytes / (1024 ** 2))],
        ['Reads over 14 days', number.format(totals.reads)],
        ['Writes over 14 days', number.format(totals.writes)],
        ['Deletes over 14 days', number.format(totals.deletes)]
    ]);
    put('usage-status', 'Queried at ' + date.format(new Date(usage.lastUpdated)));
    const nearLimit = ['reads', 'writes', 'deletes'].filter(key => usage.current[key] >= usage.quotas[key] * .9);
    byId('metric-alert').hidden = !nearLimit.length;
    if (nearLimit.length) put('metric-alert', 'At least 90% of the daily free-tier reference for ' + nearLimit.join(', ') + '.');
}

function showBilling(billing) {
    if (billing?.status !== 'available') {
        byId('billing-data').replaceChildren();
        put('billing-status', billing?.status === 'not-configured'
            ? 'Billing export setup is pending. View costs in Cloud Billing if your Google account has access.'
            : 'Exported costs are unavailable. Check again later or open Cloud Billing.');
        return;
    }
    renderPairs('billing-data', billing.totals.flatMap(entry => {
        const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: entry.currency });
        return [
            [entry.currency + ' gross cost', money.format(entry.gross)],
            [entry.currency + ' credits', money.format(entry.credits)],
            [entry.currency + ' net cost', money.format(entry.gross + entry.credits)],
            [entry.currency + ' latest export', entry.latestExport || 'Unavailable']
        ];
    }));
    put('billing-status', billing.totals.length ? 'Estimated month-to-date costs' : 'The export has no entries for this project and period yet.');
}

async function refreshMetrics() {
    if (!workspace || refresh.disabled || byId('refresh-panel').hidden) return;
    refresh.disabled = true;
    const { usage, billing } = workspace.sections;
    if (usage) put('usage-status', 'Checking usage…');
    if (billing) put('billing-status', 'Checking billing…');
    try {
        const { data } = await loadMetrics({ usage, billing });
        if (usage) showUsage(data.usage);
        if (billing) showBilling(data.billing);
    } catch {
        if (usage) showUsage();
        if (billing) showBilling();
    } finally {
        refresh.disabled = false;
    }
}

refresh.addEventListener('click', refreshMetrics);
form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    try {
        const adminSections = Object.fromEntries(Object.keys(workspace.sections).map(key => [
            key, form.elements.namedItem(key).checked
        ]));
        const notice = form.elements.namedItem('notice').value.trim();
        await save({ adminSections, notice });
        renderWorkspace((await load()).data);
        await refreshMetrics();
        window.alert('Developer Workspace settings saved.');
    } catch (error) {
        window.alert(error.message || 'Unable to save the Developer Workspace settings.');
    } finally {
        button.disabled = false;
    }
});

const provisioningForm = byId('provisioning-form');
provisioningForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = provisioningForm.querySelector('button');
    const maxAdmins = Number(provisioningForm.elements.namedItem('maxAdmins').value);
    const maxUsers = Number(provisioningForm.elements.namedItem('maxUsers').value);
    const maxBranches = Number(provisioningForm.elements.namedItem('maxBranches').value);
    const validUntil = provisioningForm.elements.namedItem('validUntil').value;
    const adminEmail = provisioningForm.elements.namedItem('adminEmail').value.trim();
    const adminPassword = provisioningForm.elements.namedItem('adminPassword').value;
    if ((adminEmail && !adminPassword) || (!adminEmail && adminPassword)) {
        put('provisioning-status', 'Enter both the initial admin email and password, or leave both blank to save limits only.');
        return;
    }
    submit.disabled = true;
    put('provisioning-status', 'Saving workspace limits…');
    try {
        await saveLicence({ maxAdmins, maxUsers, maxBranches, validUntil });
        if (adminEmail && adminPassword) {
            await createInitialAdmin({ email: adminEmail, password: adminPassword });
            provisioningForm.elements.namedItem('adminEmail').value = '';
            provisioningForm.elements.namedItem('adminPassword').value = '';
        }
        put('provisioning-status', 'Provisioning settings saved.');
        renderWorkspace((await load()).data);
    } catch (error) {
        put('provisioning-status', error.message || 'Unable to save provisioning settings.');
    } finally {
        submit.disabled = false;
    }
});

const refreshApproval = byId('approval-refresh');
const listCareAccessRequests = httpsCallable(functions, 'listCareAccessRequests');
const reviewCareAccess = httpsCallable(functions, 'reviewCareAccess');

function renderApproval(item, branches) {
    const card = document.createElement('article');
    card.className = 'developer-approval-row';
    const name = document.createElement('h3');
    name.textContent = item.name;
    const identity = document.createElement('p');
    identity.textContent = [item.email, item.phone, date.format(new Date(item.requestedAt))].filter(Boolean).join(' · ');
    const branch = document.createElement('select');
    branch.setAttribute('aria-label', 'Assign branch to ' + item.name);
    branch.add(new Option('Select branch', ''));
    branches.forEach(option => branch.add(new Option(option, option)));
    const approve = document.createElement('button');
    approve.type = 'button';
    approve.className = 'developer-action developer-primary';
    approve.textContent = 'Approve';
    const reject = document.createElement('button');
    reject.type = 'button';
    reject.className = 'developer-action developer-danger';
    reject.textContent = 'Decline';
    approve.disabled = true;
    branch.addEventListener('change', () => { approve.disabled = !branch.value; });
    async function review(decision) {
        branch.disabled = approve.disabled = reject.disabled = true;
        try {
            const accepted = await window.careConfirm(
                decision === 'approved' ? `Approve ${item.name} for ${branch.value}?` : `Decline ${item.name}’s access request?`,
                { action: decision === 'approved' ? 'Approve' : 'Decline' }
            );
            if (!accepted) return;
            await reviewCareAccess({ id: item.id, decision, branch: branch.value });
            await refreshApprovals();
            window.alert(decision === 'approved' ? 'Care access approved.' : 'Care access request declined.');
        } catch (error) {
            window.alert(error.message || 'Unable to review this request.');
        } finally {
            branch.disabled = reject.disabled = false;
            approve.disabled = !branch.value;
        }
    }
    approve.addEventListener('click', () => void review('approved'));
    reject.addEventListener('click', () => void review('rejected'));
    const actions = document.createElement('div');
    actions.className = 'developer-approval-actions';
    actions.append(branch, approve, reject);
    card.append(name, identity, actions);
    return card;
}

async function refreshApprovals() {
    if (refreshApproval.disabled) return;
    refreshApproval.disabled = true;
    put('approval-status', 'Loading requests…');
    try {
        const { data } = await listCareAccessRequests();
        byId('approval-list').replaceChildren(...data.requests.map(item => renderApproval(item, data.branches)));
        put('approval-status', data.requests.length
            ? `Showing ${data.requests.length} pending request${data.requests.length === 1 ? '' : 's'}.`
            : 'No pending requests.');
    } catch (error) {
        byId('approval-list').replaceChildren();
        put('approval-status', error.code === 'functions/not-found'
            ? 'Deploy the Care approval functions to enable this list.'
            : 'Approval requests could not be loaded. Try refreshing.');
    } finally {
        refreshApproval.disabled = false;
    }
}

refreshApproval.addEventListener('click', refreshApprovals);


function mountDateMigration() {
    if (workspace?.role !== 'admin' || window.currentUser?.role !== 'admin' || byId('date-migration')) return;
    const panel = document.createElement('section');
    panel.id = 'developer-date-migration';
    panel.className = 'developer-card developer-wide';
    const heading = document.createElement('h2');
    heading.textContent = 'Transaction Date Migration (v2)';
    const info = document.createElement('p');
    info.textContent = 'Audit dates, amounts, transaction types, cash/bank modes, and normalized patient mobile keys in 100-record batches. Run every dry-run batch and resolve all invalid or conflicting records before applying. The migration normalizes date/dateKey/mobileKey and canonical accounting fields, then writes the v2 completion marker required by paged reads and exact server totals. Reads and writes count toward Firestore usage. Back up the database before applying changes.';
    const status = document.createElement('pre');
    status.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere';
    status.setAttribute('role','status');
    const button = label => { const b = document.createElement('button'); b.type='button'; b.className='developer-action'; b.textContent=label; return b; };
    const dry = button('Start dry run'), next = button('Next batch'), apply = button('Start migration');
    dry.classList.add('developer-outline');
    apply.classList.add('developer-primary');
    const actions = document.createElement('div');
    actions.className = 'developer-migration-actions';
    actions.append(dry,next,apply);
    status.className = 'developer-migration-report';
    next.disabled = apply.disabled = true;
    let cursor = null, mode = false, busy = false, audited = false;
    let totals;
    const reset = () => { cursor=null; totals={scanned:0,correct:0,missing:0,updated:0,invalid:0,conflicts:0}; };
    async function step() {
        if (busy || workspace?.role !== 'admin' || window.currentUser?.role !== 'admin') return;
        busy=true; dry.disabled=next.disabled=apply.disabled=true;
        status.textContent='Checking batch…';
        try {
            const { migrateTransactionDates } = await import('../../js/transaction-date-migration.js');
            const report = await migrateTransactionDates({apply:mode,after:cursor});
            cursor=report.nextCursor;
            for(const key of Object.keys(totals)) totals[key]+=Array.isArray(report[key])?report[key].length:report[key];
            status.textContent=JSON.stringify({mode:mode?'Migration':'Dry run',...totals,cursor,invalidIds:report.invalid,conflictIds:report.conflicts,errors:report.errors,complete:report.done,migrationStatus:report.migrationStatus||'not-applied'},null,2);
            if(!mode && report.done && !report.errors.length) audited=totals.invalid===0 && totals.conflicts===0;
            next.disabled=report.done;
        } catch(error) { status.textContent=error.message || 'Batch failed.'; next.disabled=false; }
        finally { busy=false; dry.disabled=false; apply.disabled=!audited || mode; }
    }
    dry.onclick=()=>{if(busy)return;mode=false;audited=false;reset();void step();};
    next.onclick=()=>void step();
    apply.onclick=()=>{if(busy||!audited)return;if(!window.confirm('Confirm backup is complete and apply missing date keys?'))return;mode=true;reset();void step();};
    panel.append(heading,info,actions,status);
    byId('sections').append(panel);
}

try {
    renderWorkspace((await load()).data);
    byId('status').hidden = true;
    void Promise.allSettled([refreshMetrics(), workspace?.isSuperAdmin ? refreshApprovals() : Promise.resolve()]);
} catch (error) {
    put('status', error.code === 'functions/not-found'
        ? 'Deploy the Developer Workspace functions to enable this page.'
        : error.message || 'Unable to open the Developer Workspace.');
}

let auditHistory = [];
let latestAudit = null;
let repositoryReport = null;
const historyKey = () => 'care-audit-history-v1:' + (getAuth().currentUser?.uid || '');
function restoreHistory(){try{auditHistory=JSON.parse(localStorage.getItem(historyKey())||'[]');if(!Array.isArray(auditHistory))auditHistory=[];}catch{auditHistory=[];}renderPairs('audit-history',auditHistory.map(x=>[String(x.at),String(x.available)+'/'+String(x.total)+' counts available']));}
if(workspace?.canAudit===true)restoreHistory();
const auditRun = byId('audit-run');
auditRun.addEventListener('click', async () => {
 if(workspace?.canAudit !== true || auditRun.disabled) return;
 auditRun.disabled=true; put('audit-status','Checking authorized aggregate counts…');
 try {
  const {data} = await httpsCallable(functions,'getDeveloperSystemAudit',{timeout:60000})();
  if(workspace?.canAudit !== true || !root.isConnected) return;
  const resources=performance.getEntriesByType('resource');
  const nav=performance.getEntriesByType('navigation')[0];
  latestAudit={...data,performance:{resourceEntries:resources.length,observedTransferBytes:resources.reduce((n,r)=>n+(r.transferSize||0),0),navigationDurationMs:nav?.duration??null}};
  auditHistory.unshift({at:data.at,available:data.counts.filter(x=>x.count!==null).length,total:data.counts.length});
  if(auditHistory.length>20)auditHistory.pop();
  try{localStorage.setItem(historyKey(),JSON.stringify(auditHistory));}catch{}
  renderRuntime();
  const pairs=[['Database',data.database],...data.counts.map(x=>[x.collection,x.count===null?'Unavailable':number.format(x.count)]),['Observed resource entries',resources.length],['Observed transfer bytes (not total billing)',latestAudit.performance.observedTransferBytes],['Navigation duration (ms)',latestAudit.performance.navigationDurationMs??'Unavailable']];
  renderPairs('audit-results',pairs);
  renderPairs('audit-history',auditHistory.map(x=>[date.format(new Date(x.at)),x.available+'/'+x.total+' counts available']));
  byId('audit-export').disabled=false;put('audit-status','Completed '+date.format(new Date(data.at)));
 } catch {put('audit-status','Audit unavailable. Verify backend deployment and Developer authorization.');}
 finally {auditRun.disabled=false;}
});
byId('audit-export').addEventListener('click',()=>{
 if(workspace?.canAudit!==true||(!latestAudit&&!repositoryReport))return;
 const url=URL.createObjectURL(new Blob([JSON.stringify({live:latestAudit,repository:repositoryReport,runtime:readAuditMetrics()},null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='care-system-audit.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});

function renderRuntime(){const m=readAuditMetrics();renderPairs('audit-runtime',Object.entries(m).map(([k,v])=>[k,String(v)]));}
if(workspace?.canAudit===true)renderRuntime();
byId('audit-import').addEventListener('change',async e=>{
 if(workspace?.canAudit!==true)return;
 try{
 const f=e.target.files[0];if(!f||f.size>5000000)throw Error();
 const r=JSON.parse(await f.text());
 if(!Array.isArray(r.findings)||r.findings.length>50000)throw Error();
 repositoryReport={at:String(r.at||''),commit:String(r.commit||''),findings:r.findings.map(x=>({category:String(x.category||''),file:String(x.file||''),line:Number(x.line)||null,message:String(x.message||'')}))};
 const counts={};for(const x of repositoryReport.findings)counts[x.category]=(counts[x.category]||0)+1;
 renderPairs('audit-repository',[['Commit',repositoryReport.commit],['Scanned at',repositoryReport.at],...Object.entries(counts),...repositoryReport.findings.slice(0,100).map(x=>[x.file+':'+(x.line||''),x.message])]);
 }catch{put('audit-status','Invalid or oversized repository report.');}
});
byId('audit-csv').onclick=()=>{
 if(workspace?.canAudit!==true)return;
 const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r\n]/,"'$&").replaceAll('"','""')+'"';
 const rows=[['Category','File or collection','Line','Result'],...(repositoryReport?.findings||[]).map(x=>[x.category,x.file,x.line,x.message]),...(latestAudit?.counts||[]).map(x=>['Collection',x.collection,'',x.count??'Unavailable'])];
 const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='care-audit.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
byId('audit-print').onclick=()=>{if(workspace?.canAudit===true)window.print();};

let synced=null;
let issueStates=new Map();
function showSynced(){
 if(!synced||workspace?.canAudit!==true)return;
 const severity=byId('audit-severity').value;
 const list=byId('audit-issues');list.replaceChildren();
 const needle=(byId('audit-search')?.value||'').trim().toLowerCase();
 const status=byId('audit-status-filter')?.value||'';
 const visible=synced.findings.filter(x=>(!severity||x.severity===severity)&&(!status||(issueStates.get(x.id)||'open')===status)&&(!needle||(x.file+' '+x.message+' '+x.category).toLowerCase().includes(needle)));
 put('audit-summary',visible.length+' matching findings · '+synced.findings.length+' synchronized · '+synced.total+' total in CI artifact');
 for(const issue of visible.slice(0,100)){
 const row=document.createElement('div');row.className='developer-audit-issue';
 const text=document.createElement('span');text.textContent=issue.severity+' · '+issue.file+':'+issue.line+' · '+issue.message;
 const select=document.createElement('select');select.setAttribute('aria-label','Issue status for '+issue.file+':'+issue.line);
 for(const state of ['open','reviewed','resolved']){const o=document.createElement('option');o.value=o.textContent=state;select.append(o);}
 select.value=issueStates.get(issue.id)||'open';
 select.onchange=async()=>{const commit=synced.commit;select.disabled=true;try{await httpsCallable(functions,'setDeveloperAuditIssue')({commit,id:issue.id,status:select.value});issueStates.set(issue.id,select.value);}catch{select.value=issueStates.get(issue.id)||'open';put('audit-status','Issue update failed.');}finally{select.disabled=false;showSynced();}};
 row.append(text,select);list.append(row);
 }
}
async function syncAudit(){
 if(workspace?.canAudit!==true||!root.isConnected)return;
 const uid=getAuth().currentUser?.uid;
 try{const {data}=await httpsCallable(functions,'getDeveloperAuditHistory')();if(!root.isConnected||getAuth().currentUser?.uid!==uid)return;
 synced=data.latest;issueStates=new Map(data.issues.map(x=>[x.id,x.status]));
 renderPairs('audit-cloud-history',data.history.map(x=>[x.at,x.commit.slice(0,8)+' · '+x.total+' findings']));
 if(synced){repositoryReport=synced;byId('audit-export').disabled=false;put('audit-status','Synced '+synced.findings.length+' of '+synced.total+' findings');showSynced();}else{byId('audit-issues').replaceChildren();put('audit-summary','No synchronized report yet. Download the CI artifact or refresh.');}
 }catch{put('audit-status','Cloud audit synchronization unavailable; manual import remains available.');}
}
byId('audit-sync').onclick=syncAudit;
byId('audit-severity').onchange=showSynced;
byId('audit-search').oninput=showSynced;
byId('audit-status-filter').onchange=showSynced;
if(workspace?.canAudit===true)void syncAudit();

let reconciliationRows=[];
let recoveryPlan=null;
let recoveryBusy=false;
let latestRecoveryReport=null;
const recoveryReportKey=()=> 'care-recovery-report:'+getAuth().currentUser?.uid;
try{if(getAuth().currentUser?.uid)latestRecoveryReport=JSON.parse(sessionStorage.getItem(recoveryReportKey())||'null');}catch{}
const reconciliationAllowed=()=>workspace?.canAudit===true&&window.currentUser?.role==='admin'&&root.isConnected;
const reconciliationCandidates=()=>{
  const branch=byId('reconciliation-branch').value;
  const unresolvedIds=new Set(reconciliationRows.filter(row=>row.issues.includes('missing_patient_id')).map(row=>row.appointmentId));
  return (recoveryPlan?.candidates||[])
    .filter(candidate=>!branch||candidate.patient.branch===branch)
    .filter(candidate=>candidate.appointmentIds.some(id=>unresolvedIds.has(id)));
};
function renderReconciliation(){
 if(!reconciliationAllowed())return;
 const branch=byId('reconciliation-branch').value;
 const rows=reconciliationRows.filter(r=>!branch||r.branch===branch),flagged=rows.filter(r=>r.issues.length);
 const counts=new Map();for(const r of flagged)for(const issue of r.issues)counts.set(issue,(counts.get(issue)||0)+1);
 const candidates=(recoveryPlan?.candidates||[]).filter(c=>!branch||c.patient.branch===branch);
 const actionable=reconciliationCandidates();
 renderPairs('reconciliation-summary',[
   ['Missing unique patients',candidates.filter(c=>c.action==='create_patient').length],
   ['Existing patient groups',candidates.filter(c=>c.action==='link_existing').length],
   ['Verified groups needing patient links',actionable.length],
   ['Identity conflicts / incomplete (all branches)',recoveryPlan?.review.length||0],
   ['Appointments',rows.length],['Flagged',flagged.length],
   ['Zero value',rows.filter(r=>r.zeroValue).length],...counts
 ]);
 renderPairs('reconciliation-results',flagged.slice(0,100)
   .map(r=>[r.appointmentId+' · '+r.branch,r.issues.join(', ')+' · Fee: '+(r.fee??'invalid')+' · Advance: '+(r.advance??'invalid')]));
 const results=byId('reconciliation-results');
 for(const candidate of actionable.slice(0,100)){
   const row=document.createElement('div'),label=document.createElement('p'),button=document.createElement('button');
   label.textContent=(candidate.action==='link_existing'?'Link to existing patient '+candidate.patientId:'Create missing patient')+
     ' · '+candidate.patient.name+' · '+candidate.patient.branch+' · '+candidate.appointmentIds.join(', ');
   button.type='button';
   button.className='developer-action';
   button.textContent=candidate.action==='link_existing'?'Link appointments':'Recover patient';
   button.disabled=recoveryBusy;
   button.onclick=()=>executeRecovery([candidate]);
   row.append(label,button);results.append(row);
 }
 for(const conflict of (recoveryPlan?.review||[]).filter(c=>!branch||rows.some(r=>r.appointmentId===c.appointmentId))){
   const p=document.createElement('p');p.textContent='Manual review · '+conflict.appointmentId+' · '+conflict.reason;results.append(p);
 }
 const bulk=byId('reconciliation-recover');
 bulk.disabled=recoveryBusy||actionable.length===0;
 bulk.textContent=branch?'Recover verified groups in this branch ('+actionable.length+')':'Recover all verified groups ('+actionable.length+')';
 byId('reconciliation-export').disabled=!latestRecoveryReport||recoveryBusy;
 if(latestRecoveryReport&&!recoveryBusy)put('reconciliation-recovery-status','Last recovery: '+latestRecoveryReport.succeeded.length+' succeeded, '+latestRecoveryReport.failed.length+' rejected. '+(latestRecoveryReport.error||'')+' '+(latestRecoveryReport.failed[0]?.reason||'')+' '+(latestRecoveryReport.lockWarning||''));
 put('reconciliation-status','Preview: '+Math.min(100,flagged.length)+' of '+flagged.length+
   ' flagged records. Patient recovery excludes all conflicts and never posts financial transactions.');
}
async function executeRecovery(candidates){
 if(!reconciliationAllowed()||recoveryBusy||!candidates.length)return;
 const uid=getAuth().currentUser?.uid;
 const creates=candidates.filter(c=>c.action==='create_patient').length;
 const message='Recover '+candidates.length+' verified patient group(s) ('+creates+
   ' potentially new patient records)?\n\nPatient and appointment entry will be temporarily paused for up to 15 minutes. '+
   'Existing patient IDs and valid ledgers are reused. Missing ledger master links may be created. Conflicts and financial postings are excluded. '+
   'Only continue when active staff can tolerate a brief registration pause.';
 const confirmAction=window.careConfirm||window.confirm.bind(window);
 if(!(await confirmAction(message)))return;
 if(!reconciliationAllowed()||getAuth().currentUser?.uid!==uid)return;
 recoveryBusy=true;
 const runButton=byId('reconciliation-run'),selector=byId('reconciliation-branch');
 runButton.disabled=true;selector.disabled=true;renderReconciliation();
 const report={startedAt:new Date().toISOString(),scope:'verified patient identity and appointment links only',
   total:candidates.length,succeeded:[],failed:[],maintenanceReleased:false,finishedAt:null};
 let session=null;
 try{
   put('reconciliation-recovery-status','Enabling temporary registration lock…');
   const start=await httpsCallable(functions,'patientRecoveryMaintenance')({
     action:'start',maintenanceConfirmed:true
   });
   session=start.data;
   if(!session?.active||!session.sessionId)throw new Error('Recovery maintenance session was not activated.');
   for(let index=0;index<candidates.length;index++){
     if(!reconciliationAllowed()||getAuth().currentUser?.uid!==uid)
       throw new Error('Administrator session changed. Recovery interrupted.');
     const candidate=candidates[index],appointmentId=candidate.appointmentIds[0];
     put('reconciliation-recovery-status','Recovering verified group '+(index+1)+' of '+candidates.length+' · '+appointmentId);
     try{
       const response=await httpsCallable(functions,'recoverHistoricalPatientGroup')({
         appointmentId,sessionId:session.sessionId
       });
       report.succeeded.push({appointmentId,patientId:response.data.patientId,masterId:response.data.masterId,
         created:response.data.created===true,masterCreated:response.data.masterCreated===true,
         linked:response.data.linked||0});
     }catch(error){
       report.failed.push({appointmentId,code:String(error?.code||''),reason:String(error?.message||'Recovery rejected').slice(0,250)});
       if(/maintenance lock|session.*expir/i.test(String(error?.message||''))||/permission-denied|unauthenticated/.test(String(error?.code||'')))
         throw new Error('Maintenance session ended or access changed; recovery stopped.');
     }
   }
 }catch(error){
   report.error=String(error?.message||'Recovery interrupted').slice(0,250);
 }finally{
   if(session?.sessionId){
     try{
       const ended=await httpsCallable(functions,'patientRecoveryMaintenance')({
         action:'stop',sessionId:session.sessionId
       });
       report.maintenanceReleased=ended.data?.active===false;
     }catch(error){
       report.lockWarning='Could not confirm unlock; the lock expires automatically at '+session.expiresAt;
     }
   }
   report.finishedAt=new Date().toISOString();
   latestRecoveryReport=report;
   try{sessionStorage.setItem(recoveryReportKey(),JSON.stringify(report));}catch{}
   recoveryBusy=false;
   selector.disabled=false;runButton.disabled=false;
   put('reconciliation-recovery-status','Recovery completed: '+report.succeeded.length+
     ' verified groups succeeded, '+report.failed.length+' rejected.'+
     (report.error?' Stopped: '+report.error:'')+
     (report.lockWarning?' '+report.lockWarning:'')+
     ' No sales, receipts or payment transactions were changed. Download report for details.');
   if(reconciliationAllowed()){
     byId('reconciliation-export').disabled=false;
     // Refresh from Firestore after the maintenance lock has been released.
     runButton.click();
   }
 }
}
byId('reconciliation-branch').onchange=renderReconciliation;
byId('reconciliation-recover').onclick=()=>executeRecovery(reconciliationCandidates());
byId('reconciliation-export').onclick=()=>{
 if(!latestRecoveryReport||!reconciliationAllowed())return;
 const blob=new Blob([JSON.stringify(latestRecoveryReport,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='care-patient-recovery-'+new Date().toISOString().slice(0,10)+'.json';
 a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
byId('reconciliation-run').onclick=async()=>{
 if(!reconciliationAllowed()||recoveryBusy)return;
 const button=byId('reconciliation-run'),uid=getAuth().currentUser?.uid;
 button.disabled=true;reconciliationRows=[];recoveryPlan=null;
 byId('reconciliation-recover').disabled=true;
 byId('reconciliation-summary').replaceChildren();byId('reconciliation-results').replaceChildren();
 try{
   const {previewAppointmentReconciliation}=await import('../../js/appointment-reconciliation.js');
   const result=await previewAppointmentReconciliation({
     onProgress:p=>{if(reconciliationAllowed())put('reconciliation-status','Reading '+p.collection+' · '+p.records);}
   });
   if(!reconciliationAllowed()||getAuth().currentUser?.uid!==uid)return;
   recoveryPlan=result.recovery;reconciliationRows=result.rows;
   const select=byId('reconciliation-branch');
   const previous=select.value;select.replaceChildren(new Option('All branches',''));
   for(const b of [...new Set(reconciliationRows.map(r=>r.branch))].filter(Boolean).sort())select.add(new Option(b,b));
   if([...select.options].some(o=>o.value===previous))select.value=previous;
   renderReconciliation();
 }catch(error){
   if(reconciliationAllowed())put('reconciliation-status','Preview failed. Check administrator permissions and connection. '+String(error?.message||'').slice(0,150));
 }finally{button.disabled=false;}
};

let integrityReport=null;
const integrityRun=byId('integrity-run');
integrityRun.addEventListener('click',async()=>{
 if(workspace?.canAudit!==true||integrityRun.disabled||!root.isConnected)return;
 const uid=getAuth().currentUser?.uid;
 integrityRun.disabled=true;byId('integrity-export').disabled=true;integrityReport=null;
 put('integrity-status','Scanning bounded collection samples…');byId('integrity-results').replaceChildren();
 try{
  const {data}=await httpsCallable(functions,'getCareDataIntegrityAudit',{timeout:125000})();
  if(!root.isConnected||getAuth().currentUser?.uid!==uid||workspace?.canAudit!==true)return;
  integrityReport=data;
  put('integrity-status',data.scanned+' records scanned · '+data.affected+' flagged · '+(data.partial?'Partial coverage; unscanned records not verified.':'All selected collections within scan limit.')+' No records changed.');
  renderPairs('integrity-results',Object.entries(data.collections).flatMap(([name,r])=>[[name,r.scanned+' scanned · '+r.affected+' flagged'+(r.complete?'':' · partial')],...r.issues.map(x=>[x.code.replaceAll('_',' '),x.count+' · '+x.proposal])]));
  byId('integrity-export').disabled=false;
 }catch(error){if(root.isConnected)put('integrity-status','Integrity audit unavailable. Verify callable deployment and developer access.');}
 finally{integrityRun.disabled=false;}
});
byId('integrity-export').onclick=()=>{
 if(workspace?.canAudit!==true||!integrityReport)return;
 const url=URL.createObjectURL(new Blob([JSON.stringify(integrityReport,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='care-data-integrity-audit.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
