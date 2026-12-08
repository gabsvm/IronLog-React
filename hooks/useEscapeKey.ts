import { useEffect, useRef } from 'react';

/**
 * Registers a window `keydown` Escape listener while `enabled` is true.
 * Uses a ref for `onEscape` so callers never churn the listener across renders.
 */
export const useEscapeKey = (enabled: boolean, onEscape: () => void): void => {
    const callbackRef = useRef(onEscape);
    callbackRef.current = onEscape;

    useEffect(() => {
        if (!enabled || typeof window === 'undefined') return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                callbackRef.current();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [enabled]);
};
