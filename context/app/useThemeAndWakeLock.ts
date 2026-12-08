// S6: theme classes, color theme and screen wake lock, moved verbatim from context/AppContext.tsx.
import { useEffect } from 'react';
import { Lang, Theme, ColorTheme } from '../../types';
import type { MutableRefObject } from 'react';

export interface UseThemeAndWakeLockDeps {
    lang: Lang;
    theme: Theme;
    colorTheme: ColorTheme;
    keepScreenOn: boolean;
    wakeLockRef: MutableRefObject<WakeLockSentinel | null>;
}

/** S6: theme classes, color theme and screen wake lock (moved verbatim from AppProvider; same hook order). */
export const useThemeAndWakeLock = ({
    lang,
    theme,
    colorTheme,
    keepScreenOn,
    wakeLockRef,
}: UseThemeAndWakeLockDeps) => {
    // --- THEME & WAKELOCK ---
    useEffect(() => {
        const root = window.document.documentElement;
        root.classList.remove('light', 'dark');
        const resolvedTheme = theme === 'system'
            ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
            : theme;
        root.classList.add(resolvedTheme);
        root.style.colorScheme = resolvedTheme;
    }, [theme]);

    useEffect(() => { window.document.documentElement.setAttribute('data-theme', colorTheme); }, [colorTheme]);
    useEffect(() => {
        if (typeof document !== 'undefined') {
            document.documentElement.lang = lang;
        }
    }, [lang]);

    useEffect(() => {
        let cancelled = false;
        const releaseWakeLock = () => {
            if (wakeLockRef.current) {
                wakeLockRef.current.release().catch(() => { });
                wakeLockRef.current = null;
            }
        };

        if (!keepScreenOn) {
            releaseWakeLock();
            return;
        }

        const requestWakeLock = async () => {
            if (cancelled || !('wakeLock' in navigator)) return;
            if (wakeLockRef.current && !wakeLockRef.current.released) return;
            try {
                const sentinel = await navigator.wakeLock.request('screen');
                if (cancelled) {
                    sentinel.release().catch(() => { });
                    return;
                }
                wakeLockRef.current = sentinel;
            } catch {
                // Best-effort: WebViews / battery-saver modes may deny wake locks.
            }
        };

        void requestWakeLock();
        const handleVis = () => {
            if (document.visibilityState === 'visible') {
                void requestWakeLock();
            }
        };
        document.addEventListener('visibilitychange', handleVis);
        return () => {
            cancelled = true;
            document.removeEventListener('visibilitychange', handleVis);
            releaseWakeLock();
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- wakeLockRef is a stable ref object.
    }, [keepScreenOn]);
};
