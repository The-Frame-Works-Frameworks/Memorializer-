import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(
    app,
    (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId
);

export const SCOPES = [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/drive.metadata.readonly',
    'https://www.googleapis.com/auth/documents.readonly',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/spreadsheets',
];

export const provider = new GoogleAuthProvider();
SCOPES.forEach((scope) => provider.addScope(scope));

// Flag to indicate if we are in the middle of a sign-in flow.
let isSigningIn = false;
// Cache the access token in memory (never in localStorage/sessionStorage).
let cachedAccessToken: string | null = null;

type TokenListener = (token: string | null) => void;
const tokenListeners = new Set<TokenListener>();

const notifyTokenListeners = () => {
    tokenListeners.forEach((listener) => listener(cachedAccessToken));
};

export const subscribeToAccessToken = (listener: TokenListener) => {
    tokenListeners.add(listener);
    listener(cachedAccessToken);
    return () => {
        tokenListeners.delete(listener);
    };
};

// Initialize auth state listener. Call this on app load.
export const initAuth = (
    onAuthSuccess?: (user: User, token: string) => void,
    onAuthFailure?: () => void
) => {
    return onAuthStateChanged(auth, async (user: User | null) => {
        if (user) {
            if (cachedAccessToken) {
                if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
            } else if (!isSigningIn) {
                cachedAccessToken = null;
                notifyTokenListeners();
                if (onAuthFailure) onAuthFailure();
            }
        } else {
            cachedAccessToken = null;
            notifyTokenListeners();
            if (onAuthFailure) onAuthFailure();
        }
    });
};

export const isAuthSignInInProgress = () => isSigningIn;

// Must be called from a button click or user interaction
export const googleSignIn = async (
    forceConsent = false
): Promise<{ user: User; accessToken: string } | null> => {
    try {
        isSigningIn = true;
        const authProvider = forceConsent ? new GoogleAuthProvider() : provider;
        if (forceConsent) {
            SCOPES.forEach((scope) => authProvider.addScope(scope));
            authProvider.setCustomParameters({ prompt: 'consent select_account' });
        } else {
            provider.setCustomParameters({ prompt: 'select_account' });
        }
        const result = await signInWithPopup(auth, authProvider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        if (!credential?.accessToken) {
            throw new Error('Google sign-in completed, but no Drive OAuth access token was granted. Please try again and allow Google Drive access.');
        }

        cachedAccessToken = credential.accessToken;
        notifyTokenListeners();
        return { user: result.user, accessToken: cachedAccessToken };
    } catch (error: any) {
        console.error('Sign in error:', error);
        throw error;
    } finally {
        isSigningIn = false;
    }
};

export const loginWithGoogle = async (forceConsent = false) => {
    try {
        return await googleSignIn(forceConsent);
    } catch (error) {
        console.error("Login failed:", error);
        return null;
    }
};

export const getAccessToken = async (): Promise<string | null> => {
    return cachedAccessToken;
};

export const clearAccessToken = () => {
    cachedAccessToken = null;
    notifyTokenListeners();
};

export const logout = async () => {
    try {
        await signOut(auth);
        cachedAccessToken = null;
        notifyTokenListeners();
    } catch (error) {
        console.error("Logout failed:", error);
    }
};

