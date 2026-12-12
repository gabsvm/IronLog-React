// S6: HomeView state, effects and handlers, moved verbatim from
// views/HomeViewImpl.tsx (the view is now an orchestrator).
import React, { useState, useMemo, useEffect } from 'react';
import { useApp, useAppConfig, useAppPreferences, useTutorial } from '../../context/AppContext';
import { TRANSLATIONS } from '../../constants';
import { getTranslated } from '../../utils';
import { usePro } from '../../hooks/usePro';
import { GlobalTemplate, ProgramGuideId } from '../../types';
import { triggerHaptic, updateWidgetData } from '../../utils/audio';
import { scheduleWhenIdle } from '../../lib/idle';
import { useStore } from '../../lib/store';
import {
    KONG_4DAY_SYSTEM_ID,
    getKongBlockSummaryForWeek,
    isKongSystemId,
} from '../../programs/kong/constants';
import { KONG_4DAY_V1 } from '../../programs/kong/kong4Day';
import { resolveProgramWeek } from '../../programs/engine/ProgramResolver';
import { startProgramRun } from '../../programs/engine/ProgramRunHelpers';
import { needsTemplateMetadataOnHome } from '../../data/templateMetadata';
import { pickLang } from '../../utils/i18n';
import { isRpAutoDeloadWeek } from '../../utils/rpAutoregulation';
import { getDayProjectedSetSummary } from '../../utils/rpFeedbackEngine';

export interface HomeViewProps {
    startSession: (dayIdx: number) => void;
    onEditProgram: () => void;
    onSkipSession?: (dayIdx: number) => void;
    onStartFreeSession?: () => void;
    initialSubView?: 'workout' | 'mesos' | 'templates';
}

