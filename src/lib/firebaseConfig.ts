/// <reference types="vite/client" />

// Primary configuration from Environment Variables (Recommended for production/Vercel)
// Fallback configuration from the local JSON file (Used in AI Studio development)

import configFromFile from '../../firebase-applet-config.json';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || configFromFile.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || configFromFile.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || configFromFile.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || configFromFile.storageBucket,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || configFromFile.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || configFromFile.appId,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || configFromFile.firestoreDatabaseId || '(default)'
};

export default firebaseConfig;
