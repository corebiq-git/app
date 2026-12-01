# Repository audit — 2026-11-30

## Scope and limitations

Reviewed the repository tree and the root application shell (`index.html`, `js/index.js`, `css/index.css`, `components/header.html`, `sw.js`), Firebase configuration and rules, Firestore indexes/security tests, Functions package metadata, PWA manifest, 404 page, and README. This was a source review through GitHub; I did not run the browser app, Firebase emulator, unit tests, deployment, or a full repository-wide static-analysis/build pipeline.

## Corrected

- **Conflicting Firebase rules copy:** `firebase/firebase-rules.json` contained a stale, materially different policy, including a hard-coded administrator UID and weaker profile checks. It is not referenced by `firebase/firebase.json`, but could be deployed manually by mistake. Replaced it with a clearly deprecated, fail-closed ruleset. `firebase/firestore.rules` remains the canonical policy configured for deployment.

## Findings to address

1. **README profile-key documentation is inconsistent with the deployed rules.** README describes `users/{Firebase UID}`. The canonical rules derive the profile key from the lowercased Auth email, or `phone_<UID>` for phone-only users, and require `authUid` to match. Update this documentation and any onboarding/import guidance before relying on it.
2. **Security test tooling is not declared at the repository root or in `functions/package.json`.** `firebase/security.test.mjs` imports `@firebase/rules-unit-testing` and `firebase`, but neither dependency is declared in the visible package manifests. The tests therefore are not reproducibly runnable from this checkout as configured. Add a dedicated test package/script and emulator instructions, then run them against `firebase/firestore.rules`.
3. **PWA install-prompt ownership (source rechecked 01-12-2026).** The main shell uses `js/index.js`; `index.html` no longer contains an inline install-prompt handler. The standalone `install/index.html` has its own handler on a separate page. Same-page duplicate handling is not established by these sources.
4. **No automated CSS, HTML, JavaScript, dependency, or accessibility checks are configured at the root.** The root contains no `package.json`; a reproducible lint/test workflow is needed before claiming a complete quality audit.

## Verification

- Confirmed `firebase/firebase.json` maps Firestore deployment to `firebase/firestore.rules` and `firebase/firestore.indexes.json`; the deprecated copy is not the configured deployment source.
- Confirmed the primary Firebase web initialization is centralized in `js/firebase-config.js` and reuses an existing Firebase app (`getApps()` / `getApp()`), so no duplicate `initializeApp()` call was found in the inspected root entry/config.
- No test or emulator run was performed. Treat the outstanding findings above as unverified runtime risks until addressed and tested.

## Legacy dependency review — 2026-12-01

- `js/index.js` imports `applyLucideIcons` from `js/icons.js`; retain the active dependency.
- The shell loads `components/sidebar.html`; `components/nav.html` contains legacy `view-billing` navigation. No reference was found in the inspected shell, route map or service worker.
- Estimate, payments and receipt paths were not found in the inspected route map, shell or service worker. Repository searches returned no results, which is not proof of absence.
- `assets/name.png` is explicitly precached by `sw.js`; retain until asset references and cache migration are verified.
- Do not delete legacy modules, navigation or asset aliases until a complete dependency scan and direct-link/runtime checks establish safe removal. No files were deleted in this review.
