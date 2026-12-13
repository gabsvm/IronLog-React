// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { FeedbackModal } from '../../components/ui/FeedbackModal';
import * as AppContext from '../../context/AppContext';
import { useStore } from '../../lib/store';
import { RpFeedbackSheet } from '../../components/workout/RpFeedbackSheet';
import { SessionBuilder } from '../../services/SessionBuilder';
import { getLastLogForExercise } from '../../utils';
import { isRpAutoDeloadWeek, EXERCISE_SFR_STORAGE_KEY } from '../../utils/rpAutoregulation';
import {
    applySessionFeedbackToMap,
    distributeMuscleSetDelta,
    getDayMuscleFeedback,
    getExerciseFeedbackScope,
    hasPreviousMuscleExposure,
    isRpFeedbackEligible,
    makeDayMuscleKey,
    resolveDaySlotTargets,
} from '../../utils/rpFeedbackEngine';
import { buildWeeklyReport } from '../../utils/weeklyReport';
import type {
    ActiveSession,
    ExerciseDef,
    Log,
    MesoCycle,
    ProgramDay,
    SessionExercise,
} from '../../types';

const makeEx = (
    instanceId: number,
    id: string,
    muscle: SessionExercise['muscle'],
    sets = 3,
): SessionExercise => ({
    instanceId,
    id,
    name: { es: id, en: id },
    muscle,
    sets: Array.from({ length: sets }, (_, i) => ({
        id: instanceId * 100 + i + 1,
        weight: 60,
        reps: 10,
        rpe: 2,
        completed: true,
        type: 'regular' as const,
    })),
});

