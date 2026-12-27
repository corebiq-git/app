'use strict';
// Read-only audit of actual Stra Care branch labels. Never updates Firestore.
const fs = require('node:fs');
// Load Firebase Admin only in the live audit entrypoint; pure mapping tests need no credentials.

const COLLECTIONS = Object.freeze([
  'users', 'staff', 'therapists', 'daily_attendance', 'leave_requests',
  'patients', 'appointments', 'booking_requests', 'transactions',
  'payroll', 'payroll_keys', 'ledgers', 'estimates', 'tasks'
]);
const PAGE_SIZE = 200;
const PER_COLLECTION_LIMIT = 20000;
const canonicalId = value => {
  const match = String(value || '').trim().match(/^(?:BRN|BRA|B)[-_ ]*0*(\d+)$/i);
  if (!match) return '';
  const number = Number(match[1]);
  return Number.isSafeInteger(number) && number > 0 && number <= 9999
    ? 'BRN-' + String(number).padStart(4, '0') : '';
};
const normalized = value => typeof value === 'string'
  ? value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase('en-US')
  : '';

function catalogFromBranches(branches) {
  const exact = new Map();
  const names = new Map();
  for (const { id, name } of branches) {
    const candidate = { id, name };
    const normalizedName = normalized(name);
    if (!normalizedName) continue;
    const matches = names.get(normalizedName) || [];
    matches.push(candidate);
    names.set(normalizedName, matches);
    const exactMatches = exact.get(name) || [];
    exactMatches.push(candidate);
    exact.set(name, exactMatches);
  }
  return { exact, names };
}
function verifiedBranchUpdate(record, catalog) {
  const classification = classifyRecord(record, catalog);
  if (!['exact','safe-candidate'].includes(classification.status)) return null;
  const sameName = catalog.exact.get(record.branch) || [];
  const eligible = sameName.length ? sameName : (catalog.names.get(normalized(record.branch)) || []);
  if (eligible.length !== 1) return null;
  const master = eligible[0];
  const targetId = canonicalId(master.id);
  // Never guess an invalid master document ID or override a conflicting assignment.
  if (!targetId || targetId !== master.id) return null;
  if (record.branchId && canonicalId(record.branchId) !== targetId) return null;
  const updates = {};
  if (record.branch !== master.name) updates.branch = master.name;
  if (record.branchId !== targetId) updates.branchId = targetId;
  return Object.keys(updates).length ? {updates, targetId} : null;
}

function classifyRecord(record, catalog) {
  const raw = record.branch;
  if (typeof raw !== 'string' || !raw.trim()) return { status: 'missing' };
  const matches = catalog.exact.get(raw) || [];
  if (matches.length === 1) {
    const candidate = matches[0];
    const storedId = record.branchId;
    const parsedId = storedId ? canonicalId(storedId) : '';
    return storedId && (!parsedId || parsedId !== canonicalId(candidate.id))
      ? { status: 'id-conflict', from: raw, expectedId: candidate.id, storedId: String(storedId) }
      : { status: 'exact' };
  }
  if (matches.length > 1) return { status: 'ambiguous', from: raw };
  const similar = catalog.names.get(normalized(raw)) || [];
  if (similar.length !== 1) return { status: similar.length ? 'ambiguous' : 'unknown', from: raw };
  const target = similar[0];
  const storedId = record.branchId;
  const parsedId = storedId ? canonicalId(storedId) : '';
  if (storedId && (!parsedId || parsedId !== canonicalId(target.id))) {
    return { status: 'id-conflict', from: raw, to: target.name, expectedId: target.id, storedId: String(storedId) };
  }
  return { status: 'safe-candidate', from: raw, to: target.name, branchId: target.id };
}

async function main() {
  const { initializeApp, applicationDefault } = require('firebase-admin/app');
  const { getFirestore, FieldPath } = require('firebase-admin/firestore');
  if (process.argv.slice(2).length) throw new Error('This script is read-only; arguments are not supported.');
  const projectId = process.env.GOOGLE_CLOUD_PROJECT || 'cmp0001-stracare';
  if (projectId !== 'cmp0001-stracare') throw new Error('Unexpected project ID.');
  const db = getFirestore(initializeApp({ projectId, credential: applicationDefault() }), 'cmdb-p0001-stracare');
  const branchSnapshot = await db.collection('branches').get();
  const branches = branchSnapshot.docs.map(doc => ({ id: doc.id, name: doc.data()?.name }));
  if (branches.some(branch => typeof branch.name !== 'string' || !branch.name.trim())) {
    throw new Error('Branch master contains an empty/invalid name; manual review required.');
  }
  const catalog = catalogFromBranches(branches);
  const report = {
    project: projectId, database: 'cmdb-p0001-stracare', generatedAt: new Date().toISOString(),
    mode: 'READ_ONLY', branches,
    duplicateNormalizedNames: [...catalog.names].filter(([, entries]) => entries.length > 1).map(([key, entries]) => ({ normalized: key, ids: entries.map(x => x.id) })),
    collections: {}, mismatches: []
  };
  for (const collectionName of COLLECTIONS) {
    const count = { scanned: 0, exact: 0, 'safe-candidate': 0, unknown: 0, ambiguous: 0, 'id-conflict': 0, missing: 0, truncated: false };
    const occurrences = new Map();
    let cursor = null;
    while (count.scanned < PER_COLLECTION_LIMIT) {
      let query = db.collection(collectionName).select('branch', 'branchId', 'role').orderBy(FieldPath.documentId()).limit(Math.min(PAGE_SIZE, PER_COLLECTION_LIMIT - count.scanned));
      if (cursor) query = query.startAfter(cursor);
      const snapshot = await query.get();
      if (snapshot.empty) break;
      for (const doc of snapshot.docs) {
        const record = doc.data();
        if (collectionName === 'users' && record.role !== 'user') continue;
        const result = classifyRecord(record, catalog);
        count[result.status]++;
        if (result.status !== 'exact' && result.status !== 'missing') {
          const key = JSON.stringify(result);
          occurrences.set(key, (occurrences.get(key) || 0) + 1);
        }
      }
      count.scanned += snapshot.size;
      cursor = snapshot.docs[snapshot.docs.length - 1];
      if (snapshot.size < PAGE_SIZE) break;
    }
    if (count.scanned >= PER_COLLECTION_LIMIT) {
      const more = await db.collection(collectionName).orderBy(FieldPath.documentId()).startAfter(cursor).limit(1).get();
      count.truncated = !more.empty;
    }
    report.collections[collectionName] = count;
    for (const [key, recordCount] of occurrences) report.mismatches.push({ collection: collectionName, ...JSON.parse(key), count: recordCount });
  }
  report.mismatches.sort((a,b) => b.count - a.count || a.collection.localeCompare(b.collection));
  const path = process.env.BRANCH_AUDIT_REPORT || 'branch-consistency-report.json';
  fs.writeFileSync(path, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
  console.log('READ-ONLY branch audit. No Firestore writes were made.');
  console.log(JSON.stringify({ project: report.project, database: report.database, branches: report.branches,
    collections: report.collections, mismatches: report.mismatches,
    duplicateNormalizedNames: report.duplicateNormalizedNames }, null, 2));
  console.log('Report saved to ' + path);
}
if (require.main === module) main().catch(error => {
  console.error('Branch audit failed:', error.message);
  process.exitCode = 1;
});
module.exports = { canonicalId, normalized, catalogFromBranches, classifyRecord, verifiedBranchUpdate };