export const useHomeViewState = ({ startSession, onEditProgram, onSkipSession, onStartFreeSession, initialSubView }: HomeViewProps) => {
    const { program, logs, rpFeedback, isAppLoading, setProgram, globalTemplates, personalTemplates, userProfile, exercises, ensureGlobalTemplatesLoaded } = useApp();
    const { lang } = useAppPreferences();
    const { tutorialProgress, markTutorialSeen } = useTutorial();
    const { config } = useAppConfig();
    const activeSession = useStore(state => state.activeSession);
    const activeMeso = useStore(state => state.activeMeso);
    const setActiveMeso = useStore(state => state.setActiveMeso);
    const t = TRANSLATIONS[lang] || TRANSLATIONS['en'];
    const h = t.homeView;
    const kongBlock = isKongSystemId(activeMeso?.programSystem?.systemId)
        ? getKongBlockSummaryForWeek(activeMeso!.week)
        : null;

    const { isPro, checkPro, showPaywall, setShowPaywall, featureAttempted } = usePro();

    const tm = (key: string) => {
        if (!key || typeof key !== 'string') return 'Unknown';
        const val = (t.muscle as any)[key];
        return typeof val === 'string' ? val : key;
    };

    const [showCompleteModal, setShowCompleteModal] = useState<'week' | 'meso' | null>(null);
    const [showMesoSettings, setShowMesoSettings] = useState(false);
    const [showPlanActions, setShowPlanActions] = useState(false);
    const [skipConfirmationId, setSkipConfirmationId] = useState<number | null>(null);
    const [showTemplateSelector, setShowTemplateSelector] = useState(false);
    const [showGuidelines, setShowGuidelines] = useState(false);
    const [transitionBlock, setTransitionBlock] = useState<number | null>(null);
    const [showKongHub, setShowKongHub] = useState(false);

    // --- MESO SETTINGS LOCAL STATE ---
    const [editWeeks, setEditWeeks] = useState(4);

    const activeMesoWeek = activeMeso?.week;
    const activeMesoProgramSystem = activeMeso?.programSystem;

    useEffect(() => {
        if (!isKongSystemId(activeMesoProgramSystem?.systemId)) return;
        const block = activeMesoWeek === 5 ? 2 : activeMesoWeek === 9 ? 3 : null;
        if (!block) return;
        const key = `${KONG_4DAY_SYSTEM_ID}:block:${block}`;
        if (!(activeMesoProgramSystem?.seenBlockIntros || []).includes(key)) setTransitionBlock(block);
    }, [activeMesoWeek, activeMesoProgramSystem]);

    useEffect(() => {
        const cancel = scheduleWhenIdle(() => {
            void import('../../components/workout/WorkoutSortableList');
            void import('../../components/workout/SortableExerciseCardImpl');
        });
        return cancel;
    }, []);

    const closeTransition = () => {
        if (!activeMeso || !transitionBlock) return;
        const key = `${KONG_4DAY_SYSTEM_ID}:block:${transitionBlock}`;
        setActiveMeso(prev => prev?.programSystem ? { ...prev, programSystem: { ...prev.programSystem, seenBlockIntros: [...(prev.programSystem.seenBlockIntros || []), key] } } : prev);
        setTransitionBlock(null);
    };
    const [editDeload, setEditDeload] = useState(false);
    const [editMaxSets, setEditMaxSets] = useState<number | null>(null);
    const [editVolumeProfile, setEditVolumeProfile] = useState<'conservative' | 'standard' | 'aggressive'>('standard');
    const [editSkipDeloadAccessories, setEditSkipDeloadAccessories] = useState(false);
    const [editNote, setEditNote] = useState('');
    const [editStageId, setEditStageId] = useState<string>('');

    const activeTemplate = useMemo(() => {
        if (!activeMeso) return null;
        const all = [...(personalTemplates || []), ...(globalTemplates || [])];
        return all.find(tpl => tpl.id === activeMeso.mesoType) || null;
    }, [activeMeso, personalTemplates, globalTemplates]);

    const availableStages = useMemo(() => {
        return activeTemplate?.stages && activeTemplate.stages.length > 1 ? activeTemplate.stages : null;
    }, [activeTemplate]);

    const currentStage = useMemo(() => {
        if (!availableStages) return null;
        return availableStages.find(s => s.id === (activeMeso?.stageId || activeTemplate?.defaultStageId)) || availableStages[0];
    }, [availableStages, activeMeso?.stageId, activeTemplate?.defaultStageId]);

    const nextStage = useMemo(() => {
        if (!availableStages || !currentStage) return null;
        const idx = availableStages.findIndex(s => s.id === currentStage.id);
        if (idx < 0) return null;
        return availableStages[(idx + 1) % availableStages.length];
    }, [availableStages, currentStage]);

    useEffect(() => {
        if (activeMeso && showMesoSettings) {
            setEditWeeks(activeMeso.targetWeeks || activeMeso.duration || 4);
            setEditDeload(activeMeso.isDeload || false);
            setEditMaxSets(activeMeso.maxSetsPerExercise ?? null);
            setEditVolumeProfile(activeMeso.volumeProfile || 'standard');
            setEditSkipDeloadAccessories(Boolean(activeMeso.skipDeloadAccessories));
            setEditNote(activeMeso.note || '');
            setEditStageId(activeMeso.stageId || activeTemplate?.defaultStageId || activeTemplate?.stages?.[0]?.id || '');
        }
    }, [activeMeso, showMesoSettings, activeTemplate]);

    useEffect(() => {
        if (globalTemplates.length > 0) return;
        if (
            showTemplateSelector ||
            showMesoSettings ||
            initialSubView === 'templates' ||
            (activeMeso && needsTemplateMetadataOnHome(activeMeso))
        ) {
            void ensureGlobalTemplatesLoaded?.();
        }
    }, [globalTemplates.length, showTemplateSelector, showMesoSettings, initialSubView, activeMeso, ensureGlobalTemplatesLoaded]);

    // Find the current active guideline images & native guideId
    const currentGuidelineImages = useMemo(() => {
        if (!activeMeso) return null;
        // Find matching global template to get the images
        const template = globalTemplates.find(t => t.id === activeMeso.mesoType);
        return template?.guidelineImages;
    }, [activeMeso, globalTemplates]);

    const currentGuideId = useMemo<ProgramGuideId | null>(() => {
        if (!activeMeso) return null;
        if (activeTemplate?.guideId) return activeTemplate.guideId;
        const mesoType = String(activeMeso.mesoType || '');
        if (mesoType === 'full_body' || mesoType.startsWith('rp_')) {
            return 'rp_mpt';
        }
        return null;
    }, [activeMeso, activeTemplate]);

    const hasGuidelines = Boolean(
        currentGuideId || (currentGuidelineImages && currentGuidelineImages.length > 0),
    );

    const handleSaveSettings = () => {
        if (!activeMeso) return;
        const selectedStage = availableStages && editStageId ? availableStages.find(s => s.id === editStageId) : undefined;
        const prevStageId = activeMeso.stageId || activeTemplate?.defaultStageId;
        const stageChanged = !!(selectedStage && selectedStage.id !== prevStageId);

        if (selectedStage && stageChanged) {
            setProgram(selectedStage.program);
            const newPlan = selectedStage.program.map(day => (day.slots || []).map(slot => slot.exerciseId || null));
            if (selectedDayIdx >= selectedStage.program.length) {
                setSelectedDayIdx(0);
            }
            const currentSession = useStore.getState().activeSession;
            if (currentSession && currentSession.mesoId === activeMeso.id) {
                useStore.getState().setActiveSession(null);
            }
            setActiveMeso(prev => prev ? {
                ...prev,
                stageId: selectedStage.id,
                rpPhase: selectedStage.rpPhase ?? prev.rpPhase,
                ratingClamp: selectedStage.ratingClamp ?? prev.ratingClamp,
                plan: newPlan,
                week: Math.min(prev.week, editWeeks),
                targetWeeks: editWeeks,
                duration: editWeeks,
                isDeload: editDeload,
                condensedDeload: false,
                preDeloadProgram: undefined,
                maxSetsPerExercise: editMaxSets,
                volumeProfile: editVolumeProfile,
                skipDeloadAccessories: editSkipDeloadAccessories,
                note: editNote
            } : null);
        } else {
            const shouldRestorePreDeload = Boolean(activeMeso.isDeload && !editDeload && activeMeso.condensedDeload && activeMeso.preDeloadProgram);
            const restoredProgram = shouldRestorePreDeload ? activeMeso.preDeloadProgram! : undefined;
            if (restoredProgram) {
                setProgram(restoredProgram);
            }
            const restoredPlan = restoredProgram
                ? restoredProgram.map(day => (day.slots || []).map(slot => slot.exerciseId || null))
                : undefined;
            setActiveMeso(prev => prev ? {
                ...prev,
                stageId: selectedStage ? selectedStage.id : prev.stageId,
                ...(restoredPlan ? { plan: restoredPlan } : {}),
                week: Math.min(prev.week, editWeeks),
                targetWeeks: editWeeks,
                duration: editWeeks,
                isDeload: editDeload,
                condensedDeload: editDeload ? prev.condensedDeload : false,
                preDeloadProgram: editDeload ? prev.preDeloadProgram : undefined,
                maxSetsPerExercise: editMaxSets,
                volumeProfile: editVolumeProfile,
                skipDeloadAccessories: editSkipDeloadAccessories,
                note: editNote
            } : null);
        }
        setShowMesoSettings(false);
    };

    // Stable references — the conditional `Array.isArray ? : []` was making
    // downstream useMemo dependency arrays churn every render.
    const safeProgram = useMemo(() => (Array.isArray(program) ? program : []), [program]);
    const safeLogs = useMemo(() => (Array.isArray(logs) ? logs : []), [logs]);

    // Single O(N) scan to compute all log-derived metrics for the Home screen
    const {
        uniqueDaysDone, weekComplete, nextWorkoutIdx, isSessionActive, logsForWeek,
        estimatedMin, adherencePct
    } = useMemo(() => {
        if (!activeMeso) {
            return { uniqueDaysDone: new Set(), weekComplete: false, nextWorkoutIdx: -1, isSessionActive: false, nextDayDef: null, logsForWeek: [], estimatedMin: 0, adherencePct: null };
        }

        // 1. O(N) Pass: Gather all logs for the current meso
        const mesoLogs = safeLogs.filter(l => l.mesoId === activeMeso.id);
        
        // 2. Weekly computations
        const currentWeekLogs = mesoLogs.filter(l => l.week === activeMeso.week);
        const total = safeProgram.length;
        const daysDone = new Set(currentWeekLogs.map(l => l.dayIdx).filter(idx => idx >= 0 && idx < total));
        const isComplete = daysDone.size >= total && total > 0;

        let nextIdx = -1;
        for (let i = 0; i < total; i++) {
            if (!daysDone.has(i)) {
                nextIdx = i;
                break;
            }
        }
        if (nextIdx === -1 && isComplete) nextIdx = -1;

        const active = !!(activeSession && activeSession.mesoId === activeMeso.id && activeSession.dayIdx === nextIdx);
        const nextDef = nextIdx !== -1 ? safeProgram[nextIdx] : null;

        // 3. Adherence computations
        let pct: number | null = null;
        if (mesoLogs.length > 0) {
            const completed = mesoLogs.filter(l => !l.skipped).length;
            pct = Math.round((completed / mesoLogs.length) * 100);
        }

        // 4. Estimation computation
        let est = 0;
        if (nextIdx !== -1) {
            const sameDayLogs = mesoLogs.filter(l => l.dayIdx === nextIdx && !l.skipped && l.duration > 0).slice(-3);
            if (sameDayLogs.length > 0) {
                const avgSec = sameDayLogs.reduce((s, l) => s + l.duration, 0) / sameDayLogs.length;
                est = Math.round(avgSec / 60);
            } else {
                const totalSets = (nextDef?.slots || []).reduce((s: number, slot: any) => s + (slot.setTarget || 3), 0);
                est = totalSets > 0 ? Math.round(totalSets * 2.5) : 0;
            }
        }

        return {
            uniqueDaysDone: daysDone,
            weekComplete: isComplete,
            nextWorkoutIdx: nextIdx,
            isSessionActive: active,
            logsForWeek: currentWeekLogs,
            estimatedMin: est,
            adherencePct: pct
        };
    }, [activeMeso, activeSession, safeLogs, safeProgram]);

    const [selectedDayIdx, setSelectedDayIdx] = useState<number>(nextWorkoutIdx !== -1 ? nextWorkoutIdx : 0);

    useEffect(() => {
        if (nextWorkoutIdx !== -1) {
            setSelectedDayIdx(nextWorkoutIdx);
        } else if (safeProgram.length > 0 && selectedDayIdx >= safeProgram.length) {
            setSelectedDayIdx(0);
        }
    }, [nextWorkoutIdx, safeProgram.length, selectedDayIdx]);

    // Q17: publish the next session name to the Android widget (no-op on web).
    useEffect(() => {
        if (!activeMeso) return;
        const dayDef = nextWorkoutIdx !== -1 ? safeProgram[nextWorkoutIdx] : null;
        updateWidgetData(dayDef ? String(getTranslated(dayDef.dayName, lang)) : '');
    }, [activeMeso, nextWorkoutIdx, safeProgram, lang]);

    // Memoized estimate for the currently selected day. Previously this ran as
    // an IIFE inside the JSX, so the O(N) scan over logs fired on every render —
    // including every rest-timer tick that re-renders the home shell.
    const selectedDayEstimatedMin = useMemo(() => {
        if (!activeMeso) return 0;
        const dayDef = safeProgram[selectedDayIdx];
        if (!dayDef) return 0;
        const sameDayLogs = safeLogs
            .filter(l => l.mesoId === activeMeso.id && l.dayIdx === selectedDayIdx && !l.skipped && l.duration > 0)
            .slice(-3);
        if (sameDayLogs.length > 0) {
            const avgSec = sameDayLogs.reduce((s, l) => s + l.duration, 0) / sameDayLogs.length;
            return Math.round(avgSec / 60);
        }
        const totalSets = (dayDef.slots || []).reduce((s: number, slot: any) => s + (slot.setTarget || 3), 0);
        return totalSets > 0 ? Math.round(totalSets * 2.5) : 0;
    }, [activeMeso, safeLogs, safeProgram, selectedDayIdx]);

    // Handlers
    const handleSkipClick = (e: React.MouseEvent, dayIdx: number) => { e.stopPropagation(); setSkipConfirmationId(dayIdx); };
    const confirmSkip = () => {
        if (onSkipSession && skipConfirmationId !== null) {
            onSkipSession(skipConfirmationId);
            triggerHaptic('medium');
        }
        setSkipConfirmationId(null);
    };
    const handleFinishMeso = () => { setActiveMeso(null); setShowCompleteModal(null); };
    const handleAdvanceToNextStage = async () => {
        if (!activeMeso || !activeTemplate) return false;
        const { buildNextStageTransition } = await import('../../utils/mesoDraft');
        const transition = buildNextStageTransition({
            prevMeso: activeMeso,
            currentTemplate: activeTemplate,
            currentStageId: activeMeso.stageId || currentStage?.id,
            currentProgram: safeProgram,
            logs: safeLogs,
            experience: userProfile?.experience,
            lang: pickLang(lang, { en: 'en', es: 'es' }),
        });
        if (!transition) return false;

        setProgram(transition.nextProgram);
        const currentSession = useStore.getState().activeSession;
        if (currentSession && currentSession.mesoId === activeMeso.id) {
            useStore.getState().setActiveSession(null);
        }
        setActiveMeso({
            id: Date.now(),
            name: getTranslated(activeTemplate.title, lang as any),
            mesoType: activeTemplate.id,
            week: 1,
            targetWeeks: transition.targetWeeks,
            duration: transition.targetWeeks,
            isDeload: false,
            plan: transition.nextPlan,
            stageId: transition.nextStage.id,
            rpPhase: transition.rpPhase,
            ratingClamp: transition.ratingClamp,
            musclePriorities: activeMeso.musclePriorities,
            maxSetsPerExercise: activeMeso.maxSetsPerExercise,
            volumeProfile: activeMeso.volumeProfile,
            skipDeloadAccessories: activeMeso.skipDeloadAccessories,
        });
        triggerHaptic('success');
        setShowCompleteModal(null);
        return true;
    };
    const handleFinishWeek = () => {
        if (!activeMeso) return;
        setActiveMeso(prev => {
            if (!prev) return null;
            const nextWeek = prev.week + 1;
            const targetWeeks = prev.targetWeeks || prev.duration || 5;
            return {
                ...prev,
                week: nextWeek,
                isDeload: isRpAutoDeloadWeek(nextWeek, targetWeeks, prev.rpPhase),
            };
        });
        triggerHaptic('success');
        setShowCompleteModal(null);
    };

    // --- TEMPLATE LOGIC ---
    const handleOpenTemplateSelector = () => {
        void ensureGlobalTemplatesLoaded?.();
        setShowTemplateSelector(true);
    };

    const handleSelectTemplate = (tpl: GlobalTemplate): boolean => {
        if (tpl.isPro && !checkPro("Pro Template")) return false;

        const initialStage = tpl.stages && tpl.stages.length > 0
            ? (tpl.stages.find(s => s.id === (tpl.defaultStageId || tpl.stages![0].id)) || tpl.stages[0])
            : undefined;
        const initialProgram = initialStage?.program || tpl.program;
        const initialWeeks = initialStage?.defaultWeeks || 5;

        setProgram(initialProgram);

        // Auto-start Meso
        const plan = initialProgram.map(day => (day.slots || []).map(slot => slot.exerciseId || null));
        setActiveMeso({
            id: Date.now(),
            name: getTranslated(tpl.title, lang as any),
            mesoType: tpl.id, // Using ID as type for tracking
            week: 1,
            targetWeeks: initialWeeks,
            isDeload: false,
            plan: plan,
            duration: initialWeeks,
            ...(initialStage
                ? {
                      stageId: initialStage.id,
                      ...(initialStage.rpPhase ? { rpPhase: initialStage.rpPhase } : {}),
                      ...(initialStage.ratingClamp ? { ratingClamp: initialStage.ratingClamp } : {}),
                  }
                : {}),
        });

        setShowTemplateSelector(false);
        triggerHaptic('success');
        return true;
    };

    const handleSelectProgram = (programId: string) => {
        if (!isKongSystemId(programId)) return;
        const firstWeek = resolveProgramWeek(KONG_4DAY_V1, 1);
        setProgram(firstWeek);
        const plan = firstWeek.map((day) => (day.slots || []).map((slot) => slot.exerciseId || null));
        setActiveMeso({
            id: Date.now(),
            name: 'KONG · Savage Size',
            mesoType: KONG_4DAY_V1.id,
            week: 1,
            targetWeeks: KONG_4DAY_V1.durationWeeks,
            isDeload: false,
            plan,
            duration: KONG_4DAY_V1.durationWeeks,
            programSystem: startProgramRun(KONG_4DAY_V1, userProfile?.bodyWeight),
        });
        setShowTemplateSelector(false);
        triggerHaptic('success');
    };

    const handleCreateCustom = async () => {
        // Open ProgramEditView in isolated scratch-draft mode without wiping active meso/program
        const { setMesoEditorIntent } = await import('../../utils/mesoDraft');
        setMesoEditorIntent('scratch');
        setShowTemplateSelector(false);
        onEditProgram(); // Navigate to Editor
    };

    const mesoSettingsTutorialSteps = [
        { targetId: 'tut-meso-duration', title: t.tutorial.mesoSettings[0].title, text: t.tutorial.mesoSettings[0].text, position: 'bottom' as const },
        { targetId: 'tut-meso-deload', title: t.tutorial.mesoSettings[1].title, text: t.tutorial.mesoSettings[1].text, position: 'bottom' as const },
        { targetId: 'tut-meso-edit', title: t.tutorial.mesoSettings[2].title, text: t.tutorial.mesoSettings[2].text, position: 'bottom' as const },
        { targetId: 'tut-meso-notes', title: t.tutorial.mesoSettings[3].title, text: t.tutorial.mesoSettings[3].text, position: 'top' as const }
    ];

    const daySetSummaries = useMemo(() => {
        const weekNum = activeMeso?.week ?? 1;
        return (safeProgram || []).map((day, idx) =>
            getDayProjectedSetSummary({
                day,
                dayIdx: idx,
                week: weekNum,
                meso: activeMeso,
                logs: safeLogs,
                rpFeedback,
                library: Array.isArray(exercises) ? exercises : [],
                rpEnabled: Boolean(config?.rpEnabled),
            }),
        );
    }, [safeProgram, activeMeso, safeLogs, rpFeedback, exercises, config?.rpEnabled]);

    const homeTutorialSteps = [
        { targetId: 'tut-up-next', title: t.tutorial.home[0].title, text: t.tutorial.home[0].text, position: 'bottom' as const },
        ...(hasGuidelines ? [{ targetId: 'tut-guidelines', title: t.tutorial.home[1].title, text: t.tutorial.home[1].text, position: 'bottom' as const }] : []),
        { targetId: 'tut-settings-btn', title: t.tutorial.home[2].title, text: t.tutorial.home[2].text, position: 'bottom' as const },
        { targetId: 'tut-nav-bar', title: t.tutorial.home[3].title, text: t.tutorial.home[3].text, position: 'top' as const }
    ];


    return {
        startSession,
        onEditProgram,
        onSkipSession,
        onStartFreeSession,
        uniqueDaysDone,
        weekComplete,
        nextWorkoutIdx,
        isSessionActive,
        logsForWeek,
        estimatedMin,
        adherencePct,
        program,
        logs,
        isAppLoading,
        setProgram,
        globalTemplates,
        personalTemplates,
        userProfile,
        exercises,
        lang,
        tutorialProgress,
        markTutorialSeen,
        config,
        activeSession,
        activeMeso,
        setActiveMeso,
        t,
        h,
        kongBlock,
        isPro,
        checkPro,
        showPaywall,
        setShowPaywall,
        featureAttempted,
        tm,
        showCompleteModal,
        setShowCompleteModal,
        showMesoSettings,
        setShowMesoSettings,
        showPlanActions,
        setShowPlanActions,
        skipConfirmationId,
        setSkipConfirmationId,
        showTemplateSelector,
        setShowTemplateSelector,
        showGuidelines,
        setShowGuidelines,
        transitionBlock,
        setTransitionBlock,
        showKongHub,
        setShowKongHub,
        editWeeks,
        setEditWeeks,
        closeTransition,
        editDeload,
        setEditDeload,
        editMaxSets,
        setEditMaxSets,
        editVolumeProfile,
        setEditVolumeProfile,
        editSkipDeloadAccessories,
        setEditSkipDeloadAccessories,
        editNote,
        setEditNote,
        availableStages,
        currentStage,
        nextStage,
        editStageId,
        setEditStageId,
        currentGuidelineImages,
        currentGuideId,
        hasGuidelines,
        handleSaveSettings,
        safeProgram,
        daySetSummaries,
        safeLogs,
        selectedDayIdx,
        setSelectedDayIdx,
        selectedDayEstimatedMin,
        handleSkipClick,
        confirmSkip,
        handleFinishMeso,
        handleAdvanceToNextStage,
        handleFinishWeek,
        handleOpenTemplateSelector,
        handleSelectTemplate,
        handleSelectProgram,
        handleCreateCustom,
        mesoSettingsTutorialSteps,
        homeTutorialSteps,
    };
};

export type HomeViewState = ReturnType<typeof useHomeViewState>;
