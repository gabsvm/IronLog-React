
import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { useTimerActions } from '../context/TimerContext';
import { SessionExercise, ExerciseDef, SetType, Log, WorkoutSet, FeedbackEntry, MuscleGroup } from '../types';
import { triggerHaptic } from '../utils/audio';
import { getLastLogForExercise, uid, estimate1RM } from '../utils';
import { useStatsWorker } from './useStatsWorker';
import { getEffectiveSetLoad } from '../utils/trainingMetrics';
import { isTemplateUpdateEligible } from '../utils/workoutProgress';
import { computePriorityAwareSetDelta, getRpRatingClamp, recordExerciseSfrFeedback } from '../utils/rpAutoregulation';
import {
    applySessionFeedbackToMap,
    findMostRecentPreviousDayForMuscle,
    getPendingFeedbackMuscles,
    getSessionFeedbackSnapshot,
    hasPreviousMuscleExposure,
    isExerciseFinished,
    isRpFeedbackEligible,
    resolvePrimaryMuscle,
} from '../utils/rpFeedbackEngine';
import type { RpInlineFeedbackPayload } from '../components/workout/RpFeedbackSheet';

import { useStore } from '../lib/store';

const TEMPLATE_SET_TYPES = new Set<SetType>([
    'regular',
    'warmup',
    'drop',
    'myorep',
    'myorep_match',
    'lengthened_partials',
    'cluster',
    'giant',
    'top',
    'backoff',
    'emom',
    'rest_pause',
]);

const normalizeTemplateSetType = (sets: WorkoutSet[]): SetType => {
    const firstWorkingSet = sets.find(set => set.type !== 'warmup');
    if (!firstWorkingSet) return 'regular';
    return TEMPLATE_SET_TYPES.has(firstWorkingSet.type) ? firstWorkingSet.type : 'regular';
};

const reorderList = <T,>(items: T[], from: number, to: number): T[] => {
    if (from === to) return items;
    const next = items.slice();
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    return next;
};

