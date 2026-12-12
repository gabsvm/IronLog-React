// S6: initial cloud download on login (apply on empty device / offer newer sections), moved verbatim from context/AppContext.tsx.
import { useEffect, useRef } from 'react';
import { AppState, ExerciseDef, ActiveSession, MesoCycle, Log, ProgramDay, GlobalTemplate, UserProfile, NutritionLog, CardioSession, NutritionGoal, MacroGoals, BodyLog, CustomFood, DirtySyncSection, WeightUnit, EquipmentType } from '../../types';
import { syncService } from '../../services/syncService';
import { useStore } from '../../lib/store';
import { dirtySyncState } from '../../services/dirtySyncState';
import { mergeExerciseSfrHistory } from '../../utils/rpAutoregulation';
import { isMeaningfullyEmptyLocalState } from '../../services/syncHelpers';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { FeedbackEntry } from '../../types';
import type { User } from 'firebase/auth';

export interface UseInitialCloudDownloadDeps {
    user: User | null;
    setShowRIR: (value: boolean | ((val: boolean) => boolean)) => void;
    setRpEnabled: (value: boolean | ((val: boolean) => boolean)) => void;
    setRpTargetRIR: (value: number | ((val: number) => number)) => void;
    setKeepScreenOn: (value: boolean | ((val: boolean) => boolean)) => void;
    setWeightUnit: (value: WeightUnit | ((val: WeightUnit) => WeightUnit)) => void;
    setAutoMatchWeight?: (value: boolean | ((val: boolean) => boolean)) => void;
    setUseExerciseTypeFilters?: (value: boolean | ((val: boolean) => boolean)) => void;
    setPreferredEquipment?: (value: EquipmentType[] | ((val: EquipmentType[]) => EquipmentType[])) => void;
    setProgram: (value: ProgramDay[] | ((val: ProgramDay[]) => ProgramDay[])) => void;
    exercises: ExerciseDef[];
    setExercises: (value: ExerciseDef[] | ((val: ExerciseDef[]) => ExerciseDef[])) => void;
    logs: Log[];
    setLogs: (value: Log[] | ((val: Log[]) => Log[])) => void;
    nutritionLogs: NutritionLog[];
    setNutritionLogs: (value: NutritionLog[] | ((val: NutritionLog[]) => NutritionLog[])) => void;
    cardioSessions: CardioSession[];
    setCardioSessions: (value: CardioSession[] | ((val: CardioSession[]) => CardioSession[])) => void;
    setNutritionGoal: (value: NutritionGoal | ((val: NutritionGoal) => NutritionGoal)) => void;
    userProfile: UserProfile;
    setUserProfile: (value: UserProfile | ((val: UserProfile) => UserProfile)) => void;
    personalTemplates: GlobalTemplate[];
    setPersonalTemplates: (value: GlobalTemplate[] | ((val: GlobalTemplate[]) => GlobalTemplate[])) => void;
    setRpFeedback: (value: Record<string, Record<string, Record<string, FeedbackEntry>>> | ((val: Record<string, Record<string, Record<string, FeedbackEntry>>>) => Record<string, Record<string, Record<string, FeedbackEntry>>>)) => void;
    setHasSeenOnboarding: (value: boolean | ((val: boolean) => boolean)) => void;
    setLocalLastUpdated: (value: number | ((val: number) => number)) => void;
    setLocalSectionSyncMeta: (value: Partial<Record<DirtySyncSection, number>> | ((val: Partial<Record<DirtySyncSection, number>>) => Partial<Record<DirtySyncSection, number>>)) => void;
    localLastUpdatedRef: MutableRefObject<number>;
    localSectionSyncMetaRef: MutableRefObject<Partial<Record<DirtySyncSection, number>>>;
    bodyLogs: BodyLog[];
    setBodyLogs: (value: BodyLog[] | ((val: BodyLog[]) => BodyLog[])) => void;
    setMacroGoals: (value: MacroGoals | null | ((val: MacroGoals | null) => MacroGoals | null)) => void;
    customFoods: CustomFood[];
    setCustomFoods: (value: CustomFood[] | ((val: CustomFood[]) => CustomFood[])) => void;
    pendingCloudData: Partial<AppState> | null;
    setPendingCloudData: Dispatch<SetStateAction<Partial<AppState> | null>>;
    setPendingCloudSections: Dispatch<SetStateAction<DirtySyncSection[]>>;
    hasCheckedSync: boolean;
    setHasCheckedSync: Dispatch<SetStateAction<boolean>>;
    isOnline: boolean;
    activeSession?: ActiveSession | null;
    activeMeso: MesoCycle | null;
    isAppLoading: boolean;
    withDirtyTrackingSuppressed: (callback: () => void | Promise<void>) => Promise<void>;
    setRestTimerDisplay?: (value: 'compact' | 'expanded' | ((val: 'compact' | 'expanded') => 'compact' | 'expanded')) => void;
}