describe('RP 1:1 Daily Feedback & Autoregulation', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        localStorage.removeItem(EXERCISE_SFR_STORAGE_KEY);
    });

    it('enforces eligibility and exposure-based prompt scope (W1D1 vs W1D3, multi-exercise, Deload/Freestyle/KONG)', () => {
        const lib: ExerciseDef[] = [
            { id: 'bench', name: { es: 'Banca', en: 'Bench' }, muscle: 'CHEST' },
            { id: 'fly', name: { es: 'Aperturas', en: 'Fly' }, muscle: 'CHEST' },
        ];
        const meso: MesoCycle = {
            id: 10,
            name: 'Hyp 1',
            mesoType: 'hyp_1',
            week: 1,
            duration: 5,
            targetWeeks: 5,
            isDeload: false,
            plan: [['bench', 'fly']],
        };
        const session: ActiveSession = {
            id: 100,
            dayIdx: 0,
            name: 'Day 1',
            startTime: 1000,
            mesoId: 10,
            week: 1,
            exercises: [makeEx(1, 'bench', 'CHEST'), makeEx(2, 'fly', 'CHEST')],
        };

        expect(isRpFeedbackEligible(session, meso)).toBe(true);
        expect(isRpFeedbackEligible({ ...session, dayIdx: -1 }, meso)).toBe(false);
        expect(isRpFeedbackEligible(session, { ...meso, isDeload: true })).toBe(false);
        expect(
            isRpFeedbackEligible(session, {
                ...meso,
                programSystem: { systemId: 'kong_4day', systemVersion: 1, substitutions: {}, startedAt: 1000 },
            }),
        ).toBe(false);

        // Week 1 Day 1 (0 prior logs) -> no soreness
        const w1d1Exposure = hasPreviousMuscleExposure({
            muscle: 'CHEST',
            mesoId: 10,
            week: 1,
            dayIdx: 0,
            logs: [],
            library: lib,
            meso,
        });
        expect(w1d1Exposure).toBe(false);
        const s1 = getExerciseFeedbackScope(session.exercises, 1, lib, w1d1Exposure)!;
        expect(s1.askJointPain).toBe(true);
        expect(s1.askSoreness).toBe(false);
        expect(s1.askPump).toBe(false);
        expect(s1.askWorkload).toBe(false);

        const s2 = getExerciseFeedbackScope(session.exercises, 2, lib, w1d1Exposure)!;
        expect(s2.askJointPain).toBe(true);
        expect(s2.askSoreness).toBe(false);
        expect(s2.askPump).toBe(true);
        expect(s2.askWorkload).toBe(true);

        // Week 1 Day 3 after Day 1 Chest log -> soreness on 1st exercise only
        const priorLog: Log = {
            id: 99,
            dayIdx: 0,
            name: 'Day 1',
            startTime: 500,
            endTime: 900,
            duration: 400,
            mesoId: 10,
            week: 1,
            exercises: [makeEx(11, 'bench', 'CHEST')],
        };
        const w1d3Exposure = hasPreviousMuscleExposure({
            muscle: 'CHEST',
            mesoId: 10,
            week: 1,
            dayIdx: 2,
            logs: [priorLog],
            library: lib,
            meso,
        });
        expect(w1d3Exposure).toBe(true);

        const s1WithPrior = getExerciseFeedbackScope(session.exercises, 1, lib, w1d3Exposure)!;
        const s2WithPrior = getExerciseFeedbackScope(session.exercises, 2, lib, w1d3Exposure)!;
        expect(s1WithPrior.askSoreness).toBe(true);
        expect(s1WithPrior.askPump).toBe(false);
        expect(s2WithPrior.askSoreness).toBe(false);
        expect(s2WithPrior.askPump).toBe(true);
        expect(s2WithPrior.askWorkload).toBe(true);
    });

    it('renders RpFeedbackSheet with 3 Pump options, active primary-500 accent, and required-field Save gating', () => {
        const ex = makeEx(1, 'bench', 'CHEST');
        const lib: ExerciseDef[] = [{ id: 'bench', name: { es: 'Press Banca', en: 'Bench Press' }, muscle: 'CHEST' }];
        const scope = getExerciseFeedbackScope([ex], 1, lib, true)!;
        const onSave = vi.fn();

        render(
            <RpFeedbackSheet
                open={true}
                exercise={ex}
                scope={scope}
                lang="en"
                onSave={onSave}
                onCancel={vi.fn()}
            />,
        );

        expect(screen.getByTestId('rp-feedback-sheet')).toBeInTheDocument();
        expect(screen.getByTestId('rp-fb-joint-0')).toBeInTheDocument();
        expect(screen.getByTestId('rp-fb-soreness-3')).toBeInTheDocument();
        // Exactly 3 Pump options (0..2) in 4-col row
        expect(screen.getByTestId('rp-fb-pump-0')).toHaveTextContent('Low pump');
        expect(screen.getByTestId('rp-fb-pump-1')).toHaveTextContent('Moderate pump');
        expect(screen.getByTestId('rp-fb-pump-2')).toHaveTextContent('Amazing pump');
        expect(screen.queryByTestId('rp-fb-pump-3')).toBeNull();
        expect(screen.getByTestId('rp-fb-volume-3')).toHaveTextContent('Too much');

        const saveBtn = screen.getByTestId('rp-fb-save') as HTMLButtonElement;
        expect(saveBtn.disabled).toBe(true);

        fireEvent.click(screen.getByTestId('rp-fb-joint-0'));
        expect(screen.getByTestId('rp-fb-joint-0').className).toContain('bg-primary-500');
        fireEvent.click(screen.getByTestId('rp-fb-soreness-1'));
        fireEvent.click(screen.getByTestId('rp-fb-pump-2'));
        expect(saveBtn.disabled).toBe(true);

        fireEvent.click(screen.getByTestId('rp-fb-volume-1'));
        expect(saveBtn.disabled).toBe(false);

        fireEvent.click(saveBtn);
        expect(onSave).toHaveBeenCalledWith({
            exerciseInstanceId: 1,
            exerciseId: 'bench',
            muscle: 'CHEST',
            jointPain: 0,
            soreness: 1,
            pump: 2,
            workload: 1,
        });
    });

    it('isolates multi-frequency days (@d0 vs @d3) and retrospectively patches prior day soreness', () => {
        const lib: ExerciseDef[] = [
            { id: 'bench', name: { es: 'Banca', en: 'Bench' }, muscle: 'CHEST' },
            { id: 'fly', name: { es: 'Fly', en: 'Fly' }, muscle: 'CHEST' },
            { id: 'incline', name: { es: 'Inclinado', en: 'Incline' }, muscle: 'CHEST' },
        ];
        const meso: MesoCycle = {
            id: 50,
            name: 'Upper/Lower',
            mesoType: 'hyp_1',
            week: 2,
            duration: 5,
            targetWeeks: 5,
            plan: [['bench', 'fly'], ['incline']],
        };

        let map: Record<string, any> = {};
        map = applySessionFeedbackToMap({
            prevMap: map,
            meso,
            week: 1,
            dayIdx: 0,
            entriesByMuscle: {
                CHEST: { soreness: 0, performance: 1, adjustment: 1, pump: 2, workload: 0 },
            },
        });
        map = applySessionFeedbackToMap({
            prevMap: map,
            meso,
            week: 1,
            dayIdx: 3,
            entriesByMuscle: {
                CHEST: { soreness: 3, performance: 3, adjustment: -1, pump: 1, workload: 3 },
            },
            retrospectiveUpdates: [{ week: 1, dayIdx: 0, muscle: 'CHEST', soreness: 3 }],
        });

        // Day 0 got retrospectively updated when Day 3 reported "I'm still sore!" (3)
        const d0Updated = getDayMuscleFeedback(map['50']['1'], 0, 'CHEST');
        const d3Entry = getDayMuscleFeedback(map['50']['1'], 3, 'CHEST');
        expect(d0Updated?.soreness).toBe(3);
        expect(d0Updated?.adjustment).toBeLessThanOrEqual(0);
        expect(d3Entry?.adjustment).toBe(-1);
        expect(Object.keys(map['50']['1'])).toEqual([
            makeDayMuscleKey(0, 'CHEST'),
            makeDayMuscleKey(3, 'CHEST'),
        ]);

        // Test multi-frequency slot resolution with Day 0 = +1, Day 3 = 0
        const multiMap = {
            '50': {
                '1': {
                    [makeDayMuscleKey(0, 'CHEST')]: { soreness: 0, performance: 1, adjustment: 1 },
                    [makeDayMuscleKey(3, 'CHEST')]: { soreness: 1, performance: 1, adjustment: 0 },
                },
            },
        };
        const d0Targets = resolveDaySlotTargets({
            slots: [
                { exerciseId: 'bench', muscle: 'CHEST', setTarget: 3 },
                { exerciseId: 'fly', muscle: 'CHEST', setTarget: 3 },
            ],
            dayIdx: 0,
            week: 2,
            meso,
            logs: [],
            rpFeedback: multiMap,
            library: lib,
        });
        const d3Targets = resolveDaySlotTargets({
            slots: [{ exerciseId: 'incline', muscle: 'CHEST', setTarget: 3 }],
            dayIdx: 3,
            week: 2,
            meso,
            logs: [],
            rpFeedback: multiMap,
            library: lib,
        });
        expect(d0Targets.map(t => t.targetSets)).toEqual([4, 3]);
        expect(d3Targets.map(t => t.targetSets)).toEqual([3]);
    });

    it('distributes set deltas fairly across exercises and filters warmup/uncompleted sets from last log', () => {
        expect(distributeMuscleSetDelta([3, 3], 1)).toEqual([4, 3]);
        expect(distributeMuscleSetDelta([1, 3], 1)).toEqual([2, 3]);
        expect(distributeMuscleSetDelta([3, 3], -1)).toEqual([3, 2]);

        const logs: Log[] = [
            {
                id: 1,
                dayIdx: 0,
                name: 'Push',
                startTime: 100,
                endTime: 200,
                duration: 100,
                mesoId: 1,
                week: 1,
                exercises: [
                    {
                        instanceId: 10,
                        id: 'bench',
                        name: { es: 'Banca', en: 'Bench' },
                        muscle: 'CHEST',
                        sets: [
                            { id: 1, weight: 40, reps: 12, rpe: '', completed: true, type: 'warmup' },
                            { id: 2, weight: 80, reps: 10, rpe: 2, completed: true, type: 'regular' },
                            { id: 3, weight: 80, reps: 9, rpe: 2, completed: false, type: 'regular' },
                        ],
                    },
                ],
            },
        ];
        const lastWorking = getLastLogForExercise('bench', logs);
        expect(lastWorking).toHaveLength(1);
        expect(lastWorking?.[0].weight).toBe(80);
    });

    it('fixes weeklyReport performance scale bug & triggers 3-week resensitization auto-deload', () => {
        const meso: MesoCycle = {
            id: 7,
            name: 'Hyp',
            mesoType: 'hyp_1',
            week: 2,
            duration: 5,
            targetWeeks: 5,
            plan: [['bench']],
        };
        const goodLogs: Log[] = [
            {
                id: 1,
                dayIdx: 0,
                name: 'D1',
                startTime: 100,
                endTime: 200,
                duration: 100,
                mesoId: 7,
                week: 2,
                exercises: [makeEx(1, 'bench', 'CHEST', 3)],
            },
        ];
        const report = buildWeeklyReport({
            logs: goodLogs,
            meso,
            rpFeedback: {
                '7': {
                    '2': {
                        'CHEST@d0': { soreness: 1, performance: 1, workload: 1, pump: 2, adjustment: 1 },
                        'BACK@d0': { soreness: 0, performance: 0, workload: 0, pump: 2, adjustment: 1 },
                    },
                },
            },
        });
        expect(report.deloadReason).toBeNull();

        const highFatigueReport = buildWeeklyReport({
            logs: goodLogs,
            meso,
            rpFeedback: {
                '7': {
                    '2': {
                        'CHEST@d0': { soreness: 3, performance: 3, workload: 3, adjustment: 0 },
                        'BACK@d0': { soreness: 3, performance: 2, workload: 2, adjustment: 0 },
                    },
                },
            },
        });
        expect(highFatigueReport.deloadReason).toBe('feedback');

        expect(isRpAutoDeloadWeek(3, 3, 'resensitization')).toBe(true);
        expect(isRpAutoDeloadWeek(3, 4, 'hyp_1')).toBe(false);
        expect(isRpAutoDeloadWeek(5, 5, 'hyp_1')).toBe(true);
    });

    it('marks added RP sets with isAddedRpSet + rpSetDelta without doubling template set targets', () => {
        const lib: ExerciseDef[] = [{ id: 'bench', name: { es: 'Banca', en: 'Bench' }, muscle: 'CHEST' }];
        const day: ProgramDay = {
            id: 'd1',
            dayName: { es: 'Empuje', en: 'Push' },
            slots: [{ exerciseId: 'bench', muscle: 'CHEST', setTarget: 3 }],
        };
        const meso: MesoCycle = {
            id: 77,
            name: 'RP Meso',
            mesoType: 'hyp_1',
            week: 2,
            duration: 5,
            targetWeeks: 5,
            rpPhase: 'hyp_1',
            plan: [['bench']],
        };
        const fb = {
            '77': {
                '1': {
                    [makeDayMuscleKey(0, 'CHEST')]: { soreness: 0, performance: 0, adjustment: 1 },
                },
            },
        };
        const session = SessionBuilder.buildFromProgramDay(0, day, meso, lib, [], 'en', fb, { rpEnabled: true })!;
        expect(session.exercises[0].rpSetDelta).toBe(1);
        expect(session.exercises[0].sets).toHaveLength(4);
        expect(session.exercises[0].sets[2].isAddedRpSet).toBeUndefined();
        expect(session.exercises[0].sets[3].isAddedRpSet).toBe(true);

        const workingCount = session.exercises[0].sets.filter(s => s.type !== 'warmup').length;
        const preservedTemplateTarget = Math.max(1, workingCount - (session.exercises[0].rpSetDelta || 0));
        expect(preservedTemplateTarget).toBe(3);
    });

    it('renders FeedbackModal via document.body portal (z-[90]), active tab accent, single contextual CTA, and removes mid-workout auto-popup', () => {
        useStore.setState({ activeMeso: null } as any);
        vi.spyOn(AppContext, 'useAppPreferences').mockReturnValue({ lang: 'es' } as any);

        const ctrlSrc = readFileSync(resolve(process.cwd(), 'hooks/useWorkoutController.ts'), 'utf8');
        const toggleBlock = ctrlSrc.slice(
            ctrlSrc.indexOf('const toggleSetComplete'),
            ctrlSrc.indexOf('const handleSkipExerciseSetsFinished'),
        );
        expect(toggleBlock).not.toContain('setFeedbackSheetExerciseId');

        const cardSrc = readFileSync(
            resolve(process.cwd(), 'components/workout/exerciseCard/ExerciseCardExpanded.tsx'),
            'utf8',
        );
        expect(cardSrc).not.toContain('ex-feedback-badge');

        const { container } = render(
            <div className="z-30">
                <FeedbackModal
                    muscles={['CHEST', 'BACK']}
                    sessionWeek={3}
                    onConfirm={vi.fn()}
                    onCancel={vi.fn()}
                />
            </div>,
        );

        const modal = screen.getByTestId('feedback-modal');
        expect(modal.parentElement).toBe(document.body);
        expect(container.querySelector('[data-testid="feedback-modal"]')).toBeNull();
        expect(modal.className).toContain('z-[90]');

        expect(screen.getByTestId('feedback-progress')).toHaveTextContent('Semana 3 · 0 de 2 músculos');
        expect(screen.getByTestId('feedback-tab-CHEST').className).toContain('border-primary-500/50');

        const footer = screen.getByTestId('feedback-footer');
        expect(within(footer).queryByText('Cancelar')).toBeNull();
        expect(within(footer).getByTestId('feedback-skip-btn')).toBeInTheDocument();
        expect(within(footer).getByTestId('feedback-next-btn')).toBeDisabled();
        expect(within(footer).queryByTestId('feedback-save-btn')).toBeNull();

        // Complete muscle 1 (CHEST) -> Next button enables, then advances to BACK -> shows Save CTA
        fireEvent.click(screen.getByText('Ninguno'));
        fireEvent.click(screen.getByText('Sin agujetas'));
        fireEvent.click(screen.getByText('Bombeo moderado'));
        fireEvent.click(screen.getByText('Óptimo'));

        const nextBtn = within(footer).getByTestId('feedback-next-btn') as HTMLButtonElement;
        expect(nextBtn.disabled).toBe(false);
        fireEvent.click(nextBtn);

        expect(screen.getByTestId('feedback-progress')).toHaveTextContent('Semana 3 · 1 de 2 músculos');
        expect(within(footer).getByTestId('feedback-save-btn')).toBeDisabled();
    });
});
