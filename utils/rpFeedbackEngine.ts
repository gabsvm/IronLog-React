import type {
    ActiveSession,
    ExerciseDef,
    FeedbackEntry,
    Log,
    MesoCycle,
    MuscleGroup,
    ProgramDay,
    ProgramSlot,
    SessionExercise,
    SessionFeedbackState,
    WorkoutSet,
} from '../types';
import { resolveExerciseId } from './exerciseLibrary';
import {
    computePriorityAwareSetDelta,
    getRpRatingClamp,
    isRpAutoDeloadWeek,
} from './rpAutoregulation';

export const makeDayMuscleKey = (dayIdx: number, muscle: MuscleGroup): string =>
    `${muscle}@d${dayIdx}`;

export const parseDayMuscleKey = (key: string): { muscle: MuscleGroup; dayIdx?: number } => {
    const match = /^(.*)@d(\d+)$/.exec(key);
    if (!match) {
        return { muscle: key as MuscleGroup };
    }
    return {
        muscle: match[1] as MuscleGroup,
        dayIdx: Number(match[2]),
    };
};

export interface WeekMuscleEntryMatch {
    key: string;
    dayIdx?: number;
    entry: FeedbackEntry;
}

/**
 * Reads entries from a mesocycle week feedback map, optionally filtered by muscle.
 * Supports both day-scoped keys (`CHEST@d0`) and legacy unqualified keys (`CHEST`).
 */
export const getWeekMuscleEntries = (
    fbWeek: Record<string, FeedbackEntry> | undefined | null,
    muscle?: MuscleGroup,
): WeekMuscleEntryMatch[] => {
    if (!fbWeek || typeof fbWeek !== 'object') return [];
    const results: WeekMuscleEntryMatch[] = [];
    for (const [key, entry] of Object.entries(fbWeek)) {
        if (!entry || typeof entry !== 'object') continue;
        const parsed = parseDayMuscleKey(key);
        if (muscle && parsed.muscle !== muscle) continue;
        results.push({
            key,
            dayIdx: parsed.dayIdx ?? entry.dayIdx,
            entry,
        });
    }
    return results;
};

/**
 * Resolves the feedback entry for a specific `(dayIdx, muscle)` within a week map.
 * Prefers day-scoped `${muscle}@d${dayIdx}`, falling back to legacy `${muscle}`
 * only when it is untagged or tagged with the same `dayIdx`.
 */
export const getDayMuscleFeedback = (
    fbWeek: Record<string, FeedbackEntry> | undefined | null,
    dayIdx: number,
    muscle: MuscleGroup,
): FeedbackEntry | undefined => {
    if (!fbWeek || typeof fbWeek !== 'object') return undefined;
    const scoped = fbWeek[makeDayMuscleKey(dayIdx, muscle)];
    if (scoped && typeof scoped === 'object') return scoped;
    const legacy = fbWeek[muscle];
    if (legacy && typeof legacy === 'object') {
        if (legacy.dayIdx === undefined || legacy.dayIdx === dayIdx) {
            return legacy;
        }
    }
    return undefined;
};

/**
 * Ensures an `ActiveSession`'s `sessionFeedback` object always has normalized collections.
 */
export const getSessionFeedbackSnapshot = (
    session: ActiveSession | null | undefined,
): SessionFeedbackState => {
    const raw = session?.sessionFeedback;
    return {
        byExercise: raw?.byExercise && typeof raw.byExercise === 'object' ? raw.byExercise : {},
        byMuscle: raw?.byMuscle && typeof raw.byMuscle === 'object' ? raw.byMuscle : {},
        dismissedExerciseIds: Array.isArray(raw?.dismissedExerciseIds)
            ? raw.dismissedExerciseIds
            : [],
    };
};

export const resolvePrimaryMuscle = (
    ex: Pick<SessionExercise, 'id' | 'muscle'>,
    library: ExerciseDef[],
): MuscleGroup => {
    if (ex.muscle) return ex.muscle;
    const resolvedId = resolveExerciseId(library, String(ex.id));
    const def = library.find((e) => String(e.id) === String(resolvedId))
        ?? library.find((e) => String(e.id) === String(ex.id));
    return (def?.muscle || 'CHEST') as MuscleGroup;
};

const getMesoTotalWeeks = (meso?: Pick<MesoCycle, 'targetWeeks' | 'duration'> | null): number =>
    meso?.targetWeeks || meso?.duration || 5;

