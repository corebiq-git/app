# COREBIQ Fly — Travel Workspace v1.0

## Run locally
Open `index.html` in a modern browser. The workspace starts with clearly marked illustrative sample records for India (INR) and UAE (AED). Select **Start fresh** to remove samples before entering actual records. Records are saved to browser localStorage on successful changes. Local mode is not authenticated; avoid real passport/payment information on shared devices. Use Settings > Backup to export a JSON file and Restore to recover it. Browser storage can be cleared by the browser or device, so keep regular backups. The demo is entirely offline; no external fonts or scripts are required for local use.

## Features
- India and UAE branch selector; combined overview with currency totals kept separate.
- Leads and conversion into customers, booking management (air, visa, hotel, Umrah, tour, transport and other services), visa status tracking, package and supplier records, B2B agents, Umrah groups, task follow-ups and secure document-link register.
- Receipts/refunds, expenses, booking balance, printable booking invoice/statement and payment acknowledgement, date-filtered management reports, CSV exports.
- Search, status filters, sort, record view/edit/delete and linked-record checks; 20-row pages.
- Local records have branch-prefixed sequential display IDs; cloud IDs are branch-prefixed random identifiers to reduce concurrent ID collision risk.

## Optional cloud setup (Firebase)
This integration is supplied but not live-tested against a configured Firebase project. Use a separate project or merge the supplied rules with existing rules carefully; deploying this file replaces existing Firestore rules. Never paste a service-account private key or admin credential into the web configuration.

1. Create a Firebase project, add a Web app and copy its public web config as valid JSON (double quotes, no `const`, no trailing commas). Create Firestore and enable Authentication > Email/Password.
2. In Authentication, create a user, copy its UID. Using the Firebase console, create a document `flyMembers/<UID>` with these fields: `active` (boolean true), `role` (string `admin`, `editor`, or `viewer`), `branches` (array of strings `IN`, `AE`, or just one). Admin can edit and delete records in permitted branches; editor can create/edit; viewer can read. Membership changes are administrator-managed from Firebase console, not the app. Staff must not be granted Firebase console admin access. Role changes require reconnection to update displayed UI; server rules check membership on every operation.
3. Deploy `firestore.rules` using the Firebase console rules editor or Firebase CLI (`firebase deploy --only firestore:rules --project YOUR_PROJECT_ID`). The rules deny access by default and separate branch records. Test permission boundaries in the Firebase emulator before production.
4. Host the HTML over HTTPS (e.g., GitHub Pages or Firebase Hosting). For Firebase Hosting, create a `public` directory and copy `index.html` into it, then run `firebase deploy --only hosting --project YOUR_PROJECT_ID`. Do not put passwords or private service account files in the public directory.
5. Open the app, Settings > Cloud sign in, enter the web config JSON and user's email/password. The app imports a pinned Firebase SDK from Google's CDN. It starts with an empty cloud workspace, not local sample data. Branch data is loaded from `flyBranches/{IN|AE}/records/{id}`. Branch profiles live in `flyBranches/{IN|AE}`. Sign out restores the separate local workspace. The cloud auth session is memory-only; sign in again after reload. Config is stored locally but password is not.

## Important boundaries
- Not connected to airline/GDS, hotel inventory, immigration/visa portals, payment gateways, WhatsApp APIs or accounting/tax filing systems. These require contracts, API access and backend integrations.
- Documents module stores HTTPS links only; use access-controlled storage and do not share passport data publicly. Passport reference field is limited to four characters.
- Cloud rules enforce membership and branch access, but business validation is client-side; concurrent edits and payment operations are not atomic across records. Before production, move money/booking integrity, unique identifiers, audit trails, reconciliation, and immutable invoice numbering to trusted Cloud Functions and test rules thoroughly. Cloud loading currently reads all permitted branch records; add server-side pagination/aggregations for large datasets.
- Booking invoice/statement and receipt layouts are management documents, not validated Indian GST/UAE VAT invoices. Tax amount is entered manually. Supplier costs are estimates, not supplier payments; reports are not a double-entry general ledger. Currency totals are not converted or added across branches.
- Local backups may contain personal data. Store securely. Cloud backups include only authorised branches; restore is local-only.


## Minimal theme
The UI uses a neutral screenshot-inspired theme; stylesheet: `css/corebiq-fly-minimal.css`. The local storage key and database schema remain unchanged.
