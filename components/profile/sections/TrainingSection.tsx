import React, { Suspense, useEffect, useRef, useState } from 'react';
import { useApp } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { usePro } from '../../../hooks/usePro';
import { useStore } from '../../../lib/store';
import { TRANSLATIONS } from '../../../constants';
import { GlobalTemplate, EquipmentType } from '../../../types';
import { Icon } from '../../ui/Icon';
import { Button } from '../../ui/Button';
import { Sheet } from '../../ui/Sheet';
import { ExactAlarmRow } from '../ExactAlarmRow';
import { ReminderSettingsRow } from '../ReminderSettingsRow';
import { triggerHaptic } from '../../../utils/audio';
import { pickLang } from '../../../utils/i18n';
import { ALL_EQUIPMENT_IDS, ALL_EQUIPMENT_TYPES } from '../../../utils/equipment';
import { requestTimerNotificationPermission } from '../../../hooks/useTimer';
import { resolveWeightUnit, unitLabel } from '../../../utils/units';
import { Capacitor } from '@capacitor/core';
import {
    loadReminderConfig,
    saveReminderConfig,
    syncReminderSchedule,
    type WorkoutReminderConfig,
} from '../../../utils/reminders';

const AdminTemplateManager = React.lazy(() =>
    import('../../admin/AdminTemplateManager').then(m => ({ default: m.AdminTemplateManager }))
);

const PaywallModal = React.lazy(() => import('../../pro/PaywallModal').then(m => ({ default: m.PaywallModal })));

interface TrainingSectionProps {
    onClose: () => void;
    onOpenProgram: () => void;
    onOpenExercises: () => void;
}