const isLogInDeloadWeek = (log: Pick<Log, 'week'>, meso?: MesoCycle | null): boolean => {
    if (!meso) return false;
    return isRpAutoDeloadWeek(log.week || 1, getMesoTotalWeeks(meso), meso.rpPhase);
};

/**
 * True only for active mesocycle accumulation sessions (excludes detached/freestyle,
 * explicit deloads, auto-deload weeks, and KONG routines).
 */
export const isRpFeedbackEligible = (
    session: ActiveSession | null | undefined,
    meso: MesoCycle | null | undefined,
): boolean => {
    if (!session || !meso) return false;
    if (meso.isDeload) return false;
    if (Boolean(meso.programSystem?.systemId)) return false;
    if (typeof session.dayIdx !== 'number' || session.dayIdx < 0) return false;
    if (session.mesoId != null && Number(session.mesoId) !== Number(meso.id)) return false;
    const week = session.week ?? meso.week ?? 1;
    if (isRpAutoDeloadWeek(week, getMesoTotalWeeks(meso), meso.rpPhase)) return false;
    return true;
};

export const getWorkingSets = (ex: Pick<SessionExercise, 'sets'>): WorkoutSet[] => {
    const allSets = Array.isArray(ex.sets) ? ex.sets : [];
    const working = allSets.filter((s) => s && s.type !== 'warmup');
    return working.length > 0 ? working : allSets;
};

export const isExerciseFinished = (ex: Pick<SessionExercise, 'sets'>): boolean => {
    const sets = getWorkingSets(ex);
    return sets.length > 0 && sets.every((s) => Boolean(s && (s.completed || s.skipped)));
};

const logHasCompletedMuscleWork = (
    log: Log,
    muscle: MuscleGroup,
    library: ExerciseDef[],
): boolean => {
    if (!log || log.skipped || !Array.isArray(log.exercises)) return false;
    return log.exercises.some((ex) => {
        if (!ex) return false;
        const primary = resolvePrimaryMuscle(ex, library);
        if (primary !== muscle) return false;
        return Array.isArray(ex.sets) && ex.sets.some((s) => s && s.completed && s.type !== 'warmup');
    });
};

/**
 * Returns true if `muscle` has already been trained in an earlier completed workout
 * within `mesoId` (including earlier days in Week 1, e.g. Upper/Lower Day 1 -> Day 4).
 * Returns false on Week 1 Day 1 or on a muscle's very first mesocycle exposure.
 */
export const hasPreviousMuscleExposure = (input: {
    muscle: MuscleGroup;
    mesoId: number;
    week: number;
    dayIdx: number;
    logs: Log[];
    library: ExerciseDef[];
    meso?: MesoCycle | null;
}): boolean => {
    const { muscle, mesoId, week, dayIdx, logs, library, meso } = input;
    if (!Array.isArray(logs) || logs.length === 0) return false;
    return logs.some((log) => {
        if (!log || log.skipped) return false;
        if (log.mesoId == null || Number(log.mesoId) !== Number(mesoId)) return false;
        if (log.week === week && log.dayIdx === dayIdx) return false;
        if (isLogInDeloadWeek(log, meso)) return false;
        return logHasCompletedMuscleWork(log, muscle, library);
    });
};

export interface PreviousDayMuscleLocation {
    week: number;
    dayIdx: number;
    muscle: MuscleGroup;
}

/**
 * Finds the most recent completed non-deload workout in the same mesocycle that trained `muscle`,
 * used to retrospectively record today's soreness rating against that prior exposure.
 */
export const findMostRecentPreviousDayForMuscle = (input: {
    muscle: MuscleGroup;
    mesoId: number;
    logs: Log[];
    library: ExerciseDef[];
    meso?: MesoCycle | null;
    excludeWeek?: number;
    excludeDayIdx?: number;
}): PreviousDayMuscleLocation | null => {
    const { muscle, mesoId, logs, library, meso, excludeWeek, excludeDayIdx } = input;
    if (!Array.isArray(logs) || logs.length === 0) return null;
    const sorted = [...logs]
        .filter(
            (l) =>
                l &&
                !l.skipped &&
                l.mesoId != null &&
                Number(l.mesoId) === Number(mesoId) &&
                !isLogInDeloadWeek(l, meso) &&
                !(excludeWeek != null && excludeDayIdx != null && l.week === excludeWeek && l.dayIdx === excludeDayIdx),
        )
        .sort((a, b) => (b.endTime || 0) - (a.endTime || 0));

    for (const log of sorted) {
        if (typeof log.dayIdx !== 'number' || log.dayIdx < 0) continue;
        if (logHasCompletedMuscleWork(log, muscle, library)) {
            return {
                week: log.week || 1,
                dayIdx: log.dayIdx,
                muscle,
            };
        }
    }
    return null;
};

