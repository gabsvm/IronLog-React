
import { Lang, Log, WorkoutSet, MesoType, ExerciseDef } from "./types";
import { exerciseIdGroup } from "./utils/exerciseLibrary";

// Monotonically increasing unique integer ID — safe against Date.now() collisions
// when multiple IDs are generated in the same millisecond (e.g. bulk set creation).
//
// IMPORTANT: We must stay within Number.MAX_SAFE_INTEGER (~9.007e15). The previous
// implementation returned `Date.now() * 1_000_000 + seq` (~1.7e18), well past the
// safe range — at that magnitude consecutive integers round to the SAME double
// (the ULP is 256), so bulk-created sets all collided onto one id. That caused
// "marking one set marks all". Seeding a counter with Date.now() keeps every id
// unique, monotonic, and safely representable, while staying larger than any id
// persisted before this fix.
let _uidSeq = Date.now();
export const uid = (): number => {
    _uidSeq += 1;
    return _uidSeq;
};

// Epley 1RM estimate — single source of truth used by controller and stats worker.
export const estimate1RM = (weight: number, reps: number): number =>
    weight * (1 + reps / 30);

export const formatDate = (d: number, l: Lang) => 
    new Date(d).toLocaleDateString(l==='en'?'en-US':'es-ES', {weekday:'short', month:'short', day:'numeric'});

export const formatSeconds = (s: number) => {
    const sec = Math.max(0, Math.floor(Number(s) || 0));
    return `${Math.floor(sec/60)}:${(sec%60).toString().padStart(2,'0')}`;
};

/** Elapsed time as "42s", "12 min" or "1 h 05 min": the single format used for workout durations. */
export const formatDurationShort = (s: number) => {
    const sec = Math.max(0, Math.floor(Number(s) || 0));
    if (sec < 60) return `${sec}s`;
    const totalMin = Math.floor(sec / 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h === 0) return `${m} min`;
    return m === 0 ? `${h} h` : `${h} h ${m.toString().padStart(2, '0')} min`;
};

export const roundWeight = (w: number) => { 
    const x = Number(w)||0; 
    const step = x >= 20 ? 2.5 : 1; 
    return Math.round(x/step)*step; 
};

export const getTranslated = (val: string | { en: string; es: string } | null | undefined, lang: Lang): string => {
    if (!val) return 'Unknown';
    if (typeof val === 'string') return val;
    if (typeof val === 'object') {
        const res = val[lang] || val['en'];
        // Critical safety check: Ensure the result is primitive
        if (typeof res === 'object') return JSON.stringify(res); 
        return String(res || 'Unknown');
    }
    return String(val);
};

export const getLastLogForExercise = (exerciseId: string, logs: Log[], library?: ExerciseDef[]): WorkoutSet[] | null => {
    if (!logs || !Array.isArray(logs)) return null;
    const validLogs = logs.filter(l => l && typeof l === 'object');
    const sortedLogs = [...validLogs].sort((a, b) => (b.endTime || 0) - (a.endTime || 0));
    // Merged duplicates share history: match any id in the canonical group.
    const groupIds = library ? new Set(exerciseIdGroup(library, String(exerciseId)).map(String)) : null;

    for (const log of sortedLogs) {
        if (log.skipped) continue;
        const exercises = log.exercises;
        if (!Array.isArray(exercises)) continue;
        const ex = exercises.find(e => e && (groupIds ? groupIds.has(String(e.id)) : e.id === exerciseId));
        if (ex && ex.sets && Array.isArray(ex.sets)) {
            const completedWorking = ex.sets.filter(s => s && s.completed && s.type !== 'warmup');
            if (completedWorking.length > 0) {
                return completedWorking;
            }
            const completedAny = ex.sets.filter(s => s && s.completed);
            if (completedAny.length > 0) {
                return completedAny;
            }
        }
    }
    return null;
};

/**
 * Parses a rep range string like "8-12" or "10" into min/max numbers.
 * Returns null if invalid or non-numeric (e.g. "Myo").
 */
