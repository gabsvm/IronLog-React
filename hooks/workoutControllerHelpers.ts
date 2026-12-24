import type { ProgramSlot, SessionExercise, SetType, WorkoutSet } from '../types';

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

export const normalizeTemplateSetType = (sets: WorkoutSet[]): SetType => {
    const firstWorkingSet = sets.find((set) => set.type !== 'warmup');
    if (!firstWorkingSet) return 'regular';
    return TEMPLATE_SET_TYPES.has(firstWorkingSet.type) ? firstWorkingSet.type : 'regular';
};

export const buildTemplateSnapshot = (exercises: SessionExercise[]): {
    slots: ProgramSlot[];
    plan: string[];
} => {
    const clean = exercises.filter((e): e is SessionExercise => Boolean(e));
    const slots: ProgramSlot[] = clean.map((ex) => {
        const workingSetCount = ex.sets.filter((set) => set.type !== 'warmup').length;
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
    });
    return {
        slots,
        plan: clean.map((ex) => ex.id),
    };
};

export const resolveRestDurationSeconds = (
    ex: SessionExercise | undefined,
    set: WorkoutSet,
    isMetabolite: boolean,
): number => {
    if (ex?.defaultRestSeconds && ex.defaultRestSeconds > 0) {
        return ex.defaultRestSeconds;
    }

    let dur = isMetabolite ? 60 : 120;
    if (ex?.isIsometric) {
        dur = 150;
    } else if (ex?.isBodyweight) {
        dur = isMetabolite ? 45 : 90;
    }

    if (set.type === 'myorep' || set.type === 'giant') dur = 30;
    if (set.type === 'cluster') dur = 15;
    if (set.type === 'drop') dur = 0;
    if (set.type === 'rest_pause') dur = 20;
    if (set.type === 'time_volume') dur = 10;
    if (set.type === 'triple_add') dur = 10;

    if (ex?.cardioType === 'tabata') dur = 10;
    else if (ex?.cardioType === 'hiit') dur = set.restSeconds || 60;

    return dur;
};
