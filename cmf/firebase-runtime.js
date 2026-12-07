// Firebase browser SDK for the CMF app.
// Public Firebase web configuration is safe to ship in a browser; payment secrets stay in Cloud Functions.
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  getRedirectResult,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  getFirestore,
  enableNetwork,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  limit,
  startAfter,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-functions.js";

const config = window.CMF_FIREBASE_CONFIG;
if (!config || !config.projectId) {
  throw new Error("CMF Firebase configuration is missing.");
}

const app = getApps().length ? getApp() : initializeApp(config);
const auth = getAuth(app);
const db = config.firestoreDatabaseId
  ? getFirestore(app, config.firestoreDatabaseId)
  : getFirestore(app);
const functions = getFunctions(app, "asia-south1");
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const ALLOWED_COLLECTIONS = new Set([
  "clients",
  "compliances",
  "payments",
  "invoices",
  "recentFiles",
  "gstFilings",
  "notifications"
]);

function currentUser() {
  if (!auth.currentUser) throw new Error("Sign in to Firebase first.");
  return auth.currentUser;
}

function recordDocumentId(collectionName, recordId) {
  return encodeURIComponent(collectionName + "|" + String(recordId));
}

function timestampToIso(value) {
  if (value && typeof value.toDate === "function") return value.toDate().toISOString();
  return value ? String(value) : "";
}

async function signIn() {
  // Start the account chooser directly from the button click on desktop and mobile browsers.
  return signInWithPopup(auth, googleProvider);
}

async function getAdmin(uid) {
  const reference = doc(db, "cmf_admins", uid);
  try {
    const snapshot = await getDoc(reference);
    return snapshot.exists() ? snapshot.data() : null;
  } catch (error) {
    if (error?.code !== "unavailable") throw error;
    // Re-enable Firestore networking and retry once after a transient offline state.
    await enableNetwork(db);
    const retry = await getDoc(reference);
    return retry.exists() ? retry.data() : null;
  }
}

async function loadRecords() {
  const user = currentUser();
  const rows = [];
  let cursor = null;
  const pageSize = 400;

  while (true) {
    const constraints = [where("ownerUid", "==", user.uid), limit(pageSize)];
    if (cursor) constraints.push(startAfter(cursor));
    const page = await getDocs(query(collection(db, "cmf_records"), ...constraints));
    page.docs.forEach(snapshot => {
      const item = snapshot.data();
      if (!ALLOWED_COLLECTIONS.has(item.collection)) return;
      rows.push({
        id: String(item.recordId || ""),
        collection: String(item.collection || ""),
        updatedAt: timestampToIso(item.updatedAt),
        deleted: item.deleted === true,
        payload: item.payload && typeof item.payload === "object" ? item.payload : null
      });
    });
    if (page.docs.length < pageSize) break;
    cursor = page.docs[page.docs.length - 1];
  }

  return rows;
}

async function commitChanges(changes) {
  const user = currentUser();
  const allowed = (Array.isArray(changes) ? changes : []).filter(change =>
    change && ALLOWED_COLLECTIONS.has(change.collection) && typeof change.id === "string" && change.id.length > 0
  );
  for (let offset = 0; offset < allowed.length; offset += 400) {
    const batch = writeBatch(db);
    allowed.slice(offset, offset + 400).forEach(change => {
      const reference = doc(db, "cmf_records", recordDocumentId(change.collection, change.id));
      const payload = change.deleted === true
        ? null
        : (change.payload && typeof change.payload === "object" ? change.payload : {});
      batch.set(reference, {
        ownerUid: user.uid,
        collection: change.collection,
        recordId: change.id,
        payload,
        deleted: change.deleted === true,
        updatedAt: serverTimestamp()
      }, { merge: true });
    });
    await batch.commit();
  }
}

async function createPaymentLink(payment) {
  currentUser();
  const create = httpsCallable(functions, "createRazorpayPaymentLink");
  const result = await create({
    recordId: payment.id,
    client: payment.client,
    phone: payment.phone,
    service: payment.service,
    professionalFee: payment.professionalFee,
    governmentFee: payment.governmentFee,
    gstApplied: payment.gstApplied
  });
  return result.data;
}

getRedirectResult(auth).catch(error => {
  console.warn("Firebase sign-in redirect did not complete:", error);
});

window.CMF_FIREBASE = Object.freeze({
  projectId: config.projectId,
  signIn,
  signOut: () => signOut(auth),
  watchAuth: (next, error) => onAuthStateChanged(auth, next, error),
  getAdmin,
  loadRecords,
  commitChanges,
  createPaymentLink
});