/** Q18: "Entrenamiento" section, moved verbatim from ProfileSheet. */
export const TrainingSection: React.FC<TrainingSectionProps> = ({ onClose, onOpenProgram, onOpenExercises }) => {
    const { lang, config, setConfig, program, personalTemplates, setPersonalTemplates } = useApp();
    const { isAdmin } = useAuth();
    const { isPro, checkPro, showPaywall, setShowPaywall, featureAttempted } = usePro();
    const activeMeso = useStore(state => state.activeMeso);
    const t = TRANSLATIONS[lang];
    const ty = t.you;

    const [showSaveTemplate, setShowSaveTemplate] = useState(false);
    const [templateSaved, setTemplateSaved] = useState(false);
    const savedTimerRef = useRef<number | null>(null);
    useEffect(() => () => {
        if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
    }, []);
    const [showTemplateManager, setShowTemplateManager] = useState(false);
    const [templateName, setTemplateName] = useState('');
    const [notificationPerm, setNotificationPerm] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'default');
    const [reminderConfig, setReminderConfig] = useState<WorkoutReminderConfig>(() => loadReminderConfig());
    const isNativeAndroid = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';

    const handleReminderChange = (next: WorkoutReminderConfig) => {
        setReminderConfig(next);
        saveReminderConfig(next);
        void syncReminderSchedule(next);
    };

    const openSaveTemplate = () => {
        if (!activeMeso || program.length === 0) return;
        setTemplateName(activeMeso.name || ty.saveTemplateEmpty);
        setShowSaveTemplate(true);
    };

    const savePersonalTemplate = () => {
        const title = templateName.trim();
        if (!title || program.length === 0) return;

        const id = `personal_${Date.now()}`;
        const template: GlobalTemplate = {
            id,
            name: id,
            title: { en: title, es: title },
            description: {
                en: 'Private template saved from your active routine.',
                es: 'Plantilla privada guardada desde tu rutina activa.',
            },
            isPro: false,
            order: personalTemplates.length,
            scope: 'personal',
            program: JSON.parse(JSON.stringify(program)),
        };

        setPersonalTemplates(prev => [...prev, template]);
        setShowSaveTemplate(false);
        setTemplateSaved(true);
        if (savedTimerRef.current !== null) window.clearTimeout(savedTimerRef.current);
        savedTimerRef.current = window.setTimeout(() => setTemplateSaved(false), 3500);
    };

    const handleToggleRIR = () => {
        triggerHaptic('light');
        setConfig({ showRIR: !config.showRIR });
    };

    const handleToggleWakeLock = () => {
        triggerHaptic('light');
        setConfig({ keepScreenOn: !config.keepScreenOn });
    };

    const openProgramGated = () => {
        if (!checkPro('Custom Routines')) return;
        onClose();
        onOpenProgram();
    };

    const openExercisesGated = () => {
        if (!checkPro('Exercise Library')) return;
        onClose();
        onOpenExercises();
    };

    return (
        <div id="profile-section-training">
            <div className="label-reference px-1 mb-1.5">{ty.training}</div>
            <div className="card-reference rounded-[12px] divide-y divide-border-subtle overflow-hidden">
                {activeMeso && (
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex min-h-[56px] w-full items-center gap-3 p-3 text-left transition-colors hover:bg-surface-elevated/40"
                    >
                        <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                            <Icon name="Calendar" size={16} strokeWidth={1.75} />
                        </span>
                        <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-[rgb(var(--text-primary))] truncate">{activeMeso.name}</div>
                            <div className="text-xs text-muted">
                                {ty.mesoWeek.replace('{week}', String(activeMeso.week)).replace('{target}', String(activeMeso.targetWeeks || activeMeso.duration))}
                            </div>
                        </div>
                    </button>
                )}
                <button
                    type="button"
                    onClick={openProgramGated}
                    className="flex min-h-[56px] w-full items-center gap-3 p-3 text-left transition-colors hover:bg-surface-elevated/40"
                >
                    <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                        <Icon name="Layout" size={16} strokeWidth={1.75} />
                    </span>
                    <div className="flex-1 text-sm font-medium text-[rgb(var(--text-primary))]">{t.programEditor}</div>
                    {!isPro
                        ? <Icon name="Lock" size={16} strokeWidth={1.75} className="text-amber-400 shrink-0" />
                        : <Icon name="ChevronRight" size={16} strokeWidth={1.75} className="text-muted shrink-0" />}
                </button>
                <button
                    type="button"
                    onClick={openExercisesGated}
                    className="flex min-h-[56px] w-full items-center gap-3 p-3 text-left transition-colors hover:bg-surface-elevated/40"
                >
                    <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                        <Icon name="Dumbbell" size={16} strokeWidth={1.75} />
                    </span>
                    <div className="flex-1 text-sm font-medium text-[rgb(var(--text-primary))]">{ty.exercisesRow}</div>
                    {!isPro
                        ? <Icon name="Lock" size={16} strokeWidth={1.75} className="text-amber-400 shrink-0" />
                        : <Icon name="ChevronRight" size={16} strokeWidth={1.75} className="text-muted shrink-0" />}
                </button>
                {isAdmin && (
                    <button
                        type="button"
                        onClick={() => setShowTemplateManager(true)}
                        className="flex min-h-[56px] w-full items-center gap-3 p-3 text-left transition-colors hover:bg-surface-elevated/40"
                    >
                        <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                            <Icon name="Copy" size={16} strokeWidth={1.75} />
                        </span>
                        <div className="flex-1 text-sm font-medium text-[rgb(var(--text-primary))]">{t.manageTemplates}</div>
                        <Icon name="ChevronRight" size={16} strokeWidth={1.75} className="text-muted shrink-0" />
                    </button>
                )}
                <button
                    type="button"
                    data-testid="training-save-template-row"
                    onClick={openSaveTemplate}
                    disabled={!activeMeso || program.length === 0}
                    className="flex min-h-[56px] w-full items-center gap-3 p-3 text-left transition-colors hover:bg-surface-elevated/40 disabled:opacity-45"
                >
                    <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                        <Icon name="Bookmark" size={16} strokeWidth={1.75} />
                    </span>
                    <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-[rgb(var(--text-primary))]">{ty.saveTemplate}</div>
                        <div className="text-xs text-muted truncate">
                            {activeMeso && program.length > 0 ? ty.saveTemplatePrivate : ty.saveTemplateEmpty}
                        </div>
                    </div>
                    <Icon name="ChevronRight" size={16} strokeWidth={1.75} className="text-muted shrink-0" />
                </button>
            </div>

            {templateSaved && (
                <p role="status" className="mt-2 px-1 text-xs font-semibold text-primary-400">{ty.templateSaved}</p>
            )}

            <div className="label-reference px-1 mt-4 mb-1.5">{ty.workoutSetup}</div>
            <div className="card-reference rounded-[12px] divide-y divide-border-subtle overflow-hidden">
                <div className="flex items-center gap-3 p-3">
                    <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                        <Icon name="Gauge" size={16} strokeWidth={1.75} />
                    </span>
                    <div className="flex-1 text-sm font-medium text-[rgb(var(--text-primary))]">{t.showRIR}</div>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(config.showRIR)}
                        onClick={handleToggleRIR}
                        aria-label={t.showRIR}
                        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${config.showRIR ? 'bg-primary-500' : 'bg-surface-elevated border border-border-strong'}`}
                    >
                        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform duration-150 ${config.showRIR ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                </div>
                <div className="flex items-center gap-3 p-3">
                    <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                        <Icon name="Smartphone" size={16} strokeWidth={1.75} />
                    </span>
                    <div className="flex-1 text-sm font-medium text-[rgb(var(--text-primary))]">{t.keepScreen}</div>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(config.keepScreenOn)}
                        onClick={handleToggleWakeLock}
                        aria-label={t.keepScreen}
                        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${config.keepScreenOn ? 'bg-primary-500' : 'bg-surface-elevated border border-border-strong'}`}
                    >
                        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform duration-150 ${config.keepScreenOn ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                    <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{t.restTimerDisplay}</span>
                    <div className="flex gap-1 bg-[rgb(var(--surface-elevated))] p-0.5 rounded-[8px] border border-border-subtle shrink-0">
                        <button
                            type="button"
                            onClick={() => setConfig({ ...config, restTimerDisplay: 'compact' })}
                            className={`px-2.5 py-1 text-xs rounded-[6px] font-semibold transition-colors ${
                                (config.restTimerDisplay || 'compact') === 'compact'
                                    ? 'bg-primary-500 text-zinc-950'
                                    : 'text-muted hover:text-[rgb(var(--text-primary))]'
                            }`}
                        >
                            {t.restTimerCompact}
                        </button>
                        <button
                            type="button"
                            onClick={() => setConfig({ ...config, restTimerDisplay: 'expanded' })}
                            className={`px-2.5 py-1 text-xs rounded-[6px] font-semibold transition-colors ${
                                config.restTimerDisplay === 'expanded'
                                    ? 'bg-primary-500 text-zinc-950'
                                    : 'text-muted hover:text-[rgb(var(--text-primary))]'
                            }`}
                        >
                            {t.restTimerExpanded}
                        </button>
                    </div>
                </div>
                <div className="flex items-center justify-between gap-2 p-3">
                    <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{ty.weightUnit}</span>
                    <div className="flex gap-1 bg-[rgb(var(--surface-elevated))] p-0.5 rounded-[8px] border border-border-subtle shrink-0" role="group" aria-label={ty.weightUnit}>
                        {(['kg', 'lb'] as const).map((option) => (
                            <button
                                key={option}
                                type="button"
                                onClick={() => setConfig({ ...config, weightUnit: option })}
                                aria-pressed={resolveWeightUnit(config) === option}
                                className={`px-2.5 py-1 text-xs rounded-[6px] font-semibold transition-colors ${
                                    resolveWeightUnit(config) === option
                                        ? 'bg-primary-500 text-zinc-950'
                                        : 'text-muted hover:text-[rgb(var(--text-primary))]'
                                }`}
                            >
                                {unitLabel(option)}
                            </button>
                        ))}
                    </div>
                </div>
                {typeof window !== 'undefined' && 'Notification' in window && (
                    <div className="flex items-center justify-between gap-2 p-3">
                        <div className="flex flex-col pr-2">
                            <span className="text-sm font-medium text-[rgb(var(--text-primary))]">{t.restNotifications}</span>
                            <span className="text-xs text-muted">{t.restNotificationsDesc}</span>
                            {/* S4: be honest about web timers (frozen with the screen off). */}
                            {!Capacitor.isNativePlatform() && (
                                <span data-testid="web-timer-caveat" className="mt-1 text-xs text-amber-400/90">{t.notifWebCaveat}</span>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={async () => {
                                await requestTimerNotificationPermission();
                                if (typeof Notification !== 'undefined') {
                                    setNotificationPerm(Notification.permission);
                                }
                            }}
                            className={`px-3 py-1.5 text-xs rounded-[8px] font-semibold transition-colors shrink-0 ${
                                notificationPerm === 'granted'
                                    ? 'bg-primary-500/15 text-primary-300 border border-primary-500/30'
                                    : notificationPerm === 'denied'
                                    ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                    : 'bg-primary-500 text-zinc-950 hover:bg-primary-400'
                            }`}
                        >
                            {notificationPerm === 'granted'
                                ? ty.notifEnabled
                                : notificationPerm === 'denied'
                                ? ty.notifDenied
                                : ty.notifAllow}
                        </button>
                    </div>
                )}
                <ExactAlarmRow lang={lang} />
                {isNativeAndroid && (
                    <ReminderSettingsRow lang={lang} config={reminderConfig} onChange={handleReminderChange} />
                )}
            </div>

            {/* RP 1:1 Auto-match & Exercise Type Filters (Video #2) */}
            <div className="label-reference px-1 mt-4 mb-1.5">
                {pickLang(lang, { es: 'Preferencias RP', en: 'RP Preferences' })}
            </div>
            <div className="card-reference rounded-[12px] divide-y divide-border-subtle overflow-hidden" data-testid="training-rp-preferences-card">
                <div className="flex items-center gap-3 p-3">
                    <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                        <Icon name="Activity" size={16} strokeWidth={1.75} />
                    </span>
                    <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-[rgb(var(--text-primary))]">
                            {pickLang(lang, { es: 'Autorregulación RP', en: 'RP Autoregulation' })}
                        </div>
                        <div className="text-xs text-muted">
                            {pickLang(lang, {
                                es: 'Feedback post-entreno y ajuste semanal de series',
                                en: 'Post-workout feedback & weekly set progression',
                            })}
                        </div>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        data-testid="toggle-rp-enabled"
                        onClick={() => {
                            triggerHaptic('light');
                            setConfig({ rpEnabled: !config.rpEnabled });
                        }}
                        aria-label={pickLang(lang, { es: 'Autorregulación RP', en: 'RP Autoregulation' })}
                        aria-checked={Boolean(config.rpEnabled)}
                        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                            config.rpEnabled ? 'bg-primary-500' : 'bg-surface-elevated border border-border-strong'
                        }`}
                    >
                        <span
                            className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform duration-150 ${
                                config.rpEnabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>
                <div className="flex items-center gap-3 p-3">
                    <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                        <Icon name="Repeat" size={16} strokeWidth={1.75} />
                    </span>
                    <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-[rgb(var(--text-primary))]">
                            {pickLang(lang, { es: 'Auto-igualar peso en series', en: 'Auto match weight updates' })}
                        </div>
                        <div className="text-xs text-muted">
                            {pickLang(lang, {
                                es: 'Al editar la serie 1, actualiza el peso de series abiertas siguientes',
                                en: 'Updating a set propagates weight down remaining uncompleted sets',
                            })}
                        </div>
                    </div>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={config.autoMatchWeight !== false}
                        onClick={() => {
                            triggerHaptic('light');
                            setConfig({ autoMatchWeight: config.autoMatchWeight === false });
                        }}
                        aria-label={pickLang(lang, { es: 'Auto-igualar peso en series', en: 'Auto match weight updates' })}
                        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${config.autoMatchWeight !== false ? 'bg-primary-500' : 'bg-surface-elevated border border-border-strong'}`}
                    >
                        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform duration-150 ${config.autoMatchWeight !== false ? 'translate-x-5' : 'translate-x-0'}`} />
                    </button>
                </div>

                <div className="p-3 space-y-3">
                    <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                            <Icon name="Filter" size={16} strokeWidth={1.75} />
                        </span>
                        <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium text-[rgb(var(--text-primary))]">
                                {pickLang(lang, { es: 'Usar filtros de equipamiento', en: 'Use exercise type filters' })}
                            </div>
                            <div className="text-xs text-muted">
                                {pickLang(lang, {
                                    es: 'Filtra el selector por tu equipo disponible (9 tipos)',
                                    en: 'Filter exercise pickers by your preferred equipment (9 types)',
                                })}
                            </div>
                        </div>
                        <button
                            type="button"
                            role="switch"
                            aria-checked={Boolean(config.useExerciseTypeFilters)}
                            onClick={() => {
                                triggerHaptic('light');
                                setConfig({ useExerciseTypeFilters: !config.useExerciseTypeFilters });
                            }}
                            aria-label={pickLang(lang, { es: 'Usar filtros de equipamiento', en: 'Use exercise type filters' })}
                            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${config.useExerciseTypeFilters ? 'bg-primary-500' : 'bg-surface-elevated border border-border-strong'}`}
                        >
                            <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform duration-150 ${config.useExerciseTypeFilters ? 'translate-x-5' : 'translate-x-0'}`} />
                        </button>
                    </div>

                    {config.useExerciseTypeFilters && (
                        <div className="flex flex-wrap gap-1.5 pt-1" data-testid="rp-preferred-equipment-list">
                            {ALL_EQUIPMENT_TYPES.map((eq) => {
                                const currentPref: EquipmentType[] = Array.isArray(config.preferredEquipment) && config.preferredEquipment.length > 0
                                    ? config.preferredEquipment
                                    : ALL_EQUIPMENT_IDS;
                                const isSelected = currentPref.includes(eq.id);
                                return (
                                    <button
                                        key={eq.id}
                                        type="button"
                                        aria-pressed={isSelected}
                                        onClick={() => {
                                            triggerHaptic('light');
                                            const next = isSelected
                                                ? currentPref.filter((id) => id !== eq.id)
                                                : [...currentPref, eq.id];
                                            if (next.length > 0) {
                                                setConfig({ preferredEquipment: next });
                                            }
                                        }}
                                        className={`rounded-[8px] px-2.5 py-1.5 text-xs font-medium border transition-colors ${
                                            isSelected
                                                ? 'bg-primary-500/15 border-primary-500/50 text-primary-300'
                                                : 'bg-surface-base border-border-subtle text-zinc-400 hover:text-white'
                                        }`}
                                    >
                                        {pickLang(lang, eq.label)}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {showPaywall && (
                <Suspense fallback={null}>
                    <PaywallModal onClose={() => setShowPaywall(false)} feature={featureAttempted} />
                </Suspense>
            )}

            <Sheet
                open={showSaveTemplate}
                onOpenChange={setShowSaveTemplate}
                title={ty.saveTemplateTitle}
                accent="primary"
                footer={<Button fullWidth onClick={savePersonalTemplate} disabled={!templateName.trim()}>{ty.saveTemplateBtn}</Button>}
            >
                <div className="p-5 space-y-3">
                    <p className="text-sm text-zinc-500">
                        {ty.saveTemplateDesc}
                    </p>
                    <div>
                        <label className="text-xs font-medium text-zinc-400 block mb-2">{ty.templateName}</label>
                        <input
                            autoFocus
                            value={templateName}
                            onChange={event => setTemplateName(event.target.value)}
                            maxLength={80}
                            className="w-full bg-[rgb(var(--surface-elevated))] border border-zinc-200 dark:border-zinc-700 rounded-[8px] p-3 font-medium text-zinc-900 dark:text-[rgb(var(--text-primary))] outline-none focus:border-primary-500"
                            placeholder={ty.templateNamePlaceholder}
                        />
                    </div>
                </div>
            </Sheet>

            {showTemplateManager && (
                <Suspense fallback={null}>
                    <AdminTemplateManager onClose={() => setShowTemplateManager(false)} />
                </Suspense>
            )}
        </div>
    );
};
