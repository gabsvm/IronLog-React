import type {
    AppState,
    BodyLog,
    CardioSession,
    CustomFood,
    EquipmentType,
    ExerciseDef,
    GlobalTemplate,
    Log,
    MacroGoals,
    MesoCycle,
    NutritionGoal,
    NutritionLog,
    ProgramDay,
    UserProfile,
    WeightUnit,
} from '../../types';
import { mergeExerciseSfrHistory } from '../../utils/rpAutoregulation';

export interface CloudConfigSetters {
    setShowRIR: (val: boolean) => void;
    setRpEnabled: (val: boolean) => void;
    setRpTargetRIR: (val: number) => void;
    setKeepScreenOn: (val: boolean) => void;
    setWeightUnit: (val: WeightUnit) => void;
    setRestTimerDisplay?: (val: 'compact' | 'expanded') => void;
    setAutoMatchWeight?: (val: boolean) => void;
    setUseExerciseTypeFilters?: (val: boolean) => void;
    setPreferredEquipment?: (val: EquipmentType[]) => void;
}

export const applyCloudConfig = (
    cloudConfig: Partial<AppState['config']> | undefined,
    setters: CloudConfigSetters,
): void => {
    if (!cloudConfig) return;
    if (cloudConfig.showRIR !== undefined) setters.setShowRIR(cloudConfig.showRIR);
    if (cloudConfig.rpEnabled !== undefined) setters.setRpEnabled(cloudConfig.rpEnabled);
    if (cloudConfig.rpTargetRIR !== undefined) setters.setRpTargetRIR(cloudConfig.rpTargetRIR);
    if (cloudConfig.keepScreenOn !== undefined) setters.setKeepScreenOn(cloudConfig.keepScreenOn);
    if (cloudConfig.weightUnit === 'kg' || cloudConfig.weightUnit === 'lb') {
        setters.setWeightUnit(cloudConfig.weightUnit);
    }
    if (
        setters.setRestTimerDisplay &&
        (cloudConfig.restTimerDisplay === 'compact' || cloudConfig.restTimerDisplay === 'expanded')
    ) {
        setters.setRestTimerDisplay(cloudConfig.restTimerDisplay);
    }
    if (setters.setAutoMatchWeight && cloudConfig.autoMatchWeight !== undefined) {
        setters.setAutoMatchWeight(cloudConfig.autoMatchWeight);
    }
    if (setters.setUseExerciseTypeFilters && cloudConfig.useExerciseTypeFilters !== undefined) {
        setters.setUseExerciseTypeFilters(cloudConfig.useExerciseTypeFilters);
    }
    if (setters.setPreferredEquipment && Array.isArray(cloudConfig.preferredEquipment)) {
        setters.setPreferredEquipment(cloudConfig.preferredEquipment);
    }
    const remoteSfr = (cloudConfig as unknown as { exerciseSfrHistory?: Record<string, any> }).exerciseSfrHistory;
    if (remoteSfr) {
        mergeExerciseSfrHistory(remoteSfr);
    }
};

export interface CloudSnapshotInput {
    program: ProgramDay[];
    activeMeso: MesoCycle | null;
    activeSession?: AppState['activeSession'];
    exercises: ExerciseDef[];
    logs: Log[];
    config: AppState['config'];
    rpFeedback: AppState['rpFeedback'];
    userProfile?: UserProfile;
    nutritionLogs: NutritionLog[];
    cardioSessions: CardioSession[];
    nutritionGoal: NutritionGoal;
    bodyLogs: BodyLog[];
    macroGoals: MacroGoals | null | undefined;
    customFoods: CustomFood[];
    personalTemplates: GlobalTemplate[];
    email: string | null;
    lastUpdated: number;
}

export const buildCloudSnapshot = (input: CloudSnapshotInput): Partial<AppState> & { email: string | null; lastUpdated: number } => ({
    program: input.program,
    activeMeso: input.activeMeso,
    ...(input.activeSession !== undefined ? { activeSession: input.activeSession } : {}),
    exercises: input.exercises,
    logs: input.logs,
    config: input.config,
    rpFeedback: input.rpFeedback,
    userProfile: input.userProfile,
    nutritionLogs: input.nutritionLogs,
    cardioSessions: input.cardioSessions,
    nutritionGoal: input.nutritionGoal,
    bodyLogs: input.bodyLogs,
    macroGoals: input.macroGoals ?? undefined,
    customFoods: input.customFoods,
    personalTemplates: input.personalTemplates,
    email: input.email,
    lastUpdated: input.lastUpdated,
});
