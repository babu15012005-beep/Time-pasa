import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  projectId: "gen-lang-client-0328454355",
  appId: "1:368696674971:web:48875522e9eb5ad86fd43e",
  apiKey: "AIzaSyA3V-uxzzTP2sOhFBrZEE41uUeAohAdvJA",
  authDomain: "gen-lang-client-0328454355.firebaseapp.com",
  storageBucket: "gen-lang-client-0328454355.firebasestorage.app",
  messagingSenderId: "368696674971",
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const db = getFirestore(
  app,
  "ai-studio-timepass-6bb05a28-7d62-4344-84fd-040228ff4638"
);

export const storage = getStorage(app);

export default app;
