import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
    computePriorityAwareSetDelta,
    getRpRatingClamp,
    getTargetRirForWeek,
    isRpAutoDeloadWeek,
    predictSetTarget,
} from '../../utils/rpAutoregulation';
import { SessionBuilder } from '../../services/SessionBuilder';
import { FeedbackModal } from '../../components/ui/FeedbackModal';
import { HomeMesoSettingsModal } from '../../views/home/HomeMesoSettingsModal';
import { HomeMesosView } from '../../views/home/HomeMesosView';
import { buildNextStageTransition } from '../../utils/mesoDraft';
import { RP_ALL_TEMPLATES, RP_FB_5X_TEMPLATE } from '../../data/rpTemplates';
import { TRANSLATIONS } from '../../constants';
import type { ExerciseDef, Log, MesoCycle, ProgramDay } from '../../types';

vi.mock('../../utils/audio', async (importOriginal) => {
    const actual = await importOriginal<typeof import('../../utils/audio')>();
    return {
        ...actual,
        triggerHaptic: vi.fn(),
        playTimerFinishSound: vi.fn(),
    };
});

let mockActiveMesoState: MesoCycle = {
    id: 501,
    name: 'RP MPT 5x',
    mesoType: 'rp_fb_5x',
    stageId: 'rp_fb_5x_metabolite',
    rpPhase: 'metabolite',
    ratingClamp: 1,
    week: 2,
    targetWeeks: 5,
    duration: 5,
    plan: [[], [], [], [], []],
    musclePriorities: { CHEST: 'emphasize' },
};

vi.mock('../../context/AppContext', () => ({
    useApp: () => ({
        lang: 'es',
        config: { rpEnabled: true, weightUnit: 'kg' },
        program: [],
        personalTemplates: [],
        globalTemplates: [],
    }),
    useAppPreferences: () => ({ lang: 'es', setLang: vi.fn() }),
}));

vi.mock('../../lib/store', () => ({
    useStore: (selector: any) => selector({
        activeMeso: mockActiveMesoState,
        activeSession: null,
    }),
}));

