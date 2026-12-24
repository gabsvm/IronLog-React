import React, { Suspense, useCallback, useMemo } from 'react';
import { pickLang } from '../../utils/i18n';
import { useApp } from '../../context/AppContext';
import { useTimerActions } from '../../context/TimerContext';
import { useStore } from '../../lib/store';
import { Layout } from '../layout/Layout';
import { HomeView } from '../../views/HomeView';
import { LazyViewBoundary } from '../ui/LazyViewBoundary';
import { LoadingSpinner, FullScreenLoading } from './AppLoading';
import { isKongSystemId } from '../../programs/kong/constants';
import type { ActiveSession, Log } from '../../types';

// Lazy Load views — keeps initial bundle small
const HistoryView = React.lazy(() => import('../../views/HistoryView').then(module => ({ default: module.HistoryView })));
const StatsView = React.lazy(() => import('../../views/StatsView').then(module => ({ default: module.StatsView })));
const NutriView = React.lazy(() => import('../../views/NutriView').then(m => ({ default: m.NutriView })));
const ExercisesView = React.lazy(() => import('../../views/ExercisesView').then(m => ({ default: m.ExercisesView })));
const ProgramEditView = React.lazy(() => import('../../views/ProgramEditView').then(m => ({ default: m.ProgramEditView })));
const SessionSummaryView = React.lazy(() => import('../../views/SessionSummaryView').then(m => ({ default: m.SessionSummaryView })));
const WorkoutView = React.lazy(() => import('../../views/WorkoutView').then(m => ({ default: m.WorkoutView })));
const ConfirmModal = React.lazy(() => import('../ui/ConfirmModal').then(m => ({ default: m.ConfirmModal })));

interface AppViewsProps {
    view: string;
    setView: (view: any, after?: () => void) => void;
    activeSession?: ActiveSession | null;
    hasActiveSession?: boolean;
    setActiveSession: (session: ActiveSession | null) => void;
    completedWorkoutLog: Log | null;
    setCompletedWorkoutLog: (log: Log | null) => void;
    onExport: () => void;
    onForceSync: () => void;
    onImportFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
    isSyncing: boolean;
    setShowAuthModal: (show: boolean) => void;
    setShowCommandPalette: (show: boolean) => void;
    setShowResetModal: (show: boolean) => void;
    setShowMesoCompleteModal: (show: boolean) => void;
    setShowKongConvertModal: (show: boolean) => void;
    onSkipSession: (dayIdx: number) => void;
}

/**
 * Q18: main view switch, moved verbatim from App (workout/summary/exercises/
 * program + the Layout tab shell). Session lifecycle handlers move with it.
 */
