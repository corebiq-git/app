# CARE ADMIN — Final Source and Release Audit
**Date:** 26 December 2026  
**Repository:** corebiq-git/app  
**App:** p0001-stracare (main branch)

## Executive conclusion
**Conditional; not yet fully production-verified.** Earlier GitHub Pages and Firestore emulator workflows succeeded at commit 9c01d06c. This audit introduces additional fixes and automated regression checks; the latest revisions require their own successful workflows and real-device acceptance testing.

The review covers GitHub source, CI configuration, previously shared screenshots, and the user's reported audit results. It does not claim direct access to private clinic records, real bank statements, logged-in live browser sessions, or a signed CARE ADMIN APK.

## Audit findings and corrections

| Area | Verified evidence | Status / remaining work |
| --- | --- | --- |
| Main application shell | Startup, app containers, header/footer, CSS and JS entrypoints exist again | Corrected; protected by new test |
| Splash and refresh | Single first-run ECG and a small app-icon indicator for refresh | Code corrected; recheck on Android |
| Offline cache | Hard-refresh cleared an obsolete cache prefix | Fixed to delete only this app's scope; service-worker cache bumped |
| Authentication CSS | Previously 501 lines with repeated overrides | Replaced with a standardized responsive stylesheet and shared tokens |
| Authentication behaviour | Email/password, Remember Me, password reset, approval checks exist | Source verified; old hidden social/OTP/signup handlers remain and Firebase provider configuration is not independently audited |
| Branch roles | Emulator rules test previously passed | Production admin/staff isolation still requires real role-based tests |
| Attendance | Admin directory scope corrected, staff restricted to assigned branch | Live dropdown, bulk posting, leave approval and monthly export still need tests |
| Payroll | Admin listing incorrectly passed a branch filter | Corrected; live approval, reversal and payment integration not fully tested |
| Public booking | Unbounded calls could leave the interface on Sending | Added 15-second branch lookup and 25-second booking timeout, reference ID requirement and retry-safe message |
| Accounting | Read-only financial checks exist | Actual bank statement and historical accounting reconciliation not confirmed |
| Print / invoice | Print and PDF tools exist in modules | Not independently verified on Android and desktop |
| Android | Patient app APK differs from CARE ADMIN | Native CARE ADMIN APK and device install not verified |
| Razorpay | UI invokes manageRazorpayPayments | Core deployment strips this optional function because secrets are not configured; treat as unavailable unless separately deployed |
| Navigation | Six module mappings point to missing files | Open items below; must be implemented or hidden before unconditional release |
| Deployment | CI successful on baseline commit; additional checks installed | Require successful results for the final SHA |

### Six missing registered module pages
- view-corebiq-ai — modules/tools/corebiq-ai/corebiq-ai.html
- view-updates — modules/app-info/updates/updates.html
- view-licenceinfo — modules/app-info/licenceinfo/licenceinfo.html
- view-aboutapp — modules/app-info/aboutapp/aboutapp.html
- view-privacy — modules/app-info/privacy/privacy.html
- view-calc — modules/tools/calc/calc.html (calculator has special handling, but its route entry is missing)

These are existing missing routes; the new regression test reports them as known warnings while failing on any additional broken route.

## Changes committed during this audit
- 804bc5a — version and pre-cache shared UI standards in the service worker
- 0d202a5 — correct hard-refresh cache deletion to match actual service-worker scope
- 06f3af2 — bound public booking Cloud Function requests and require confirmation ID
- ce306b1 and d553fc0 — consolidate auth CSS, preserve controls and refresh CSS URL
- c524d3b and 69528cb — add and install structural UI regression tests
- dad04e2 — fix administrator payroll employee directory scope

### Automated regression tests now included
A new Node test suite in tests/ui-integrity.test.cjs checks app-shell integrity, local resource existence, service-worker precache and scope, module-route integrity, auth controls, standardized CSS tokens, booking timeout configuration, named Firebase database and JavaScript syntax throughout the client modules.

The existing Firebase emulator permission tests still run. Neither suite is a substitute for visual rendering, actual financial accuracy or real branch-restricted production access verification.

## Release acceptance checklist
- [ ] GitHub Pages succeeds for the final release commit.
- [ ] UI smoke tests and Firestore emulator pass for that commit.
- [ ] Login, Remember Me, Forgot Password, access approval and sign-out work on mobile and desktop.
- [ ] Administrator can view staff and therapists from all permitted branches; branch staff cannot see another branch's data.
- [ ] Attendance single edit, duplicate prevention, bulk post, leave approval and monthly totals reconcile to saved records.
- [ ] Public appointment submission returns a reference and appears in Administration without duplicate booking.
- [ ] Payroll draft, approval, payment, reversal and finance voucher reconciliation pass with controlled test records.
- [ ] Actual cash/bank totals match transaction and bank-statement records.
- [ ] Invoice, receipt, report and attendance PDF/print are verified.
- [ ] All six missing module destinations are implemented or intentionally hidden.
- [ ] Razorpay is intentionally configured/deployed or unavailable UI is hidden.
- [ ] CARE ADMIN APK, if intended, is built and installed separately from the patient app.
- [ ] Authentication provider policy is reviewed before disabling any method used by existing staff.

## Release classification
**Conditional / follow-up required.** Automated baseline is healthy, and code-level corrections have been made. Production data validation, missing modules, optional payments, native app and full end-to-end test coverage remain outstanding.

**Safety:** This audit did not intentionally insert, alter or delete patient, staff, attendance, payroll, transaction or bank records.
