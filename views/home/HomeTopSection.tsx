// S6: banner, plan header and day selector, moved verbatim from views/HomeViewImpl.tsx.
import React from 'react';
import { pickLang } from '../../utils/i18n';
import { Icon } from '../../components/ui/Icon';
import { triggerHaptic } from '../../utils/audio';
import { BackupReminderBanner } from '../../components/home/BackupReminderBanner';
import { getTranslated } from '../../utils';
import { isRpAutoDeloadWeek } from '../../utils/rpAutoregulation';
import type { HomeViewState } from './useHomeViewState';

export const HomeTopSection: React.FC<{ state: HomeViewState }> = ({ state }) => {
    const {
        uniqueDaysDone, activeMeso, setActiveMeso, setProgram, t, h, lang, kongBlock, isPro,
        checkPro, setShowPlanActions, setShowGuidelines, setShowKongHub, setShowMesoSettings,
        currentGuidelineImages, currentGuideId, hasGuidelines, currentStage, safeProgram, selectedDayIdx
    } = state;
    const showGuideBtn = Boolean(
        hasGuidelines || currentGuideId || (currentGuidelineImages && currentGuidelineImages.length > 0),
    );

    if (!activeMeso) return null;
    const totalWeeks = activeMeso.targetWeeks || activeMeso.duration || 1;
    const selectWeek = (targetWeek: number) => {
        const clamped = Math.min(totalWeeks, Math.max(1, targetWeek));
        if (clamped === activeMeso.week) return;
        triggerHaptic('light');
        const leavingCondensedDeload = Boolean(
            activeMeso.isDeload && activeMeso.condensedDeload && activeMeso.preDeloadProgram && clamped < totalWeeks
        );
        const restoredProgram = leavingCondensedDeload ? activeMeso.preDeloadProgram! : undefined;
        if (restoredProgram) {
            setProgram(restoredProgram);
        }
        const restoredPlan = restoredProgram
            ? restoredProgram.map(day => (day.slots || []).map(slot => slot.exerciseId || null))
            : undefined;
        setActiveMeso(prev => (prev ? {
            ...prev,
            week: clamped,
            isDeload: totalWeeks > 1 ? (prev.rpPhase ? isRpAutoDeloadWeek(clamped, totalWeeks, prev.rpPhase) : clamped === totalWeeks) : prev.isDeload,
            ...(restoredPlan ? { plan: restoredPlan } : {}),
            ...(leavingCondensedDeload ? { condensedDeload: false, preDeloadProgram: undefined } : {}),
        } : prev));
    };
    const goWeek = (delta: number) => selectWeek(activeMeso.week + delta);

    const firstIncompleteDayIdx = safeProgram.findIndex((_, idx) => !uniqueDaysDone.has(idx));
    const effectiveDayIdx = selectedDayIdx >= 0 ? selectedDayIdx : (firstIncompleteDayIdx >= 0 ? firstIncompleteDayIdx : 0);
    const dayName = safeProgram[effectiveDayIdx] ? String(getTranslated(safeProgram[effectiveDayIdx].dayName, lang)) : '';
    const mesoTitle = activeMeso.name || (activeMeso as any).title || '';

    return (
        <>
            <BackupReminderBanner />

            {/* 1. Week · Day Header Block */}
            <div data-testid="home-hub-header" className={`flex items-start justify-between gap-3 pt-1 ${kongBlock ? 'kong-home-header' : ''}`}>
                <div className="min-w-0 flex-1">
                    <div className="flex items-baseline">
                        <span className="text-[20px] font-semibold tracking-[-0.015em] text-[rgb(var(--text-primary))] tabular-nums">
                            {pickLang(lang, { es: 'Semana', en: 'Week' })} {activeMeso.week}
                        </span>
                        <span className="mx-1.5 text-[17px] text-muted" aria-hidden="true">·</span>
                        <span className="text-[20px] font-medium tracking-[-0.01em] text-secondary tabular-nums">
                            {pickLang(lang, { es: 'Día', en: 'Day' })} {effectiveDayIdx + 1}
                        </span>
                    </div>
                    <div data-testid="home-hub-subtitle" className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted truncate">
                        <span className="font-medium text-[rgb(var(--text-primary))] truncate">{dayName}</span>
                        {mesoTitle && (
                            <>
                                <span className="text-zinc-600 shrink-0">·</span>
                                <span className="truncate">{mesoTitle}</span>
                            </>
                        )}
                    </div>
                    {(kongBlock || currentStage || showGuideBtn) && (
                        <div className="flex items-center gap-2 mt-2 flex-wrap">
                            {currentStage && (
                                <button
                                    type="button"
                                    data-testid="active-stage-badge"
                                    onClick={() => setShowMesoSettings(true)}
                                    className="rounded-[6px] bg-surface-elevated px-2 py-0.5 text-[12px] font-medium text-[rgb(var(--text-primary))] border border-border-subtle hover:border-border-strong transition-colors"
                                >
                                    {currentStage.label[lang]}
                                </button>
                            )}
                            {kongBlock && (
                                <button
                                    type="button"
                                    onClick={() => setShowKongHub(true)}
                                    className="rounded-[6px] bg-surface-elevated px-2 py-0.5 text-[12px] font-medium text-[rgb(var(--text-primary))] border border-border-subtle"
                                >
                                    {`KONG · B${kongBlock.block.number}`}
                                </button>
                            )}
                            {showGuideBtn && (
                                <button
                                    id="tut-guidelines"
                                    type="button"
                                    onClick={() => checkPro("Guidelines") && setShowGuidelines(true)}
                                    className="text-[12px] font-medium px-2 py-0.5 rounded-[6px] bg-surface-elevated text-secondary border border-border-subtle hover:text-[rgb(var(--text-primary))] transition-colors flex items-center gap-1.5 active:scale-[0.98]"
                                >
                                    <Icon name="BookOpen" size={13} strokeWidth={1.75} /> {pickLang(lang, { en: 'Guide', es: 'Guía' })} {!isPro && <Icon name="Lock" size={10} className="text-muted ml-0.5" />}
                                </button>
                            )}
                        </div>
                    )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                    <button
                        id="tut-settings-btn"
                        type="button"
                        onClick={() => setShowPlanActions(true)}
                        className="relative flex h-8 w-8 items-center justify-center rounded-[8px] text-secondary hover:text-[rgb(var(--text-primary))] hover:bg-surface-raised active:scale-[0.98] transition-colors"
                        aria-label={h.planOptions}
                        title={h.planOptions}
                    >
                        <Icon name="MoreHorizontal" size={18} strokeWidth={1.75} />
                    </button>
                </div>
            </div>

            {/* 2. Week selector (prev/next + deload) */}
            <div data-testid="home-week-selector" className="flex items-center justify-between gap-2 rounded-[12px] border border-border-subtle bg-surface-raised p-1.5">
                <button
                    type="button"
                    onClick={() => goWeek(-1)}
                    disabled={activeMeso.week <= 1}
                    aria-label={pickLang(lang, { en: 'Previous week', es: 'Semana anterior' })}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-secondary transition-colors hover:text-[rgb(var(--text-primary))] active:bg-surface-elevated disabled:opacity-30"
                >
                    <Icon name="ChevronLeft" size={18} strokeWidth={1.75} />
                </button>
                <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto py-0.5 scrollbar-none">
                    {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((wNum) => {
                        const isCurrent = wNum === activeMeso.week;
                        return (
                            <button
                                key={wNum}
                                type="button"
                                onClick={() => selectWeek(wNum)}
                                className={`flex h-9 min-w-[34px] px-2.5 items-center justify-center rounded-[8px] text-xs tabular-nums transition-colors ${
                                    isCurrent
                                        ? 'bg-primary-500 text-zinc-950 font-semibold'
                                        : 'border border-border-subtle bg-surface-elevated text-secondary font-medium hover:text-[rgb(var(--text-primary))]'
                                }`}
                            >
                                W{wNum}
                            </button>
                        );
                    })}
                    {activeMeso.isDeload && (
                        <span className="rounded-[6px] border border-sky-500/30 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-300">
                            Deload
                        </span>
                    )}
                </div>
                <button
                    type="button"
                    onClick={() => goWeek(1)}
                    disabled={activeMeso.week >= totalWeeks}
                    aria-label={pickLang(lang, { en: 'Next week', es: 'Semana siguiente' })}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-secondary transition-colors hover:text-[rgb(var(--text-primary))] active:bg-surface-elevated disabled:opacity-30"
                >
                    <Icon name="ChevronRight" size={18} strokeWidth={1.75} />
                </button>
            </div>
        </>
    );
};
