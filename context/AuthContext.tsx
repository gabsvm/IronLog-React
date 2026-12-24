import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { SubscriptionTier, UserSubscription } from '../types';
import { getFirebaseAuthServices, getFirebaseFirestoreServices, isFirebaseConfigured } from '../lib/firebaseLoader';
import { scheduleWhenIdle } from '../lib/idle';
import { DEFAULT_FREE_SUBSCRIPTION, createLocalDemoSubscription, resolveAuthoritativeSubscription, canGrantDemo } from '../services/entitlementService';
import { AccountDeletionError, clearAccountDeletionLocalState, deleteCloudAccount } from '../services/accountDeletion';
import { resetLocalData } from '../services/localDataReset';
import { isAdminIdentity } from '../constants/admin';

interface AuthContextType {
    user: User | null;
    isGuest: boolean;
    isAdmin: boolean;
    loading: boolean;
    login: (email: string, pass: string) => Promise<void>;
    register: (email: string, pass: string, name?: string) => Promise<void>;
    logout: () => Promise<void>;
    continueAsGuest: () => void;
    error: string | null;
    clearError: () => void;
    subscription: UserSubscription;
    upgradeToPro: (tier?: SubscriptionTier) => Promise<void>;
    refreshSubscription: () => Promise<UserSubscription>;
    startDemo: () => Promise<void>;
    resetPassword: (email: string) => Promise<void>;
    deleteAccount: (password: string, opts?: { wipeLocalData?: boolean }) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const AUTH_HINT_KEY = 'il_auth_hint';
type AuthHint = 'signed_in' | 'signed_out';

const readAuthHint = (): AuthHint | null => {
    try {
        if (typeof window === 'undefined' || !window.localStorage) return null;
        const value = window.localStorage.getItem(AUTH_HINT_KEY);
        return value === 'signed_in' || value === 'signed_out' ? value : null;
    } catch {
        return null;
    }
};

const writeAuthHint = (hint: AuthHint) => {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            window.localStorage.setItem(AUTH_HINT_KEY, hint);
        }
    } catch {
        // Ignore storage errors (private mode / quota)
    }
};

