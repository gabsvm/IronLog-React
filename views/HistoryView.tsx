import React, { memo, Suspense, useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Virtuoso } from 'react-virtuoso';
import { useApp } from '../context/AppContext';
import { TRANSLATIONS } from '../constants';
import { formatDate, formatDurationShort, getTranslated } from '../utils';
import { Icon } from '../components/ui/Icon';
import { Button } from '../components/ui/Button';
import { usePro } from '../hooks/usePro';
import { useStore } from '../lib/store';
import { Log, WeightUnit } from '../types';
import { resolveWeightUnit, toDisplay, unitLabel } from '../utils/units';
import { getEffectiveSetLoad, getLogBodyWeight } from '../utils/trainingMetrics';
import { buildUndoLog } from '../utils/historyEdit';
import { uid } from '../utils';
import { buildTrainingCsv } from '../services/trainingCsv';
import { shareFileOrDownload } from '../utils/shareFile';
import { todayLocalDateKey } from '../utils/localDate';
import { pickLang } from '../utils/i18n';

const HistoryDetailView = React.lazy(() => import('./history/HistoryDetailView').then(m => ({ default: m.HistoryDetailView })));
const TutorialOverlay = React.lazy(() => import('../components/ui/TutorialOverlay').then(m => ({ default: m.TutorialOverlay })));
const PaywallModal = React.lazy(() => import('../components/pro/PaywallModal').then(m => ({ default: m.PaywallModal })));
const ConfirmModal = React.lazy(() => import('../components/ui/ConfirmModal').then(m => ({ default: m.ConfirmModal })));

interface HistoryVirtuosoContext {
    lang: 'en' | 'es';
    search: string;
    setSearch: (s: string) => void;
    hasLockedLogs: boolean;
    checkPro: (feature: string) => boolean;
    onExportCSV?: () => void;
    isPro?: boolean;
}

const VirtuosoHeader = ({ context }: { context?: HistoryVirtuosoContext }) => {
    if (!context) return null;
    const { lang, search, setSearch, onExportCSV, isPro } = context;
    return (
        <div className="space-y-3 px-5 pb-4 pt-4">
            <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <h2 className="text-[22px] font-semibold tracking-tight text-white">{TRANSLATIONS[lang].copy.history.history}</h2>
                    <p className="mt-0.5 text-xs font-medium text-muted">
                        {TRANSLATIONS[lang].copy.history.yourCompletedWorkouts}
                    </p>
                </div>
                {onExportCSV && (
                    <button
                        type="button"
                        onClick={onExportCSV}
                        className="flex shrink-0 items-center gap-1.5 rounded-[8px] border border-border-subtle bg-surface-raised px-3 py-1.5 text-xs font-medium text-zinc-200 hover:text-white transition-colors active:scale-[0.98]"
                        aria-label={pickLang(lang, { es: 'Descargar CSV', en: 'Download CSV' })}
                    >
                        <Icon name="Download" size={13} strokeWidth={1.75} />
                        <span>CSV</span>
                        {!isPro && <Icon name="Lock" size={10} strokeWidth={1.75} className="text-amber-400" />}
                    </button>
                )}
            </div>
            <div id="tut-history-search" className="relative">
                <Icon name="Search" size={15} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                    type="search"
                    inputMode="search"
                    enterKeyHint="search"
                    placeholder={TRANSLATIONS[lang].copy.history.searchWorkouts}
                    className="w-full rounded-[8px] border border-border-subtle bg-surface-raised py-2.5 pl-10 pr-4 text-sm font-medium text-white outline-none placeholder-zinc-500 transition-colors focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                />
            </div>
        </div>
    );
};