export interface ExerciseFeedbackScope {
    muscle: MuscleGroup;
    muscleExercises: SessionExercise[];
    exerciseIndexForMuscle: number;
    isFirstForMuscle: boolean;
    isLastForMuscle: boolean;
    askJointPain: boolean;
    askSoreness: boolean;
    askPump: boolean;
    askWorkload: boolean;
}

/**
 * Determines 1:1 RP prompt visibility for a given exercise in the current session:
 * - Joint pain: every exercise
 * - Soreness: first exercise of a muscle, from 2nd exposure onward (never first mesocycle exposure)
 * - Pump & Volume (Workload): last exercise of that muscle in the day
 */
export const getExerciseFeedbackScope = (
    exercises: SessionExercise[],
    exerciseInstanceId: number,
    library: ExerciseDef[],
    hasPriorExposure: boolean,
): ExerciseFeedbackScope | null => {
    const target = exercises.find((e) => e.instanceId === exerciseInstanceId);
    if (!target) return null;
    const muscle = resolvePrimaryMuscle(target, library);
    const muscleExercises = exercises.filter((e) => resolvePrimaryMuscle(e, library) === muscle);
    const idx = muscleExercises.findIndex((e) => e.instanceId === exerciseInstanceId);
    const isFirstForMuscle = idx === 0;
    const isLastForMuscle = idx >= 0 && idx === muscleExercises.length - 1;

    return {
        muscle,
        muscleExercises,
        exerciseIndexForMuscle: idx,
        isFirstForMuscle,
        isLastForMuscle,
        askJointPain: true,
        askSoreness: isFirstForMuscle && hasPriorExposure,
        askPump: isLastForMuscle,
        askWorkload: isLastForMuscle,
    };
};

export interface PendingFeedbackMuscle {
    muscle: MuscleGroup;
    exercises: SessionExercise[];
    askSoreness: boolean;
    missingJointPainExerciseIds: number[];
    missingSoreness: boolean;
    missingPump: boolean;
    missingWorkload: boolean;
}

/**
 * Returns muscles in an eligible session that still need inline feedback answers
 * before finishing cleanly (e.g. if the user dismissed the bottom sheet or finished early).
 * If empty, the workout finishes directly without opening a redundant catch-up modal.
 */
export const getPendingFeedbackMuscles = (input: {
    session: ActiveSession | null | undefined;
    meso: MesoCycle | null | undefined;
    logs: Log[];
    library: ExerciseDef[];
}): PendingFeedbackMuscle[] => {
    const { session, meso, logs, library } = input;
    if (!isRpFeedbackEligible(session, meso) || !session || !meso) return [];

    const exercises = Array.isArray(session.exercises) ? session.exercises : [];
    if (exercises.length === 0) return [];

    const snapshot = getSessionFeedbackSnapshot(session);
    const byMuscleMap = new Map<MuscleGroup, SessionExercise[]>();
    for (const ex of exercises) {
        if (!ex) continue;
        const m = resolvePrimaryMuscle(ex, library);
        const list = byMuscleMap.get(m) || [];
        list.push(ex);
        byMuscleMap.set(m, list);
    }

    const pending: PendingFeedbackMuscle[] = [];
    for (const [muscle, muscleExercises] of byMuscleMap.entries()) {
        const askSoreness = hasPreviousMuscleExposure({
            muscle,
            mesoId: meso.id,
            week: session.week ?? meso.week ?? 1,
            dayIdx: session.dayIdx,
            logs,
            library,
            meso,
        });
        const muscleFb = snapshot.byMuscle[muscle];
        const missingJointPainExerciseIds = muscleExercises
            .filter((ex) => snapshot.byExercise[ex.instanceId]?.jointPain == null)
            .map((ex) => ex.instanceId);
        const missingSoreness = askSoreness && muscleFb?.soreness == null;
        const missingPump = muscleFb?.pump == null;
        const missingWorkload = muscleFb?.workload == null;

        if (
            missingJointPainExerciseIds.length > 0 ||
            missingSoreness ||
            missingPump ||
            missingWorkload
        ) {
            pending.push({
                muscle,
                exercises: muscleExercises,
                askSoreness,
                missingJointPainExerciseIds,
                missingSoreness,
                missingPump,
                missingWorkload,
            });
        }
    }

    return pending;
};

