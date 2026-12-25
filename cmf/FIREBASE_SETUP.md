# CMF Firebase, Razorpay, Sheets and Drive setup

The CMF app is configured for Firebase project `cmp0002-cmfilings` (the web configuration shared earlier).

## What the app stores

- **Firestore** is the primary store for clients, compliances, payments, invoices, GST filings, notifications and Drive file metadata.
- **Google Sheets** is the backup/export copy. App changes queue to the selected sheet; restore is an explicit action.
- **Google Drive** holds uploaded compliance documents. Firestore and Sheets store Drive links and metadata.
- **Credentials Vault** entries remain in this browser's local storage and are excluded from Firebase and Sheet sync.
- **Razorpay** Payment Links are created by a Firebase callable function. The API secret is not shipped to the browser. Signed webhook events update payment status.

## One-time Firebase setup

1. In Firebase Console, open project `cmp0002-cmfilings`. Enable **Authentication → Google** and select the existing Firestore database ID `cmdb0002-cmfilings`. The CMF browser client now explicitly connects to this named database.
2. Add the deployed app's domain to Authentication **Authorized domains** (for example, `app.corebiq.com` and `corebiq-git.github.io`).
3. Sign in from the CMF Settings → Firebase card. Copy the UID displayed by the app.
4. In database `cmdb0002-cmfilings`, create document `cmf_admins/<UID>` with these fields:
   - `active` — boolean `true`
   - `role` — string `admin`
5. Return to the app and tap **Check admin access**, then **Refresh Firebase**. If Firestore is empty, review the visible local rows and tap **Upload local records** once. That upload includes any sample/demo rows still visible.
6. The app then loads the Firestore records on sign-in and saves later record changes to Firestore.

### Firestore rules

`firestore-cmf.rules` contains CMF's rules. Publish them to database `cmdb0002-cmfilings`. Firestore rules are configured per database; preserve any existing rules on that database by merging the CMF matches. The rules file is intentionally not included in the default `firebase deploy` target.

The admin document is created in Firebase Console, not by a browser action. This prevents a signed-in user from granting themselves admin access.

## Razorpay Test Mode

1. Use Razorpay **Test Mode** API Key ID and Key Secret. Do not put either value in `firebase-config.js`, `app.js`, or GitHub.
2. From a local terminal with Firebase CLI installed, run these from the `cmf` folder:
   ```sh
   firebase login
   firebase use cmp0002-cmfilings
   firebase functions:secrets:set RAZORPAY_KEY_ID
   firebase functions:secrets:set RAZORPAY_KEY_SECRET
   firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET
   firebase deploy --only functions
   ```
   Enter the matching **Test Mode** key ID, key secret, and a newly chosen webhook secret at the prompts.
3. After deploy, copy the `razorpayWebhook` function URL shown by Firebase. In the Razorpay Test Mode dashboard, add it as a webhook URL and enable:
   - `payment_link.paid`
   - `payment_link.partially_paid`
   - `payment_link.expired`
   - `payment_link.cancelled`
4. Use the exact same webhook secret in Razorpay and Firebase Secret Manager. A webhook signature is checked against the raw request body before any payment status is changed.

The callable function and webhook run in `asia-south1`. They currently use the `(default)` Firestore database; align the function database with `cmdb0002-cmfilings` before deploying Razorpay functions. A Firebase project on the Blaze plan is required to deploy Cloud Functions. The current function deliberately rejects any key ID that does not start with `rzp_test_`; live mode needs a deliberate code change after test payments and webhook updates are verified.

## Google Sheets and Drive setup

1. In the Google Cloud project used for the app, enable **Google Sheets API**, **Google Drive API**, and **Google Picker API**.
2. Create a Google OAuth Web Client ID and a browser API key. Add the app's current origin to authorized JavaScript origins. Restrict the API key to the app's origins and required Google APIs.
3. In CMF Settings → Google Sheets & Drive, enter the OAuth Client ID, API key and Cloud project number, then connect Google.
4. Select the spreadsheet and Drive folder. The app creates/uses the `TAXODIT_Data` sheet tab for backups. Uploaded compliance documents go to the selected Drive folder.
5. Use **Back up to Sheet** to export the current Firebase records. Use **Restore from Sheet** only when intentionally restoring a backup into the app and Firebase.

## Deploying from this repository

The Firebase CLI is not run automatically by GitHub Pages. The app files can be served from the existing CMF path, but Cloud Functions and the merged Firestore rules must be deployed to Firebase separately.
## Corebiq payment pages

The /admin/pay/ and /client/pay/ pages use createPayRequest and readPayRequest.
Deploy both and the updated razorpayWebhook from cmf after configuring the secrets above.

    firebase deploy --project cmp0002-cmfilings --only functions:cmf:createPayRequest,functions:cmf:readPayRequest,functions:cmf:razorpayWebhook

CP- requests use cmdb0002-cmfilings, including admin checks. Keep cmf_payment_requests
private to the Admin SDK. Share the full fragment link only with the intended recipient.
Avoid personal information in descriptions. Direct UPI goes to corebiq@ybl and requires
manual reconciliation. Set payload.status to Paid via a trusted admin after confirming
a UPI credit and set payload.test to false for that manual settlement. Reopening
a pending request can initiate another payment. Razorpay is test-only.