export const parseTargetReps = (str?: string): { min: number, max: number } | null => {
    if (!str) return null;
    const clean = str.replace(/\s/g, ''); // Remove spaces
    
    // Check for range "8-12"
    if (clean.includes('-')) {
        const parts = clean.split('-');
        const min = Number(parts[0]);
        const max = Number(parts[1]);
        if (!isNaN(min) && !isNaN(max)) return { min, max };
    }
    
    // Check for single number "10"
    const val = parseInt(clean, 10);
    if (!isNaN(val)) return { min: val, max: val };
    
    return null;
};

/**
 * Calculates RIR and phase notes based on Meso Type and Week
 * RP MPT 2.0 Logic: W1-2: 3RIR, W3-5: 2RIR, W6+: 1RIR
 */
export const getMesoStageConfig = (type: MesoType, week: number, isDeload: boolean) => {
    if (isDeload) {
        return { rir: null, label: 'recovery', note: 'DELOAD: Half reps, Light Weight. Focus on technique.' };
    }

    if (type === 'resensitization') {
         // Resensitization: Lower volume, Heavy weight, Stay away from failure to clear fatigue
         return { rir: 2, label: '2/fail', note: 'Resensitization: Heavy weight, low volume (3-6 reps).' };
    }

    if (type === 'metabolite') {
        // Metabolite: Burn focus, short rest
        if (week === 1) return { rir: 3, label: '3/fail', note: 'Metabolite: High Reps (20+), Short Rest (30-60s)' };
        if (week === 2) return { rir: 2, label: '2/fail', note: 'Increase Pump. Short Rest.' };
        return { rir: 0, label: 'FAILURE', note: 'Maximum Pump. Go to failure.' };
    }

    // Standard Hypertrophy / Full Body 2.0
    // Slower RIR ramp up to avoid early burnout
    if (week <= 2) return { rir: 3, label: '3/fail', note: `Week ${week}: Stop 3 reps before failure (Intro).` };
    if (week <= 5) return { rir: 2, label: '2/fail', note: `Week ${week}: Stop 2 reps before failure (Work).` };
    
    // Week 6+ Overreaching
    return { rir: 1, label: '1/fail', note: 'Overreaching: Train hard (1 RIR).' };
};

/**
 * RP-Style Algorithm for volume adjustment (Updated for MPT 2.0 Conservative Logic)
 */
export const calculateVolumeAdjustment = (soreness: number, performance: number): number => {
    // 1. NEGATIVE RATING (-1 / -2)
    if (soreness === 3) return -1;

    // 2. BASELINE RATING (0) - THE SWEET SPOT
    if (soreness === 2) return 0;

    // 3. POSITIVE RATING (+1 / +2)
    if (soreness === 1) {
        if (performance === 3) return 2;
        if (performance === 2) return 1;
        return 0;
    }

    return 0;
};

/**
 * NEW: Nutrition & Body Calculations
 */
export const calculateTDEE = (
    weight: number, 
    height: number, 
    age: number, 
    gender: 'male' | 'female' | 'other', 
    activityLevel: string
): number => {
    // Mifflin-St Jeor Equation
    let bmr = (10 * weight) + (6.25 * height) - (5 * age);
    if (gender === 'male') bmr += 5;
    else bmr -= 161;

    const multipliers: Record<string, number> = {
        'sedentary': 1.2,
        'light': 1.375,
        'moderate': 1.55,
        'active': 1.725,
        'very_active': 1.9
    };

    return Math.round(bmr * (multipliers[activityLevel] || 1.2));
};

export const calculateMacros = (calories: number, goal: 'cut' | 'maintain' | 'bulk'): { protein: number, carbs: number, fats: number } => {
    let pPerc = 0.3, cPerc = 0.4, fPerc = 0.3;

    if (goal === 'cut') { pPerc = 0.4; cPerc = 0.3; fPerc = 0.3; }
    else if (goal === 'bulk') { pPerc = 0.25; cPerc = 0.5; fPerc = 0.25; }

    return {
        protein: Math.round((calories * pPerc) / 4),
        carbs: Math.round((calories * cPerc) / 4),
        fats: Math.round((calories * fPerc) / 9)
    };
};
