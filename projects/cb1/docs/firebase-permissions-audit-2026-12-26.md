# Stra Care — Firebase Branch Permissions & Module Data Audit

**Audit date:** 2026-12-26  
**Source repository:** `corebiq-git/app/p0001-stracare`  
**Firebase project:** `cmp0001-stracare`  
**Named Firestore database:** `cmdb-p0001-stracare`  
**Scope:** GitHub source code and isolated emulator checks. **No production Firebase database access, writes or deployment occurred from this audit.**

## Findings and changes

| ID | Priority | Finding | Resolution / status |
| --- | --- | --- | --- |
| CARE-001 | High | Legacy `settings/licence` records may have `validUntil` but no `validUntilAt`. Cloud Function accepts a still-valid string date while Firestore rules reject reads without the timestamp. | **Code fixed**: `assertLicenceActive()` checks expiry and transactionally backfills the canonical timestamp using trusted Admin SDK. Expired licences remain rejected. Must deploy Functions. |
| CARE-002 | High | Branches screen showed only a generic error, so Firestore permission failures and branch mismatch were indistinguishable. | **Code fixed**: one trusted access refresh / retry, then explicit contextual error. Deployed rules and profile bindings still need verification. |
| CARE-003 | Medium | Visiting the Branches list implicitly stripped `id` and `branchId` from existing records, causing side-effect writes and risk to legacy references. | **Code fixed**: reading saved branches is read-only. Explicit branch edits preserve legacy fields. |
| CARE-004 | Medium | Saved branch name, email and map link were interpolated into `innerHTML`, creating potential HTML injection from a compromised record. | **Code fixed**: DOM text nodes and HTTP(S)-only map links; action handlers are bound directly. |
| CARE-005 | Medium | The Add Branch button was located inside an initially hidden editing panel. | **Code fixed**: separate visible admin-only Add Branch action, still protected by Cloud Function and existing UI authorisation. |
| CARE-006 | High | Production role/UID binding, licence state, deployed rules revision, and named database connectivity could not be verified from GitHub. | **Unverified**: requires an authenticated Firebase administrator session. Do not label the incident resolved without end-to-end confirmation. |
| CARE-007 | Review | `ledgers` uses module-level rules rather than branch-level restrictions. The ledger/chart-of-accounts model may be intentionally shared across branches; verify policy before altering access. | **Open policy review**: do not apply a blanket branch filter to global ledgers without migrating the data model and UI together. |
| CARE-008 | Review | Cash/Bank ledgers, Contacts, reports and invoices are derived views, rather than independent Firestore collections. `My Task` is localStorage in the UI. | Documented in QA fixtures; do not seed imaginary collections to production. |

## Isolated QA sample data

The file [`firebase/qa-samples.json`](../firebase/qa-samples.json) contains **22 entirely fictional sample documents in 19 collection groups**, including:
- Branches, patients, appointments, booking requests and task ownership.
- Staff, therapists, attendance, leave requests, payroll and payroll keys.
- Sales, receipts, payments and expenses in `transactions`.
- Ledgers, categories, ledger masters, master links and estimates.
- A synthetic user and company settings.

Contacts use patients/staff/therapists. Cash and Bank views use transactions. Templates, dashboard and reports are generated views. No live user, patient, payroll or accounting record is inserted.

The existing Export & Backup page can also download a **fictional CSV ZIP**, separately from these emulator-only JSON fixtures.

## Automated access matrix

The test suite [`firebase/security.test.mjs`](../firebase/security.test.mjs) exercises:

| Test | Expected |
| --- | --- |
| Admin lists saved branches | Allow |
| Staff queries `branches` with `name == assignedBranch` | Allow |
| Staff unfiltered branch list | Deny |
| Staff branch B lookup from branch A profile | Deny |
| Unauthenticated branch list | Deny |
| Direct client branch creation/deletion, including admin | Deny (licensed Cloud Function handles creation) |
| Admin edits a branch / staff edits a branch | Allow / Deny |
| Branch-scoped list for patients, appointments, bookings, staff, therapists, attendance, leave, payroll, transactions | Assigned branch only |
| Entire collection / other branch records as staff | Deny |
| Self-owned task query / unfiltered task list | Allow / Deny |
| Mismatched profile `authUid` | Deny |
| Valid legacy licence without timestamp / after backfill | Deny / Allow |
| Expired licence | Deny |

Run in isolation:

```sh
cd p0001-stracare/firebase
npm ci
npm install --global firebase-tools@14
npm test
```

GitHub Actions workflow `.github/workflows/stracare-firestore-audit.yml` runs the same tests on PRs/changes to Stra Care. These tests **do not connect to the live clinic Firebase project**.

## Production deployment and verification

**Do not perform any blind data seeding or loosen Firestore rules.** The current rule file is intentionally strict.

1. Verify **Firebase Authentication → Users** matches the signed-in administrator and the Firestore profile `users/{lowercase-email}`. Check `role: "admin"` and exact `authUid`. For staff, verify `role: "user"` and exact `branch` text.
2. In **Firestore → Databases**, select `cmdb-p0001-stracare` (not `(default)`). Check `settings/licence` validity and whether `validUntilAt` exists. Avoid manually granting broad client access.
3. After the PR is merged and CI passes, deploy **Cloud Functions first** (to repair active legacy licence documents during `getCareAccess`), then current Firestore rules and indexes:
   ```sh
   cd p0001-stracare
   npm --prefix functions install
   firebase deploy --only functions:getCareAccess,functions:createLicensedBranch --project cmp0001-stracare
   firebase deploy --only firestore:rules,firestore:indexes --project cmp0001-stracare
   ```
   Run in an environment with approved Firebase deploy credentials. An existing `firebase.json` maps rules to the named database.
4. Publish the updated web app, reload while online and sign out/in once to invoke `getCareAccess`. Confirm Admin can see every registered branch.
5. Sign in with a dedicated branch staff account and verify the assigned branch is visible while all other branches and patients remain inaccessible.
6. Create and edit one **clearly designated nonclinical test branch only if licensed capacity and deployment environment permit**; remove it through the supported trusted admin workflow, not direct Firestore deletion. Do not create synthetic patient/finance entries in production.
7. Verify the dashboard, CRM, HR, payroll, account summaries, public booking and backup still work without other-branch leakage. Compare operation usage and logs before and after deployment.

**Deployment gate:** This source change alone does not prove production fixed. Record the Cloud Function deployment version, database rules release and successful Admin + Staff acceptance tests before closing CARE-001/002/006.
