import { describe, it, expect } from 'vitest';
import { INITIAL_TEMPLATES } from '../../data/defaultTemplates';
import { RP_ALL_TEMPLATES } from '../../data/rpTemplates';
import { DEFAULT_LIBRARY } from '../../data/defaultLibrary';
import { getCompletedWorkingSets } from '../../utils/trainingMetrics';
import { roundWeightStep } from '../../utils/units';

describe('RP templates integrity validation', () => {
    it('registers every RP template in INITIAL_TEMPLATES with bilingual metadata and guideId', () => {
        const initialIds = new Set(INITIAL_TEMPLATES.map((t) => t.id));
        expect(RP_ALL_TEMPLATES.length).toBeGreaterThan(0);

        for (const tpl of RP_ALL_TEMPLATES) {
            expect(initialIds.has(tpl.id), `Missing ${tpl.id} from INITIAL_TEMPLATES`).toBe(true);
            expect(tpl.title?.en).toBeTruthy();
            expect(tpl.title?.es).toBeTruthy();
            expect(tpl.description?.en).toBeTruthy();
            expect(tpl.description?.es).toBeTruthy();
            expect(tpl.program?.length).toBeGreaterThan(0);
            expect(tpl.guideId).toBe('rp_mpt');
        }
    });

    it('uses valid DEFAULT_LIBRARY exerciseIds, muscles and positive setTargets in every RP slot', () => {
        const libraryIds = new Set(DEFAULT_LIBRARY.map((e) => e.id));

        for (const tpl of RP_ALL_TEMPLATES) {
            for (const day of tpl.program) {
                expect(day.dayName?.en).toBeTruthy();
                expect(day.dayName?.es).toBeTruthy();
                expect(day.slots?.length).toBeGreaterThan(0);

                for (const slot of day.slots) {
                    expect(slot.exerciseId).toBeTruthy();
                    expect(libraryIds.has(slot.exerciseId!), `Unknown exerciseId ${slot.exerciseId}`).toBe(true);
                    expect(slot.muscle).toBeTruthy();
                    expect(slot.setTarget).toBeGreaterThan(0);
                }
            }
        }
    });
});

describe('shared trainingMetrics & units helpers', () => {
    it('filters completed working sets excluding skipped and warmup sets', () => {
        const sets = [
            { completed: true, skipped: false, type: 'warmup' as const, reps: 10 },
            { completed: true, skipped: true, type: 'regular' as const, reps: 8 },
            { completed: false, skipped: false, type: 'regular' as const, reps: 8 },
            { completed: true, skipped: false, type: 'regular' as const, reps: 8 },
            { completed: true, type: undefined, reps: 10 },
        ];
        expect(getCompletedWorkingSets(sets)).toHaveLength(2);
        expect(getCompletedWorkingSets(undefined)).toEqual([]);
    });

    it('rounds weights to the requested step cleanly', () => {
        expect(roundWeightStep(83.4)).toBe(82.5);
        expect(roundWeightStep(83.9)).toBe(85);
        expect(roundWeightStep(41.2, 1.25)).toBe(41.25);
        expect(roundWeightStep(Number.NaN)).toBe(0);
    });
});