/** S6: initial cloud download on login (apply on empty device / offer newer sections) (moved verbatim from AppProvider; same hook order). */
export const useInitialCloudDownload = ({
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
    activeSession,
    activeMeso,
    isAppLoading,
    withDirtyTrackingSuppressed,
    setRestTimerDisplay,
}: UseInitialCloudDownloadDeps) => {
    const inFlightUidRef = useRef<string | null>(null);
    const latestLocalStateRef = useRef({
        activeSession,
        activeMeso,
        logs,
        nutritionLogs,
        cardioSessions,
        bodyLogs,
        customFoods,
        personalTemplates,
        exercises,
        userProfile,
    });
    latestLocalStateRef.current = {
        activeSession,
        activeMeso,
        logs,
        nutritionLogs,
        cardioSessions,
        bodyLogs,
        customFoods,
        personalTemplates,
        exercises,
        userProfile,
    };

    // --- INITIAL CLOUD DOWNLOAD ---
    useEffect(() => {
        if (!user || isAppLoading || !isOnline || pendingCloudData || hasCheckedSync) return;
        const targetUid = user.uid;
        if (inFlightUidRef.current === targetUid) return;

        inFlightUidRef.current = targetUid;
        let cancelled = false;

        const checkCloudData = async () => {
            try {
                // Only trigger if we haven't checked since login or if local is empty
                const cloudData = await syncService.downloadState(targetUid);
                if (cancelled) return;
                if (cloudData && cloudData.lastUpdated) {
                    const cloudSyncMeta = cloudData.syncMeta || {};
                    const snap = latestLocalStateRef.current;
                    const currentActiveSession = snap.activeSession ?? useStore.getState().activeSession;
                    const isLocalEmpty = isMeaningfullyEmptyLocalState({
                        activeSession: currentActiveSession,
                        activeMeso: snap.activeMeso,
                        logs: snap.logs,
                        nutritionLogs: snap.nutritionLogs,
                        cardioSessions: snap.cardioSessions,
                        bodyLogs: snap.bodyLogs,
                        customFoods: snap.customFoods,
                        personalTemplates: snap.personalTemplates,
                        exercises: snap.exercises,
                        userProfile: snap.userProfile,
                    });
                    const isCachedSnapshot = cloudData.source === 'cache';

                    if (isLocalEmpty) {
                        console.log(isCachedSnapshot
                            ? "Applying cached cloud snapshot on empty device."
                            : "Cloud data found on empty device. Applying automatically.");
                        await withDirtyTrackingSuppressed(async () => {
                            if (cloudData.program) setProgram(cloudData.program);
                            if (cloudData.activeMeso) useStore.getState().setActiveMeso(cloudData.activeMeso);
                            if (cloudData.activeSession) useStore.getState().setActiveSession(cloudData.activeSession);
                            if (cloudData.exercises) setExercises(cloudData.exercises);
                            if (cloudData.logs) {
                                setLogs(cloudData.logs);
                                await syncService.adoptCloudLogs(user.uid, cloudData.logs);
                            }
                            if (cloudData.rpFeedback) setRpFeedback(cloudData.rpFeedback);

                            if (cloudData.config) {
                                if (cloudData.config.showRIR !== undefined) setShowRIR(cloudData.config.showRIR);
                                if (cloudData.config.rpEnabled !== undefined) setRpEnabled(cloudData.config.rpEnabled);
                                if (cloudData.config.rpTargetRIR !== undefined) setRpTargetRIR(cloudData.config.rpTargetRIR);
                                if (cloudData.config.keepScreenOn !== undefined) setKeepScreenOn(cloudData.config.keepScreenOn);
                                if (cloudData.config.weightUnit === 'kg' || cloudData.config.weightUnit === 'lb') setWeightUnit(cloudData.config.weightUnit);
                                if (setRestTimerDisplay && cloudData.config.restTimerDisplay !== undefined) setRestTimerDisplay(cloudData.config.restTimerDisplay as any);
                                if (setAutoMatchWeight && cloudData.config.autoMatchWeight !== undefined) setAutoMatchWeight(cloudData.config.autoMatchWeight);
                                if (setUseExerciseTypeFilters && cloudData.config.useExerciseTypeFilters !== undefined) setUseExerciseTypeFilters(cloudData.config.useExerciseTypeFilters);
                                if (setPreferredEquipment && Array.isArray(cloudData.config.preferredEquipment)) setPreferredEquipment(cloudData.config.preferredEquipment);
                                const remoteSfr = (cloudData.config as unknown as { exerciseSfrHistory?: Record<string, any> }).exerciseSfrHistory;
                                if (remoteSfr) mergeExerciseSfrHistory(remoteSfr);
                            }

                            if (cloudData.userProfile) setUserProfile(cloudData.userProfile);
                            if (cloudData.nutritionLogs) setNutritionLogs(cloudData.nutritionLogs);
                            if (cloudData.cardioSessions) setCardioSessions(cloudData.cardioSessions);
                            if (cloudData.nutritionGoal) setNutritionGoal(cloudData.nutritionGoal);
                            if (cloudData.bodyLogs) setBodyLogs(cloudData.bodyLogs);
                            if (cloudData.macroGoals) setMacroGoals(cloudData.macroGoals);
                            if (cloudData.customFoods) setCustomFoods(cloudData.customFoods);
                            await syncService.adoptCloudSections(user.uid, cloudData);
                            if (cloudData.personalTemplates) setPersonalTemplates(cloudData.personalTemplates);

                            setLocalLastUpdated(cloudData.lastUpdated ?? Date.now());
                            setLocalSectionSyncMeta(cloudSyncMeta);
                            setHasSeenOnboarding(true);
                            await dirtySyncState.clear();
                        });
                    } else if (!isCachedSnapshot && cloudData.lastUpdated > (localLastUpdatedRef.current || 0)) {
                        const newerSections = Object.entries(cloudSyncMeta)
                            .filter(([section, ts]) => typeof ts === 'number' && ts > (localSectionSyncMetaRef.current[section as DirtySyncSection] || 0))
                            .map(([section]) => section as DirtySyncSection);

                        if (newerSections.length === 0) return;

                        console.log("Cloud data is newer than local. Offering sync.");
                        setPendingCloudData(cloudData);
                        setPendingCloudSections(newerSections);
                    }
                }
            } catch (error) {
                console.error("Initial cloud sync check failed", error);
            } finally {
                if (inFlightUidRef.current === targetUid) {
                    inFlightUidRef.current = null;
                }
                if (!cancelled) {
                    setHasCheckedSync(true); // Always mark as checked so it doesn't loop
                }
            }
        };

        void checkCloudData();
        return () => {
            cancelled = true;
            if (inFlightUidRef.current === targetUid) {
                inFlightUidRef.current = null;
            }
        };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- S6: dependency list moved verbatim from AppProvider; the omitted names are useState setters/refs (stable) or the per-render withDirtyTrackingSuppressed, exactly as before.
    }, [
        user, isOnline, isAppLoading, pendingCloudData, hasCheckedSync,
        setProgram, setExercises, setLogs, setRpFeedback, setShowRIR, setRpEnabled, setLocalLastUpdated,
        setHasSeenOnboarding, setBodyLogs, setCustomFoods, setPersonalTemplates, setKeepScreenOn, setWeightUnit, setRestTimerDisplay, setMacroGoals, setNutritionLogs, setLocalSectionSyncMeta,
        setRpTargetRIR, setUserProfile, setCardioSessions, setNutritionGoal
    ]);
};
