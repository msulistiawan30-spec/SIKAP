import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { GOOGLE_DRIVE_SCOPE } from './constants';

const FALLBACK_DATABASE_ID = 'ai-studio-63f7bb49-9ea6-4c17-821b-8b24e87727c0';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const databaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  FALLBACK_DATABASE_ID;

export const db = getFirestore(app, databaseId);
export const auth = getAuth(app);
auth.languageCode = 'id';

// Strict in-memory caching for Google Drive OAuth access token (never stored in localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let isSigningInFlag = false;

export function getCachedDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearCachedDriveAccessToken(): void {
  cachedDriveAccessToken = null;
}

export function isAuthInProgress(): boolean {
  return isSigningInFlag;
}

function buildGoogleProvider(forceConsent = false): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.addScope(GOOGLE_DRIVE_SCOPE);
  provider.setCustomParameters({
    prompt: forceConsent ? 'consent select_account' : 'select_account',
  });
  return provider;
}

export function formatGoogleAuthError(err: unknown): {
  message: string;
  code: string;
  suggestNewTab: boolean;
} {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        suggestNewTab: true,
        message:
          'Jendela popup login diblokir oleh peramban. Izinkan popup untuk situs ini atau klik "Buka di Tab Baru" di bawah, lalu coba masuk kembali.',
      };
    case 'auth/popup-closed-by-user':
      return {
        code,
        suggestNewTab: true,
        message:
          'Jendela login Google ditutup sebelum selesai. Jika muncul "Error 403: access_denied (aplikasi sedang diuji)", tambahkan email pengguna ke daftar Test users atau klik Publish app pada OAuth Consent Screen di Google Cloud Console.',
      };
    case 'auth/cancelled-popup-request':
      return {
        code,
        suggestNewTab: false,
        message:
          'Permintaan login sebelumnya dibatalkan karena Anda mengklik tombol masuk lebih dari sekali. Silakan klik sekali dan tunggu jendela Google muncul.',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        suggestNewTab: false,
        message: `Domain ${host || 'aplikasi ini'} belum diizinkan pada Firebase Authentication (Authorized Domains). Hubungi administrator untuk menambahkan domain tersebut di Firebase Console.`,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        suggestNewTab: false,
        message:
          'Metode login Google belum diaktifkan pada proyek Firebase. Hubungi administrator sistem.',
      };
    case 'auth/web-storage-unsupported':
      return {
        code,
        suggestNewTab: true,
        message:
          'Penyimpanan peramban/cookie pihak ketiga diblokir di mode pratinjau ini. Silakan klik "Buka di Tab Baru" lalu masuk kembali.',
      };
    case 'auth/network-request-failed':
      return {
        code,
        suggestNewTab: false,
        message:
          'Gagal terhubung ke layanan autentikasi Google. Periksa koneksi internet Anda lalu coba lagi.',
      };
    case 'auth/user-disabled':
      return {
        code,
        suggestNewTab: false,
        message: 'Akun Google ini sedang dinonaktifkan oleh administrator.',
      };
    default:
      return {
        code: code || 'unknown',
        suggestNewTab: true,
        message: `Gagal masuk dengan Google${code ? ` (${code})` : ''}. Pastikan popup diizinkan atau coba buka aplikasi di tab baru.`,
      };
  }
}

export async function signInWithGoogle(options?: {
  forceConsent?: boolean;
}): Promise<{ user: User; driveAccessToken: string | null }> {
  try {
    isSigningInFlag = true;
    const provider = buildGoogleProvider(Boolean(options?.forceConsent));

    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedDriveAccessToken = credential.accessToken;
    }
    return {
      user: result.user,
      driveAccessToken: cachedDriveAccessToken,
    };
  } finally {
    isSigningInFlag = false;
  }
}

export async function signOutUser(): Promise<void> {
  cachedDriveAccessToken = null;
  await signOut(auth);
}

export function subscribeToAuth(
  callback: (user: User | null) => void
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedDriveAccessToken = null;
    }
    callback(user);
  });
}

export async function getFreshIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

// Required startup connection check
async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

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
