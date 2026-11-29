import React, { Suspense, useMemo, useState } from 'react';
import { Icon } from '../../components/ui/Icon';
import { MuscleTag } from '../../components/ui/MuscleTag';
import { getTranslated } from '../../utils';
import { pickLang } from '../../utils/i18n';
import { resolveMuscleLabel } from '../../utils/muscle';
import { triggerHaptic } from '../../utils/audio';
import { isRpAutoDeloadWeek } from '../../utils/rpAutoregulation';
import {
    buildCopyFromActiveMeso,
    buildMesoDraftFromProgram,
    clearMesocycleDraft,
    condenseDeloadDays,
    createDefaultMesoBuilderDays,
    extractPastMesocycles,
    saveMesocycleDraft,
    setMesoEditorIntent,
} from '../../utils/mesoDraft';
import type { MesocycleDraft } from '../../types';
import type { HomeViewState } from './useHomeViewState';

const PlanMesocycleHubSheet = React.lazy(() =>
    import('../../components/home/PlanMesocycleHubSheet').then(m => ({ default: m.PlanMesocycleHubSheet }))
);

export const HomeMesosView: React.FC<{ state: HomeViewState }> = ({ state }) => {
    const {
        activeMeso,
        setActiveMeso,
        setProgram,
        safeProgram,
        exercises,
        uniqueDaysDone,
        lang,
        t,
        h,
        kongBlock,
        availableStages,
        currentStage,
        onEditProgram,
        setShowMesoSettings,
        setShowCompleteModal,
        setShowKongHub,
        startSession,
    } = state;

    const [expandedDayIdx, setExpandedDayIdx] = useState<number | null>(0);
    const [showPlanHub, setShowPlanHub] = useState(false);
    const [openCopyMenuId, setOpenCopyMenuId] = useState<string | number | null>(null);

    React.useEffect(() => {
        if (openCopyMenuId === null) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpenCopyMenuId(null);
        };
        const onDocClick = () => setOpenCopyMenuId(null);
        window.addEventListener('keydown', onKeyDown);
        document.addEventListener('click', onDocClick);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            document.removeEventListener('click', onDocClick);
        };
    }, [openCopyMenuId]);

    const stateLogs = (state as any).logs;
    const pastMesocycles = useMemo(
        () => extractPastMesocycles(stateLogs || [], activeMeso?.id, exercises || []),
        [stateLogs, activeMeso?.id, exercises]
    );

    if (!activeMeso) return null;

    const totalWeeks = activeMeso.targetWeeks || activeMeso.duration || 1;
    const weekPct = Math.min(100, Math.round((activeMeso.week / totalWeeks) * 100));
    const p = t.planActions;

    const navigateToBuilderWithDraft = (draft: MesocycleDraft, intent: 'builder' | 'scratch' | 'resume' | 'copy') => {
        saveMesocycleDraft(draft);
        setMesoEditorIntent(intent);
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('gainslab:navigate', { detail: { view: 'program' } }));
        } else {
            onEditProgram();
        }
    };

    return (
        <div className="space-y-4">
            {/* Header */}
            <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                    <p className="text-[10px] font-black uppercase tracking-[0.2em] text-primary-500">
                        {pickLang(lang, { es: 'GESTIÓN DE CICLO', en: 'CYCLE MANAGEMENT' })}
                    </p>
                    <h1 className="text-[22px] font-black uppercase tracking-tight text-white">
                        {pickLang(lang, { es: 'Mesociclos', en: 'Mesocycles' })}
                    </h1>
                </div>
                <button
                    type="button"
                    data-testid="mesos-new-cycle-btn"
                    onClick={() => setShowPlanHub(true)}
                    className="inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] bg-primary-500 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-zinc-950 shadow-sm transition-all hover:brightness-110 active:scale-95"
                >
                    <Icon name="Plus" size={15} strokeWidth={2.5} />
                    <span>{pickLang(lang, { es: 'Nuevo mesociclo', en: 'New mesocycle' })}</span>
                </button>
            </div>

            {/* Active Mesocycle Overview Card */}
            <div className="rounded-[6px] border border-border-subtle bg-surface-raised p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="inline-flex items-center gap-1 rounded-[4px] border border-primary-500/30 bg-primary-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-primary-400">
                                <span className="h-1.5 w-1.5 rounded-full bg-primary-400" />
                                {pickLang(lang, { es: 'ACTIVO', en: 'ACTIVE' })}
                            </span>
                            <span className="inline-flex items-center rounded-[4px] border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                                {pickLang(lang, {
                                    es: `SEMANA ${activeMeso.week} DE ${totalWeeks}`,
                                    en: `WEEK ${activeMeso.week} OF ${totalWeeks}`,
                                })}
                            </span>
                            {currentStage && (
                                <button
                                    type="button"
                                    data-testid="active-stage-badge"
                                    onClick={() => setShowMesoSettings(true)}
                                    className="inline-flex items-center rounded-[4px] border border-primary-500/30 bg-primary-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-400 hover:text-white transition-colors"
                                >
                                    {currentStage.label[lang]}
                                </button>
                            )}
                            {activeMeso.specializationBlock && (
                                <span
                                    data-testid="specialization-block-badge"
                                    className="inline-flex items-center rounded-[4px] border border-primary-500/30 bg-primary-500/10 px-2 py-0.5 text-[11px] font-black uppercase tracking-wider text-primary-300"
                                >
                                    {`Meso ${activeMeso.specializationBlock.currentMeso}/${activeMeso.specializationBlock.totalMesos}`}
                                </span>
                            )}
                            {activeMeso.isDeload && (
                                <span className="inline-flex items-center rounded-[4px] border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-400">
                                    DELOAD
                                </span>
                            )}
                        </div>
                        <h2 className="mt-2 text-[18px] font-black tracking-tight text-white truncate">
                            {activeMeso.name || p.activeFallback}
                        </h2>
                        <p className="mt-0.5 text-xs text-zinc-400">
                            {safeProgram.length} {h.daysWord} / {pickLang(lang, { es: 'semana', en: 'week' })} · {uniqueDaysDone.size}/{safeProgram.length} {pickLang(lang, { es: 'completados esta semana', en: 'completed this week' })}
                        </p>
                    </div>
                    <div className="relative shrink-0">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setOpenCopyMenuId(openCopyMenuId === 'active' ? null : 'active');
                            }}
                            aria-label={pickLang(lang, { es: 'Opciones del mesociclo', en: 'Mesocycle options' })}
                            className="flex h-8 w-8 items-center justify-center rounded-[4px] text-zinc-400 hover:bg-surface-elevated hover:text-white transition-colors"
                        >
                            <Icon name="MoreVertical" size={17} />
                        </button>
                        {openCopyMenuId === 'active' && (
                            <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-full mt-1 w-48 rounded-xl border border-border-subtle bg-surface-base p-1.5 shadow-2xl z-30"
                            >
                                <button
                                    type="button"
                                    data-testid="copy-active-meso-btn"
                                    onClick={() => {
                                        setOpenCopyMenuId(null);
                                        const draft = buildCopyFromActiveMeso(activeMeso, safeProgram, lang);
                                        navigateToBuilderWithDraft(draft, 'copy');
                                    }}
                                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-surface-raised hover:text-white"
                                >
                                    <Icon name="Copy" size={14} className="text-primary-400" />
                                    <span>{pickLang(lang, { es: 'Copiar mesociclo', en: 'Copy mesocycle' })}</span>
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* Macrocycle Phase Strip (RP 2.0 3/4-stage progression) */}
                {availableStages && availableStages.length > 1 && availableStages.some(s => s.rpPhase) && (
                    <div
                        data-testid="rp-macrocycle-strip"
                        className="grid gap-1.5"
                        style={{ gridTemplateColumns: `repeat(${availableStages.length}, minmax(0, 1fr))` }}
                    >
                        {availableStages.map((stage, idx) => {
                            const currIdx = currentStage ? availableStages.findIndex(s => s.id === currentStage.id) : 0;
                            const isDone = idx < currIdx;
                            const isCurr = idx === currIdx;
                            const shortTag = stage.rpPhase === 'metabolite'
                                ? 'Metab'
                                : stage.rpPhase === 'resensitization'
                                    ? 'Resen'
                                    : stage.rpPhase === 'hyp_2'
                                        ? 'Hyp 2'
                                        : 'Hyp 1';
                            return (
                                <button
                                    key={stage.id}
                                    type="button"
                                    onClick={() => setShowMesoSettings(true)}
                                    className={`rounded-[5px] border px-1.5 py-1.5 text-center transition-colors ${
                                        isCurr
                                            ? 'border-primary-500 bg-primary-500/15 text-white'
                                            : isDone
                                                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                                                : 'border-border-subtle bg-surface-base/70 text-zinc-400 hover:text-zinc-200'
                                    }`}
                                >
                                    <span className="block text-[10px] font-black uppercase tracking-wider">{`M${idx + 1}`}</span>
                                    <span className="block text-[9.5px] font-semibold opacity-80 truncate">
                                        {stage.defaultWeeks ? `${stage.defaultWeeks}w · ${shortTag}` : shortTag}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* Progress Bar & Week Switcher merged */}
                <div
                    data-testid="mesos-progress-and-weeks"
                    className="rounded-[6px] border border-border-subtle/80 bg-surface-base/60 p-3 space-y-2.5"
                >
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-zinc-400">
                            <span>{pickLang(lang, { es: 'Progreso y semana activa', en: 'Progress & active week' })}</span>
                            <span className="text-primary-400 tabular-nums">{weekPct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
                            <div
                                className="h-full rounded-full bg-primary-500 transition-all duration-300"
                                style={{ width: `${weekPct}%` }}
                            />
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                        {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((wNum) => {
                            const isCurrent = wNum === activeMeso.week;
                            const isAutoDeloadWeek = !activeMeso.programSystem && isRpAutoDeloadWeek(wNum, totalWeeks, activeMeso.rpPhase);
                            return (
                                <button
                                    key={wNum}
                                    type="button"
                                    onClick={() => {
                                        triggerHaptic('light');
                                        if (!isAutoDeloadWeek && activeMeso.condensedDeload && activeMeso.preDeloadProgram?.length) {
                                            setProgram(activeMeso.preDeloadProgram);
                                        }
                                        setActiveMeso(prev => (prev ? {
                                            ...prev,
                                            week: wNum,
                                            isDeload: isAutoDeloadWeek,
                                            condensedDeload: isAutoDeloadWeek ? prev.condensedDeload : false,
                                        } : prev));
                                    }}
                                    className={`flex h-8 min-w-[38px] px-2.5 items-center justify-center rounded-[4px] text-xs font-bold transition-all ${
                                        isCurrent
                                            ? isAutoDeloadWeek
                                                ? 'bg-amber-400 text-zinc-950 font-black'
                                                : 'bg-primary-500 text-zinc-950 font-black'
                                            : isAutoDeloadWeek
                                                ? 'border border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                                                : 'border border-border-subtle bg-surface-raised text-zinc-400 hover:text-white'
                                    }`}
                                >
                                    <span>{`W${wNum}`}</span>
                                    {isAutoDeloadWeek && (
                                        <span aria-label="Deload" className="ml-0.5 text-[10px] opacity-80">
                                            ·DL
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {activeMeso.isDeload && safeProgram.length >= 4 && !activeMeso.condensedDeload && (
                        <div
                            data-testid="condense-deload-card"
                            className="flex items-center justify-between gap-3 rounded-[6px] border border-amber-500/30 bg-amber-500/10 px-3 py-2"
                        >
                            <div className="min-w-0">
                                <p className="text-xs font-extrabold text-amber-300">
                                    {pickLang(lang, { es: 'Deload condensado disponible', en: 'Condensed deload available' })}
                                </p>
                                <p className="text-xs text-zinc-300">
                                    {pickLang(lang, {
                                        es: `Fusiona tus ${safeProgram.length} días a la mitad para ganar días libres.`,
                                        en: `Merge your ${safeProgram.length} days in half to earn extra rest days.`,
                                    })}
                                </p>
                            </div>
                            <button
                                type="button"
                                data-testid="condense-deload-btn"
                                onClick={() => {
                                    triggerHaptic('medium');
                                    const snapshot = activeMeso.preDeloadProgram?.length ? activeMeso.preDeloadProgram : safeProgram;
                                    setProgram(condenseDeloadDays(safeProgram));
                                    setActiveMeso(prev => (prev ? { ...prev, condensedDeload: true, preDeloadProgram: snapshot } : prev));
                                }}
                                className="shrink-0 min-h-9 rounded-[6px] bg-amber-400 px-3 text-xs font-black uppercase tracking-wider text-zinc-950 hover:brightness-110 active:scale-95 transition-all"
                            >
                                {pickLang(lang, {
                                    es: `Condensar (${safeProgram.length}d → ${Math.ceil(safeProgram.length / 2)}d)`,
                                    en: `Condense (${safeProgram.length}d → ${Math.ceil(safeProgram.length / 2)}d)`,
                                })}
                            </button>
                        </div>
                    )}
                </div>

                {/* Management Actions Grid */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                        type="button"
                        onClick={onEditProgram}
                        className="flex items-center gap-2.5 rounded-[6px] border border-border-subtle bg-surface-base px-3 py-2.5 text-left hover:border-zinc-600 active:scale-[0.98] transition-all"
                    >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-primary-500/10 text-primary-400">
                            <Icon name="Edit" size={16} />
                        </div>
                        <div className="min-w-0">
                            <span className="block text-xs font-bold text-white truncate">
                                {pickLang(lang, { es: 'Editar rutina', en: 'Edit routine' })}
                            </span>
                            <span className="block text-[10px] text-zinc-400 truncate">
                                {pickLang(lang, { es: 'Días y ejercicios', en: 'Days & exercises' })}
                            </span>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setShowMesoSettings(true)}
                        className="flex items-center gap-2.5 rounded-[6px] border border-border-subtle bg-surface-base px-3 py-2.5 text-left hover:border-zinc-600 active:scale-[0.98] transition-all"
                    >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] bg-primary-500/10 text-primary-400">
                            <Icon name="Settings" size={16} />
                        </div>
                        <div className="min-w-0">
                            <span className="block text-xs font-bold text-white truncate">
                                {pickLang(lang, { es: 'Ajustes del ciclo', en: 'Cycle settings' })}
                            </span>
                            <span className="block text-[10px] text-zinc-400 truncate">
                                {pickLang(lang, { es: 'Semanas y descarga', en: 'Weeks & deload' })}
                            </span>
                        </div>
                    </button>
                </div>

                {kongBlock && (
                    <button
                        type="button"
                        onClick={() => setShowKongHub(true)}
                        className="flex w-full items-center justify-between rounded-[6px] border border-primary-500/30 bg-primary-500/10 px-3 py-2.5 text-left transition-colors hover:bg-primary-500/15"
                    >
                        <div className="flex items-center gap-2">
                            <Icon name="Zap" size={15} className="text-primary-400" />
                            <span className="text-xs font-extrabold uppercase tracking-wider text-primary-300">
                                {`KONG · ${pickLang(lang, { es: 'Bloque', en: 'Block' })} ${kongBlock.block.number}`}
                            </span>
                        </div>
                        <Icon name="ChevronRight" size={15} className="text-primary-400" />
                    </button>
                )}
            </div>

            {/* Routine Breakdown by Day */}
            <div className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                    <h3 className="text-xs font-black uppercase tracking-wider text-zinc-400">
                        {pickLang(lang, { es: 'Estructura semanal', en: 'Weekly structure' })}
                    </h3>
                    <span className="text-[11px] font-semibold text-zinc-400">
                        {safeProgram.length} {h.daysWord}
                    </span>
                </div>

                <div className="space-y-2">
                    {safeProgram.map((day, idx) => {
                        const isExpanded = expandedDayIdx === idx;
                        const isDone = uniqueDaysDone.has(idx);
                        const slots = day.slots || [];
                        const totalSets = slots.reduce((sum: number, slot: any) => sum + (slot.setTarget || 3), 0);
                        const dayName = String(getTranslated(day.dayName, lang));

                        return (
                            <div
                                key={idx}
                                className="overflow-hidden rounded-[6px] border border-border-subtle bg-surface-raised"
                            >
                                <div className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-surface-elevated/50 transition-colors">
                                    <button
                                        type="button"
                                        onClick={() => setExpandedDayIdx(isExpanded ? null : idx)}
                                        className="flex items-center gap-3 min-w-0 flex-1 text-left"
                                    >
                                        <span
                                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] text-xs font-black ${
                                                isDone
                                                    ? 'bg-primary-500/15 text-primary-400'
                                                    : 'bg-surface-base border border-border-subtle text-zinc-300'
                                            }`}
                                        >
                                            {isDone ? <Icon name="Check" size={14} strokeWidth={3} /> : idx + 1}
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <span className="block text-sm font-bold text-white truncate">{dayName}</span>
                                            <span className="block text-xs text-zinc-400">
                                                {slots.length} {h.exercisesLower} · {totalSets} {h.setsLower}
                                            </span>
                                        </div>
                                    </button>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => startSession(idx)}
                                            className="inline-flex items-center gap-1.5 rounded-[4px] bg-primary-500/15 border border-primary-500/30 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-primary-400 hover:bg-primary-500/25 transition-colors"
                                        >
                                            <Icon name="Play" size={11} />
                                            <span>{pickLang(lang, { es: 'Entrenar', en: 'Train' })}</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setExpandedDayIdx(isExpanded ? null : idx)}
                                            aria-label={pickLang(lang, { es: 'Mostrar u ocultar ejercicios', en: 'Toggle exercises' })}
                                            className="flex h-7 w-7 items-center justify-center rounded-[4px] text-zinc-400 hover:text-white"
                                        >
                                            <Icon name={isExpanded ? 'ChevronUp' : 'ChevronDown'} size={16} />
                                        </button>
                                    </div>
                                </div>

                                {isExpanded && (
                                    <div className="border-t border-border-subtle bg-surface-base/60 px-4 py-3 space-y-2">
                                        {slots.map((slot: any, sIdx: number) => {
                                            const exDef = (exercises || []).find((e: any) => e.id === slot.exerciseId);
                                            const exName = exDef
                                                ? String(getTranslated(exDef.name, lang))
                                                : (slot.exerciseId || pickLang(lang, { es: 'Ejercicio sin asignar', en: 'Unassigned exercise' }));
                                            return (
                                                <div
                                                    key={slot.id || sIdx}
                                                    data-testid={`mesos-slot-row-${idx}-${sIdx}`}
                                                    className="flex items-center justify-between gap-2 rounded-[4px] border border-border-subtle/70 bg-surface-raised px-3 py-2"
                                                >
                                                    <div className="flex items-center gap-2 min-w-0 flex-1">
                                                        <MuscleTag
                                                            label={resolveMuscleLabel(slot.muscle, lang)}
                                                            muscle={slot.muscle}
                                                            priority={activeMeso.musclePriorities?.[slot.muscle]}
                                                        />
                                                        <p className="text-xs font-bold text-white truncate">
                                                            {exName}
                                                        </p>
                                                    </div>
                                                    <span className="shrink-0 rounded-[4px] border border-border-subtle bg-surface-base px-2 py-0.5 text-[11px] font-mono font-bold text-zinc-300 tabular-nums">
                                                        {slot.setTarget || 3}{slot.reps ? ` × ${slot.reps}` : ` ${h.setsLower}`}
                                                    </span>
                                                </div>
                                            );
                                        })}

                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* Previous Mesocycles (Copy Previous Mesocycle - Video #6) */}
            {pastMesocycles.length > 0 && (
                <div className="space-y-2 pt-1" data-testid="past-mesocycles-list">
                    <h3 className="text-xs font-black uppercase tracking-wider text-zinc-400 px-0.5">
                        {pickLang(lang, { es: 'Mesociclos anteriores', en: 'Previous mesocycles' })}
                    </h3>
                    <div className="space-y-2">
                        {pastMesocycles.slice(0, 6).map((pm) => (
                            <div
                                key={pm.mesoId}
                                className="flex items-center justify-between gap-3 rounded-[6px] border border-border-subtle bg-surface-raised px-3.5 py-2.5"
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="text-sm font-bold text-white truncate">{pm.name}</div>
                                    <div className="text-xs text-zinc-400 mt-0.5">
                                        {pm.weeksLogged} {pickLang(lang, { es: pm.weeksLogged === 1 ? 'semana' : 'semanas', en: pm.weeksLogged === 1 ? 'week' : 'weeks' })} · {pm.sessionsCount} {pickLang(lang, { es: 'sesiones', en: 'sessions' })} · {pm.days.length} {h.daysWord}
                                    </div>
                                </div>
                                <div className="relative shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setOpenCopyMenuId(openCopyMenuId === pm.mesoId ? null : pm.mesoId)}
                                        aria-label={pickLang(lang, { es: 'Copiar mesociclo', en: 'Copy mesocycle' })}
                                        className="flex h-8 w-8 items-center justify-center rounded-[4px] text-zinc-400 hover:bg-surface-elevated hover:text-white transition-colors"
                                    >
                                        <Icon name="MoreVertical" size={16} />
                                    </button>
                                    {openCopyMenuId === pm.mesoId && (
                                        <div className="absolute right-0 top-full mt-1 w-44 rounded-xl border border-border-subtle bg-surface-base p-1.5 shadow-2xl z-30">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setOpenCopyMenuId(null);
                                                    const prefix = pickLang(lang, { es: 'Copia de', en: 'Copy of' });
                                                    const draft = buildMesoDraftFromProgram(`${prefix} ${pm.name}`, pm.days, Math.max(4, Math.min(8, pm.weeksLogged || 5)));
                                                    navigateToBuilderWithDraft(draft, 'copy');
                                                }}
                                                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-zinc-200 hover:bg-surface-raised hover:text-white"
                                            >
                                                <Icon name="Copy" size={14} className="text-primary-400" />
                                                <span>{pickLang(lang, { es: 'Copiar', en: 'Copy' })}</span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Safe cycle-completion bar */}
            <div
                data-testid="mesos-finish-cycle-bar"
                className="flex items-center justify-between gap-3 rounded-[6px] border border-red-500/25 bg-red-500/5 px-3.5 py-2.5"
            >
                <span className="text-xs font-medium text-zinc-300">
                    {pickLang(lang, {
                        es: '¿Quieres dar por finalizado el mesociclo actual?',
                        en: 'Want to finish the current mesocycle?',
                    })}
                </span>
                <button
                    type="button"
                    onClick={() => setShowCompleteModal('meso')}
                    className="shrink-0 rounded-[4px] border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-red-400 hover:bg-red-500/20 transition-colors"
                >
                    {t.finishCycle}
                </button>
            </div>

            {showPlanHub && (
                <Suspense fallback={null}>
                    <PlanMesocycleHubSheet
                        open={showPlanHub}
                        onOpenChange={setShowPlanHub}
                        lang={lang}
                        onResumeDraft={(draft) => navigateToBuilderWithDraft(draft, 'resume')}
                        onStartTemplate={() => {
                            if (typeof window !== 'undefined') {
                                window.dispatchEvent(new CustomEvent('gainslab:navigate', { detail: { view: 'templates' } }));
                            }
                        }}
                        onStartMesoBuilder={() => {
                            const draft = buildMesoDraftFromProgram(
                                pickLang(lang, { es: 'Mesociclo Personalizado', en: 'Custom Mesocycle' }),
                                createDefaultMesoBuilderDays(lang),
                                5,
                            );
                            navigateToBuilderWithDraft(draft, 'builder');
                        }}
                        onStartScratch={() => {
                            clearMesocycleDraft();
                            const draft = buildMesoDraftFromProgram(
                                pickLang(lang, { es: 'Mesociclo Desde Cero', en: 'Scratch Mesocycle' }),
                                [{ id: `d_${Date.now()}`, dayName: { en: 'Day 1', es: 'Día 1' }, slots: [] }],
                                5,
                            );
                            navigateToBuilderWithDraft(draft, 'scratch');
                        }}
                    />
                </Suspense>
            )}
        </div>
    );
};
