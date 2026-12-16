import React, { Suspense, useMemo, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { usePro } from '../../../hooks/usePro';
import { TRANSLATIONS } from '../../../constants';
import { countSessionsByScope, filterLogsByScope } from '../../../utils/statsScope';
import { Icon } from '../../ui/Icon';
import { triggerHaptic } from '../../../utils/audio';

const ConfirmModal = React.lazy(() => import('../../ui/ConfirmModal').then(m => ({ default: m.ConfirmModal })));

interface AccountSectionProps {
    onClose: () => void;
    onLogin: () => void;
}

/** Q18: "Cuenta" section, moved verbatim from ProfileSheet. */
export const AccountSection: React.FC<AccountSectionProps> = ({ onClose, onLogin }) => {
    const { lang, deferredPrompt, installApp, isStandalone, logs } = useApp();
    const { user, logout } = useAuth();
    const { isPro, tier, expiryDate } = usePro();
    const t = TRANSLATIONS[lang];
    const ty = t.you;

    const [installInstructions, setInstallInstructions] = useState<string | null>(null);

    const daysRemaining = useMemo(() => {
        if (!expiryDate) return null;
        const diff = expiryDate - Date.now();
        if (diff <= 0) return 0;
        return Math.ceil(diff / (1000 * 60 * 60 * 24));
    }, [expiryDate]);

    const stats = useMemo(() => {
        const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
        const recent = filterLogsByScope(logs, null).filter((log: any) => (log.endTime || log.startTime || 0) >= thirtyDaysAgo);
        return {
            total: countSessionsByScope(logs, null),
            recent: recent.length,
        };
    }, [logs]);

    const handleInstallClick = () => {
        if (deferredPrompt) {
            installApp();
        } else {
            const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as any).MSStream;
            setInstallInstructions(isIOS ? ty.installIos : ty.installOther);
        }
    };

    const accountLabel = !user
        ? ty.localMode
        : tier === 'demo'
            ? `${ty.demoAccount}${daysRemaining != null ? ` · ${daysRemaining} ${daysRemaining === 1 ? ty.dayLeft : ty.daysLeft}` : ''}`
            : isPro ? ty.proMember : ty.freeMember;
    const planLabel = isPro && tier && tier !== 'demo'
        ? ((t.planTypes as Record<string, string>)[tier] || tier)
        : null;

    const userName = user?.displayName || user?.email?.split('@')[0] || ty.defaultUser;
    const userInitial = (userName[0] || 'G').toUpperCase();

    return (
        <div id="profile-section-account" className="space-y-4">
            {!isStandalone && (
                <div data-install-banner className="rounded-[12px] border border-primary-500/35 bg-surface-raised p-4 flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-4">
                    <div>
                        <h3 className="font-semibold text-[13px] flex items-center gap-2 text-[rgb(var(--text-primary))]">
                            <Icon name="Download" size={15} strokeWidth={1.75} className="text-primary-500" />
                            {t.installApp}
                        </h3>
                        <p className="text-xs text-muted font-normal mt-1 max-w-[190px] leading-snug">
                            {t.installDesc}
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleInstallClick}
                        className="rounded-[8px] bg-primary-500 text-zinc-950 font-semibold text-xs px-3.5 py-2 hover:bg-primary-400 active:scale-[0.98] transition-colors shrink-0"
                    >
                        {t.installBtn}
                    </button>
                </div>
            )}

            <div className="label-reference px-1">{ty.account}</div>
            <div
                data-testid="account-unified-card"
                className="card-reference rounded-[12px] border border-border-subtle bg-surface-raised p-4 space-y-3.5"
            >
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-[10px] bg-surface-elevated border border-border-subtle flex items-center justify-center font-semibold text-lg text-white shrink-0">
                        {userInitial}
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                            <span className="text-base font-semibold text-white truncate">{userName}</span>
                            {isPro && (
                                <span className="rounded-[6px] border border-primary-500/30 bg-primary-500/12 px-2 py-0.5 text-[11px] font-semibold text-primary-300">
                                    Pro
                                </span>
                            )}
                        </div>
                        <div className="text-xs text-muted truncate mt-0.5">
                            {user?.email ? `${user.email} · ` : ''}{planLabel || accountLabel}
                        </div>
                    </div>
                    {user ? (
                        <button
                            type="button"
                            onClick={() => {
                                triggerHaptic('light');
                                logout();
                                onClose();
                            }}
                            className="shrink-0 px-3 py-1.5 bg-surface-elevated border border-border-subtle text-zinc-200 rounded-[8px] text-xs font-semibold hover:bg-zinc-700/60 transition-colors flex items-center gap-1.5"
                        >
                            <Icon name="LogOut" size={13} strokeWidth={1.75} />
                            <span>{t.auth.logout}</span>
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                onLogin();
                            }}
                            className="shrink-0 px-3 py-1.5 bg-primary-500 text-zinc-950 rounded-[8px] text-xs font-semibold hover:bg-primary-400 transition-colors active:scale-[0.98]"
                        >
                            {t.auth.signInRegister}
                        </button>
                    )}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-3 border-t border-border-subtle">
                    <div className="rounded-[8px] border border-border-subtle bg-surface-app/60 px-3 py-2.5">
                        <div className="text-base font-semibold text-white tabular-nums">{stats.total}</div>
                        <div className="text-[11px] text-muted">{ty.sessions}</div>
                    </div>
                    <div className="rounded-[8px] border border-border-subtle bg-surface-app/60 px-3 py-2.5">
                        <div className="text-base font-semibold text-white tabular-nums">{stats.recent}</div>
                        <div className="text-[11px] text-muted">{ty.last30}</div>
                    </div>
                </div>
            </div>

            {installInstructions && (
                <Suspense fallback={null}>
                    <ConfirmModal
                        isOpen={true}
                        title={ty.installHow}
                        description={installInstructions}
                        confirmText={ty.understood}
                        cancelText=""
                        variant="primary"
                        onConfirm={() => setInstallInstructions(null)}
                        onCancel={() => setInstallInstructions(null)}
                    />
                </Suspense>
            )}
        </div>
    );
};
