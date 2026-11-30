import type { ActiveSession, Log, MesoCycle, MuscleGroup, ProgramDay } from '../types';
import { isRpAutoDeloadWeek } from './rpAutoregulation';
import { pickLang } from './i18n';

export interface MuscleWeeklyColumn {
    week: number;
    label: string;
    isDeload: boolean;
}

export interface MuscleWeeklyRow {
    muscle: MuscleGroup;
    weeklyCounts: number[];
    avgSets: number;
}

export interface MesocycleMuscleWeeklyStats {
    columns: MuscleWeeklyColumn[];
    rows: MuscleWeeklyRow[];
    maxSets: number;
}

const MUSCLE_DISPLAY_ORDER: MuscleGroup[] = [
    'CHEST',
    'BACK',
    'QUADS',
    'HAMSTRINGS',
    'GLUTES',
    'SHOULDERS',
    'BICEPS',
    'TRICEPS',
    'TRAPS',
    'CALVES',
    'ABS',
    'FOREARMS',
    'NECK',
];

/**
 * Computes weekly effective working sets (`S1..Sn · DL`) per muscle group for a mesocycle,
 * excluding warmup sets, skipped sets, and CARDIO, matching RP Hypertrophy App's Muscle Group Stats.
 */
export function computeMesocycleMuscleWeeklyStats(input: {
    logs: readonly Log[];
    activeMeso: MesoCycle | null;
    program?: readonly ProgramDay[];
    activeSession?: ActiveSession | null;
    lang: 'en' | 'es';
}): MesocycleMuscleWeeklyStats {
    const { logs, activeMeso, program = [], activeSession, lang } = input;
    if (!activeMeso) {
        return { columns: [], rows: [], maxSets: 0 };
    }

    const totalWeeks = Math.max(1, activeMeso.targetWeeks || activeMeso.duration || 5);
    const weekPrefix = pickLang(lang, { es: 'S', en: 'W' });
    const columns: MuscleWeeklyColumn[] = Array.from({ length: totalWeeks }, (_, idx) => {
        const w = idx + 1;
        const isDeloadCol = isRpAutoDeloadWeek(w, totalWeeks, activeMeso.rpPhase);
        return {
            week: w,
            label: isDeloadCol ? 'DL' : `${weekPrefix}${w}`,
            isDeload: isDeloadCol,
        };
    });

    const weekIndexMap = new Map<number, number>(columns.map((c, idx) => [c.week, idx]));
    const countsByMuscle = new Map<MuscleGroup, number[]>();
    const discoveredOrder: MuscleGroup[] = [];
    const loggedWeeksWithWork = new Set<number>();

    const ensureMuscle = (muscle: MuscleGroup) => {
        if (!muscle || muscle === 'CARDIO') return null;
        let arr = countsByMuscle.get(muscle);
        if (!arr) {
            arr = new Array(columns.length).fill(0);
            countsByMuscle.set(muscle, arr);
            discoveredOrder.push(muscle);
        }
        return arr;
    };

    for (const day of program || []) {
        for (const slot of day?.slots || []) {
            if (slot?.muscle && slot.muscle !== 'CARDIO') {
                ensureMuscle(slot.muscle);
            }
        }
    }

    const mesoLogs = (logs || []).filter((l) => l && l.mesoId === activeMeso.id && !l.skipped);
    const loggedIds = new Set<number>();

    const ingestExercises = (weekNum: number, exercises: readonly any[]) => {
        const colIdx = weekIndexMap.get(weekNum);
        if (colIdx === undefined) return;
        let anySet = false;
        for (const ex of exercises || []) {
            const muscle = ex?.muscle as MuscleGroup | undefined;
            if (!muscle || muscle === 'CARDIO') continue;
            const completedWorking = (ex.sets || []).filter(
                (s: any) => s && s.completed && !s.skipped && s.type !== 'warmup'
            ).length;
            const arr = ensureMuscle(muscle);
            if (arr && completedWorking > 0) {
                arr[colIdx] += completedWorking;
                anySet = true;
            }
        }
        if (anySet && !columns[colIdx].isDeload) {
            loggedWeeksWithWork.add(weekNum);
        }
    };

    for (const log of mesoLogs) {
        if (typeof log.id === 'number') loggedIds.add(log.id);
        ingestExercises(log.week, log.exercises || []);
    }

    if (
        activeSession &&
        activeSession.mesoId === activeMeso.id &&
        (typeof activeSession.id !== 'number' || !loggedIds.has(activeSession.id))
    ) {
        ingestExercises(activeSession.week, activeSession.exercises || []);
    }

    const activeAccumCols = columns
        .map((c, idx) => (!c.isDeload ? idx : -1))
        .filter((idx) => idx >= 0);

    const sortedMuscles = Array.from(countsByMuscle.keys()).sort((a, b) => {
        const ia = MUSCLE_DISPLAY_ORDER.indexOf(a);
        const ib = MUSCLE_DISPLAY_ORDER.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return discoveredOrder.indexOf(a) - discoveredOrder.indexOf(b);
    });

    let maxSets = 0;
    const rows: MuscleWeeklyRow[] = sortedMuscles.map((muscle) => {
        const weeklyCounts = countsByMuscle.get(muscle)!;
        for (const c of weeklyCounts) {
            if (c > maxSets) maxSets = c;
        }
        const nonZeroAccumWeeks = activeAccumCols.filter((idx) => weeklyCounts[idx] > 0);
        const denom = Math.max(nonZeroAccumWeeks.length, loggedWeeksWithWork.size);
        const accumTotal = activeAccumCols.reduce((sum, idx) => sum + weeklyCounts[idx], 0);
        const avgSets = denom > 0 ? Math.round(accumTotal / denom) : 0;

        return {
            muscle,
            weeklyCounts,
            avgSets,
        };
    });

    return {
        columns,
        rows,
        maxSets,
    };
}
