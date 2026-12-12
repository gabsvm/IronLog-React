import { pickLang } from '../utils/i18n';
import { ProgramDay, MesoCycle, ExerciseDef, Log, ActiveSession, SessionExercise, MuscleGroup, WeightUnit } from '../types';
import { getLastLogForExercise, parseTargetReps, uid } from '../utils';
import { KONG_4DAY_V1 } from '../programs/kong/kong4Day';
import { getProgramBlockForWeek, resolveProgramDay } from '../programs/engine/ProgramResolver';
import { getKongDayDisplay } from '../programs/kong/kongDisplay';
import { getTargetRirForWeek, predictSetTarget, DELOAD_ACCESSORY_MUSCLES } from '../utils/rpAutoregulation';
import { resolveDaySlotTargets } from '../utils/rpFeedbackEngine';
import { recommendProgression } from '../utils/progressionEngine';
import { fromDisplay } from '../utils/units';

export class SessionBuilder {
    static buildFromProgramDay(
        dayIdx: number,
        programDay: ProgramDay,
        activeMeso: MesoCycle,
        exercises: ExerciseDef[],
        logs: Log[],
        lang: string,
        rpFeedback: Record<string, Record<string, Record<string, any>>>,
        config: { rpEnabled: boolean; weightUnit?: WeightUnit; bodyWeightKg?: number }
    ): ActiveSession | null {
        if (!programDay) return null;

        const isKong = activeMeso.programSystem?.systemId === KONG_4DAY_V1.id;

        // Structured programs resolve their immutable definition at build time;
        // normal templates continue through the legacy path unchanged.
        const resolvedDay = isKong
            ? resolveProgramDay(KONG_4DAY_V1, activeMeso.week, dayIdx, activeMeso.programSystem?.substitutions || {})
            : programDay;

        const kongBlock = isKong ? getProgramBlockForWeek(KONG_4DAY_V1, activeMeso.week).block : null;
        const localizedKongDay = kongBlock ? getKongDayDisplay(kongBlock.number, dayIdx) : null;
        const kongLang = pickLang<'es' | 'en'>(lang, { es: 'es', en: 'en' });
        const dayNameSafe = localizedKongDay
            ? localizedKongDay[kongLang]
            : resolvedDay.dayName
                ? (typeof resolvedDay.dayName === 'object' ? resolvedDay.dayName[lang as 'en'|'es'] : resolvedDay.dayName)
                : `Day ${dayIdx + 1}`;

        const mesoPlan = Array.isArray(activeMeso.plan) ? activeMeso.plan : [];
        const dayPlan = Array.isArray(mesoPlan[dayIdx]) ? mesoPlan[dayIdx] : [];
        const safeExercises = Array.isArray(exercises) ? exercises.filter(e => !!e) : [];
        const safeLogs = Array.isArray(logs) ? logs : [];
        const isDeload = !!activeMeso.isDeload;
        const unit: WeightUnit = config.weightUnit === 'lb' ? 'lb' : 'kg';
        const appliedMuscleDelta = new Set<MuscleGroup>();
        const totalPlannedDays = Math.max(1, mesoPlan.length || 1);
        const deloadHalf: 'first' | 'second' | undefined = isDeload && activeMeso.rpPhase && !activeMeso.condensedDeload
            ? (dayIdx < Math.ceil(totalPlannedDays / 2) ? 'first' : 'second')
            : undefined;

        const activeSlots = (resolvedDay.slots || []).filter((slotDef) => {
            if (!slotDef) return false;
            if (isDeload && activeMeso.rpPhase === 'metabolite' && slotDef.supersetRole === 'partner') {
                return false;
            }
            if (isDeload && activeMeso.skipDeloadAccessories && !isKong && DELOAD_ACCESSORY_MUSCLES.has(slotDef.muscle)) {
                return false;
            }
            return true;
        });

        const slotTargets = resolveDaySlotTargets({
            slots: activeSlots.map((slotDef, idx) => ({
                ...slotDef,
                exerciseId: slotDef.exerciseId || dayPlan[idx] || '',
            })),
            dayIdx,
            week: activeMeso.week,
            meso: activeMeso,
            logs: safeLogs,
            rpFeedback,
            library: safeExercises,
            isDeload,
            rpEnabled: Boolean(config.rpEnabled),
        });

        const sessionExs = activeSlots.map((slotDef, sIdx) => {
            if (!slotDef) return null;
            const exId = slotDef.exerciseId || dayPlan[sIdx];
            // Priority: exact ID match → same-muscle fallback → typed placeholder (never random index 0)
            let exDef = exId ? safeExercises.find(e => e.id === exId) : null;
            if (!exDef) exDef = safeExercises.find(e => e.muscle === slotDef.muscle) ?? null;
            if (!exDef) exDef = { id: `placeholder_${slotDef.muscle}_${sIdx}`, name: slotDef.muscle || 'Unknown', muscle: slotDef.muscle || 'CHEST' };

            const resolvedSlot = slotTargets[sIdx];
            const baseSetsForSlot = resolvedSlot?.baseSets ?? (slotDef.setTarget || 3);
            let setTarget = slotDef.setTarget || 3;
            const musclePriority = activeMeso.musclePriorities?.[slotDef.muscle];
            const totalWeeks = activeMeso.targetWeeks || activeMeso.duration || 5;
            const weekTargetRir = getTargetRirForWeek(activeMeso.week, totalWeeks, isDeload, activeMeso.rpPhase);

            // RP Smarter Set Programming: day-scoped delta balanced across muscle exercises + MV lock
            if (!slotDef.prescription && resolvedSlot) {
                setTarget = resolvedSlot.targetSets;
                if (musclePriority === 'maintain' && resolvedSlot.rpDelta > 0) {
                    setTarget = baseSetsForSlot;
                }
            }
            if (!slotDef.prescription && musclePriority === 'maintain') {
                setTarget = Math.min(3, Math.max(1, setTarget));
            }
            if (!slotDef.prescription && activeMeso.maxSetsPerExercise && activeMeso.maxSetsPerExercise > 0) {
                setTarget = Math.min(setTarget, activeMeso.maxSetsPerExercise);
            }
            if (!slotDef.prescription && !resolvedSlot && isDeload && !activeMeso.condensedDeload) {
                setTarget = activeMeso.rpPhase ? 2 : Math.max(1, Math.ceil(setTarget / 2));
            }

            const effectiveRpDelta = (!slotDef.prescription && !isDeload)
                ? (setTarget - baseSetsForSlot)
                : 0;

            const lastSets = getLastLogForExercise(exDef.id, safeLogs, safeExercises);
            const fallbackLastSet = lastSets && lastSets.length > 0 ? lastSets[lastSets.length - 1] : undefined;
            const repRange = !slotDef.prescription ? parseTargetReps(slotDef.reps) : null;
            const exerciseProgression = !slotDef.prescription && !isDeload && lastSets && lastSets.length > 0
                ? recommendProgression({
                      sets: lastSets.map((s) => ({
                          weight: s.weight,
                          reps: s.reps,
                          rpe: s.rpe,
                          completed: true,
                      })),
                      range: repRange,
                      rirTarget: weekTargetRir,
                      unit,
                      equipment: exDef.equipment,
                      isBodyweight: exDef.isBodyweight,
                  })
                : null;
            const progressionDeltaKg = exerciseProgression && exerciseProgression.deltaDisplay !== 0
                ? Math.sign(exerciseProgression.deltaDisplay) *
                  (unit === 'lb'
                      ? fromDisplay(Math.abs(exerciseProgression.deltaDisplay), 'lb')
                      : Math.abs(exerciseProgression.deltaDisplay))
                : 0;
            const w1Ex = deloadHalf
                ? safeLogs
                      .find((l) => l.mesoId === activeMeso.id && !l.skipped && l.week === 1 && (l.exercises || []).some((e) => e.id === exDef!.id))
                      ?.exercises.find((e) => e.id === exDef!.id)
                : undefined;
            const w1Sets = w1Ex ? (w1Ex.sets || []).filter((s) => !s.skipped && s.type !== 'warmup') : undefined;
            const fallbackW1Set = w1Sets && w1Sets.length > 0 ? w1Sets[w1Sets.length - 1] : undefined;

            const initialSets = (slotDef.prescription || Array.from({ length: setTarget }, () => undefined)).map((prescription, i) => {
                const refPrevSet = lastSets?.[i] ?? fallbackLastSet;
                const prevW = refPrevSet?.weight;
                const prevR = refPrevSet?.reps;
                const refW1Set = w1Sets?.[i] ?? fallbackW1Set;
                const prediction = !prescription
                    ? predictSetTarget({
                          prevWeightKg: prevW,
                          prevReps: prevR,
                          unit,
                          targetRir: weekTargetRir,
                          week: activeMeso.week,
                          isDeload,
                          rpPhase: activeMeso.rpPhase,
                          deloadHalf,
                          w1WeightKg: refW1Set?.weight,
                          w1Reps: refW1Set?.reps,
                          progressionAction: exerciseProgression?.action,
                          progressionDeltaKg,
                          repRange,
                          isBodyweight: exDef.isBodyweight,
                          equipment: exDef.equipment,
                          bodyWeightKg: config.bodyWeightKg,
                      })
                    : null;
                return {
                    id: uid(),
                    weight: '',
                    reps: '',
                    rpe: '',
                    completed: false,
                    type: prescription?.role === 'top' ? 'top' : prescription?.role === 'backoff' || prescription?.role === 'high_rep_backoff' ? 'backoff' : slotDef.setType || 'regular',
                    prescribedReps: prescription?.reps,
                    targetRpe: prescription?.targetRpe ?? weekTargetRir,
                    prescriptionRole: prescription?.role,
                    programSetIndex: slotDef.prescription ? i : undefined,
                    hintWeight: prediction && prediction.targetWeightKg > 0 ? prediction.targetWeightKg : prevW,
                    hintReps: prediction && prevR ? prediction.targetReps : prevR,
                    prevWeight: prevW,
                    prevReps: prevR,
                    ...(effectiveRpDelta > 0 && !slotDef.prescription && !isDeload && i >= baseSetsForSlot
                        ? { isAddedRpSet: true }
                        : {}),
                };
            });

            return {
                ...exDef,
                instanceId: uid(),
                slotLabel: slotDef.label || slotDef.muscle,
                targetReps: slotDef.reps,
                note: slotDef.notes || exDef.pinnedNote,
                notePinned: Boolean(!slotDef.notes && exDef.pinnedNote),
                supersetId: slotDef.supersetId,
                programSlotId: slotDef.programSlotId,
                recommendedRestSeconds: slotDef.recommendedRestSeconds,
                substitutionGroup: slotDef.substitutionGroup,
                programSourceName: slotDef.programSourceName,
                targetMuscle: slotDef.targetMuscle,
                ...(effectiveRpDelta !== 0 ? { rpSetDelta: effectiveRpDelta } : {}),
                sets: initialSets as any
            };
        }).filter(Boolean);

        return {
            id: Date.now(),
            dayIdx: dayIdx,
            name: isKong ? dayNameSafe : `${activeMeso.week} • ${dayNameSafe}`,
            exercises: sessionExs as SessionExercise[],
            startTime: Date.now(),
            mesoId: activeMeso.id,
            week: activeMeso.week
        };
    }
}
