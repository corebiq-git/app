// firebase-config.js
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyD2ekpdv6XH-gr-554EElnuYak4qJGMoas",
  authDomain: "cmp0001-stracare.firebaseapp.com",
  projectId: "cmp0001-stracare",
  storageBucket: "cmp0001-stracare.firebasestorage.app",
  messagingSenderId: "749447165602",
  appId: "1:749447165602:web:226a94d5c2abe61d5cc9fb",
  measurementId: "G-92EL4FXPX2"
};

// Initialize Firebase only if it hasn't been initialized yet
export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app, "cmdb-p0001-stracare");
export const auth = getAuth(app);
