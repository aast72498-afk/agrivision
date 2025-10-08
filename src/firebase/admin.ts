import { initializeApp, getApps, cert, App } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// This function will attempt to parse the service account key from environment variables.
// The key should be a base64 encoded string of the JSON file.
const getServiceAccount = () => {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!serviceAccountJson) {
    console.warn(
      'FIREBASE_SERVICE_ACCOUNT_KEY is not set. Firebase Admin SDK will be initialized without credentials. This may fail in production.'
    );
    return undefined;
  }
  try {
    return JSON.parse(Buffer.from(serviceAccountJson, 'base64').toString('utf-8'));
  } catch (e) {
    console.error('Failed to parse FIREBASE_SERVICE_ACCOUNT_KEY:', e);
    return undefined;
  }
};

const serviceAccount = getServiceAccount();

let app: App;

if (!getApps().length) {
  app = initializeApp({
    // If serviceAccount is undefined, the Admin SDK will try to use Application Default Credentials.
    credential: serviceAccount ? cert(serviceAccount) : undefined,
  });
} else {
  app = getApps()[0];
}

export const db = getFirestore(app);
