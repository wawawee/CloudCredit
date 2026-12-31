import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type UserCredential,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const WORKSPACE_SCOPES = ['https://www.googleapis.com/auth/gmail.send'] as const;

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

export const googleAuthProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  googleAuthProvider.addScope(scope);
}

// Keep Google OAuth access tokens strictly in memory (never in localStorage/sessionStorage).
let cachedGmailAccessToken: string | null = null;
let isSigningIn = false;

onAuthStateChanged(auth, (user) => {
  if (!user && !isSigningIn) {
    cachedGmailAccessToken = null;
  }
});

function captureAccessToken(result: UserCredential): string | null {
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (credential?.accessToken) {
    cachedGmailAccessToken = credential.accessToken;
    return cachedGmailAccessToken;
  }
  return null;
}

export const signInWithGoogle = async () => {
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, googleAuthProvider);
    captureAccessToken(result);
    return result;
  } finally {
    isSigningIn = false;
  }
};

/**
 * Explicitly connects or refreshes the in-memory Gmail send OAuth token via user interaction.
 */
export const connectGmailAccess = async (): Promise<string> => {
  isSigningIn = true;
  try {
    const provider = new GoogleAuthProvider();
    for (const scope of WORKSPACE_SCOPES) {
      provider.addScope(scope);
    }
    const result = await signInWithPopup(auth, provider);
    const token = captureAccessToken(result);
    if (!token) {
      throw new Error('Kunde inte hämta Gmail-behörighet från Google-inloggningen.');
    }
    return token;
  } finally {
    isSigningIn = false;
  }
};

export const getGmailAccessToken = (): string | null => cachedGmailAccessToken;

export const clearGmailAccessToken = (): void => {
  cachedGmailAccessToken = null;
};

export const logOut = async () => {
  cachedGmailAccessToken = null;
  await signOut(auth);
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Du måste vara inloggad för denna åtgärd.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