export const AppViews: React.FC<AppViewsProps> = ({
    view, setView,
    activeSession, hasActiveSession, setActiveSession,
    completedWorkoutLog, setCompletedWorkoutLog,
    onExport, onForceSync, onImportFile, isSyncing,
    setShowAuthModal, setShowCommandPalette, setShowResetModal,
    setShowMesoCompleteModal, setShowKongConvertModal,
    onSkipSession,
}) => {
    const {
        program, exercises, lang, logs, setLogs,
        config, rpFeedback,
        userProfile,
        personalTemplates, getNutritionSnapshot,
    } = useApp();
    const activeMeso = useStore(state => state.activeMeso);
    const setActiveMeso = useStore(state => state.setActiveMeso);
    const { setRestTimer } = useTimerActions();
    const [pendingStartDayIdx, setPendingStartDayIdx] = React.useState<number | null>(null);

    const buildAndSetSession = useCallback(async (idx: number) => {
        if (!activeMeso) { setView('program'); return; }

        const safeProgram = Array.isArray(program) ? program : [];
        let dayDef = safeProgram[idx];
        if (isKongSystemId(activeMeso.programSystem?.systemId)) {
            const [{ KONG_4DAY_V1 }, { resolveProgramDay }] = await Promise.all([
                import('../../programs/kong/kong4Day'),
                import('../../programs/engine/ProgramResolver'),
            ]);
            dayDef = resolveProgramDay(KONG_4DAY_V1, activeMeso.week, idx, activeMeso.programSystem?.substitutions);
        }
        if (!dayDef) return;

        const { SessionBuilder } = await import('../../services/SessionBuilder');
        const newSession = SessionBuilder.buildFromProgramDay(
            idx,
            dayDef,
            activeMeso,
            Array.isArray(exercises) ? exercises : [],
            Array.isArray(logs) ? logs : [],
            lang,
            rpFeedback,
            { ...config, bodyWeightKg: userProfile?.bodyWeight }
        );

        if (newSession) {
            setActiveSession(newSession);
            setView('workout');
        }
    }, [activeMeso, program, exercises, logs, lang, rpFeedback, config, userProfile?.bodyWeight, setActiveSession, setView]);

    const isSessionActive = hasActiveSession ?? Boolean(activeSession);

    const handleStartSession = useCallback((idx: number) => {
        if (!activeMeso) { setView('program'); return; }

        const currentSession = activeSession ?? useStore.getState().activeSession;

        // If an active session already exists for this exact day/meso, resume it
        if (currentSession && currentSession.mesoId === activeMeso.id && currentSession.dayIdx === idx) {
            setView('workout');
            return;
        }

        // If an active session already exists for another day/meso, prompt confirmation
        if (currentSession) {
            setPendingStartDayIdx(idx);
            return;
        }

        void buildAndSetSession(idx);
    }, [activeMeso, activeSession, setView, buildAndSetSession]);

    const handleEditProgram = useCallback(() => {
        if (isKongSystemId(activeMeso?.programSystem?.systemId)) {
            setShowKongConvertModal(true);
            return;
        }
        setView('program');
    }, [activeMeso?.programSystem?.systemId, setShowKongConvertModal, setView]);

    const homeProps = useMemo(() => ({
        startSession: handleStartSession,
        onEditProgram: handleEditProgram,
        onSkipSession,
    }), [handleStartSession, handleEditProgram, onSkipSession]);

    const handleOpenProgram = useCallback(() => setView('program'), [setView]);
    const handleOpenExercises = useCallback(() => setView('exercises'), [setView]);
    const handleOpenReset = useCallback(() => setShowResetModal(true), [setShowResetModal]);
    const handleOpenAuth = useCallback(() => setShowAuthModal(true), [setShowAuthModal]);
    const handleOpenPalette = useCallback(() => setShowCommandPalette(true), [setShowCommandPalette]);
    const handleBackHome = useCallback(() => setView('home'), [setView]);
    const handleDiscardWorkout = useCallback(() => setView('home', () => setActiveSession(null)), [setView, setActiveSession]);
    const handleCloseSummary = useCallback(() => {
        setCompletedWorkoutLog(null);
        setView('home');
    }, [setCompletedWorkoutLog, setView]);
    const handleFinishWorkout = useCallback(() => {
        const currentSession = activeSession ?? useStore.getState().activeSession;
        if (!currentSession) return;

        void (async () => {
            const [
                { completeWorkoutPipeline },
                { maybeCreateAutoBackup },
                { notifyWorkoutDone },
                { maybeExportWorkoutToHealth },
            ] = await Promise.all([
                import('../../services/workoutCompletionService'),
                import('../../services/autoBackup'),
                import('../../utils/reminders'),
                import('../../utils/healthConnect'),
            ]);

            const result = completeWorkoutPipeline({
                activeSession: currentSession,
                activeMeso,
                program: Array.isArray(program) ? program : [],
                logs: Array.isArray(logs) ? logs : [],
                userProfile,
            });

            setLogs(result.updatedLogs);

            // Q13: today's training reminder (if any) is satisfied.
            notifyWorkoutDone();

            // U9: Health Connect export (opt-in, Android app only, never throws).
            void maybeExportWorkoutToHealth(result.log);

            // Q6: automatic local snapshot (max 1 per 24 h, last 3 kept).
            void maybeCreateAutoBackup({
                program: Array.isArray(program) ? program : [],
                exercises: Array.isArray(exercises) ? exercises : [],
                logs: result.updatedLogs,
                activeMeso: result.updatedMeso ?? activeMeso,
                userProfile, ...getNutritionSnapshot(), personalTemplates,
                rpFeedback, config,
            });

            if (result.isMesoComplete) {
                setShowMesoCompleteModal(true);
            } else if (!result.isDetached && result.updatedMeso && result.updatedMeso !== activeMeso) {
                setActiveMeso(result.updatedMeso);
            }

            setRestTimer({ active: false, timeLeft: 0, duration: 0, endAt: 0 });
            setCompletedWorkoutLog(result.log);
            // Cleared atomically with the view flip: clearing before the async
            // transition exposes view==='workout' with no session (blank Layout).
            setView('summary', () => setActiveSession(null));
        })();
    }, [activeSession, activeMeso, program, logs, userProfile, setLogs, exercises, getNutritionSnapshot, personalTemplates, rpFeedback, config, setShowMesoCompleteModal, setActiveMeso, setRestTimer, setCompletedWorkoutLog, setView, setActiveSession]);

    return (
        <>
            {view === 'summary' && completedWorkoutLog ? (
                <LazyViewBoundary lang={lang} resetKey="summary">
                <Suspense fallback={<FullScreenLoading />}>
                    <SessionSummaryView
                        log={completedWorkoutLog}
                        onClose={handleCloseSummary}
                    />
                </Suspense>
                </LazyViewBoundary>
            ) : view === 'program' ? (
                <Suspense fallback={<LoadingSpinner />}>
                    <LazyViewBoundary lang={lang} resetKey="program"><ProgramEditView onBack={handleBackHome} /></LazyViewBoundary>
                </Suspense>
            ) : (
                <Layout
                    view={view as any}
                    setView={setView as any}
                    onOpenProgram={handleOpenProgram}
                    onOpenExercises={handleOpenExercises}
                    onReset={handleOpenReset}
                    onExport={onExport}
                    onForceSync={onForceSync}
                    onImportFile={onImportFile}
                    onLogin={handleOpenAuth}
                    isSyncing={isSyncing}
                    onOpenCommandPalette={handleOpenPalette}
                >
                    {view === 'workout' && isSessionActive ? (
                        <LazyViewBoundary lang={lang} resetKey="workout">
                        <Suspense fallback={<LoadingSpinner />}>
                            <WorkoutView
                                onFinish={handleFinishWorkout}
                                onDiscard={handleDiscardWorkout}
                                onBack={handleBackHome}
                            />
                        </Suspense>
                        </LazyViewBoundary>
                    ) : view === 'exercises' ? (
                        <Suspense fallback={<LoadingSpinner />}>
                            <LazyViewBoundary lang={lang} resetKey="exercises"><ExercisesView onBack={() => { setView('home'); window.dispatchEvent(new CustomEvent('gainslab:open-profile', { detail: { section: 'training' } })); }} /></LazyViewBoundary>
                        </Suspense>
                    ) : view === 'mesos' ? (
                        <HomeView {...homeProps} initialSubView="mesos" />
                    ) : view === 'templates' ? (
                        <HomeView {...homeProps} initialSubView="templates" />
                    ) : (view === 'home' || (view === 'workout' && !isSessionActive)) ? (
                        <HomeView {...homeProps} initialSubView="workout" />
                    ) : view === 'history' ? (
                        <Suspense fallback={<LoadingSpinner />}>
                            <LazyViewBoundary lang={lang} resetKey={view}><HistoryView /></LazyViewBoundary>
                        </Suspense>
                    ) : view === 'stats' ? (
                        <Suspense fallback={<LoadingSpinner />}>
                            <LazyViewBoundary lang={lang} resetKey={view}><StatsView /></LazyViewBoundary>
                        </Suspense>
                    ) : view === 'nutrition' ? (
                        <Suspense fallback={<LoadingSpinner />}>
                            <LazyViewBoundary lang={lang} resetKey={view}><NutriView /></LazyViewBoundary>
                        </Suspense>
                    ) : null}
                </Layout>
            )}

            {pendingStartDayIdx !== null && (
                <Suspense fallback={null}>
                    <ConfirmModal
                        isOpen={true}
                        title={pickLang(lang, { en: 'Replace active workout', es: 'Reemplazar sesión activa' })}
                        description={pickLang(lang, {
                            en: 'You already have a workout in progress. Do you want to discard it and start this new workout?',
                            es: 'Ya tienes un entrenamiento en curso. ¿Deseas descartarlo y comenzar este nuevo entrenamiento?',
                        })}
                        confirmText={pickLang(lang, { en: 'Start new', es: 'Comenzar nueva' })}
                        cancelText={pickLang(lang, { en: 'Cancel', es: 'Cancelar' })}
                        variant="danger"
                        onConfirm={() => {
                            const idx = pendingStartDayIdx;
                            setPendingStartDayIdx(null);
                            void buildAndSetSession(idx);
                        }}
                        onCancel={() => setPendingStartDayIdx(null)}
                    />
                </Suspense>
            )}
        </>
    );
};
