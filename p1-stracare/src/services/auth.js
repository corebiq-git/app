import {initializeFirebase} from './firebase.js';
import * as sdk from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';
import {doc,getDoc} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';
export async function observe(callback){const {auth}=await initializeFirebase();return sdk.onAuthStateChanged(auth,callback);}
export async function login(email,password,remember){const {auth}=await initializeFirebase();await sdk.setPersistence(auth,remember?sdk.browserLocalPersistence:sdk.browserSessionPersistence);return sdk.signInWithEmailAndPassword(auth,email,password);}
export async function google(remember){const {auth}=await initializeFirebase();await sdk.setPersistence(auth,remember?sdk.browserLocalPersistence:sdk.browserSessionPersistence);return sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider());}
export async function logout(){const {auth}=await initializeFirebase();return sdk.signOut(auth);}
export async function reset(email){const {auth}=await initializeFirebase();return sdk.sendPasswordResetEmail(auth,email);}
export async function profile(user){const {db}=await initializeFirebase();const snap=await getDoc(doc(db,'users',user.uid));const p=snap.data();if(!snap.exists()||p.active!==true||!['super-admin','admin','branch-manager','physiotherapist','receptionist','accountant','support-staff','developer'].includes(p.role)||typeof p.organizationId!=='string'||!p.organizationId)throw new Error('Access not authorized');return p;}