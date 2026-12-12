import React, { Suspense, useMemo } from 'react';
import { getTranslated } from '../utils';
import { resolveWeightUnit } from '../utils/units';
import { useWorkoutViewState, type WorkoutViewProps } from './workout/useWorkoutViewState';
import { getExerciseFeedbackScope, getSessionFeedbackSnapshot, hasPreviousMuscleExposure, resolvePrimaryMuscle } from '../utils/rpFeedbackEngine';
import { WorkoutMain } from './workout/WorkoutMain';
import { WorkoutSetTypeSheet } from './workout/WorkoutSetTypeSheet';
import { WorkoutFinishSheet } from './workout/WorkoutFinishSheet';

// S6: state lives in views/workout/useWorkoutViewState; render blocks in views/workout/.
export type { WorkoutViewProps } from './workout/useWorkoutViewState';

const ExerciseSelector = React.lazy(() => import('../components/ui/ExerciseSelector').then(m => ({ default: m.ExerciseSelector })));
const ExerciseDetailModal = React.lazy(() => import('../components/ui/ExerciseDetailModal').then(m => ({ default: m.ExerciseDetailModal })));
const FeedbackModal = React.lazy(() => import('../components/ui/FeedbackModal').then(m => ({ default: m.FeedbackModal })));
const RpFeedbackSheet = React.lazy(() => import('../components/workout/RpFeedbackSheet'));
const WarmupModal = React.lazy(() => import('../components/ui/WarmupModal').then(m => ({ default: m.WarmupModal })));
const PRCelebrationOverlay = React.lazy(() => import('../components/ui/PRCelebrationOverlay').then(m => ({ default: m.PRCelebrationOverlay })));
const ConfirmModal = React.lazy(() => import('../components/ui/ConfirmModal').then(m => ({ default: m.ConfirmModal })));
const TutorialOverlay = React.lazy(() => import('../components/ui/TutorialOverlay').then(m => ({ default: m.TutorialOverlay })));

