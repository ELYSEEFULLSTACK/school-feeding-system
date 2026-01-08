// shared/src/constants/firebaseConfig.js
const firebaseConfig = {
  apiKey: process.env.REACT_APP_FIREBASE_API_KEY || "AIzaSyCMRYbr14W02jyB1fsaEQmcaAy1f8qxjNI",
  authDomain: process.env.REACT_APP_FIREBASE_AUTH_DOMAIN || "schoolfeedingsystem.firebaseapp.com",
  projectId: process.env.REACT_APP_FIREBASE_PROJECT_ID || "schoolfeedingsystem",
  storageBucket: process.env.REACT_APP_FIREBASE_STORAGE_BUCKET || "schoolfeedingsystem.appspot.com",
  messagingSenderId: process.env.REACT_APP_FIREBASE_MESSAGING_SENDER_ID || "819797629227",
  appId: process.env.REACT_APP_FIREBASE_APP_ID || "1:819797629227:web:ec52cc95a2c3bb3c2a0d6e",
  measurementId: process.env.REACT_APP_FIREBASE_MEASUREMENT_ID || "G-RD1KGY1LG7"
};

// Export for all platforms
export const FIREBASE_CONFIG = firebaseConfig;
export default firebaseConfig;