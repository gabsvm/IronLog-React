import React, { useContext, useEffect, useRef, useState, PropsWithChildren, useMemo, useCallback } from 'react';
import { AppState, Lang, Theme, ColorTheme, EffectsMode, ResolvedEffects, ExerciseDef, Log, ProgramDay, TutorialState, GlobalTemplate, UserProfile, BeforeInstallPromptEvent, NutritionLog, CardioSession, NutritionGoal, MacroGoals, BodyLog, CustomFood, DirtySyncSection, SectionSyncMeta, WeightUnit, EquipmentType } from '../types';
import { ALL_EQUIPMENT_IDS } from '../utils/equipment';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { usePersistedState } from '../hooks/usePersistedState';
import { TimerProvider } from './TimerContext';
import { HomeSkeleton } from '../components/ui/SkeletonLoader';
import { useAuth } from './AuthContext';
import { useStore } from '../lib/store';
import { isMeaningfullyEmptyLocalState } from '../services/syncHelpers';
import { SyncMetaContextType, SyncStatusContextType, NutritionContextType, NutritionSnapshot, AppActionsContextType, AppContext, AppActionsContext, NutritionContext, SyncMetaContext, SyncStatusContext, AppPreferencesContext, AppConfigContext, TutorialContext, INITIAL_TUTORIAL_STATE } from './app/appContexts';
import { useDefaultsBootstrap } from './app/useDefaultsBootstrap';
import { useAppBootstrapEffects } from './app/useAppBootstrapEffects';
import { useLanguage } from './app/useLanguage';
import type { DirtyTrackingContext } from './app/useDirtySection';
import { useInitialCloudDownload } from './app/useInitialCloudDownload';
import { useCloudUploads } from './app/useCloudUploads';
import { useThemeAndWakeLock } from './app/useThemeAndWakeLock';

if (typeof window !== 'undefined') {
    (window as any).__ironlog_isMeaningfullyEmptyLocalState = isMeaningfullyEmptyLocalState;
}

// S6: types/contexts moved to context/app/appContexts; re-exported for existing importers.
export type { SyncMetaContextType, SyncStatusContextType, NutritionContextType, NutritionSnapshot, AppActionsContextType } from './app/appContexts';

const DEFAULT_NUTRITION_GOAL: NutritionGoal = { calories: 2500, protein: 180, carbs: 280, fat: 70 };
const DEFAULT_USER_PROFILE: UserProfile = {
    experience: 'intermediate',
    daysPerWeek: 4,
    goal: 'hypertrophy',
    sessionDuration: 'medium',
};