const VirtuosoFooter = ({ context }: { context?: HistoryVirtuosoContext }) => {
    if (!context || !context.hasLockedLogs) return <div className="h-24" />;
    return (
        <div className="px-4 pb-28 pt-4">
            <div className="rounded-[12px] border border-dashed border-border-subtle bg-surface-raised p-6 text-center">
                <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-[8px] border border-border-subtle bg-surface-base text-zinc-400">
                    <Icon name="Lock" size={20} strokeWidth={1.75} />
                </div>
                <h4 className="mb-2 text-sm font-semibold text-white">
                    {pickLang(context.lang, { es: 'Historial bloqueado', en: 'History locked' })}
                </h4>
                <p className="mx-auto mb-6 max-w-[220px] text-xs text-muted">
                    {pickLang(context.lang, { es: 'Los entrenamientos anteriores están archivados. Desbloquea Pro para acceder a todo tu historial de entrenamiento.', en: 'Older workouts are archived. Unlock Pro to access your full training history.' })}
                </p>
                <Button size="sm" onClick={() => context.checkPro('history')} className="mx-auto rounded-[8px] bg-primary-500 font-semibold text-xs text-zinc-950 hover:bg-primary-400">
                    {pickLang(context.lang, { es: 'Desbloquear Pro', en: 'Unlock Pro' })}
                </Button>
            </div>
        </div>
    );
};

const VIRTUOSO_COMPONENTS = { Header: VirtuosoHeader, Footer: VirtuosoFooter };

interface HistoryCardProps {
    log: Log;
    lang: 'en' | 'es';
    id?: string;
    onOpen: () => void;
    unit?: WeightUnit;
}

const HistoryCard = memo(({ log, lang, id, onOpen, unit = 'kg' }: HistoryCardProps) => {
    const previews = useMemo(() => {
        const logBw = getLogBodyWeight(log);
        const unitStr = unitLabel(unit).toLowerCase();
        return (log.exercises || []).map((ex, idx) => {
            const completed = (ex.sets || []).filter(set => set.completed && set.type !== 'avt_hop' && !set.skipped);
            if (!completed.length) return null;
            const key = `${ex.id || ex.instanceId || 'ex'}-${idx}`;
            const name = getTranslated(ex.name, lang);
            if (ex.muscle === 'CARDIO') {
                const distance = completed.reduce((sum, set) => sum + Number(set.distance || 0), 0);
                return { key, name, value: distance > 0 ? `${distance.toFixed(1)} km` : `${completed.length} ${pickLang(lang, { es: 'series', en: 'sets' })}` };
            }
            if (ex.isIsometric) {
                const bestHold = Math.max(...completed.map(set => Number(set.duration || 0)));
                return { key, name, value: bestHold > 0 ? `${bestHold}s hold` : `${completed.length} ${pickLang(lang, { es: 'series', en: 'sets' })}` };
            }
            const best = completed.reduce((current, set) => {
                const curEff = getEffectiveSetLoad(current, ex, logBw);
                const nextEff = getEffectiveSetLoad(set, ex, logBw);
                if (nextEff !== curEff) return nextEff > curEff ? set : current;
                return Number(set.reps || 0) > Number(current.reps || 0) ? set : current;
            }, completed[0]);
            const rawWeight = Number(best.weight || 0);
            const shownWeight = toDisplay(rawWeight, unit);
            if (ex.equipment === 'machine_assistance') {
                return { key, name, value: `-${shownWeight} ${unitStr} × ${best.reps || 0}` };
            }
            if (ex.isBodyweight && rawWeight <= 0) {
                return { key, name, value: `BW × ${best.reps || 0}` };
            }
            return { key, name, value: `${shownWeight} ${unitStr} × ${best.reps || 0}` };
        }).filter(Boolean);
    }, [log, lang, unit]);

    return (
        <button
            id={id}
            type="button"
            onClick={onOpen}
            className="mx-4 mb-3 block rounded-[12px] border border-border-subtle bg-surface-raised p-4 text-left transition-colors active:scale-[0.99]"
        >
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-muted">{formatDate(log.endTime, lang)}</span>
                        {log.programSystem && (
                            <span className="inline-flex items-center rounded-[6px] border border-primary-500/30 bg-primary-500/12 px-2 py-0.5 text-[11px] font-semibold text-primary-300">
                                Kong · B{log.programSystem.blockNumber} · W{log.week}
                            </span>
                        )}
                    </div>
                    <h3 className="truncate text-base font-semibold tracking-tight text-white">{log.name}</h3>
                </div>
                <div className="flex shrink-0 items-center gap-1 rounded-[6px] border border-border-subtle bg-surface-base px-2 py-1 text-[11px] font-medium text-muted tabular-nums">
                    <Icon name="Clock" size={12} strokeWidth={1.75} />
                    {formatDurationShort(log.duration)}
                </div>
            </div>

            {previews.length > 0 && (
                <div className="mt-3 divide-y divide-border-subtle/50 rounded-[8px] border border-border-subtle/60 bg-surface-base/60 px-2.5 py-1">
                    {previews.slice(0, 3).map((preview: any) => (
                        <div key={preview.key} className="flex items-center justify-between gap-3 py-1.5 text-xs">
                            <span className="min-w-0 flex-1 truncate font-medium text-zinc-400">{preview.name}</span>
                            <span className="shrink-0 font-mono text-xs font-semibold tabular-nums text-zinc-200">{preview.value}</span>
                        </div>
                    ))}
                </div>
            )}

            <div className="mt-3 flex items-center justify-between border-t border-border-subtle/50 pt-2.5">
                <span className="text-xs font-medium text-muted">
                    {(log.exercises || []).length} {TRANSLATIONS[lang].copy.history.exercises}
                </span>
                <Icon name="ChevronRight" size={16} strokeWidth={1.75} className="text-zinc-400" />
            </div>
        </button>
    );
});

