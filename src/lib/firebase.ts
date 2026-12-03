import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import projectConfig from '../../firebase-applet-config.json';

// The Web API key and Firestore database ID are supplied at build time through
// Netlify environment variables so they can be changed without editing code.
const firebaseConfig = {
  ...projectConfig,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string,
};
const firestoreDatabaseId =
  (import.meta.env.VITE_FIREBASE_DATABASE_ID as string | undefined)?.trim() || '(default)';

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);
auth.languageCode = 'id';

export const googleAuthProvider = new GoogleAuthProvider();
// Always let the user pick which Google account to use (handy on shared devices).
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

/**
 * Google blocks OAuth sign-in inside embedded in-app browsers (Instagram, Facebook,
 * TikTok, LINE, Android WebViews). Detect them so we can guide the user to a real browser.
 */
export function isEmbeddedInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|TikTok|musical_ly|Snapchat|Twitter|; wv\)/i.test(ua);
}

/** Maps Firebase Google sign-in errors to clear Indonesian messages. */
export function describeGoogleAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code;
  const host = typeof window !== 'undefined' ? window.location.hostname : 'domain ini';
  switch (code) {
    case 'auth/unauthorized-domain':
      return `Domain ${host} belum diizinkan untuk login Google. Admin perlu menambahkannya di Firebase Console → Authentication → Settings → Authorized domains.`;
    case 'auth/operation-not-allowed':
      return 'Login Google belum diaktifkan. Admin perlu mengaktifkan provider Google di Firebase Console → Authentication → Sign-in method.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return 'Jendela login Google ditutup sebelum selesai. Silakan coba lagi.';
    case 'auth/network-request-failed':
      return 'Koneksi internet bermasalah. Periksa jaringanmu lalu coba lagi.';
    case 'auth/account-exists-with-different-credential':
      return 'Email ini sudah terdaftar dengan metode login lain. Silakan masuk menggunakan email & kata sandi.';
    case 'auth/web-storage-unsupported':
    case 'auth/internal-error':
      return 'Browser memblokir penyimpanan/cookie yang dibutuhkan login Google. Izinkan cookie untuk situs ini atau gunakan browser lain.';
    case 'auth/user-disabled':
      return 'Akun ini telah dinonaktifkan. Hubungi admin BelajarKuy.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan masuk. Tunggu sebentar lalu coba lagi.';
    default:
      return error instanceof Error && error.message ? error.message : 'Gagal masuk dengan Google.';
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