export const AppProvider = ({ children }: PropsWithChildren) => {
    const { user, subscription } = useAuth();

    // --- Synchronous Config ---
    // S7: language preference + lazy dictionary loading.
    const { lang, setLang } = useLanguage();

    const [theme, setTheme] = useLocalStorage<Theme>('il_theme_v1', 'dark');
    const [colorTheme, setColorTheme] = useLocalStorage<ColorTheme>('il_color_theme_v1', 'iron');

    // FIXED: Default to FALSE for PRO features
    const [showRIR, setShowRIR] = useLocalStorage('il_cfg_rir', false);
    const [rpEnabled, setRpEnabled] = useLocalStorage('il_cfg_rp', true);

    useEffect(() => {
        if (typeof window === 'undefined') return;
        try {
            const migratedKey = 'il_rp_enabled_migrated_v1';
            if (!window.localStorage.getItem(migratedKey)) {
                window.localStorage.setItem(migratedKey, '1');
                if (!rpEnabled) {
                    setRpEnabled(true);
                }
            }
        } catch {
            // ignore storage access issues
        }
    }, [rpEnabled, setRpEnabled]);

    const [rpTargetRIR, setRpTargetRIR] = useLocalStorage('il_cfg_rp_rir', 2);
    const [keepScreenOn, setKeepScreenOn] = useLocalStorage('il_cfg_screen', false);
    const [weightUnit, setWeightUnit] = useLocalStorage<WeightUnit>('il_cfg_weight_unit', 'kg');
    const [restTimerDisplay, setRestTimerDisplay] = useLocalStorage<'compact' | 'expanded'>('il_cfg_rest_display', 'compact');
    const [autoMatchWeight, setAutoMatchWeight] = useLocalStorage<boolean>('il_cfg_auto_match', true);
    const [useExerciseTypeFilters, setUseExerciseTypeFilters] = useLocalStorage<boolean>('il_cfg_equip_filter', false);
    const [preferredEquipment, setPreferredEquipment] = useLocalStorage<EquipmentType[]>('il_cfg_preferred_equip', ALL_EQUIPMENT_IDS);
    const [tutorialProgress, setTutorialProgress] = useLocalStorage<TutorialState>('il_tutorial_v2', INITIAL_TUTORIAL_STATE);

    // --- Heavy Data (IndexedDB) ---
    const [program, setProgram, programLoading] = usePersistedState<ProgramDay[]>('il_prog_v16', [], 1000);
    const [exercises, setExercises, exLoading] = usePersistedState<ExerciseDef[]>('il_ex_v16', [], 1000);
    const [logs, setLogs, logsLoading] = usePersistedState<Log[]>('il_logs_v16', [], 1000);

    const DEFAULT_NUTRITION_GOAL: NutritionGoal = { calories: 2500, protein: 180, carbs: 280, fat: 70 };
    const [nutritionLogs, setNutritionLogs] = usePersistedState<NutritionLog[]>('il_nutrition_v1', [], 1000);
    const [cardioSessions, setCardioSessions] = usePersistedState<CardioSession[]>('il_cardio_v1', [], 1000);
    const [nutritionGoal, setNutritionGoal] = usePersistedState<NutritionGoal>('il_nut_goal_v1', DEFAULT_NUTRITION_GOAL, 500);

    // NEW: User Profile Persistence
    const [userProfile, setUserProfile, profileLoading] = usePersistedState<UserProfile>('il_profile_v1', DEFAULT_USER_PROFILE, 1000);

    const [globalTemplates, setGlobalTemplates] = useState<GlobalTemplate[]>([]);
    const [personalTemplates, setPersonalTemplates] = usePersistedState<GlobalTemplate[]>('il_personal_templates_v1', [], 1000);
    const [defaultLibrary, setDefaultLibrary] = useState<ExerciseDef[] | null>(null);
    const [defaultTemplate, setDefaultTemplate] = useState<ProgramDay[] | null>(null);
    const [baseTemplates, setBaseTemplates] = useState<GlobalTemplate[] | null>(null);
    const [defaultsLoading, setDefaultsLoading] = useState(true);
    const [rpFeedback, setRpFeedback, fbLoading] = usePersistedState<AppState['rpFeedback']>('il_rp_fb_v1', {}, 1000);
    const [hasSeenOnboarding, setHasSeenOnboarding, onboardingLoading] = usePersistedState<boolean>('il_onboarded_v2', false, 1000);
    const [localLastUpdated, setLocalLastUpdated] = usePersistedState<number>('il_last_sync_ts', 0, 1000);
    const [localSectionSyncMeta, setLocalSectionSyncMeta] = usePersistedState<SectionSyncMeta>('il_section_sync_meta_v1', {}, 1000);

    const localLastUpdatedRef = useRef(localLastUpdated);
    localLastUpdatedRef.current = localLastUpdated;
    const localSectionSyncMetaRef = useRef(localSectionSyncMeta);
    localSectionSyncMetaRef.current = localSectionSyncMeta;

    const getLocalLastUpdated = useCallback(() => localLastUpdatedRef.current, []);
    const getLocalSectionSyncMeta = useCallback(() => localSectionSyncMetaRef.current, []);

    // NEW: Nutrition & Body Tracking Persistence
    const [bodyLogs, setBodyLogs] = usePersistedState<BodyLog[]>('il_body_v1', [], 1000);
    const [macroGoals, setMacroGoals] = usePersistedState<MacroGoals | null>('il_macros_v1', null, 500);
    const [customFoods, setCustomFoods] = usePersistedState<CustomFood[]>('il_custom_foods_v1', [], 1000);

    const [pendingCloudData, setPendingCloudData] = useState<Partial<AppState> | null>(null);
    const [pendingCloudSections, setPendingCloudSections] = useState<DirtySyncSection[]>([]);
    const [hasCheckedSync, setHasCheckedSync] = useState(false);
    const [isOnline, setIsOnline] = useState(navigator.onLine);
    const [syncStatus, setSyncStatus] = useState({
        pending: 0,
        isSyncing: false,
        lastSyncedAt: null as number | null,
    });

    // Initialize with global if available (captured in index.html)
    const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(window.deferredPrompt || null);
    const [isStandalone, setIsStandalone] = useState(false);
    const [effectsMode, setEffectsMode] = useLocalStorage<EffectsMode>('il_effects_mode', 'system');
    const [resolvedEffects, setResolvedEffects] = useState<ResolvedEffects>('balanced');
    const [reducedEffects, setReducedEffects] = useState(false);

    const isStoreLoading = useStore(state => state.isStoreLoading);
    const activeMeso = useStore(state => state.activeMeso);

    const needsDefaultBootstrap =
        defaultsLoading &&
        !programLoading &&
        !exLoading &&
        (program.length === 0 || exercises.length === 0);

    // Keep the training core atomic at launch, but do not hold the first
    // interactive Home render behind data that is only used by Nutrition.
    // Those stores still hydrate safely in the background before their lazy
    // view is opened; this only removes an unnecessary global loading gate.
    const isAppLoading =
        isStoreLoading ||
        programLoading ||
        exLoading ||
        logsLoading ||
        fbLoading ||
        onboardingLoading ||
        profileLoading ||
        needsDefaultBootstrap;
    const wakeLockRef = useRef<WakeLockSentinel | null>(null);
    const dirtyInitRef = useRef(new Set<DirtySyncSection>());
    const suppressDirtyRef = useRef(false);
    const foregroundFlushRef = useRef(false);

    // T4: context for useDirtySection (dirty tracking per synced section).
    const dirtyTracking = useMemo<DirtyTrackingContext>(() => ({
        isAppLoading, hasCheckedSync, suppressDirtyRef, dirtyInitRef, setLocalSectionSyncMeta,
    }), [isAppLoading, hasCheckedSync, setLocalSectionSyncMeta]);

    const withDirtyTrackingSuppressed = useCallback(async (callback: () => void | Promise<void>) => {
        suppressDirtyRef.current = true;
        const release = () => {
            window.setTimeout(() => {
                suppressDirtyRef.current = false;
            }, 0);
        };

        try {
            await callback();
        } catch (error) {
            release();
            throw error;
        }
        release();
    }, []);

    // S6: bootstrap effects, cloud sync and theme/wake-lock live in context/app/.
    const { ensureGlobalTemplatesLoaded } = useDefaultsBootstrap({
        program,
        setProgram,
        programLoading,
        exercises,
        setExercises,
        exLoading,
        setGlobalTemplates,
        defaultLibrary,
        setDefaultLibrary,
        defaultTemplate,
        setDefaultTemplate,
        baseTemplates,
        setBaseTemplates,
        setDefaultsLoading,
    });

    const { installApp } = useAppBootstrapEffects({
        user,
        showRIR,
        rpEnabled,
        rpTargetRIR,
        keepScreenOn,
        weightUnit,
        restTimerDisplay,
        autoMatchWeight,
        useExerciseTypeFilters,
        preferredEquipment,
        program,
        exercises,
        setExercises,
        logs,
        nutritionLogs,
        cardioSessions,
        nutritionGoal,
        userProfile,
        setGlobalTemplates,
        personalTemplates,
        baseTemplates,
        rpFeedback,
        bodyLogs,
        macroGoals,
        customFoods,
        hasCheckedSync,
        isOnline,
        syncStatus,
        setSyncStatus,
        deferredPrompt,
        setDeferredPrompt,
        setIsStandalone,
        effectsMode,
        setResolvedEffects,
        setReducedEffects,
        activeMeso,
        isAppLoading,
        foregroundFlushRef,
        dirtyTracking,
    });

    useInitialCloudDownload({
        user,
        setShowRIR,
        setRpEnabled,
        setRpTargetRIR,
        setKeepScreenOn,
        setWeightUnit,
        setAutoMatchWeight,
        setUseExerciseTypeFilters,
        setPreferredEquipment,
        setProgram,
        exercises,
        setExercises,
        logs,
        setLogs,
        nutritionLogs,
        setNutritionLogs,
        cardioSessions,
        setCardioSessions,
        setNutritionGoal,
        userProfile,
        setUserProfile,
        personalTemplates,
        setPersonalTemplates,
        setRpFeedback,
        setHasSeenOnboarding,
        setLocalLastUpdated,
        setLocalSectionSyncMeta,
        localLastUpdatedRef,
        localSectionSyncMetaRef,
        bodyLogs,
        setBodyLogs,
        setMacroGoals,
        customFoods,
        setCustomFoods,
        pendingCloudData,
        setPendingCloudData,
        setPendingCloudSections,
        hasCheckedSync,
        setHasCheckedSync,
        isOnline,
        activeMeso,
        isAppLoading,
        withDirtyTrackingSuppressed,
        setRestTimerDisplay,
    });

    const { confirmCloudSync, cancelCloudSync } = useCloudUploads({
        user,
        subscription,
        showRIR,
        setShowRIR,
        rpEnabled,
        setRpEnabled,
        rpTargetRIR,
        setRpTargetRIR,
        keepScreenOn,
        setKeepScreenOn,
        weightUnit,
        setWeightUnit,
        autoMatchWeight,
        setAutoMatchWeight,
        useExerciseTypeFilters,
        setUseExerciseTypeFilters,
        preferredEquipment,
        setPreferredEquipment,
        program,
        setProgram,
        exercises,
        setExercises,
        logs,
        setLogs,
        nutritionLogs,
        setNutritionLogs,
        cardioSessions,
        setCardioSessions,
        nutritionGoal,
        setNutritionGoal,
        userProfile,
        setUserProfile,
        personalTemplates,
        setPersonalTemplates,
        rpFeedback,
        setRpFeedback,
        setHasSeenOnboarding,
        setLocalLastUpdated,
        setLocalSectionSyncMeta,
        bodyLogs,
        setBodyLogs,
        macroGoals,
        setMacroGoals,
        customFoods,
        setCustomFoods,
        pendingCloudData,
        setPendingCloudData,
        pendingCloudSections,
        setPendingCloudSections,
        hasCheckedSync,
        setIsOnline,
        activeMeso,
        isAppLoading,
        withDirtyTrackingSuppressed,
        restTimerDisplay,
        setRestTimerDisplay,
    });

    useThemeAndWakeLock({
        lang,
        theme,
        colorTheme,
        keepScreenOn,
        wakeLockRef,
    });

    const setConfig = useCallback((newConfig: any) => {
        if (newConfig.showRIR !== undefined) setShowRIR(newConfig.showRIR);
        if (newConfig.rpEnabled !== undefined) setRpEnabled(newConfig.rpEnabled);
        if (newConfig.rpTargetRIR !== undefined) setRpTargetRIR(newConfig.rpTargetRIR);
        if (newConfig.keepScreenOn !== undefined) setKeepScreenOn(newConfig.keepScreenOn);
        if (newConfig.restTimerDisplay !== undefined) setRestTimerDisplay(newConfig.restTimerDisplay);
        if (newConfig.weightUnit === 'kg' || newConfig.weightUnit === 'lb') setWeightUnit(newConfig.weightUnit);
        if (newConfig.autoMatchWeight !== undefined) setAutoMatchWeight(Boolean(newConfig.autoMatchWeight));
        if (newConfig.useExerciseTypeFilters !== undefined) setUseExerciseTypeFilters(Boolean(newConfig.useExerciseTypeFilters));
        if (Array.isArray(newConfig.preferredEquipment)) setPreferredEquipment(newConfig.preferredEquipment);
    }, [setShowRIR, setRpEnabled, setRpTargetRIR, setKeepScreenOn, setRestTimerDisplay, setWeightUnit, setAutoMatchWeight, setUseExerciseTypeFilters, setPreferredEquipment]);

    const markTutorialSeen = useCallback((section: keyof TutorialState) => setTutorialProgress(prev => ({ ...prev, [section]: true })), [setTutorialProgress]);
    const resetTutorials = useCallback(() => setTutorialProgress(INITIAL_TUTORIAL_STATE), [setTutorialProgress]);


    const configState = useMemo(() => ({
        showRIR,
        rpEnabled,
        rpTargetRIR,
        keepScreenOn,
        restTimerDisplay,
        weightUnit,
        autoMatchWeight,
        useExerciseTypeFilters,
        preferredEquipment,
    }), [showRIR, rpEnabled, rpTargetRIR, keepScreenOn, restTimerDisplay, weightUnit, autoMatchWeight, useExerciseTypeFilters, preferredEquipment]);
    const preferencesValue = useMemo(() => ({
        lang, setLang, theme, setTheme, colorTheme, setColorTheme,
        effectsMode, setEffectsMode, resolvedEffects,
        deferredPrompt, installApp, isStandalone, reducedEffects,
    }), [lang, setLang, theme, setTheme, colorTheme, setColorTheme, effectsMode, setEffectsMode, resolvedEffects, deferredPrompt, installApp, isStandalone, reducedEffects]);
    const configValue = useMemo(() => ({
        config: configState,
        setConfig,
    }), [configState, setConfig]);
    const tutorialValue = useMemo(() => ({
        tutorialProgress,
        markTutorialSeen,
        resetTutorials,
    }), [tutorialProgress, markTutorialSeen, resetTutorials]);

    const nutritionSnapshotRef = useRef<NutritionSnapshot>({
        nutritionLogs,
        cardioSessions,
        nutritionGoal,
        bodyLogs,
        macroGoals,
        customFoods,
    });
    nutritionSnapshotRef.current = {
        nutritionLogs,
        cardioSessions,
        nutritionGoal,
        bodyLogs,
        macroGoals,
        customFoods,
    };
    const getNutritionSnapshot = useCallback(() => nutritionSnapshotRef.current, []);

    const nutritionValue = useMemo<NutritionContextType>(() => ({
        nutritionLogs,
        setNutritionLogs,
        cardioSessions,
        setCardioSessions,
        nutritionGoal,
        setNutritionGoal,
        bodyLogs,
        setBodyLogs,
        macroGoals,
        setMacroGoals,
        customFoods,
        setCustomFoods,
    }), [
        nutritionLogs,
        setNutritionLogs,
        cardioSessions,
        setCardioSessions,
        nutritionGoal,
        setNutritionGoal,
        bodyLogs,
        setBodyLogs,
        macroGoals,
        setMacroGoals,
        customFoods,
        setCustomFoods,
    ]);

    const contextValue = useMemo(() => ({
        lang, setLang, theme, setTheme, colorTheme, setColorTheme,
        effectsMode, setEffectsMode, resolvedEffects,
        reducedEffects,
        program, setProgram,
        exercises, setExercises,
        logs, setLogs,
        config: configState, setConfig,
        rpFeedback, setRpFeedback,
        hasSeenOnboarding, setHasSeenOnboarding,
        tutorialProgress, markTutorialSeen, resetTutorials,
        isAppLoading,
        pendingCloudData, pendingCloudSections, confirmCloudSync, cancelCloudSync, getLocalLastUpdated, getLocalSectionSyncMeta,
        deferredPrompt, installApp, isStandalone,
        globalTemplates, setGlobalTemplates,
        personalTemplates, setPersonalTemplates,
        userProfile, setUserProfile,
        getNutritionSnapshot,
        ensureGlobalTemplatesLoaded,
    }), [
        lang, setLang, theme, setTheme, colorTheme, setColorTheme,
        effectsMode, setEffectsMode, resolvedEffects,
        reducedEffects,
        program, setProgram,
        exercises, setExercises,
        logs, setLogs,
        configState, setConfig,
        rpFeedback, setRpFeedback,
        hasSeenOnboarding, setHasSeenOnboarding,
        tutorialProgress, markTutorialSeen, resetTutorials,
        isAppLoading,
        pendingCloudData, pendingCloudSections, confirmCloudSync, cancelCloudSync, getLocalLastUpdated, getLocalSectionSyncMeta,
        deferredPrompt, installApp, isStandalone,
        globalTemplates, setGlobalTemplates,
        personalTemplates, setPersonalTemplates,
        userProfile, setUserProfile,
        getNutritionSnapshot,
        ensureGlobalTemplatesLoaded,
    ]);

    const syncMetaValue = useMemo(() => ({
        localLastUpdated,
        localSectionSyncMeta,
        getLocalLastUpdated,
        getLocalSectionSyncMeta,
        setLocalLastUpdated,
    }), [localLastUpdated, localSectionSyncMeta, getLocalLastUpdated, getLocalSectionSyncMeta, setLocalLastUpdated]);

    const syncStatusValue = useMemo(() => ({
        isOnline,
        syncStatus,
    }), [isOnline, syncStatus]);

    const actionsValue = useMemo<AppActionsContextType>(() => ({
        setLang,
        setTheme,
        setColorTheme,
        setEffectsMode,
        setProgram,
        setExercises,
        setLogs,
        setConfig,
        setRpFeedback,
        setHasSeenOnboarding,
        setGlobalTemplates,
        setPersonalTemplates,
        setUserProfile,
        getNutritionSnapshot,
        ensureGlobalTemplatesLoaded,
        markTutorialSeen,
        resetTutorials,
        confirmCloudSync,
        cancelCloudSync,
        getLocalLastUpdated,
        getLocalSectionSyncMeta,
        installApp,
    }), [
        setLang,
        setTheme,
        setColorTheme,
        setEffectsMode,
        setProgram,
        setExercises,
        setLogs,
        setConfig,
        setRpFeedback,
        setHasSeenOnboarding,
        setGlobalTemplates,
        setPersonalTemplates,
        setUserProfile,
        getNutritionSnapshot,
        ensureGlobalTemplatesLoaded,
        markTutorialSeen,
        resetTutorials,
        confirmCloudSync,
        cancelCloudSync,
        getLocalLastUpdated,
        getLocalSectionSyncMeta,
        installApp,
    ]);

    if (isAppLoading) return <HomeSkeleton />;

    return (
        <AppContext.Provider value={contextValue}>
            <AppActionsContext.Provider value={actionsValue}>
                <NutritionContext.Provider value={nutritionValue}>
                    <SyncMetaContext.Provider value={syncMetaValue}>
                        <SyncStatusContext.Provider value={syncStatusValue}>
                            <AppPreferencesContext.Provider value={preferencesValue}>
                                <AppConfigContext.Provider value={configValue}>
                                    <TutorialContext.Provider value={tutorialValue}>
                                        <TimerProvider>
                                            {children}
                                        </TimerProvider>
                                    </TutorialContext.Provider>
                                </AppConfigContext.Provider>
                            </AppPreferencesContext.Provider>
                        </SyncStatusContext.Provider>
                    </SyncMetaContext.Provider>
                </NutritionContext.Provider>
            </AppActionsContext.Provider>
        </AppContext.Provider>
    );
};