// Container Component
export const WorkoutView: React.FC<WorkoutViewProps> = (props) => {
    const state = useWorkoutViewState(props);
    const { sessionExercises, setOpenMenuId, showFeedbackModal, setShowFeedbackModal, feedbackSheetExerciseId, pendingFeedbackMuscles, handleSaveInlineFeedback, handleDismissInlineFeedback, handleSaveFeedbackDetails, replacingExId, setReplacingExId, replaceFilter, setReplaceFilter, addingExercise, setAddingExercise, warmupExId, setWarmupExId, showPRSuccess, dismissPRSuccess, detailExercise, detailInitialTab, openDetailExercise, handleDiscardSession, showDiscardConfirm, setShowDiscardConfirm, handleSaveFeedback, reorderSessionExercises, lang, config, tutorialProgress, markTutorialSeen, activeSession, setActiveMeso, t, w, kongSubPrompt, setKongSubPrompt, kongReorderPrompt, setKongReorderPrompt, handleAddExercise, handleReplace, workoutTutorialSteps } = state;

    const activeFeedbackSheetContext = useMemo(() => {
        if (!activeSession || feedbackSheetExerciseId == null || !state.activeMeso) return null;
        const targetEx = sessionExercises.find(e => e.instanceId === feedbackSheetExerciseId);
        if (!targetEx) return null;
        const lib = Array.isArray(state.exercises) ? state.exercises : [];
        const muscle = resolvePrimaryMuscle(targetEx, lib);
        const priorExposure = hasPreviousMuscleExposure({
            muscle,
            mesoId: state.activeMeso.id,
            week: activeSession.week ?? state.activeMeso.week,
            dayIdx: activeSession.dayIdx,
            logs: Array.isArray(state.logs) ? state.logs : [],
            library: lib,
            meso: state.activeMeso,
        });
        const scope = getExerciseFeedbackScope(sessionExercises, feedbackSheetExerciseId, lib, priorExposure);
        if (!scope) return null;
        const snapshot = getSessionFeedbackSnapshot(activeSession);
        return {
            exercise: targetEx,
            scope,
            existingExerciseFeedback: snapshot.byExercise[feedbackSheetExerciseId],
            existingMuscleFeedback: snapshot.byMuscle[scope.muscle],
        };
    }, [activeSession, feedbackSheetExerciseId, sessionExercises, state.activeMeso, state.exercises, state.logs]);

    if (!activeSession) return null;

    return (
        <div className="fixed inset-0 bottom-0 pb-[calc(4rem+env(safe-area-inset-bottom,0px))] z-30 flex flex-col bg-surface-app font-sans" onClick={() => setOpenMenuId(null)}>
            <WorkoutMain state={state} />

            {/* TUTORIAL OVERLAY HOOK */}
            <Suspense fallback={null}>
                <TutorialOverlay
                    steps={workoutTutorialSteps}
                    isActive={!tutorialProgress.workout}
                    onComplete={() => markTutorialSeen('workout')}
                />
            </Suspense>

            {/* Modals remain the same... */}
            {detailExercise && (
                <Suspense fallback={null}>
                    <ExerciseDetailModal
                        exercise={detailExercise}
                        initialTab={detailInitialTab}
                        onClose={() => openDetailExercise(null)}
                    />
                </Suspense>
            )}

            <WorkoutSetTypeSheet state={state} />

            <WorkoutFinishSheet state={state} />

            {/* NEW: Discard Confirmation Modal */}
            <Suspense fallback={null}>
                <ConfirmModal
                    isOpen={showDiscardConfirm}
                    title={t.discardSession || "Discard Session"}
                    description={t.discardConfirm || "Discard current session data? This cannot be undone."}
                    confirmText={t.discard}
                    cancelText={t.cancel}
                    onConfirm={handleDiscardSession}
                    onCancel={() => setShowDiscardConfirm(false)}
                    variant="danger"
                />
            </Suspense>

            {/* KONG Substitution Persistence Modal */}
            {kongSubPrompt && (
                <Suspense fallback={null}>
                    <ConfirmModal
                        isOpen={true}
                        title={t.kongSubTitle}
                        description={w.kongSubDesc}
                        confirmText={t.allKong}
                        cancelText={t.todayOnly}
                        onConfirm={() => {
                            setActiveMeso(prev => prev?.programSystem ? {
                                ...prev,
                                programSystem: {
                                    ...prev.programSystem,
                                    substitutions: { ...prev.programSystem.substitutions, [kongSubPrompt.slotId]: kongSubPrompt.exId },
                                },
                            } : prev);
                            setKongSubPrompt(null);
                        }}
                        onCancel={() => setKongSubPrompt(null)}
                    />
                </Suspense>
            )}

            {/* KONG Reorder Warning Modal */}
            {kongReorderPrompt && (
                <Suspense fallback={null}>
                    <ConfirmModal
                        isOpen={true}
                        title={t.reorderKongTitle}
                        description={w.kongReorderDesc}
                        confirmText={t.reorderToday}
                        cancelText={t.cancel}
                        onConfirm={() => {
                            reorderSessionExercises(kongReorderPrompt.oldIndex, kongReorderPrompt.newIndex);
                            setKongReorderPrompt(null);
                        }}
                        onCancel={() => setKongReorderPrompt(null)}
                    />
                </Suspense>
            )}

            {showPRSuccess && (
                <Suspense fallback={null}>
                    <PRCelebrationOverlay onDismiss={dismissPRSuccess} />
                </Suspense>
            )}

            {activeFeedbackSheetContext && (
                <Suspense fallback={null}>
                    <RpFeedbackSheet
                        open={true}
                        exercise={activeFeedbackSheetContext.exercise}
                        scope={activeFeedbackSheetContext.scope}
                        existingExerciseFeedback={activeFeedbackSheetContext.existingExerciseFeedback}
                        existingMuscleFeedback={activeFeedbackSheetContext.existingMuscleFeedback}
                        activeMeso={state.activeMeso}
                        lang={lang}
                        onSave={handleSaveInlineFeedback}
                        onCancel={() => handleDismissInlineFeedback(activeFeedbackSheetContext.exercise.instanceId)}
                    />
                </Suspense>
            )}

            {showFeedbackModal && activeSession && (
                <Suspense fallback={null}>
                    <FeedbackModal
                        muscles={sessionExercises.map(e => e?.muscle || 'CHEST')}
                        pendingMuscles={pendingFeedbackMuscles.map(m => m.muscle)}
                        requireAllExercisesJointPain={true}
                        prefilledSessionFeedback={activeSession.sessionFeedback}
                        onSaveDetailed={handleSaveFeedbackDetails}
                        exerciseIdsByMuscle={sessionExercises.reduce<Record<string, string[]>>((acc, ex) => {
                            if (ex?.muscle && ex?.id) {
                                acc[ex.muscle] = [...(acc[ex.muscle] || []), ex.id];
                            }
                            return acc;
                        }, {})}
                        exercisesByMuscle={sessionExercises.reduce<Record<string, { id: string; name: string }[]>>((acc, ex) => {
                            if (ex?.muscle && ex?.id) {
                                acc[ex.muscle] = [
                                    ...(acc[ex.muscle] || []),
                                    { id: ex.id, name: String(getTranslated(ex.name, lang) || ex.id) },
                                ];
                            }
                            return acc;
                        }, {})}
                        sessionWeek={activeSession.week}
                        trainedMusclesInMeso={Array.from(
                            new Set(
                                (state.logs || [])
                                    .filter(l => !l.skipped && l.mesoId === activeSession.mesoId)
                                    .flatMap(l => (l.exercises || []).map(e => e.muscle))
                            )
                        )}
                        prefilledSoreness={activeSession.sorenessCheckins}
                        prefilledJointPain={activeSession.inlineJointPain}
                        onCancel={() => setShowFeedbackModal(false)}
                        onConfirm={handleSaveFeedback}
                    />
                </Suspense>
            )}
            {replacingExId && (
                <Suspense fallback={null}>
                    <ExerciseSelector
                        mode="replace"
                        onSelect={handleReplace}
                        onReplaceConfirm={(exId, customDef, repeat) => handleReplace(exId, customDef, repeat)}
                        onClose={() => { setReplacingExId(null); setReplaceFilter(null); }}
                        presetMuscle={replaceFilter?.muscle}
                        sourceFilter={replaceFilter?.source}
                    />
                </Suspense>
            )}
            {addingExercise && (
                <Suspense fallback={null}>
                    <ExerciseSelector onSelect={handleAddExercise} onClose={() => setAddingExercise(false)} />
                </Suspense>
            )}
            {warmupExId && activeSession && (
                <Suspense fallback={null}>
                    <WarmupModal targetWeight={Number(sessionExercises.find(e => e.instanceId === warmupExId)?.sets?.[0]?.weight || 0)} exerciseName={getTranslated(sessionExercises.find(e => e.instanceId === warmupExId)?.name, lang)} onClose={() => setWarmupExId(null)} unit={resolveWeightUnit(config)} />
                </Suspense>
            )}
        </div>
    );
};

