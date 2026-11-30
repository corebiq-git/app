import {firebaseConfig} from '../config/firebase.config.js';
let instance;
export function initializeFirebase(config=firebaseConfig){
 if(!instance) instance=(async()=>{
 const base='https://www.gstatic.com/firebasejs/11.0.2/';
 const [appSdk,authSdk,dbSdk,storageSdk]=await Promise.all(['firebase-app.js','firebase-auth.js','firebase-firestore.js','firebase-storage.js'].map(file=>import(base+file)));
 const app=appSdk.getApps().length?appSdk.getApp():appSdk.initializeApp(config);
 return {app,auth:authSdk.getAuth(app),db:dbSdk.getFirestore(app),storage:storageSdk.getStorage(app)};
 })().catch(error=>{instance=null;throw error});
 return instance;
}
// Analytics is deliberately opt-in, not part of clinical application startup.
export async function initializeAnalytics(){const {app}=await initializeFirebase();const sdk=await import('https://www.gstatic.com/firebasejs/11.0.2/firebase-analytics.js');return await sdk.isSupported()?sdk.getAnalytics(app):null;}
