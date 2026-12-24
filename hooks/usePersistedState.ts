
import { useState, useEffect, useCallback, useRef } from 'react';
import { db } from '../utils/db';

const activeCancels = new Set<() => void>();
const activeFlushes = new Set<() => void>();
let suppressFlushes = false;
let globalFlushListenersAttached = false;

const flushAllPersistedState = () => {
    for (const flush of activeFlushes) {
        flush();
    }
};

const onGlobalVisibilityChange = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        flushAllPersistedState();
    }
};

const ensureGlobalFlushListeners = () => {
    if (globalFlushListenersAttached) return;
    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onGlobalVisibilityChange);
    }
    if (typeof window !== 'undefined') {
        window.addEventListener('pagehide', flushAllPersistedState);
    }
    globalFlushListenersAttached = true;
};

const teardownGlobalFlushListeners = () => {
    if (!globalFlushListenersAttached) return;
    if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onGlobalVisibilityChange);
    }
    if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', flushAllPersistedState);
    }
    globalFlushListenersAttached = false;
};

const registerGlobalFlush = (flush: () => void) => {
    if (activeFlushes.size === 0) {
        ensureGlobalFlushListeners();
    }
    activeFlushes.add(flush);
};

const unregisterGlobalFlush = (flush: () => void) => {
    activeFlushes.delete(flush);
    if (activeFlushes.size === 0) {
        teardownGlobalFlushListeners();
    }
};

export const cancelAllPersistedStateFlushes = () => {
    suppressFlushes = true;
    for (const cancel of activeCancels) {
        cancel();
    }
};

export const resetPersistedStateFlushSuppression = () => {
    suppressFlushes = false;
};

/**
 * Hook to manage state persisted in IndexedDB with write-behind (debounce) strategy.
 * Flushes immediately on visibilitychange/pagehide to prevent data loss when the OS
 * suspends the app mid-workout (critical on mobile).
 * Returns [state, setState, isLoading]
 */
export function usePersistedState<T>(key: string, initialValue: T, debounceMs = 1000): [T, (value: T | ((val: T) => T)) => void, boolean] {
    const [state, setState] = useState<T>(initialValue);
    const [isLoading, setIsLoading] = useState(true);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingRef = useRef<{ value: T } | null>(null);
    const hasMutatedRef = useRef(false);

    useEffect(() => {
        const cancel = () => {
            if (timeoutRef.current) {
                clearTimeout(timeoutRef.current);
                timeoutRef.current = null;
            }
            pendingRef.current = null;
        };
        activeCancels.add(cancel);
        return () => {
            activeCancels.delete(cancel);
        };
    }, []);

    useEffect(() => {
        let isMounted = true;
        setIsLoading(true);

        db.get<T>(key, initialValue).then((val) => {
            if (isMounted) {
                if (hasMutatedRef.current) {
                    setIsLoading(false);
                    return;
                }
                setState(val);
                setIsLoading(false);
            }
        });

        return () => { isMounted = false; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]); // Only run on mount or key change

    const flush = useCallback(() => {
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
        }
        if (suppressFlushes) {
            pendingRef.current = null;
            return;
        }
        if (pendingRef.current) {
            db.set(key, pendingRef.current.value);
            pendingRef.current = null;
        }
    }, [key]);

    // Flush immediately when the page is hidden (tab switch, app background, close).
    // visibilitychange + pagehide are the only reliable signals on iOS/Android PWAs.
    // All mounted instances share a single global listener pair via activeFlushes.
    useEffect(() => {
        registerGlobalFlush(flush);
        return () => {
            unregisterGlobalFlush(flush);
            flush(); // also flush on unmount (component teardown)
        };
    }, [flush]);

    const setPersistedState = useCallback((value: T | ((val: T) => T)) => {
        hasMutatedRef.current = true;
        setState((prev) => {
            const newValue = value instanceof Function ? value(prev) : value;

            if (suppressFlushes) {
                pendingRef.current = null;
                return newValue;
            }

            pendingRef.current = { value: newValue };

            if (timeoutRef.current) clearTimeout(timeoutRef.current);
            timeoutRef.current = setTimeout(() => {
                timeoutRef.current = null;
                if (!suppressFlushes) {
                    db.set(key, newValue);
                }
                pendingRef.current = null;
            }, debounceMs);

            return newValue;
        });
    }, [key, debounceMs]);

    return [state, setPersistedState, isLoading];
}
