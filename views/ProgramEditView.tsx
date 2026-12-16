import React from 'react';
import { TRANSLATIONS } from '../constants';
import { Icon } from '../components/ui/Icon';
import { Button } from '../components/ui/Button';
import { MuscleTag } from '../components/ui/MuscleTag';
import { pickLang } from '../utils/i18n';
import { resolveMuscleLabel } from '../utils/muscle';
import type { MusclePriorityLevel } from '../types';
import { useProgramEditState, type ProgramEditViewProps } from './programEdit/useProgramEditState';
import { ProgramEditDays } from './programEdit/ProgramEditDays';
import { ProgramEditDialogs } from './programEdit/ProgramEditDialogs';

// T2: state lives in views/programEdit/useProgramEditState; render blocks in views/programEdit/.
export type { ProgramEditViewProps } from './programEdit/useProgramEditState';

const PRIORITIES: MusclePriorityLevel[] = ['emphasize', 'grow', 'maintain'];

export const ProgramEditView: React.FC<ProgramEditViewProps> = (props) => {
    const state = useProgramEditState(props);
    const {
        onBack, lang, t, isStructuredKong, isEditingActiveRoutine, saveStatus,
        showPrioritiesStep, setShowPrioritiesStep, musclePriorities, handleSetMusclePriority, priorityCounts,
        reduceSynergists, setReduceSynergists, handleApplyPrioritiesToSplit,
    } = state;

    if (isStructuredKong) {
        return (
            <div className="flex h-full flex-col bg-surface-app text-white">
                <div className="flex min-h-14 pt-safe shrink-0 items-center border-b border-border-subtle px-4">
                    <button onClick={onBack} className="flex min-h-11 items-center gap-2 text-sm font-medium text-zinc-400 hover:text-white transition-colors" aria-label={t.back}>
                        <Icon name="ChevronLeft" size={20} strokeWidth={1.75} /> {t.back}
                    </button>
                </div>
                <div className="flex flex-1 items-center justify-center p-6">
                    <div className="w-full max-w-sm rounded-[12px] border border-border-subtle bg-surface-raised p-6 text-center">
                        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-[10px] bg-primary-500/12 border border-primary-500/25 text-primary-400">
                            <Icon name="Lock" size={22} strokeWidth={1.75} />
                        </div>
                        <p className="mt-5 text-xs font-semibold text-primary-400">Kong</p>
                        <h1 className="mt-1.5 text-xl font-semibold text-white">{TRANSLATIONS[lang].copy.programEdit.structuredProgram}</h1>
                        <p className="mt-3 text-sm leading-6 text-zinc-400">
                            {TRANSLATIONS[lang].copy.programEdit.theOfficialKongDefinition}
                        </p>
                        <Button onClick={onBack} fullWidth className="mt-6 rounded-[10px]">
                            {TRANSLATIONS[lang].copy.programEdit.backToPlan}
                        </Button>
                    </div>
                </div>
            </div>
        );
    }

    const totalDays = state.program.length;
    const totalSets = state.program.reduce(
        (acc, d) => acc + (d.slots || []).reduce((sAcc, sl) => sAcc + (Number(sl.setTarget) || 0), 0),
        0
    );

    return (
        <div className="relative flex h-full flex-col bg-surface-app text-white">
            {/* Header */}
            <header className="z-10 flex min-h-14 shrink-0 items-center justify-between border-b border-border-subtle bg-surface-app px-4 pt-safe">
                <button
                    onClick={onBack}
                    className="flex items-center gap-1 text-sm font-medium text-zinc-400 hover:text-white transition-colors"
                    aria-label={t.back}
                >
                    <Icon name="ChevronLeft" size={20} strokeWidth={1.75} />
                    <span>{t.back}</span>
                </button>

                <h1 className="font-semibold text-sm text-white truncate max-w-[200px]">
                    {isEditingActiveRoutine
                        ? TRANSLATIONS[lang].copy.programEdit.editActiveRoutine
                        : TRANSLATIONS[lang].copy.programEdit.newRoutine}
                </h1>

                <div className="flex items-center gap-2">
                    {isEditingActiveRoutine ? (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-surface-raised border border-border-subtle text-zinc-300 text-xs font-medium">
                            <Icon name="Check" size={12} strokeWidth={2} className="text-primary-500" />
                            <span>{saveStatus === 'saved' ? TRANSLATIONS[lang].copy.programEdit.saved : TRANSLATIONS[lang].copy.programEdit.saving}</span>
                        </div>
                    ) : (
                        <div
                            data-testid="program-edit-summary-badge"
                            className="flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-surface-raised border border-border-subtle text-zinc-300 text-[11px] font-medium tabular-nums"
                        >
                            <span>
                                {totalDays} {pickLang(lang, { es: totalDays === 1 ? 'día' : 'días', en: totalDays === 1 ? 'day' : 'days' })} · {totalSets} {pickLang(lang, { es: 'series', en: 'sets' })}
                            </span>
                        </div>
                    )}
                </div>
            </header>

            {!isEditingActiveRoutine && showPrioritiesStep ? (
                <div className="flex-1 flex flex-col overflow-hidden" data-testid="meso-builder-priorities-step">
                    <div className="px-4 py-3 border-b border-border-subtle bg-surface-raised/60">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm font-semibold text-white">
                                {pickLang(lang, { es: 'Prioridades musculares', en: 'Muscle group priorities' })}
                            </h2>
                            <div className="flex items-center gap-1.5 text-[11px] font-medium">
                                <span className="rounded-[6px] bg-surface-elevated border border-border-subtle px-2 py-0.5 text-zinc-200 tabular-nums">
                                    {pickLang(lang, { es: 'Enfatizar', en: 'Emphasize' })} · {priorityCounts.emphasize}
                                </span>
                                <span className="rounded-[6px] bg-surface-elevated border border-border-subtle px-2 py-0.5 text-zinc-200 tabular-nums">
                                    {pickLang(lang, { es: 'Crecer', en: 'Grow' })} · {priorityCounts.grow}
                                </span>
                                <span className="rounded-[6px] bg-surface-elevated border border-border-subtle px-2 py-0.5 text-zinc-400 tabular-nums">
                                    {pickLang(lang, { es: 'Mantener', en: 'Maintain' })} · {priorityCounts.maintain}
                                </span>
                            </div>
                        </div>
                        <p className="mt-1 text-xs text-zinc-400">
                            {pickLang(lang, {
                                es: 'Elige dónde concentrar más volumen semanal antes de editar cada día.',
                                en: 'Choose where to bias weekly set volume before editing each day.',
                            })}
                        </p>
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 space-y-2.5 scroll-container">
                        {priorityCounts.muscles.map((muscle) => {
                            const current: MusclePriorityLevel = musclePriorities[muscle] || 'grow';
                            return (
                                <div
                                    key={muscle}
                                    className="rounded-[12px] border border-border-subtle bg-surface-raised p-3.5 space-y-2.5"
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="text-sm font-semibold text-white">{resolveMuscleLabel(muscle, lang)}</span>
                                        <MuscleTag
                                            label={
                                                current === 'emphasize' ? pickLang(lang, { es: 'Enfatizar', en: 'Emphasize' })
                                                : current === 'maintain' ? pickLang(lang, { es: 'Mantener', en: 'Maintain' })
                                                : pickLang(lang, { es: 'Crecer', en: 'Grow' })
                                            }
                                            muscle={muscle}
                                            priority={current}
                                        />
                                    </div>
                                    <div className="grid grid-cols-3 gap-1.5">
                                        {PRIORITIES.map((lvl) => (
                                            <button
                                                key={lvl}
                                                type="button"
                                                onClick={() => handleSetMusclePriority(muscle, lvl)}
                                                className={`rounded-[8px] py-1.5 text-xs font-semibold transition-colors border ${
                                                    current === lvl
                                                        ? 'bg-primary-500 text-zinc-950 border-primary-500'
                                                        : 'bg-surface-base border-border-subtle text-zinc-400 hover:text-white'
                                                }`}
                                            >
                                                {lvl === 'emphasize' ? pickLang(lang, { es: 'Enfatizar', en: 'Emphasize' })
                                                    : lvl === 'maintain' ? pickLang(lang, { es: 'Mantener', en: 'Maintain' })
                                                    : pickLang(lang, { es: 'Crecer', en: 'Grow' })}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="shrink-0 border-t border-border-subtle bg-surface-app p-4 pb-safe space-y-2.5">
                        <label className="flex items-center justify-between gap-3 rounded-[8px] border border-border-subtle bg-surface-raised px-3 py-2 cursor-pointer">
                            <span className="text-xs font-medium text-zinc-200">
                                {pickLang(lang, {
                                    es: 'Reducir sinergistas automáticamente (pasa auxiliares a Mantener)',
                                    en: 'Auto-reduce synergists (shift helper muscles to Maintain)',
                                })}
                            </span>
                            <input
                                type="checkbox"
                                checked={reduceSynergists}
                                onChange={(e) => setReduceSynergists(e.target.checked)}
                                className="h-4 w-4 accent-primary-500 rounded"
                            />
                        </label>
                        <div className="flex gap-2">
                            <Button
                                variant="secondary"
                                fullWidth
                                className="rounded-[10px]"
                                onClick={() => {
                                    handleApplyPrioritiesToSplit();
                                    setShowPrioritiesStep(false);
                                }}
                            >
                                {pickLang(lang, { es: 'Aplicar prioridades y orden', en: 'Apply priorities & order' })}
                            </Button>
                            <Button fullWidth className="rounded-[10px]" onClick={() => setShowPrioritiesStep(false)}>
                                {pickLang(lang, { es: 'Continuar al editor de días', en: 'Continue to day editor' })}
                            </Button>
                        </div>
                    </div>
                </div>
            ) : (
                <ProgramEditDays state={state} />
            )}

            <ProgramEditDialogs state={state} />
        </div>
    );
};
