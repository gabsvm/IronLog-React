import React from 'react';
import { Icon } from '../components/ui/Icon';
import { useExercisesViewState, type ExercisesViewProps } from './exercises/useExercisesViewState';
import { ExercisesListMode } from './exercises/ExercisesListMode';
import { ExercisesEditMode } from './exercises/ExercisesEditMode';
import { ExercisesDialogs } from './exercises/ExercisesDialogs';

// T2: state lives in views/exercises/useExercisesViewState; render blocks in views/exercises/.
export type { ExercisesViewProps } from './exercises/useExercisesViewState';

export const ExercisesView: React.FC<ExercisesViewProps> = (props) => {
    const state = useExercisesViewState(props);
    const { t, ev, mode, setMode } = state;

    return (
        <div className="flex h-full flex-col bg-surface-app text-[rgb(var(--text-primary))]">
            {/* Header */}
            <div className="z-10 flex min-h-14 shrink-0 items-center justify-between border-b border-border-subtle bg-surface-base/95 px-4 backdrop-blur-md">
                {mode === 'create' ? (
                    <>
                        <button
                            type="button"
                            onClick={() => setMode('list')}
                            className="flex min-h-9 items-center gap-1.5 rounded-[8px] px-2.5 py-1 text-secondary hover:text-[rgb(var(--text-primary))] hover:bg-surface-raised transition-colors"
                            aria-label={t.back}
                        >
                            <Icon name="ChevronLeft" size={18} strokeWidth={1.75} />
                            <span className="font-medium text-xs">{t.back}</span>
                        </button>
                        <h1 className="text-[18px] font-semibold tracking-[-0.01em] text-[rgb(var(--text-primary))]">{ev.createEx}</h1>
                        <div className="w-16" />
                    </>
                ) : (
                    <>
                        <div className="flex items-baseline gap-2 min-w-0">
                            <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-[rgb(var(--text-primary))] truncate">
                                {t.nav?.exercises || t.manageEx}
                            </h1>
                            <span
                                data-testid="exercises-count-badge"
                                className="font-mono text-[13px] font-medium text-muted tabular-nums"
                            >
                                {state.filteredExercises.length}
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setMode('create')}
                            className="inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[8px] bg-primary-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-primary-400 active:scale-[0.98]"
                            aria-label={ev.createEx}
                        >
                            <Icon name="Plus" size={15} strokeWidth={2} />
                            <span>{ev.createEx}</span>
                        </button>
                    </>
                )}
            </div>

            {mode === 'list' ? (
                <ExercisesListMode state={state} />
            ) : (
                <ExercisesEditMode state={state} />
            )}

            <ExercisesDialogs state={state} />
        </div>
    );
};