export const useApp = () => {
    const context = useContext(AppContext);
    if (!context) throw new Error('useApp must be used within an AppProvider');
    return context;
};

export const useNutrition = () => {
    const context = useContext(NutritionContext);
    if (!context) throw new Error('useNutrition must be used within an AppProvider');
    return context;
};

export const useSyncMeta = () => {
    const context = useContext(SyncMetaContext);
    if (!context) throw new Error('useSyncMeta must be used within an AppProvider');
    return context;
};

export const useSyncStatus = () => {
    const context = useContext(SyncStatusContext);
    if (!context) throw new Error('useSyncStatus must be used within an AppProvider');
    return context;
};

export const useAppActions = () => {
    const context = useContext(AppActionsContext);
    if (!context) throw new Error('useAppActions must be used within an AppProvider');
    return context;
};

export const useAppPreferences = () => {
    const context = useContext(AppPreferencesContext);
    if (!context) throw new Error('useAppPreferences must be used within an AppProvider');
    return context;
};

export const useAppConfig = () => {
    const context = useContext(AppConfigContext);
    if (!context) throw new Error('useAppConfig must be used within an AppProvider');
    return context;
};

export const useTutorial = () => {
    const context = useContext(TutorialContext);
    if (!context) throw new Error('useTutorial must be used within an AppProvider');
    return context;
};