/**
 * RP Smarter Set Programming: preserves the existing split across exercises of the
 * same muscle group, then adds/removes `delta` sets cleanly:
 * - Positive `delta`: adds sets to the slot with the fewest sets (tie-break: earliest slot).
 * - Negative `delta`: removes sets from the slot with the most sets (tie-break: latest slot), clamping each slot >= 1.
 */
export const distributeMuscleSetDelta = (baseTargets: number[], delta: number): number[] => {
    const next = baseTargets.map((n) => Math.max(1, Math.round(n || 1)));
    if (next.length === 0 || delta === 0) return next;

    if (delta > 0) {
        for (let step = 0; step < delta; step++) {
            let bestIdx = 0;
            for (let i = 1; i < next.length; i++) {
                if (next[i] < next[bestIdx]) bestIdx = i;
            }
            next[bestIdx] += 1;
        }
        return next;
    }

    const removals = Math.abs(delta);
    for (let step = 0; step < removals; step++) {
        let bestIdx = -1;
        let maxSets = 1;
        for (let i = 0; i < next.length; i++) {
            if (next[i] > maxSets || (next[i] === maxSets && next[i] > 1 && i > bestIdx)) {
                maxSets = next[i];
                bestIdx = i;
            }
        }
        if (bestIdx === -1 || next[bestIdx] <= 1) break;
        next[bestIdx] -= 1;
    }
    return next;
};

export interface ResolvedSlotTarget {
    slotIndex: number;
    muscle: MuscleGroup;
    baseSets: number;
    rpDelta: number;
    targetSets: number;
}

const getPriorWeekLoggedWorkingSetsForDay = (
    mesoId: number,
    dayIdx: number,
    currentWeek: number,
    logs: Log[],
    meso?: MesoCycle | null,
): { week: number; setsBySlot: number[] } | null => {
    if (!Array.isArray(logs) || currentWeek <= 1) return null;
    const candidates = logs
        .filter(
            (l) =>
                l &&
                !l.skipped &&
                l.mesoId != null &&
                Number(l.mesoId) === Number(mesoId) &&
                l.dayIdx === dayIdx &&
                (l.week || 1) < currentWeek &&
                !isLogInDeloadWeek(l, meso),
        )
        .sort((a, b) => (b.week || 1) - (a.week || 1) || (b.endTime || 0) - (a.endTime || 0));

    const latest = candidates[0];
    if (!latest || !Array.isArray(latest.exercises)) return null;
    return {
        week: latest.week || 1,
        setsBySlot: latest.exercises.map((ex) => {
            const working = getWorkingSets(ex);
            return Math.max(1, working.length);
        }),
    };
};

/**
 * Computes exact per-slot set counts for a program day in `week`, honoring:
 * - Deload half-volume capping (disables feedback delta)
 * - Prior-week Smarter Set Programming set-count inheritance
 * - Day-scoped multi-frequency RP feedback deltas (`CHEST@d0` vs `CHEST@d3`)
 * - Balanced distribution across multiple exercises targeting the same muscle
 */