describe('RP 2.0 Macrocycle Progression & Multi-Phase Engine', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        localStorage.clear();
        mockActiveMesoState = {
            id: 501,
            name: 'RP MPT 5x',
            mesoType: 'rp_fb_5x',
            stageId: 'rp_fb_5x_metabolite',
            rpPhase: 'metabolite',
            ratingClamp: 1,
            week: 2,
            targetWeeks: 5,
            duration: 5,
            plan: [[], [], [], [], []],
            musclePriorities: { CHEST: 'emphasize' },
        };
    });

    it('computes phase-aware RIR ramps (Resensitization stays >= 2 RIR; Hyp/Metab 3->3->2->1)', () => {
        // Nov-Int 7w Basic Hypertrophy (6+1 deload)
        expect([1, 2, 3, 4, 5, 6, 7].map((w) => getTargetRirForWeek(w, 7, w === 7, 'hyp_1'))).toEqual([
            3, 3, 2, 2, 2, 1, 5,
        ]);
        // Adv 6w Basic Hypertrophy (5+1 deload)
        expect([1, 2, 3, 4, 5, 6].map((w) => getTargetRirForWeek(w, 6, w === 6, 'hyp_2'))).toEqual([
            3, 3, 2, 2, 1, 5,
        ]);
        // Metabolite 5w (4+1 deload)
        expect([1, 2, 3, 4, 5].map((w) => getTargetRirForWeek(w, 5, w === 5, 'metabolite'))).toEqual([
            3, 3, 2, 1, 5,
        ]);
        // Resensitization 3w (2+1) & 4w (3+1): NEVER pushes to 0 or 1 RIR
        expect([1, 2, 3].map((w) => getTargetRirForWeek(w, 3, w === 3, 'resensitization'))).toEqual([3, 3, 5]);
        expect([1, 2, 3, 4].map((w) => getTargetRirForWeek(w, 4, w === 4, 'resensitization'))).toEqual([3, 3, 2, 5]);
        // 3-week Resensitization auto-deload check
        expect(isRpAutoDeloadWeek(2, 3, 'resensitization')).toBe(false);
        expect(isRpAutoDeloadWeek(3, 3, 'resensitization')).toBe(true);
    });

    it('applies RP 2.0 Deload Split (first half 100% W1, second half 50% W1, 2 fixed sets) and drops Metabolite superset partners', () => {
        const exercises: ExerciseDef[] = [
            { id: 'pec_fly', name: { es: 'Pec Fly', en: 'Pec Fly' }, muscle: 'CHEST' },
            { id: 'pushup', name: { es: 'Flexiones', en: 'Pushup' }, muscle: 'CHEST' },
            { id: 'curl_bar', name: { es: 'Curl Barra', en: 'Barbell Curl' }, muscle: 'BICEPS' },
        ];
        const day1: ProgramDay = {
            id: 'd1',
            dayName: { es: 'Día 1', en: 'Day 1' },
            slots: [
                { muscle: 'CHEST', setTarget: 5, exerciseId: 'pec_fly', supersetId: 'ss1', supersetRole: 'primary' },
                { muscle: 'CHEST', setTarget: 5, exerciseId: 'pushup', supersetId: 'ss1', supersetRole: 'partner' },
            ],
        };
        const day4: ProgramDay = {
            id: 'd4',
            dayName: { es: 'Día 4', en: 'Day 4' },
            slots: [{ muscle: 'BICEPS', setTarget: 4, exerciseId: 'curl_bar' }],
        };
        const meso: MesoCycle = {
            id: 99,
            name: 'RP Metabolite',
            mesoType: 'rp_fb_5x',
            stageId: 'rp_fb_5x_metabolite',
            rpPhase: 'metabolite',
            ratingClamp: 1,
            week: 5,
            targetWeeks: 5,
            duration: 5,
            isDeload: true,
            plan: [['pec_fly', 'pushup'], [], [], ['curl_bar']],
        };
        const w1Logs: Log[] = [
            {
                id: 1,
                mesoId: 99,
                dayIdx: 0,
                week: 1,
                name: 'W1 D1',
                startTime: 100,
                endTime: 200,
                duration: 600,
                exercises: [
                    {
                        id: 'pec_fly',
                        instanceId: 10,
                        name: 'Pec Fly',
                        muscle: 'CHEST',
                        sets: [{ id: 1, weight: 60, reps: 15, rpe: 3, completed: true, type: 'regular' }],
                    },
                    {
                        id: 'curl_bar',
                        instanceId: 11,
                        name: 'Curl Barra',
                        muscle: 'BICEPS',
                        sets: [{ id: 2, weight: 40, reps: 13, rpe: 3, completed: true, type: 'regular' }],
                    },
                ],
            },
        ];

        const firstHalf = SessionBuilder.buildFromProgramDay(
            0, day1, meso, exercises, w1Logs, 'es', {}, { rpEnabled: true, weightUnit: 'kg' }
        );
        // Drops superset partner in Metabolite Deload, fixes 2 sets, 100% W1 weight (60 kg), floor(15/2)=7 reps
        expect(firstHalf?.exercises).toHaveLength(1);
        expect(firstHalf?.exercises[0].id).toBe('pec_fly');
        expect(firstHalf?.exercises[0].sets).toHaveLength(2);
        expect(firstHalf?.exercises[0].sets[0].hintWeight).toBe(60);
        expect(firstHalf?.exercises[0].sets[0].hintReps).toBe(7);

        const secondHalf = SessionBuilder.buildFromProgramDay(
            3, day4, meso, exercises, w1Logs, 'es', {}, { rpEnabled: true, weightUnit: 'kg' }
        );
        // Second half (dayIdx 3 of 4) uses 50% of W1 weight (20 kg) and floor(13/2)=6 reps
        expect(secondHalf?.exercises[0].sets).toHaveLength(2);
        expect(secondHalf?.exercises[0].sets[0].hintWeight).toBe(20);
        expect(secondHalf?.exercises[0].sets[0].hintReps).toBe(6);

        // Legacy predictSetTarget without deloadHalf keeps existing flat behavior untouched
        const legacyDeload = predictSetTarget({
            prevWeightKg: 100,
            prevReps: 10,
            unit: 'kg',
            targetRir: 5,
            week: 5,
            isDeload: true,
        });
        expect(legacyDeload.targetWeightKg).toBe(85);
        expect(legacyDeload.targetReps).toBe(6);
    });

    it('clamps rating adjustments strictly to [-1, +1] in Metabolite & Resensitization and hides ±2 buttons in FeedbackModal', () => {
        expect(getRpRatingClamp({ rpPhase: 'hyp_1' })).toBe(2);
        expect(getRpRatingClamp({ rpPhase: 'metabolite' })).toBe(1);
        expect(getRpRatingClamp({ rpPhase: 'resensitization' })).toBe(1);

        // Even with emphasize priority + 0 pain + 0 pump, clamp=1 caps at +1 instead of +2
        expect(computePriorityAwareSetDelta({
            jointPain: 0, soreness: 0, pump: 0, workload: 0, priority: 'emphasize', rpPhase: 'metabolite',
        })).toBe(1);
        // Painful/excessive workload caps at -1 instead of -2
        expect(computePriorityAwareSetDelta({
            jointPain: 2, soreness: 3, pump: 1, workload: 3, rpPhase: 'resensitization',
        })).toBe(-1);

        const onConfirm = vi.fn();
        render(
            <FeedbackModal
                muscles={['CHEST']}
                sessionWeek={1}
                onConfirm={onConfirm}
                onCancel={vi.fn()}
            />
        );
        fireEvent.click(screen.getByText('Ninguno'));
        fireEvent.click(screen.getByText('Bombeo moderado'));
        fireEvent.click(screen.getByText('Óptimo'));

        expect(screen.getByTestId('feedback-phase-clamp-pill')).toHaveTextContent('±1');
        expect(screen.queryByTestId('feedback-override--2')).not.toBeInTheDocument();
        expect(screen.queryByTestId('feedback-override-2')).not.toBeInTheDocument();
        expect(screen.getByTestId('feedback-override--1')).toBeInTheDocument();
        expect(screen.getByTestId('feedback-override-1')).toBeInTheDocument();
    });

    it('renders the 4-stage macrocycle strip in HomeMesosView, syncs stage weeks in Settings, and builds clean next-stage carry-over', () => {
        const fb5x = RP_ALL_TEMPLATES.find(t => t.id === 'rp_fb_5x') || RP_FB_5X_TEMPLATE;
        const stages = fb5x.stages!;
        expect(stages.map(s => [s.rpPhase, s.defaultWeeks])).toEqual([
            ['hyp_1', 7],
            ['hyp_2', 7],
            ['metabolite', 5],
            ['resensitization', 3],
        ]);

        const setEditStageId = vi.fn();
        const setEditWeeks = vi.fn();
        const stubHomeState: any = {
            t: TRANSLATIONS.es,
            h: TRANSLATIONS.es.homeView,
            lang: 'es',
            availableStages: stages,
            currentStage: stages[0],
            editStageId: stages[0].id,
            setEditStageId,
            showMesoSettings: true,
            setShowMesoSettings: vi.fn(),
            editWeeks: 7,
            setEditWeeks,
            editDeload: false,
            setEditDeload: vi.fn(),
            editMaxSets: null,
            setEditMaxSets: vi.fn(),
            editVolumeProfile: 'standard',
            setEditVolumeProfile: vi.fn(),
            editSkipDeloadAccessories: false,
            setEditSkipDeloadAccessories: vi.fn(),
            editNote: '',
            setEditNote: vi.fn(),
            handleSaveSettings: vi.fn(),
            onEditProgram: vi.fn(),
            tutorialProgress: { mesoSettings: true },
            markTutorialSeen: vi.fn(),
            mesoSettingsTutorialSteps: [],
            setShowCompleteModal: vi.fn(),
            activeMeso: {
                id: 501,
                name: fb5x.title.es,
                mesoType: fb5x.id,
                stageId: stages[3].id,
                rpPhase: 'resensitization',
                week: 3,
                targetWeeks: 3,
                duration: 3,
                isDeload: true,
                plan: [[], [], [], [], []],
            },
            setActiveMeso: vi.fn(),
            setProgram: vi.fn(),
            safeProgram: stages[3].program,
            exercises: [],
            uniqueDaysDone: new Set(),
            logs: [],
            setShowPlanActions: vi.fn(),
            setShowTemplateSelector: vi.fn(),
            startSession: vi.fn(),
        };

        render(
            <>
                <HomeMesoSettingsModal state={stubHomeState} />
                <HomeMesosView state={stubHomeState} />
            </>
        );

        // Clicking Metabolite stage syncs both stageId and defaultWeeks=5
        fireEvent.click(screen.getByTestId(`meso-stage-option-${stages[2].id}`));
        expect(setEditStageId).toHaveBeenCalledWith(stages[2].id);
        expect(setEditWeeks).toHaveBeenCalledWith(5);

        // Macrocycle strip renders all 4 phases and Week 3 highlights as Deload in Resensitization
        const strip = screen.getByTestId('rp-macrocycle-strip');
        expect(strip).toHaveTextContent('M1');
        expect(strip).toHaveTextContent('M2');
        expect(strip).toHaveTextContent('M3');
        expect(strip).toHaveTextContent('M4');
        expect(screen.getByText('W3')).toBeInTheDocument();
        expect(screen.getByText('·DL')).toBeInTheDocument();

        // Next-stage transition from Hyp 2 -> Metabolite preserves user picks and scales weight notes
        const transition = buildNextStageTransition({
            prevMeso: {
                id: 10,
                name: fb5x.title.es,
                mesoType: fb5x.id,
                stageId: stages[1].id,
                rpPhase: 'hyp_2',
                week: 7,
                targetWeeks: 7,
                duration: 7,
                plan: [[], [], [], [], []],
            },
            currentTemplate: fb5x,
            currentStageId: stages[1].id,
            currentProgram: stages[1].program,
            logs: [],
            lang: 'es',
        });
        expect(transition?.nextStage.id).toBe(stages[2].id);
        expect(transition?.rpPhase).toBe('metabolite');
        expect(transition?.targetWeeks).toBe(5);
        expect(transition?.ratingClamp).toBe(1);
    });

    it('aligns SessionBuilder hints with double progression (20kg x 10/8/8 -> 20kg x 11/9/9, no 22.5x4 collapse) and guards manual upward weight edits', () => {
        const exercises: ExerciseDef[] = [
            { id: 'lat_row', name: { es: 'Convergence Lat Row', en: 'Convergence Lat Row' }, muscle: 'BACK' },
            { id: 'rear_fly', name: { es: 'Rear Delt Fly', en: 'Rear Delt Fly' }, muscle: 'SHOULDERS' },
        ];
        const day: ProgramDay = {
            id: 'd1',
            dayName: { es: 'Día 1', en: 'Day 1' },
            slots: [
                { muscle: 'BACK', setTarget: 3, exerciseId: 'lat_row', reps: '8-12' },
                { muscle: 'SHOULDERS', setTarget: 3, exerciseId: 'rear_fly', reps: '8-12' },
            ],
        };
        const meso: MesoCycle = {
            id: 77,
            name: 'RP Arms',
            mesoType: 'rp_arms_3x',
            rpPhase: 'hyp_1',
            week: 2,
            targetWeeks: 5,
            duration: 5,
            plan: [['lat_row', 'rear_fly']],
        };
        const prevLogs: Log[] = [
            {
                id: 1,
                mesoId: 77,
                dayIdx: 0,
                week: 1,
                name: 'W1',
                startTime: 100,
                endTime: 200,
                duration: 600,
                exercises: [
                    {
                        id: 'lat_row',
                        instanceId: 1,
                        name: 'Convergence Lat Row',
                        muscle: 'BACK',
                        sets: [
                            { id: 1, weight: 20, reps: 10, rpe: 3, completed: true, type: 'regular' },
                            { id: 2, weight: 20, reps: 8, rpe: 3, completed: true, type: 'regular' },
                            { id: 3, weight: 20, reps: 8, rpe: 3, completed: true, type: 'regular' },
                        ],
                    },
                    {
                        id: 'rear_fly',
                        instanceId: 2,
                        name: 'Rear Delt Fly',
                        muscle: 'SHOULDERS',
                        sets: [
                            { id: 4, weight: 25, reps: 10, rpe: 3, completed: true, type: 'regular' },
                            { id: 5, weight: 25, reps: 8, rpe: 3, completed: true, type: 'regular' },
                            { id: 6, weight: 25, reps: 8, rpe: 3, completed: true, type: 'regular' },
                        ],
                    },
                ],
            },
        ];

        const sessionHold = SessionBuilder.buildFromProgramDay(
            0, day, meso, exercises, prevLogs, 'es', {}, { rpEnabled: true, weightUnit: 'kg' }
        );
        expect(sessionHold?.exercises[0].sets.map((s) => [s.hintWeight, s.hintReps])).toEqual([
            [20, 11],
            [20, 9],
            [20, 9],
        ]);
        expect(sessionHold?.exercises[1].sets.map((s) => [s.hintWeight, s.hintReps])).toEqual([
            [25, 11],
            [25, 9],
            [25, 9],
        ]);

        // When ALL working sets reach top of range (12 reps >= 8-12), uniform load bump applies across all sets without collapsing below range floor (8)
        const topLogs: Log[] = [
            {
                ...prevLogs[0],
                id: 2,
                exercises: [
                    {
                        ...prevLogs[0].exercises[0],
                        sets: [
                            { id: 1, weight: 20, reps: 12, rpe: 2, completed: true, type: 'regular' },
                            { id: 2, weight: 20, reps: 12, rpe: 2, completed: true, type: 'regular' },
                            { id: 3, weight: 20, reps: 12, rpe: 2, completed: true, type: 'regular' },
                        ],
                    },
                ],
            },
        ];
        const sessionUp = SessionBuilder.buildFromProgramDay(
            0, day, meso, exercises, topLogs, 'es', {}, { rpEnabled: true, weightUnit: 'kg' }
        );
        expect(sessionUp?.exercises[0].sets.map((s) => [s.hintWeight, s.hintReps])).toEqual([
            [22.5, 10],
            [22.5, 10],
            [22.5, 10],
        ]);

        // Manual weight edit from 20x8 -> 22.5 triggers RIR fallback instead of collapsing to 4 reps
        const manualBump = predictSetTarget({
            prevWeightKg: 20,
            prevReps: 8,
            currentWeightKg: 22.5,
            unit: 'kg',
            targetRir: 2,
            week: 2,
            isDeload: false,
        });
        expect(manualBump.mode).toBe('rir');
        expect(manualBump.deltaType).toBe('rir_fallback');
    });
});
