import React, { useState } from 'react';
import { useAppPreferences } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { usePro } from '../../../hooks/usePro';
import { TRANSLATIONS } from '../../../constants';
import { Icon } from '../../ui/Icon';
import { DeleteAccountDialog } from '../DeleteAccountDialog';
import { triggerHaptic } from '../../../utils/audio';

interface DangerSectionProps {
    onClose?: () => void;
    onReset: () => void;
}

/** Q18: "Zona peligrosa" section, moved verbatim from ProfileSheet. */
export const DangerSection: React.FC<DangerSectionProps> = ({ onClose, onReset }) => {
    const { lang } = useAppPreferences();
    const { user } = useAuth();
    const { isPro } = usePro();
    const t = TRANSLATIONS[lang];
    const [showDeleteDialog, setShowDeleteDialog] = useState(false);

    return (
        <div id="profile-section-danger">
            <div className="label-reference px-1 mb-1.5">{t.dangerZone}</div>
            <div className="card-reference rounded-[12px] border border-border-subtle bg-surface-raised divide-y divide-border-subtle overflow-hidden">
                {user && (
                    <button
                        type="button"
                        onClick={() => {
                            triggerHaptic('light');
                            setShowDeleteDialog(true);
                        }}
                        className="min-h-[52px] w-full flex items-center gap-3 p-3 text-left text-red-400 hover:bg-red-500/10 transition-colors"
                    >
                        <span className="w-8 h-8 rounded-[8px] bg-red-500/10 flex items-center justify-center text-red-400 shrink-0">
                            <Icon name="Trash2" size={16} strokeWidth={1.75} />
                        </span>
                        <div className="flex-1 text-sm font-medium text-red-400">{t.deleteAccount.rowLabel}</div>
                        <Icon name="ChevronRight" size={16} strokeWidth={1.75} className="text-muted shrink-0" />
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => {
                        onClose?.();
                        onReset();
                    }}
                    className="min-h-[52px] w-full flex items-center gap-3 p-3 text-left text-red-400 hover:bg-red-500/10 transition-colors"
                    aria-label={t.factoryReset}
                >
                    <span className="w-8 h-8 rounded-[8px] bg-red-500/10 flex items-center justify-center text-red-400 shrink-0">
                        <Icon name="RotateCcw" size={16} strokeWidth={1.75} />
                    </span>
                    <div className="flex-1 text-sm font-medium text-red-400">{t.factoryReset}</div>
                    <Icon name="ChevronRight" size={16} strokeWidth={1.75} className="text-muted shrink-0" />
                </button>
            </div>

            <DeleteAccountDialog
                open={showDeleteDialog}
                onClose={() => setShowDeleteDialog(false)}
                onDeleted={() => {
                    setShowDeleteDialog(false);
                    onClose?.();
                }}
                isPro={isPro}
            />
        </div>
    );
};
