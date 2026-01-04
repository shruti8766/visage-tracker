// firebase.ts or firebase.js

import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyAGpqa-Sp_IgC0o6S-2Jw4D7fCqjSnQ6Pg",
  authDomain: "shruti-10a50.firebaseapp.com",
  projectId: "shruti-10a50",
  storageBucket: "shruti-10a50.firebasestorage.app",
  messagingSenderId: "42407498438",
  appId: "1:42407498438:web:db0d18831325452c017dc7",
  measurementId: "G-ZXH5NXNGMP"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