export const useWorkoutController = (onFinishCallback: () => void, onDiscardCallback: () => void) => {
    const { setProgram, exercises, setExercises, rpFeedback, setRpFeedback, config, logs, userProfile } = useApp();
    const activeSession = useStore(state => state.activeSession);
    const setActiveSession = useStore(state => state.setActiveSession);
    const setActiveMeso = useStore(state => state.setActiveMeso);
    const { setRestTimer } = useTimerActions();
    const { calculateAllBest1RMs } = useStatsWorker();

    // Local UI State
    const [openMenuId, setOpenMenuId] = useState<number | null>(null);
    const [showFinishModal, setShowFinishModal] = useState(false);
    const [showFeedbackModal, setShowFeedbackModal] = useState(false);
    const [feedbackSheetExerciseId, setFeedbackSheetExerciseId] = useState<number | null>(null);
    const latestFeedbackDetailsRef = useRef<Record<string, FeedbackEntry>>({});
    const [replacingExId, setReplacingExId] = useState<number | null>(null);
    const [replaceFilter, setReplaceFilter] = useState<{ muscle?: import('../types').MuscleGroup; source?: 'nilsson_bw' } | null>(null);
    const [addingExercise, setAddingExercise] = useState(false);
    const [linkingId, setLinkingId] = useState<number | null>(null);
    const [editingMuscleId, setEditingMuscleId] = useState<number | null>(null);
    const [warmupExId, setWarmupExId] = useState<number | null>(null);
    const [changingSetType, setChangingSetType] = useState<{ exId: number, setId: number, currentType: SetType } | null>(null);
    const [detailExercise, setDetailExercise] = useState<SessionExercise | null>(null);
    const [showDiscardConfirm, setShowDiscardConfirm] = useState(false); // NEW

    // Feature: Update Template
    const [updateTemplate, setUpdateTemplate] = useState(false);

    // PR Logic
    const [hasNewPR, setHasNewPR] = useState(false);
    const [showPRSuccess, setShowPRSuccess] = useState(false);

    const sessionExercises = useMemo(() =>
        (activeSession?.exercises || []).filter((e): e is SessionExercise => !!e),
        [activeSession?.exercises]);

    const activeMeso = useStore(s => s.activeMeso);
    const isRpEligible = useMemo(
        () => Boolean(config?.rpEnabled) && isRpFeedbackEligible(activeSession, activeMeso),
        [config?.rpEnabled, activeSession, activeMeso],
    );
    const pendingFeedbackMuscles = useMemo(
        () =>
            isRpEligible
                ? getPendingFeedbackMuscles({
                      session: activeSession,
                      meso: activeMeso,
                      logs: Array.isArray(logs) ? logs : [],
                      library: Array.isArray(exercises) ? exercises : [],
                  })
                : [],
        [isRpEligible, activeSession, activeMeso, logs, exercises],
    );

    const normalizedTemplateSlots = useMemo(() => sessionExercises.map(ex => {
        const workingSetCount = ex.sets.filter(set => set.type !== 'warmup').length;
        const rawCount = workingSetCount || ex.sets.length || 1;
        return {
            muscle: ex.muscle,
            setTarget: Math.max(1, rawCount - (ex.rpSetDelta || 0)),
            exerciseId: ex.id,
            reps: ex.targetReps,
            setType: normalizeTemplateSetType(ex.sets),
            supersetId: ex.supersetId,
            label: ex.slotLabel && ex.slotLabel !== ex.muscle ? ex.slotLabel : undefined,
            notes: ex.note?.trim() || undefined,
        };
    }), [sessionExercises]);

    const normalizedTemplatePlan = useMemo(
        () => sessionExercises.map(ex => ex.id),
        [sessionExercises]
    );

    // Pre-built best-1RM index from full history — O(total_history) computed once
    // when logs change, not on every call to detectPRs.
    const [historicalBest1RM, setHistoricalBest1RM] = useState<Map<string, number>>(new Map());
    const [historicalReady, setHistoricalReady] = useState(false);

    useEffect(() => {
        if (!logs || logs.length === 0) {
            setHistoricalReady(true);
            return;
        }
        setHistoricalReady(false);
        let cancelled = false;
        calculateAllBest1RMs(logs).then((resultMap) => {
            if (!cancelled) {
                setHistoricalBest1RM(resultMap);
                setHistoricalReady(true);
            }
        }).catch(() => {
            if (!cancelled) {
                setHistoricalReady(true);
            }
        });
        return () => { cancelled = true; };
    }, [logs, calculateAllBest1RMs]);

    // Data Mutations (includes RP 1:1 Auto-match weight propagation down uncompleted working sets)
    const handleSetUpdate = useCallback((exInstanceId: number, setId: number, field: keyof WorkoutSet, value: any) => {
        const shouldAutoMatch = field === 'weight' && config?.autoMatchWeight !== false;
        setActiveSession(prev => {
            if (!prev) return null;
            return {
                ...prev,
                exercises: (prev.exercises || []).map(ex => {
                    if (ex.instanceId !== exInstanceId) return ex;
                    const sets = ex.sets || [];
                    const editedIdx = sets.findIndex(s => s.id === setId);
                    const editedSet = editedIdx >= 0 ? sets[editedIdx] : null;
                    const prevWeight = editedSet?.weight;
                    const canPropagate = shouldAutoMatch && editedSet && editedSet.type !== 'warmup' && editedSet.type !== 'avt_hop';

                    return {
                        ...ex,
                        sets: sets.map((s, idx) => {
                            if (s.id === setId) {
                                if (field === 'skipped') {
                                    const nextSkipped = Boolean(value);
                                    return {
                                        ...s,
                                        skipped: nextSkipped,
                                        completed: nextSkipped ? false : s.completed,
                                    };
                                }
                                return { ...s, [field]: value };
                            }
                            if (
                                field !== 'skipped' &&
                                canPropagate &&
                                idx > editedIdx &&
                                !s.completed &&
                                !s.skipped &&
                                s.type !== 'warmup' &&
                                s.type !== 'avt_hop' &&
                                (s.weight === '' || s.weight === undefined || s.weight === null || s.weight === prevWeight)
                            ) {
                                return { ...s, weight: value };
                            }
                            return s;
                        })
                    };
                })
            };
        });
    }, [setActiveSession, config?.autoMatchWeight]);

    // Implement Logic for Add Set
    const handleAddSet = useCallback((exInstanceId: number) => {
        setActiveSession(prev => {
            if (!prev) return null;
            return {
                ...prev,
                exercises: (prev.exercises || []).map(ex => {
                    if (ex.instanceId !== exInstanceId) return ex;

                    const sets = ex.sets || [];
                    const lastSet = sets.length > 0 ? sets[sets.length - 1] : null;

                    // Drop sets: auto-suggest ~80% of previous weight
                    const isDropSet = lastSet?.type === 'drop';
                    const dropWeight = isDropSet && lastSet?.weight
                        ? String(Math.round(Number(lastSet.weight) * 0.8 * 2) / 2) // round to nearest 0.5
                        : lastSet?.weight;

                    const newSet: WorkoutSet = {
                        id: uid(),
                        weight: (isDropSet ? dropWeight : (lastSet ? lastSet.weight : '')) ?? '',
                        reps: lastSet ? lastSet.reps : '',
                        rpe: '',
                        completed: false,
                        type: lastSet ? lastSet.type : 'regular',
                        // Preserve cardio values if applicable
                        duration: lastSet?.duration,
                        distance: lastSet?.distance,
                        workSeconds: lastSet?.workSeconds,
                        restSeconds: lastSet?.restSeconds
                    };

                    return { ...ex, sets: [...sets, newSet] };
                })
            };
        });
    }, [setActiveSession]);

    // Implement Logic for Delete Set
    const handleDeleteSet = useCallback((exInstanceId: number, setId: number) => {
        setActiveSession(prev => {
            if (!prev) return null;
            return {
                ...prev,
                exercises: (prev.exercises || []).map(ex => {
                    if (ex.instanceId !== exInstanceId) return ex;
                    return { ...ex, sets: (ex.sets || []).filter(s => s.id !== setId) };
                })
            };
        });
    }, [setActiveSession]);

    const handleNoteUpdate = useCallback((exInstanceId: number, note: string, pinned?: boolean) => {
        let matchedExerciseId: string | null = null;
        setActiveSession(prev => {
            if (!prev) return null;
            return {
                ...prev,
                exercises: (prev.exercises || []).map(ex => {
                    if (ex.instanceId !== exInstanceId) return ex;
                    matchedExerciseId = ex.id;
                    const nextPinned = pinned !== undefined ? pinned : ex.notePinned;
                    return { ...ex, note, notePinned: nextPinned, pinnedNote: nextPinned ? note : undefined };
                })
            };
        });
        if (pinned !== undefined && matchedExerciseId && typeof setExercises === 'function') {
            const targetId = matchedExerciseId;
            setExercises(prev => prev.map(e => e.id === targetId ? { ...e, pinnedNote: pinned && note.trim() ? note.trim() : undefined } : e));
        }
    }, [setActiveSession, setExercises]);

    const toggleSetComplete = useCallback((exInstanceId: number, setId: number) => {
        const state = useStore.getState();
        const currentSession = state.activeSession;
        const currentMeso = state.activeMeso;
        if (!currentSession) return;

        const ex = (currentSession.exercises || []).find(e => e.instanceId === exInstanceId);
        const set = ex?.sets?.find(s => s.id === setId);
        // Guard: skipped sets must not trigger the rest timer (the state mutation
        // already returns early above, but sessionExercises here is still pre-mutation).
        if (!set || set.skipped) return;

        const willComplete = !set.completed;

        setActiveSession(prev => {
            if (!prev) return null;

            const targetEx = (prev.exercises || []).find(e => e.instanceId === exInstanceId);
            const targetSet = targetEx?.sets?.find(s => s.id === setId);
            if (!targetSet || targetSet.skipped) return prev;

            const completing = !targetSet.completed;

            let startTime = prev.startTime;
            if (completing && !startTime) startTime = Date.now();

            let nextSessionFeedback = prev.sessionFeedback;
            if (!completing && nextSessionFeedback) {
                const nextByExercise = { ...(nextSessionFeedback.byExercise || {}) };
                delete nextByExercise[exInstanceId];
                nextSessionFeedback = {
                    ...nextSessionFeedback,
                    byExercise: nextByExercise,
                    dismissedExerciseIds: (nextSessionFeedback.dismissedExerciseIds || []).filter(id => id !== exInstanceId),
                };
            }

            return {
                ...prev,
                startTime,
                ...(nextSessionFeedback !== prev.sessionFeedback ? { sessionFeedback: nextSessionFeedback } : {}),
                exercises: (prev.exercises || []).map(e => e.instanceId === exInstanceId ? {
                    ...e,
                    sets: (e.sets || []).map(s => {
                        if (s.id !== setId) return s;
                        let weight = s.weight;
                        let reps = s.reps;
                        if (completing) {
                            if ((weight === '' || weight === undefined || weight === null) && s.hintWeight !== undefined && s.hintWeight !== '') {
                                weight = s.hintWeight;
                            }
                            if ((reps === '' || reps === undefined || reps === null)) {
                                const hintReps = s.hintReps ?? (typeof s.prescribedReps === 'number' ? s.prescribedReps : undefined);
                                if (hintReps !== undefined && hintReps !== '') {
                                    reps = String(hintReps);
                                }
                            }
                        }
                        return { ...s, weight, reps, completed: completing };
                    })
                } : e)
            };
        });

        if (willComplete) {
            if (ex && config?.rpEnabled && isRpFeedbackEligible(currentSession, currentMeso)) {
                const updatedSets = (ex.sets || []).map(s => (s.id === setId ? { ...s, completed: true } : s));
                if (isExerciseFinished({ sets: updatedSets })) {
                    const snapshot = getSessionFeedbackSnapshot(currentSession);
                    const isDismissed = (snapshot.dismissedExerciseIds || []).includes(exInstanceId);
                    if (!snapshot.byExercise[exInstanceId] && !isDismissed) {
                        setFeedbackSheetExerciseId(exInstanceId);
                    }
                }
            }
            triggerHaptic('success');
            const isMetabolite = currentMeso?.mesoType === 'metabolite';
            let dur = isMetabolite ? 60 : 120;

            // Per-exercise custom rest preset takes highest priority
            if (ex?.defaultRestSeconds && ex.defaultRestSeconds > 0) {
                dur = ex.defaultRestSeconds;
            } else {
                // Calisthenics Specific Durations
                if (ex?.isIsometric) {
                    dur = 150; // CNS heavy skills need more rest (~2.5m)
                } else if (ex?.isBodyweight) {
                    dur = isMetabolite ? 45 : 90;
                }

                if (set.type === 'myorep' || set.type === 'giant') dur = 30;
                if (set.type === 'cluster') dur = 15;
                if (set.type === 'drop') dur = 0; // Drop sets have no rest — skip timer
                if (set.type === 'rest_pause') dur = 20;     // 20s between rest-pause mini-sets
                if (set.type === 'time_volume') dur = 10;    // starts at 10s (escalates manually per protocol)
                if (set.type === 'triple_add') dur = 10;     // 10s between fiber-type drops within Triple Add

                // Interval cardio: use the set's programmed rest, or protocol default
                if (ex?.cardioType === 'tabata') dur = 10;
                else if (ex?.cardioType === 'hiit') dur = set.restSeconds || 60;
            }

            // EMOM self-regulates rest via minute intervals — skip auto rest timer
            if (set.type === 'emom') return;
            // Drop sets: no rest between drops
            if (set.type === 'drop' && !ex?.defaultRestSeconds) return;

            // Superset: only start rest timer after BOTH sides of the superset complete
            // the same round (i.e. both have the same number of completed working sets).
            if (ex?.supersetId) {
                const currentExercises = currentSession.exercises || [];
                const partners = currentExercises.filter(e => e.supersetId === ex.supersetId && e.instanceId !== exInstanceId);
                if (partners.length > 0) {
                    // How many working sets will this exercise have completed after this one?
                    const thisCompletedAfter = (ex.sets || []).filter(s => s.type !== 'warmup' && s.type !== 'avt_hop' && s.completed).length + 1;
                    // If any partner hasn't reached the same count yet → hold the timer
                    const allPartnersInSync = partners.every(p => {
                        const pCompleted = (p.sets || []).filter(s => s.type !== 'warmup' && s.type !== 'avt_hop' && s.completed).length;
                        return pCompleted >= thisCompletedAfter;
                    });
                    if (!allPartnersInSync) return;
                }
            }

            // Let the completed-set state paint before mounting the animated
            // rest sheet. This prevents both updates competing for the same
            // frame on lower-end devices.
            requestAnimationFrame(() => {
                setRestTimer({
                    active: true,
                    duration: dur,
                    timeLeft: dur,
                    endAt: Date.now() + (dur * 1000),
                    source: {
                        exerciseInstanceId: exInstanceId,
                        setId,
                    },
                });
            });
        } else {
            triggerHaptic('light');
            setRestTimer(prev => {
                if (prev.active && prev.source?.exerciseInstanceId === exInstanceId && prev.source?.setId === setId) {
                    return { ...prev, active: false, timeLeft: 0, endAt: 0, source: undefined };
                }
                return prev;
            });
        }

    }, [config?.rpEnabled, setActiveSession, setRestTimer]);

    const handleSkipExerciseSetsFinished = useCallback((exInstanceId: number) => {
        const state = useStore.getState();
        const session = state.activeSession;
        const meso = state.activeMeso;
        if (!session || !meso || !config?.rpEnabled) return;
        if (!isRpFeedbackEligible(session, meso)) return;
        const ex = (session.exercises || []).find(e => e.instanceId === exInstanceId);
        if (!ex || !isExerciseFinished(ex)) return;
        const snapshot = getSessionFeedbackSnapshot(session);
        if (snapshot.byExercise[exInstanceId]) return;
        if ((snapshot.dismissedExerciseIds || []).includes(exInstanceId)) return;
        setFeedbackSheetExerciseId(exInstanceId);
    }, [config?.rpEnabled]);

    const handleSaveInlineFeedback = useCallback((payload: RpInlineFeedbackPayload) => {
        const state = useStore.getState();
        const session = state.activeSession;
        const meso = state.activeMeso;
        if (!session) return;

        const now = Date.now();
        const snapshot = getSessionFeedbackSnapshot(session);
        const nextByExercise = {
            ...snapshot.byExercise,
            [payload.exerciseInstanceId]: {
                exerciseId: payload.exerciseId,
                instanceId: payload.exerciseInstanceId,
                muscle: payload.muscle,
                jointPain: payload.jointPain,
                updatedAt: now,
            },
        };

        const painValuesForMuscle = Object.values(nextByExercise)
            .filter(item => item.muscle === payload.muscle)
            .map(item => item.jointPain);
        const worstPain = painValuesForMuscle.length > 0
            ? Math.max(...painValuesForMuscle)
            : payload.jointPain;

        const prevMuscle = snapshot.byMuscle[payload.muscle];
        const soreness = typeof payload.soreness === 'number' ? payload.soreness : prevMuscle?.soreness;
        const pump = typeof payload.pump === 'number' ? payload.pump : prevMuscle?.pump;
        const workload = typeof payload.workload === 'number' ? payload.workload : prevMuscle?.workload;
        const manualOverride = payload.manualOverride !== undefined ? payload.manualOverride : prevMuscle?.manualOverride;

        const autoDelta =
            typeof pump === 'number' && typeof workload === 'number'
                ? computePriorityAwareSetDelta({
                      jointPain: worstPain,
                      soreness: soreness ?? 0,
                      pump,
                      workload,
                      priority: meso?.musclePriorities?.[payload.muscle],
                      volumeProfile: meso?.volumeProfile,
                      rpPhase: meso?.rpPhase,
                      ratingClamp: getRpRatingClamp(meso),
                  })
                : prevMuscle?.adjustment;

        const adjustment = typeof manualOverride === 'number' ? manualOverride : autoDelta;
        const nextDismissed = (snapshot.dismissedExerciseIds || []).filter(
            id => id !== payload.exerciseInstanceId,
        );

        const nextByMuscle = {
            ...snapshot.byMuscle,
            [payload.muscle]: {
                muscle: payload.muscle,
                ...(typeof soreness === 'number' ? { soreness } : {}),
                ...(typeof pump === 'number' ? { pump } : {}),
                ...(typeof workload === 'number' ? { workload } : {}),
                jointPain: worstPain,
                ...(typeof adjustment === 'number' ? { adjustment } : {}),
                ...(typeof manualOverride === 'number' ? { manualOverride } : {}),
                updatedAt: now,
            },
        };

        setActiveSession(prev =>
            prev
                ? {
                      ...prev,
                      sessionFeedback: {
                          byExercise: nextByExercise,
                          byMuscle: nextByMuscle,
                          dismissedExerciseIds: nextDismissed,
                      },
                  }
                : prev,
        );

        recordExerciseSfrFeedback(payload.exerciseId, {
            jointPain: payload.jointPain,
            ...(typeof pump === 'number' ? { pump } : {}),
            ...(typeof soreness === 'number' ? { soreness } : {}),
        });

        if (meso && isRpFeedbackEligible(session, meso)) {
            const safeLogs = Array.isArray(logs) ? logs : [];
            const safeLib = Array.isArray(exercises) ? exercises : [];
            const priorLoc =
                typeof payload.soreness === 'number'
                    ? findMostRecentPreviousDayForMuscle({
                          muscle: payload.muscle,
                          mesoId: meso.id,
                          logs: safeLogs,
                          library: safeLib,
                          meso,
                          excludeWeek: session.week || meso.week,
                          excludeDayIdx: session.dayIdx,
                      })
                    : null;

            const retrospectiveUpdates =
                priorLoc && typeof payload.soreness === 'number'
                    ? [{ week: priorLoc.week, dayIdx: priorLoc.dayIdx, muscle: payload.muscle, soreness: payload.soreness }]
                    : undefined;

            const entriesByMuscle: Record<string, FeedbackEntry> = {};
            if (typeof pump === 'number' && typeof workload === 'number' && typeof adjustment === 'number') {
                const exerciseJointPain: Record<string, number> = {};
                Object.values(nextByExercise).forEach(entry => {
                    if (entry.muscle === payload.muscle) {
                        exerciseJointPain[String(entry.instanceId)] = entry.jointPain;
                    }
                });
                entriesByMuscle[payload.muscle] = {
                    soreness: soreness ?? 0,
                    performance: worstPain === 3 ? 3 : workload,
                    adjustment,
                    pump,
                    workload,
                    jointPain: worstPain,
                    dayIdx: session.dayIdx,
                    exerciseJointPain,
                    updatedAt: now,
                };
            }

            if (Object.keys(entriesByMuscle).length > 0 || (retrospectiveUpdates && retrospectiveUpdates.length > 0)) {
                setRpFeedback(prev =>
                    applySessionFeedbackToMap({
                        prevMap: prev,
                        meso,
                        week: session.week || meso.week,
                        dayIdx: session.dayIdx,
                        entriesByMuscle,
                        retrospectiveUpdates,
                    }),
                );
            }
        }

        triggerHaptic('success');
        setFeedbackSheetExerciseId(null);
    }, [exercises, logs, setActiveSession, setRpFeedback]);

    const handleDismissInlineFeedback = useCallback((exInstanceId: number) => {
        setActiveSession(prev => {
            if (!prev) return prev;
            const snapshot = getSessionFeedbackSnapshot(prev);
            const dismissed = snapshot.dismissedExerciseIds || [];
            if (dismissed.includes(exInstanceId)) return prev;
            return {
                ...prev,
                sessionFeedback: {
                    ...snapshot,
                    dismissedExerciseIds: [...dismissed, exInstanceId],
                },
            };
        });
        setFeedbackSheetExerciseId(null);
    }, [setActiveSession]);

    const detectPRs = useCallback((): boolean => {
        if (!historicalReady) return false;
        const currentExercises = useStore.getState().activeSession?.exercises || [];
        for (const ex of currentExercises) {
            let currentBest1RM = 0;
            for (const s of (ex.sets || [])) {
                if (s.completed && (s.weight || s.weight === 0 || s.weight === '0') && s.reps) {
                    const effectiveLoad = getEffectiveSetLoad(s, ex, userProfile?.bodyWeight);
                    const e1rm = estimate1RM(effectiveLoad, Number(s.reps));
                    if (e1rm > currentBest1RM) currentBest1RM = e1rm;
                }
            }
            // A record needs an earlier mark to beat: the first time an exercise is logged is not a PR.
            const previousBest = historicalBest1RM.get(ex.id) ?? 0;
            if (previousBest > 0 && currentBest1RM > previousBest) {
                return true;
            }
        }
        return false;
    }, [historicalReady, historicalBest1RM, userProfile]);

    const fireConfetti = useCallback(async () => {
        try {
            const confettiModule = await import('canvas-confetti');
            const confetti = (confettiModule.default || confettiModule) as any;

            const count = 200;
            const defaults = { origin: { y: 0.7 }, zIndex: 9999 };
            function fire(particleRatio: number, opts: any) {
                confetti({ ...defaults, ...opts, particleCount: Math.floor(count * particleRatio) });
            }
            fire(0.25, { spread: 26, startVelocity: 55 });
            fire(0.2, { spread: 60 });
            fire(0.35, { spread: 100, decay: 0.91, scalar: 0.8 });
            fire(0.1, { spread: 120, startVelocity: 25, decay: 0.92, scalar: 1.2 });
            fire(0.1, { spread: 120, startVelocity: 45 });
        } catch (e) { console.warn("Confetti failed", e); }
    }, []);

    const handleConfirmFinish = useCallback(() => {
        triggerHaptic('medium');
        setShowFinishModal(false);

        const currentActiveSession = useStore.getState().activeSession;
        const currentActiveMeso = useStore.getState().activeMeso;

        // --- UPDATE TEMPLATE LOGIC ---
        if (updateTemplate && currentActiveMeso && currentActiveSession && isTemplateUpdateEligible(currentActiveSession, currentActiveMeso)) {
            // 2. Update Global Program
            setProgram(prev => {
                const newProg = [...prev];
                if (newProg[currentActiveSession.dayIdx]) {
                    newProg[currentActiveSession.dayIdx] = {
                        ...newProg[currentActiveSession.dayIdx],
                        slots: normalizedTemplateSlots
                    };
                }
                return newProg;
            });

            // 3. Update Active Meso Plan (IDs only)
            setActiveMeso(prev => {
                if (!prev) return null;
                const newPlan = [...(prev.plan || [])];
                newPlan[currentActiveSession.dayIdx] = normalizedTemplatePlan;
                return { ...prev, plan: newPlan };
            });
        }
        // -----------------------------

        setRestTimer({ active: false, timeLeft: 0, duration: 0, endAt: 0 }); // Fix timer leak

        const isPR = detectPRs();
        setHasNewPR(isPR);

        const eligible = Boolean(config?.rpEnabled) && isRpFeedbackEligible(currentActiveSession, currentActiveMeso);
        const pendingMuscles = eligible
            ? getPendingFeedbackMuscles({
                  session: currentActiveSession,
                  meso: currentActiveMeso,
                  logs: Array.isArray(logs) ? logs : [],
                  library: Array.isArray(exercises) ? exercises : [],
              })
            : [];

        if (eligible && pendingMuscles.length > 0) {
            setShowFeedbackModal(true);
        } else {
            if (isPR) {
                setShowPRSuccess(true);
                fireConfetti();
            } else {
                onFinishCallback();
            }
        }
    }, [onFinishCallback, config, detectPRs, fireConfetti, updateTemplate, normalizedTemplateSlots, normalizedTemplatePlan, setProgram, setActiveMeso, setRestTimer, logs, exercises]);

    // --- NEW: Handle Discard/Reset Session ---
    const handleDiscardSession = useCallback(() => {
        triggerHaptic('warning');
        // Clear internal timer logic state
        setRestTimer({ active: false, timeLeft: 0, duration: 0, endAt: 0 });

        // Close modals
        setShowFinishModal(false);
        setShowDiscardConfirm(false);

        // Invoke specific discard callback (handled in App.tsx)
        onDiscardCallback();
    }, [setRestTimer, onDiscardCallback]);

    const handleSaveFeedbackDetails = useCallback((details: Record<string, FeedbackEntry>) => {
        latestFeedbackDetailsRef.current = details || {};
    }, []);

    const handleSaveFeedback = useCallback((feedbackData: Record<string, any>) => {
        const session = useStore.getState().activeSession;
        if (!session) return;
        triggerHaptic('success');

        setRestTimer({ active: false, timeLeft: 0, duration: 0, endAt: 0 }); // Fix timer leak (failsafe)

        const { mesoId, week } = session;
        const activeMesoForClamp = useStore.getState().activeMeso;
        const maxClamp = getRpRatingClamp(activeMesoForClamp);
        const detailMap = latestFeedbackDetailsRef.current || {};
        const now = Date.now();
        const safeLogs = Array.isArray(logs) ? logs : [];
        const safeLib = Array.isArray(exercises) ? exercises : [];

        // Build full day-scoped feedback entries by merging modal payload + inline ratings
        const entriesByMuscle: Record<string, FeedbackEntry> = {};
        const retrospectiveUpdates: Array<{ week: number; dayIdx: number; muscle: MuscleGroup; soreness: number }> = [];

        Object.keys(feedbackData || {}).forEach(m => {
            const incoming = feedbackData[m];
            if (!incoming) return;
            const detail = detailMap[m];
            const adj = Math.max(-maxClamp, Math.min(maxClamp, Number(incoming.adjustment) || 0));
            entriesByMuscle[m] = {
                soreness: incoming.soreness ?? detail?.soreness ?? 0,
                performance: incoming.performance ?? detail?.performance ?? 1,
                adjustment: adj,
                pump: detail?.pump,
                workload: detail?.workload,
                jointPain: detail?.jointPain,
                dayIdx: session.dayIdx,
                exerciseJointPain: detail?.exerciseJointPain,
                updatedAt: now,
            };

            if (activeMesoForClamp && typeof incoming.soreness === 'number') {
                const priorLoc = findMostRecentPreviousDayForMuscle({
                    muscle: m as MuscleGroup,
                    mesoId: activeMesoForClamp.id,
                    logs: safeLogs,
                    library: safeLib,
                    meso: activeMesoForClamp,
                    excludeWeek: week,
                    excludeDayIdx: session.dayIdx,
                });
                if (priorLoc) {
                    retrospectiveUpdates.push({
                        week: priorLoc.week,
                        dayIdx: priorLoc.dayIdx,
                        muscle: m as MuscleGroup,
                        soreness: incoming.soreness,
                    });
                }
            }
        });

        // Synchronize activeSession.sessionFeedback synchronously before onFinishCallback reads it (Bug #10)
        if (Object.keys(entriesByMuscle).length > 0) {
            const prevSnapshot = getSessionFeedbackSnapshot(session);
            const nextByMuscle = { ...prevSnapshot.byMuscle };
            const nextByExercise = { ...prevSnapshot.byExercise };
            const exByInstance = new Map((session.exercises || []).map(e => [String(e.instanceId), e]));
            const exById = new Map((session.exercises || []).map(e => [String(e.id), e]));

            Object.entries(entriesByMuscle).forEach(([m, entry]) => {
                const muscle = m as MuscleGroup;
                const prevM = nextByMuscle[m];
                nextByMuscle[m] = {
                    muscle,
                    soreness: entry.soreness,
                    pump: entry.pump ?? prevM?.pump,
                    workload: entry.workload ?? entry.performance ?? prevM?.workload,
                    jointPain: entry.jointPain ?? prevM?.jointPain,
                    adjustment: entry.adjustment,
                    updatedAt: now,
                };
                if (entry.exerciseJointPain) {
                    Object.entries(entry.exerciseJointPain).forEach(([exKey, pain]) => {
                        const matchedEx = exByInstance.get(exKey) ?? exById.get(exKey);
                        if (matchedEx) {
                            nextByExercise[matchedEx.instanceId] = {
                                exerciseId: String(matchedEx.id),
                                instanceId: matchedEx.instanceId,
                                muscle: resolvePrimaryMuscle(matchedEx, safeLib),
                                jointPain: pain,
                                updatedAt: now,
                            };
                        }
                    });
                }
            });

            useStore.getState().setActiveSession({
                ...session,
                sessionFeedback: {
                    ...prevSnapshot,
                    byExercise: nextByExercise,
                    byMuscle: nextByMuscle,
                },
            });
        }

        if (activeMesoForClamp && isRpFeedbackEligible(session, activeMesoForClamp)) {
            if (Object.keys(entriesByMuscle).length > 0 || retrospectiveUpdates.length > 0) {
                setRpFeedback(prev =>
                    applySessionFeedbackToMap({
                        prevMap: prev,
                        meso: activeMesoForClamp,
                        week: week || activeMesoForClamp.week,
                        dayIdx: session.dayIdx,
                        entriesByMuscle,
                        retrospectiveUpdates,
                    }),
                );
            }
        } else if (Object.keys(entriesByMuscle).length > 0) {
            setRpFeedback(prev => {
                const newFb = { ...prev };
                const prevMesoFb = newFb[mesoId] ? { ...newFb[mesoId] } : {};
                const prevWeekFb = prevMesoFb[week] ? { ...prevMesoFb[week] } : {};
                Object.entries(entriesByMuscle).forEach(([m, incoming]) => {
                    prevWeekFb[m] = incoming;
                });
                prevMesoFb[week] = prevWeekFb;
                newFb[mesoId] = prevMesoFb;
                return newFb;
            });
        }

        latestFeedbackDetailsRef.current = {};
        setShowFeedbackModal(false);

        if (hasNewPR) {
            setShowPRSuccess(true);
            fireConfetti();
        } else {
            onFinishCallback();
        }
    }, [exercises, logs, setRpFeedback, onFinishCallback, hasNewPR, fireConfetti, setRestTimer]);

    const dismissPRSuccess = useCallback(() => {
        setRestTimer({ active: false, timeLeft: 0, duration: 0, endAt: 0 }); // Extra failsafe
        setShowPRSuccess(false);
        onFinishCallback();
    }, [onFinishCallback, setRestTimer]);

    const reorderSessionExercises = useCallback((oldIndex: number, newIndex: number) => {
        triggerHaptic('medium');
        setActiveSession(prev => {
            if (!prev?.exercises) return prev;
            const newExercises = reorderList(prev.exercises, oldIndex, newIndex);
            return { ...prev, exercises: newExercises };
        });
    }, [setActiveSession]);

    const handleSetTypeAll = useCallback((exInstanceId: number, type: SetType) => {
        setActiveSession(prev => {
            if (!prev) return null;
            return {
                ...prev,
                exercises: (prev.exercises || []).map(ex => {
                    if (ex.instanceId !== exInstanceId) return ex;
                    return {
                        ...ex,
                        sets: (ex.sets || []).map(s =>
                            (s.completed || s.type === 'avt_hop') ? s : { ...s, type }
                        )
                    };
                })
            };
        });
        triggerHaptic('success');
    }, [setActiveSession]);

    return useMemo(() => ({
        sessionExercises,
        openMenuId, setOpenMenuId,
        showFinishModal, setShowFinishModal,
        showFeedbackModal, setShowFeedbackModal,
        feedbackSheetExerciseId, setFeedbackSheetExerciseId,
        isRpEligible,
        pendingFeedbackMuscles,
        handleSkipExerciseSetsFinished,
        handleSaveInlineFeedback,
        handleDismissInlineFeedback,
        handleSaveFeedbackDetails,
        replacingExId, setReplacingExId,
        replaceFilter, setReplaceFilter,
        addingExercise, setAddingExercise,
        linkingId, setLinkingId,
        editingMuscleId, setEditingMuscleId,
        warmupExId, setWarmupExId,
        changingSetType, setChangingSetType,
        showPRSuccess, dismissPRSuccess,
        detailExercise, setDetailExercise,
        historicalReady,
        detectPRs,
        handleSetUpdate,
        handleSetTypeAll,
        handleAddSet,
        handleDeleteSet,
        handleNoteUpdate,
        toggleSetComplete,
        handleConfirmFinish,
        handleDiscardSession, // EXPORTED
        showDiscardConfirm, setShowDiscardConfirm, // EXPORTED
        handleSaveFeedback,
        reorderSessionExercises,
        updateSession: setActiveSession,
        exercisesLibrary: exercises,
        activeSession,
        updateTemplate, setUpdateTemplate
    }), [
        sessionExercises,
        openMenuId,
        showFinishModal,
        showFeedbackModal,
        feedbackSheetExerciseId,
        isRpEligible,
        pendingFeedbackMuscles,
        handleSkipExerciseSetsFinished,
        handleSaveInlineFeedback,
        handleDismissInlineFeedback,
        handleSaveFeedbackDetails,
        replacingExId,
        replaceFilter,
        addingExercise,
        linkingId,
        editingMuscleId,
        warmupExId,
        changingSetType,
        showPRSuccess, dismissPRSuccess,
        detailExercise,
        historicalReady,
        detectPRs,
        handleSetUpdate,
        handleSetTypeAll,
        handleAddSet,
        handleDeleteSet,
        handleNoteUpdate,
        toggleSetComplete,
        handleConfirmFinish,
        handleDiscardSession,
        showDiscardConfirm,
        handleSaveFeedback,
        reorderSessionExercises,
        setActiveSession,
        exercises,
        activeSession,
        updateTemplate
    ]);
};