export const resolveDaySlotTargets = (input: {
    slots: ProgramSlot[];
    dayIdx: number;
    week: number;
    meso?: MesoCycle | null;
    logs: Log[];
    rpFeedback?: Record<string, Record<string, Record<string, FeedbackEntry>>> | null;
    library: ExerciseDef[];
    isDeload?: boolean;
    rpEnabled?: boolean;
}): ResolvedSlotTarget[] => {
    const {
        slots,
        dayIdx,
        week,
        meso,
        logs,
        rpFeedback,
        library,
        rpEnabled = true,
    } = input;

    if (!Array.isArray(slots) || slots.length === 0) return [];

    const effectiveDeload = Boolean(
        input.isDeload ||
        meso?.isDeload ||
        (meso ? isRpAutoDeloadWeek(week, getMesoTotalWeeks(meso), meso.rpPhase) : false),
    );

    const resolveSlotMuscle = (slot: ProgramSlot): MuscleGroup => {
        if (slot.muscle) return slot.muscle;
        const resolvedId = slot.exerciseId ? resolveExerciseId(library, String(slot.exerciseId)) : '';
        const def = resolvedId
            ? (library.find((e) => String(e.id) === String(resolvedId))
                ?? library.find((e) => String(e.id) === String(slot.exerciseId)))
            : undefined;
        return (def?.muscle || 'CHEST') as MuscleGroup;
    };

    if (effectiveDeload) {
        return slots.map((slot, idx) => {
            const rawBase = Math.max(1, Number(slot.setTarget) || 3);
            const targetSets = meso?.condensedDeload
                ? rawBase
                : meso?.rpPhase
                    ? 2
                    : Math.max(1, Math.ceil(rawBase / 2));
            return {
                slotIndex: idx,
                muscle: resolveSlotMuscle(slot),
                baseSets: rawBase,
                rpDelta: 0,
                targetSets,
            };
        });
    }

    const prior = meso
        ? getPriorWeekLoggedWorkingSetsForDay(meso.id, dayIdx, week, logs, meso)
        : null;

    const fbForMeso = meso
        ? rpFeedback?.[meso.id] ?? rpFeedback?.[String(meso.id)]
        : undefined;

    const resolved: ResolvedSlotTarget[] = slots.map((slot, idx) => {
        const templateBase = Math.max(1, Number(slot.setTarget) || 3);
        const priorCount = prior?.setsBySlot[idx];
        const baseSets = priorCount != null && priorCount > 0 ? priorCount : templateBase;
        return {
            slotIndex: idx,
            muscle: resolveSlotMuscle(slot),
            baseSets,
            rpDelta: 0,
            targetSets: baseSets,
        };
    });

    if (!rpEnabled || !meso || week <= 1 || !fbForMeso) {
        return resolved;
    }

    const startFeedbackWeek = prior ? Math.max(1, prior.week) : 1;
    const endFeedbackWeek = week - 1;

    const slotsByMuscle = new Map<MuscleGroup, number[]>();
    resolved.forEach((item, idx) => {
        const arr = slotsByMuscle.get(item.muscle) || [];
        arr.push(idx);
        slotsByMuscle.set(item.muscle, arr);
    });

    for (const [muscle, indices] of slotsByMuscle.entries()) {
        let netDelta = 0;
        for (let w = startFeedbackWeek; w <= endFeedbackWeek; w++) {
            const fbWeek = fbForMeso[w] ?? fbForMeso[String(w)];
            const entry = getDayMuscleFeedback(fbWeek, dayIdx, muscle);
            if (entry && typeof entry.adjustment === 'number') {
                netDelta += entry.adjustment;
            }
        }
        if (netDelta === 0) continue;

        const baseGroup = indices.map((idx) => resolved[idx].baseSets);
        const adjustedGroup = distributeMuscleSetDelta(baseGroup, netDelta);
        indices.forEach((idx, groupIdx) => {
            const deltaForSlot = adjustedGroup[groupIdx] - resolved[idx].baseSets;
            resolved[idx].targetSets = adjustedGroup[groupIdx];
            resolved[idx].rpDelta = deltaForSlot;
        });
    }

    return resolved;
};

export interface ApplySessionFeedbackInput {
    prevMap: Record<string, Record<string, Record<string, FeedbackEntry>>>;
    meso: MesoCycle;
    week: number;
    dayIdx: number;
    entriesByMuscle: Record<string, FeedbackEntry>;
    retrospectiveUpdates?: Array<{
        week: number;
        dayIdx: number;
        muscle: MuscleGroup;
        soreness: number;
    }>;
}

/**
 * Pure reducer helper that writes day-scoped RP feedback (`MUSCLE@dX`) into `rpFeedback`
 * and optionally updates a prior session's retrospective soreness (recomputing its set
 * adjustment cleanly without altering other muscles or days).
 */