export const HistoryView: React.FC = () => {
    const { logs, setLogs, lang, tutorialProgress, markTutorialSeen, config } = useApp();
    const unit = resolveWeightUnit(config);
    const activeSession = useStore(state => state.activeSession);
    const setActiveSession = useStore(state => state.setActiveSession);
    const t = TRANSLATIONS[lang];
    const { isPro, showPaywall, setShowPaywall, checkPro } = usePro();
    const [selectedLogId, setSelectedLogId] = useState<number | null>(null);
    const [deletingLogId, setDeletingLogId] = useState<number | null>(null);
    const [deletedLogBackup, setDeletedLogBackup] = useState<{ log: Log; index: number } | null>(null);
    const [editBackup, setEditBackup] = useState<{ original: Log; edited: Log } | null>(null);
    const [search, setSearch] = useState('');
    const deferredSearch = useDeferredValue(search);

    const safeLogs = useMemo(() => Array.isArray(logs) ? logs : [], [logs]);
    useEffect(() => {
        if (!editBackup) return;
        const timer = window.setTimeout(() => setEditBackup(null), 8000);
        return () => window.clearTimeout(timer);
    }, [editBackup]);

    // A saved edit replaces the log in place (same id) and always carries a newer
    // updatedAt than the previous version, so cloud sync (last-writer-wins) keeps it.
    const handleSaveEdit = useCallback((original: Log, edited: Log) => {
        setLogs(prev => prev.map(log => (log.id === original.id ? edited : log)));
        setEditBackup({ original, edited });
    }, [setLogs]);

    const handleUndoEdit = useCallback(() => {
        if (!editBackup) return;
        const { original, edited } = editBackup;
        setLogs(prev => prev.map(log => (log.id === original.id ? buildUndoLog(original, edited, Date.now()) : log)));
        setEditBackup(null);
    }, [editBackup, setLogs]);

    const selectedLog = useMemo(() => safeLogs.find(log => log.id === selectedLogId) || null, [safeLogs, selectedLogId]);

    useEffect(() => {
        if (!deletedLogBackup) return;
        const timer = window.setTimeout(() => setDeletedLogBackup(null), 5500);
        return () => window.clearTimeout(timer);
    }, [deletedLogBackup]);

    const [isDetailDirty, setIsDetailDirty] = useState(false);

    useEffect(() => {
        const onPop = (event: PopStateEvent) => {
            if (isDetailDirty) return;
            if (!event.state?.historyDetail) setSelectedLogId(null);
        };
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, [isDetailDirty]);

    const { visibleLogs, hasLockedLogs } = useMemo(() => {
        let result = safeLogs;
        if (deferredSearch.trim()) {
            const q = deferredSearch.trim().toLowerCase();
            result = result.filter(log =>
                String(log.name || '').toLowerCase().includes(q) ||
                (log.exercises || []).some(ex => getTranslated(ex.name, lang).toLowerCase().includes(q))
            );
        }
        if (isPro) return { visibleLogs: result, hasLockedLogs: false };
        const sevenDays = 7 * 24 * 60 * 60 * 1000;
        const now = Date.now();
        const visible = result.filter(log => now - log.endTime < sevenDays);
        return { visibleLogs: visible, hasLockedLogs: visible.length !== result.length };
    }, [safeLogs, deferredSearch, isPro, lang]);

    const openDetail = useCallback((log: Log) => {
        try {
            window.history.pushState({ ...(window.history.state || {}), historyDetail: log.id }, '', '#history-detail');
        } catch { }
        setSelectedLogId(log.id);
    }, []);

    const closeDetail = useCallback(() => {
        try {
            if (window.history.state?.historyDetail) {
                window.history.back();
                return;
            }
        } catch { }
        setSelectedLogId(null);
    }, []);

    const repeatWorkout = useCallback((log: Log) => {
        if (activeSession) return;
        const now = Date.now();
        const {
            bodyWeightSnapshot: _bw,
            skipped: _skipped,
            importKey: _importKey,
            importedFrom: _importedFrom,
            programSystem: _programSystem,
            ...baseLog
        } = log as Log & Record<string, unknown>;
        const repeated = {
            ...baseLog,
            id: now,
            startTime: now,
            endTime: undefined,
            duration: undefined,
            dayIdx: -1,
            mesoId: -1,
            week: -1,
            name: log.name,
            exercises: (log.exercises || []).map((exercise: any) => ({
                ...exercise,
                instanceId: uid(),
                sets: (exercise.sets || []).map((set: any) => ({
                    ...set,
                    id: uid(),
                    completed: false,
                    skipped: false,
                    rpe: '',
                })),
            })),
        };
        setActiveSession(repeated as any);
        setSelectedLogId(null);
        try {
            window.history.replaceState({ ...(window.history.state || {}), historyDetail: undefined }, '', '#history');
        } catch { }
        window.dispatchEvent(new CustomEvent('gainslab:navigate', { detail: { view: 'workout' } }));
    }, [activeSession, setActiveSession]);

    const handleExportCSV = useCallback(async () => {
        if (!checkPro('csv_export')) return;
        const csv = buildTrainingCsv(safeLogs, resolveWeightUnit(config));
        const filename = `mevra_history_${todayLocalDateKey()}.csv`;
        await shareFileOrDownload(csv, filename, 'text/csv');
    }, [checkPro, config, safeLogs]);

    const historyTutorialSteps = [
        { targetId: 'tut-history-search', title: t.tutorial.history[1].title, text: t.tutorial.history[1].text, position: 'bottom' as const },
        { targetId: 'tut-first-card', title: t.tutorial.history[0].title, text: t.tutorial.history[0].text, position: 'bottom' as const },
    ];

    const context = useMemo<HistoryVirtuosoContext>(
        () => ({ lang, search, setSearch, hasLockedLogs, checkPro, onExportCSV: handleExportCSV, isPro }),
        [lang, search, hasLockedLogs, checkPro, handleExportCSV, isPro]
    );
    const renderItem = useCallback((index: number, log: Log) => (
        <HistoryCard id={index === 0 ? 'tut-first-card' : undefined} log={log} lang={lang} onOpen={() => openDetail(log)} unit={unit} />
    ), [lang, openDetail, unit]);

    if (!safeLogs.length) {
        return (
            <div className="flex h-full flex-col items-center justify-center bg-[rgb(var(--surface-app))] p-8 text-center">
                <div className="mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-[rgb(var(--surface-raised))] text-zinc-500"><Icon name="Dumbbell" size={32} strokeWidth={1.75} /></div>
                <h3 className="mb-2 text-xl font-semibold text-zinc-950 dark:text-white">{TRANSLATIONS[lang].copy.history.noWorkoutsYet}</h3>
                <p className="max-w-[230px] text-sm leading-relaxed text-zinc-500">{TRANSLATIONS[lang].copy.history.completeYourFirstSession}</p>
            </div>
        );
    }

    return (
        <div className="relative flex h-full w-full flex-col bg-[rgb(var(--surface-app))]">
            <Virtuoso style={{ height: '100%' }} data={visibleLogs} components={VIRTUOSO_COMPONENTS} context={context} itemContent={renderItem} />

            <Suspense fallback={null}>
                <TutorialOverlay steps={historyTutorialSteps} isActive={!tutorialProgress.history} onComplete={() => markTutorialSeen('history')} />
            </Suspense>

            {selectedLog && (
                <Suspense fallback={null}>
                    <HistoryDetailView
                        log={selectedLog}
                        lang={lang}
                        unit={unit}
                        onBack={closeDetail}
                        onRepeat={() => repeatWorkout(selectedLog)}
                        onDelete={() => setDeletingLogId(selectedLog.id)}
                        onSaveEdit={handleSaveEdit}
                        repeatBlocked={!!activeSession}
                        onDirtyChange={setIsDetailDirty}
                    />
                </Suspense>
            )}

            {showPaywall && <Suspense fallback={null}><PaywallModal onClose={() => setShowPaywall(false)} feature="history" /></Suspense>}

            {deletingLogId !== null && (
                <Suspense fallback={null}>
                    <ConfirmModal
                        isOpen={true}
                        title={TRANSLATIONS[lang].copy.history.deleteWorkout}
                        description={TRANSLATIONS[lang].copy.history.thisWorkoutWillBe}
                        confirmText={TRANSLATIONS[lang].copy.history.delete}
                        cancelText={t.cancel}
                        onConfirm={() => {
                            const idx = safeLogs.findIndex(l => l.id === deletingLogId);
                            const logToDelete = safeLogs[idx];
                            if (logToDelete) {
                                setDeletedLogBackup({ log: logToDelete, index: idx });
                            }
                            setLogs(prev => prev.filter(log => log.id !== deletingLogId));
                            setDeletingLogId(null);
                            setSelectedLogId(null);
                            try { window.history.replaceState({ ...(window.history.state || {}), historyDetail: undefined }, '', '#history'); } catch { }
                        }}
                        onCancel={() => setDeletingLogId(null)}
                        variant="danger"
                    />
                </Suspense>
            )}

            {editBackup && !deletedLogBackup && (
                <div role="status" className="fixed bottom-24 left-4 right-4 z-[80] flex items-center justify-between rounded-[12px] border border-border-subtle bg-surface-elevated px-4 py-3 animate-in slide-in-from-bottom-4 duration-200">
                    <span className="text-xs font-semibold text-white">
                        {TRANSLATIONS[lang].copy.history.workoutUpdated}
                    </span>
                    <button
                        onClick={handleUndoEdit}
                        className="flex items-center gap-1.5 text-xs font-semibold text-primary-400 hover:text-primary-300 active:scale-95 transition-transform"
                    >
                        <Icon name="RotateCcw" size={14} strokeWidth={1.75} />
                        <span>{TRANSLATIONS[lang].copy.history.undo}</span>
                    </button>
                </div>
            )}

            {deletedLogBackup && (
                <div className="fixed bottom-24 left-4 right-4 z-50 flex items-center justify-between rounded-[12px] border border-border-subtle bg-surface-elevated px-4 py-3 animate-in slide-in-from-bottom-4 duration-200">
                    <span className="text-xs font-semibold text-white">
                        {TRANSLATIONS[lang].copy.history.workoutDeleted}
                    </span>
                    <button
                        onClick={() => {
                            setLogs(prev => {
                                const next = [...prev];
                                next.splice(deletedLogBackup.index, 0, deletedLogBackup.log);
                                return next;
                            });
                            setDeletedLogBackup(null);
                        }}
                        className="flex items-center gap-1.5 text-xs font-semibold text-primary-400 hover:text-primary-300 active:scale-95 transition-transform"
                    >
                        <Icon name="RotateCcw" size={14} strokeWidth={1.75} />
                        <span>{TRANSLATIONS[lang].copy.history.undo}</span>
                    </button>
                </div>
            )}
        </div>
    );
};