const getAuthErrorMessage = (
    key: 'unavailable' | 'invalid-credential' | 'too-many-requests' | 'demo-unavailable' | 'demo-failed' | 'email-in-use' | 'weak-password' | 'login-failed' | 'register-failed',
    fallback?: string
): string => {
    let isEn = false;
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            const raw = window.localStorage.getItem('il_lang') || window.localStorage.getItem('il_lang_v1');
            if (raw && raw.includes('en')) isEn = true;
        }
    } catch {
        // default to Spanish
    }

    switch (key) {
        case 'unavailable':
            return isEn ? 'Authentication service unavailable.' : 'Servicio de autenticación no disponible.';
        case 'invalid-credential':
            return isEn ? 'Invalid email or password.' : 'Correo o contraseña incorrectos.';
        case 'too-many-requests':
            return isEn ? 'Too many failed attempts. Please try again later.' : 'Demasiados intentos fallidos. Inténtalo de nuevo más tarde.';
        case 'demo-unavailable':
            return isEn ? 'Demo mode is only available in development.' : 'El modo demo solo está disponible en desarrollo.';
        case 'demo-failed':
            return fallback || (isEn ? 'Could not create demo account.' : 'No se pudo crear la cuenta demo.');
        case 'email-in-use':
            return isEn ? 'Email already in use.' : 'El correo electrónico ya está en uso.';
        case 'weak-password':
            return isEn ? 'Password should be at least 6 characters.' : 'La contraseña debe tener al menos 6 caracteres.';
        case 'login-failed':
            return fallback || (isEn ? 'An unknown login error occurred.' : 'Ocurrió un error al iniciar sesión.');
        case 'register-failed':
            return fallback || (isEn ? 'Registration failed.' : 'Error al registrarse.');
    }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [isGuest, setIsGuest] = useState(false);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [subscription, setSubscription] = useState<UserSubscription>(DEFAULT_FREE_SUBSCRIPTION);
    const [isAdmin, setIsAdmin] = useState(false);

    const mountedRef = useRef(true);
    const unsubscribeRef = useRef<() => void>(() => {});
    const listenerAttachedRef = useRef(false);
    const listenerPromiseRef = useRef<Promise<boolean> | null>(null);

    const attachAuthListener = useCallback(async (): Promise<boolean> => {
        if (listenerAttachedRef.current) return true;
        if (listenerPromiseRef.current) return listenerPromiseRef.current;

        const run = (async () => {
            const { auth, authApi } = await getFirebaseAuthServices();
            if (!auth || !mountedRef.current) {
                if (mountedRef.current) setLoading(false);
                return false;
            }

            listenerAttachedRef.current = true;
            unsubscribeRef.current = authApi.onAuthStateChanged(auth, async (currentUser) => {
                if (!mountedRef.current) return;

                setUser(currentUser);
                if (currentUser) {
                    writeAuthHint('signed_in');
                    setIsGuest(false);
                    try {
                        const token = await currentUser.getIdTokenResult();
                        const adminClaim = (token.claims as Record<string, unknown> | undefined)?.admin;
                        if (mountedRef.current) {
                            setIsAdmin(isAdminIdentity({ adminClaim, email: currentUser.email, emailVerified: currentUser.emailVerified }));
                        }
                    } catch {
                        if (mountedRef.current) setIsAdmin(false);
                    }
                    try {
                        const { db, firestoreApi } = await getFirebaseFirestoreServices();
                        if (db) {
                            const subRef = firestoreApi.doc(db, 'users', currentUser.uid, 'data', 'subscription');
                            const subSnap = await firestoreApi.getDoc(subRef);
                            if (mountedRef.current) {
                                setSubscription(subSnap.exists() ? resolveAuthoritativeSubscription(subSnap.data()) : DEFAULT_FREE_SUBSCRIPTION);
                            }
                        }
                    } catch (e) {
                        console.error('Error fetching subscription', e);
                    }
                } else {
                    writeAuthHint('signed_out');
                    setSubscription(DEFAULT_FREE_SUBSCRIPTION);
                    setIsAdmin(false);
                }
                if (mountedRef.current) setLoading(false);
            });
            return true;
        })();

        listenerPromiseRef.current = run;
        try {
            return await run;
        } finally {
            listenerPromiseRef.current = null;
        }
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        let cancelIdle = () => {};
        if (!isFirebaseConfigured()) {
            console.log('Auth not initialized, skipping auth listener.');
            setLoading(false);
        } else if (readAuthHint() === 'signed_out') {
            // Declared guests skip loading the Firebase Auth SDK on cold start;
            // explicit login/register attaches the listener on demand.
            setLoading(false);
        } else {
            cancelIdle = scheduleWhenIdle(() => {
                void attachAuthListener();
            }, 1200);
        }

        return () => {
            mountedRef.current = false;
            cancelIdle();
            unsubscribeRef.current();
            unsubscribeRef.current = () => {};
            listenerAttachedRef.current = false;
        };
    }, [attachAuthListener]);

    const login = async (email: string, pass: string) => {
        setError(null);
        setLoading(true);
        await attachAuthListener();
        const { auth, authApi } = await getFirebaseAuthServices();
        if (!auth) {
            setError(getAuthErrorMessage('unavailable'));
            setLoading(false);
            return;
        }

        try {
            await authApi.signInWithEmailAndPassword(auth, email, pass);
            try {
                await auth.currentUser?.getIdToken(true);
            } catch {
                // Non-fatal: claims resolve on the next natural refresh.
            }
        } catch (err: any) {
            setLoading(false);
            if (err.code === 'auth/invalid-credential' || err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password') {
                setError(getAuthErrorMessage('invalid-credential'));
            } else if (err.code === 'auth/too-many-requests') {
                setError(getAuthErrorMessage('too-many-requests'));
            } else {
                setError(getAuthErrorMessage('login-failed', err.message));
            }
            throw err;
        }
    };

    const startDemo = async () => {
        setError(null);
        if (!canGrantDemo(import.meta.env.DEV)) {
            console.warn('startDemo is disabled in production environments.');
            setError(getAuthErrorMessage('demo-unavailable'));
            return;
        }
        setLoading(true);
        await attachAuthListener();
        const [{ auth, authApi }, { db, firestoreApi }] = await Promise.all([
            getFirebaseAuthServices(),
            getFirebaseFirestoreServices(),
        ]);
        if (!auth || !db) {
            setError(getAuthErrorMessage('unavailable'));
            setLoading(false);
            return;
        }

        try {
            const demoEmail = `demo_${Date.now()}@gainslab.app`;
            const demoPass = Math.random().toString(36).substring(2, 10);
            await authApi.createUserWithEmailAndPassword(auth, demoEmail, demoPass);

            const demoSubscription = createLocalDemoSubscription(7);
            setSubscription(demoSubscription);
            setLoading(false);
        } catch (err: any) {
            setError(getAuthErrorMessage('demo-failed', err.message));
            setLoading(false);
            throw err;
        }
    };

    const register = async (email: string, pass: string, name?: string) => {
        setError(null);
        await attachAuthListener();
        const [{ auth, authApi }] = await Promise.all([
            getFirebaseAuthServices(),
            getFirebaseFirestoreServices(),
        ]);
        if (!auth) {
            setError(getAuthErrorMessage('unavailable'));
            return;
        }
        try {
            const cred = await authApi.createUserWithEmailAndPassword(auth, email, pass);
            if (name) {
                await authApi.updateProfile(cred.user, { displayName: name });
            }
        } catch (err: any) {
            console.error('Register Error:', err);
            if (err.code === 'auth/email-already-in-use') {
                setError(getAuthErrorMessage('email-in-use'));
            } else if (err.code === 'auth/weak-password') {
                setError(getAuthErrorMessage('weak-password'));
            } else {
                setError(getAuthErrorMessage('register-failed', err.message));
            }
            throw err;
        }
    };

    const resetPassword = async (email: string) => {
        const { auth, authApi } = await getFirebaseAuthServices();
        if (!auth) return;
        await authApi.sendPasswordResetEmail(auth, email);
    };

    const logout = async () => {
        writeAuthHint('signed_out');
        if (typeof window !== 'undefined') {
            delete (window as any)._lastSyncedId;
        }
        import('../services/syncService').then((m) => m.resetLastSyncedUserId()).catch(() => {});
        const { auth, authApi } = await getFirebaseAuthServices();
        if (auth) {
            await authApi.signOut(auth);
        }
        setUser(null);
        setIsGuest(false);
        setIsAdmin(false);
        setSubscription(DEFAULT_FREE_SUBSCRIPTION);
    };

    const continueAsGuest = () => {
        writeAuthHint('signed_out');
        setIsGuest(true);
        setIsAdmin(false);
        setLoading(false);
        setSubscription(DEFAULT_FREE_SUBSCRIPTION);
    };

    const refreshSubscription = async (): Promise<UserSubscription> => {
        if (!user || !isFirebaseConfigured()) {
            setSubscription(DEFAULT_FREE_SUBSCRIPTION);
            return DEFAULT_FREE_SUBSCRIPTION;
        }

        try {
            const { db, firestoreApi } = await getFirebaseFirestoreServices();
            if (db) {
                const subRef = firestoreApi.doc(db, 'users', user.uid, 'data', 'subscription');
                const subSnap = await firestoreApi.getDoc(subRef);
                const authoritativeSub = subSnap.exists() ? resolveAuthoritativeSubscription(subSnap.data()) : DEFAULT_FREE_SUBSCRIPTION;
                setSubscription(authoritativeSub);
                return authoritativeSub;
            }
        } catch (e) {
            console.error('Error refreshing subscription from server', e);
        }

        return DEFAULT_FREE_SUBSCRIPTION;
    };

    const upgradeToPro = async (_tier?: SubscriptionTier) => {
        // Subscriptions are server-authoritative and provisioned via webhook/backend.
        // Direct client granting is forbidden; we refresh from the server instead.
        console.warn('upgradeToPro: Subscriptions are server-authoritative. Refreshing from server...');
        await refreshSubscription();
    };

    const deleteAccount = async (password: string, opts?: { wipeLocalData?: boolean }) => {
        const currentUser = user;
        if (!currentUser?.email) {
            throw new AccountDeletionError('no-user');
        }
        const [{ auth, authApi }, { db, firestoreApi }] = await Promise.all([
            getFirebaseAuthServices(),
            getFirebaseFirestoreServices(),
        ]);
        if (!auth || !db) {
            throw new AccountDeletionError('unavailable');
        }
        await deleteCloudAccount(currentUser.uid, currentUser.email, password, { auth, authApi, db, firestoreApi });
        await clearAccountDeletionLocalState(currentUser.uid);
        if (opts?.wipeLocalData) {
            await resetLocalData();
        }
        try {
            await authApi.signOut(auth);
        } catch {
            // The user no longer exists server-side; local sign-out is best-effort.
        }
        writeAuthHint('signed_out');
        setUser(null);
        setIsGuest(false);
        setIsAdmin(false);
        setSubscription(DEFAULT_FREE_SUBSCRIPTION);
    };

    const clearError = () => setError(null);

    return (
        <AuthContext.Provider value={{ user, isGuest, isAdmin, loading, login, register, logout, continueAsGuest, error, clearError, subscription, upgradeToPro, refreshSubscription, startDemo, resetPassword, deleteAccount }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) throw new Error('useAuth must be used within AuthProvider');
    return context;
};
