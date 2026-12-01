// firebase-config.js
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyBO3mc3Bm0L63-ONHMDZr8r1G0JqRkjZS8",
  authDomain: "dev-corebiq.firebaseapp.com",
  projectId: "dev-corebiq",
  storageBucket: "dev-corebiq.firebasestorage.app",
  messagingSenderId: "542837307719",
  appId: "1:542837307719:web:48e315f8af3c3c5723f462",
  measurementId: "G-PSDHEP7HFB"
};

// Initialize Firebase only if it hasn't been initialized yet
export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app);
export const auth = getAuth(app);
