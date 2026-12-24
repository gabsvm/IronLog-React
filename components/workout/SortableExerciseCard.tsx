import React, { useMemo } from 'react';
import type { Log } from '../../types';
import { getExerciseHistorySummary } from '../../utils/exerciseHistoryIndex';
import { SortableExerciseCard as SortableExerciseCardImpl } from './SortableExerciseCardImpl';

type SortableExerciseCardProps = React.ComponentProps<typeof SortableExerciseCardImpl>;

const EMPTY_LOGS: Log[] = [];

/**
 * Performance wrapper around the current card implementation.
 *
 * Looks up the WeakMap-cached ExerciseHistorySummary ONCE per card and passes
 * it directly (avoiding synthetic Log allocations and duplicate scans).
 */
export const SortableExerciseCard = React.memo((props: SortableExerciseCardProps) => {
    // NOTE: the library arrives as a prop (not via useApp) so AppContext
    // updates cannot pierce this memo and re-render every card (R1).
    const { logs, exercise, library } = props;

    const programTargetSummary = useMemo(() => {
        if (!exercise?.programSlotId || !Array.isArray(exercise.sets) || exercise.sets.length === 0) return null;
        const prescribed = exercise.sets.map(set => set.prescribedReps);
        if (prescribed.some(value => value == null)) return null;
        const labels = prescribed.map(value => value === 'FAILURE' ? 'F' : String(value));
        return labels.every(label => label === labels[0])
            ? `${labels.length}×${labels[0]}`
            : labels.join('·');
    }, [exercise?.programSlotId, exercise?.sets]);

    const historySummary = useMemo(() => {
        if (!Array.isArray(logs) || logs.length === 0 || exercise?.id == null) return null;
        return getExerciseHistorySummary(logs, String(exercise.id), undefined, library);
    }, [logs, library, exercise.id]);

    const displayExercise = useMemo(
        () => programTargetSummary ? { ...exercise, targetReps: programTargetSummary } : exercise,
        [exercise, programTargetSummary],
    );

    const previousSets = historySummary?.latestWorkingSets ?? null;

    return (
        <SortableExerciseCardImpl
            {...props}
            exercise={displayExercise}
            logs={EMPTY_LOGS}
            historySummary={historySummary}
            previousSets={previousSets}
        />
    );
});
