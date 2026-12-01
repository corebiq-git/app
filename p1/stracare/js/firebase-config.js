// firebase-config.js
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.8.1/firebase-auth.js";

const firebaseConfig = {
const firebaseConfig = {
  apiKey: "AIzaSyBXwE3r9GsVLhK6M--tkg4VMedy-Y4DYLE",
  authDomain: "cb40001.firebaseapp.com",
  projectId: "cb40001",
  storageBucket: "cb40001.firebasestorage.app",
  messagingSenderId: "301716214721",
  appId: "1:301716214721:web:7c4df69f3d2b7ffbf45540",
  measurementId: "G-FCHWWHQW9B"
};

// Initialize Firebase only if it hasn't been initialized yet
export const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
export const db = getFirestore(app);
export const auth = getAuth(app);