export const applySessionFeedbackToMap = (
    input: ApplySessionFeedbackInput,
): Record<string, Record<string, Record<string, FeedbackEntry>>> => {
    const { prevMap, meso, week, dayIdx, entriesByMuscle, retrospectiveUpdates } = input;
    const mesoKey = String(meso.id);
    const weekKey = String(week);
    const prevMeso = prevMap?.[mesoKey] ?? prevMap?.[meso.id] ?? {};
    const nextMeso: Record<string, Record<string, FeedbackEntry>> = { ...prevMeso };
    const nextWeek: Record<string, FeedbackEntry> = { ...(nextMeso[weekKey] || {}) };

    for (const [muscleKey, rawEntry] of Object.entries(entriesByMuscle)) {
        const parsed = parseDayMuscleKey(muscleKey);
        const scopedKey = makeDayMuscleKey(dayIdx, parsed.muscle);
        nextWeek[scopedKey] = {
            ...rawEntry,
            dayIdx,
            updatedAt: rawEntry.updatedAt ?? Date.now(),
        };
    }
    nextMeso[weekKey] = nextWeek;

    if (retrospectiveUpdates && retrospectiveUpdates.length > 0) {
        const ratingClamp = getRpRatingClamp(meso);
        for (const update of retrospectiveUpdates) {
            const targetWeekKey = String(update.week);
            const existingWeek = nextMeso[targetWeekKey];
            if (!existingWeek) continue;
            const targetKey = makeDayMuscleKey(update.dayIdx, update.muscle);
            const existingEntry = getDayMuscleFeedback(existingWeek, update.dayIdx, update.muscle);
            if (!existingEntry) continue;

            const updatedWeek = { ...existingWeek };
            const pump = existingEntry.pump ?? 1;
            const workload = existingEntry.workload ?? existingEntry.performance ?? 1;
            const jointPain = existingEntry.jointPain ?? 0;
            const recomputedAdjustment = computePriorityAwareSetDelta({
                jointPain,
                soreness: update.soreness,
                pump,
                workload,
                priority: meso.musclePriorities?.[update.muscle],
                volumeProfile: meso.volumeProfile,
                rpPhase: meso.rpPhase,
                ratingClamp,
            });
            updatedWeek[targetKey] = {
                ...existingEntry,
                soreness: update.soreness,
                adjustment: recomputedAdjustment,
                dayIdx: update.dayIdx,
                updatedAt: Date.now(),
            };
            nextMeso[targetWeekKey] = updatedWeek;
        }
    }

    return {
        ...prevMap,
        [mesoKey]: nextMeso,
    };
};

export interface DaySummaryProjectedSets {
    baseTotal: number;
    projectedTotal: number;
    netDelta: number;
}

export const getDayProjectedSetSummary = (input: {
    day: ProgramDay;
    dayIdx: number;
    week: number;
    meso?: MesoCycle | null;
    logs: Log[];
    rpFeedback?: Record<string, Record<string, Record<string, FeedbackEntry>>> | null;
    library: ExerciseDef[];
    rpEnabled?: boolean;
}): DaySummaryProjectedSets => {
    const targets = resolveDaySlotTargets({
        slots: input.day.slots || [],
        dayIdx: input.dayIdx,
        week: input.week,
        meso: input.meso,
        logs: input.logs,
        rpFeedback: input.rpFeedback,
        library: input.library,
        rpEnabled: input.rpEnabled,
    });
    const baseTotal = targets.reduce((acc, item) => acc + item.baseSets, 0);
    const projectedTotal = targets.reduce((acc, item) => acc + item.targetSets, 0);
    return {
        baseTotal,
        projectedTotal,
        netDelta: projectedTotal - baseTotal,
    };
};

/**
 * Extracts normalized per-muscle feedback entries for a completed workout log,
 * preferring the log's own `sessionFeedback` snapshot and falling back to `rpFeedback`
 * entries scoped to `(mesoId, week, dayIdx)`.
 */
export const getLogRpFeedbackEntries = (
    log: Pick<Log, 'mesoId' | 'week' | 'dayIdx' | 'sessionFeedback'>,
    rpFeedback?: Record<string, Record<string, Record<string, FeedbackEntry>>> | null,
): Array<{ muscle: MuscleGroup; entry: FeedbackEntry }> => {
    if ((log.mesoId ?? -1) < 0 || (log.week ?? -1) < 0 || (log.dayIdx ?? -1) < 0) return [];
    if (log.sessionFeedback && Object.keys(log.sessionFeedback).length > 0) {
        return Object.entries(log.sessionFeedback)
            .filter(([, entry]) => Boolean(entry))
            .map(([key, entry]) => ({
                muscle: parseDayMuscleKey(key).muscle,
                entry,
            }));
    }
    const fbWeek =
        rpFeedback?.[log.mesoId]?.[log.week] ??
        rpFeedback?.[String(log.mesoId)]?.[String(log.week)];
    const items: Array<{ muscle: MuscleGroup; entry: FeedbackEntry }> = [];
    const seen = new Set<string>();
    getWeekMuscleEntries(fbWeek).forEach((m) => {
        if (m.dayIdx !== undefined && m.dayIdx !== log.dayIdx) return;
        const parsedMuscle = parseDayMuscleKey(m.key).muscle;
        if (seen.has(parsedMuscle)) return;
        seen.add(parsedMuscle);
        items.push({ muscle: parsedMuscle, entry: m.entry });
    });
    return items;
};
