import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { getApp, getApps, initializeApp, FirebaseApp } from 'firebase/app';
import {
  Auth,
  connectAuthEmulator,
  getAuth,
  initializeAuth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  Firestore,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
} from 'firebase/firestore';
import {
  connectFunctionsEmulator,
  Functions,
  getFunctions,
} from 'firebase/functions';
import {
  connectStorageEmulator,
  FirebaseStorage,
  getStorage,
} from 'firebase/storage';

const firebaseConfig = {
  apiKey:
    process.env.EXPO_PUBLIC_FIREBASE_API_KEY ||
    'AIzaSyBZ7mNOixpMUIs_F76MgIbqCfkdhKuGo3M',
  authDomain:
    process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ||
    'campussphere-pu.firebaseapp.com',
  projectId:
    process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'campussphere-pu',
  storageBucket:
    process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ||
    'campussphere-pu.firebasestorage.app',
  messagingSenderId:
    process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '125490149336',
  appId:
    process.env.EXPO_PUBLIC_FIREBASE_APP_ID ||
    '1:125490149336:web:561a2d3b271f44e92da4ad',
};

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

function createAuth(): Auth {
  if (Platform.OS === 'web') {
    return getAuth(app);
  }
  try {
    // firebase/auth exports getReactNativePersistence in the React Native bundle
    const authModule = require('firebase/auth') as {
      getReactNativePersistence?: (storage: typeof AsyncStorage) => unknown;
    };
    if (typeof authModule.getReactNativePersistence === 'function') {
      return initializeAuth(app, {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        persistence: authModule.getReactNativePersistence(AsyncStorage) as any,
      });
    }
  } catch {
    // Already initialized (e.g. Fast Refresh)
  }
  return getAuth(app);
}

function createFirestore(): Firestore {
  if (Platform.OS === 'web') {
    try {
      return initializeFirestore(app, { localCache: persistentLocalCache() });
    } catch {
      return getFirestore(app);
    }
  }
  return getFirestore(app);
}

export const auth: Auth = createAuth();
export const db: Firestore = createFirestore();
export const storage: FirebaseStorage = getStorage(app);
export const functions: Functions = getFunctions(app, 'us-central1');

let emulatorsConnected = false;

if (
  process.env.EXPO_PUBLIC_USE_EMULATORS === 'true' &&
  !emulatorsConnected
) {
  const host = process.env.EXPO_PUBLIC_EMULATOR_HOST || '127.0.0.1';
  try {
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, host, 8080);
    connectFunctionsEmulator(functions, host, 5001);
    connectStorageEmulator(storage, host, 9199);
    emulatorsConnected = true;
  } catch {
    // Ignore duplicate connection attempts during Fast Refresh
  }
}

export default app;
