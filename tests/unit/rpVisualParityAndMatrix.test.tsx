import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { WorkoutMain } from '../../views/workout/WorkoutMain';
import { SortableExerciseCard } from '../../components/workout/SortableExerciseCardImpl';
import { SetRowActionMenu } from '../../components/workout/setRow/SetRowActionMenu';
import { MuscleGroupStatsMatrix } from '../../components/stats/MuscleGroupStatsMatrix';
import { StatsVolumeTab } from '../../views/stats/StatsVolumeTab';
import { computeMesocycleMuscleWeeklyStats } from '../../utils/muscleWeeklyStats';
import { TRANSLATIONS } from '../../constants';
import type { ActiveSession, Log, MesoCycle, ProgramDay, WorkoutSet } from '../../types';

vi.mock('@dnd-kit/sortable', () => ({
    useSortable: () => ({
        attributes: {},
        listeners: {},
        setNodeRef: vi.fn(),
        transform: null,
        transition: null,
        isDragging: false,
    }),
}));

vi.mock('../../context/TimerContext', () => ({
    useTimerState: () => ({ active: false, timeLeft: 0 }),
    useTimerActions: () => ({ setRestTimer: vi.fn() }),
}));

let mockActiveMeso: MesoCycle = {
    id: 300,
    name: 'RP Arms 2.0',
    mesoType: 'rp_arms_3x',
    rpPhase: 'hyp_1',
    week: 2,
    targetWeeks: 5,
    duration: 5,
    plan: [[]],
    musclePriorities: { CHEST: 'emphasize', BACK: 'grow', BICEPS: 'maintain' },
};

vi.mock('../../lib/store', () => ({
    useStore: (selector: any) => selector({
        activeMeso: mockActiveMeso,
        setActiveMeso: vi.fn(),
        setActiveSession: vi.fn(),
    }),
}));

vi.mock('../../utils/audio', () => ({
    triggerHaptic: vi.fn(),
    playTimerFinishSound: vi.fn(),
}));

describe('RP Visual Parity, Workout Declutter & Muscle Group Stats Matrix', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockActiveMeso = {
            id: 300,
            name: 'RP Arms 2.0',
            mesoType: 'rp_arms_3x',
            rpPhase: 'hyp_1',
            week: 2,
            targetWeeks: 5,
            duration: 5,
            plan: [[]],
            musclePriorities: { CHEST: 'emphasize', BACK: 'grow', BICEPS: 'maintain' },
        };
    });

    it('declutters ExerciseCard (no persistent sky-blue guide banner, REPS info popover on demand, History icon, single-line note)', () => {
        const cardProps: any = {
            exercise: {
                id: 'bench',
                instanceId: 10,
                name: { es: 'Press Banca', en: 'Bench Press' },
                muscle: 'CHEST',
                equipment: 'barbell',
                targetReps: '8-12',
                sets: [
                    { id: 1, type: 'regular', weight: '', reps: '', hintWeight: 60, hintReps: 10, prevWeight: 60, prevReps: 9, completed: false } as WorkoutSet,
                ],
            },
            onSetUpdate: vi.fn(),
            onSetComplete: vi.fn(),
            onSetTypeChange: vi.fn(),
            onAddSet: vi.fn(),
            onDeleteSet: vi.fn(),
            onOpenDetail: vi.fn(),
            onLink: vi.fn(),
            onReplace: vi.fn(),
            onEditMuscle: vi.fn(),
            onUpdateSession: vi.fn(),
            onOpenWarmup: vi.fn(),
            openMenuId: null,
            setOpenMenuId: vi.fn(),
            linkingId: null,
            t: TRANSLATIONS.es,
            lang: 'es' as const,
            isLinkingTarget: false,
            config: { showRIR: false, rpTargetRIR: 3 },
            stageConfig: {},
            dragEnabled: true,
            logs: [],
        };

        render(<SortableExerciseCard {...cardProps} />);

        // Persistent sky-blue guide pill is NOT rendered upfront
        expect(screen.queryByTestId('rp-contextual-guide-pill')).not.toBeInTheDocument();
        expect(screen.queryByTestId('reps-info-popover')).not.toBeInTheDocument();

        // Tapping REPS info icon reveals guidance on demand
        fireEvent.click(screen.getByTestId('reps-info-btn'));
        expect(screen.getByTestId('reps-info-popover')).toHaveTextContent('Cómo elegir tu peso inicial');
    });

    it('groups SetRowActionMenu into focused 2 RP sections with secondary options behind disclosure', () => {
        const MenuHost = () => {
            const ref = React.useRef<HTMLButtonElement>(null);
            return (
                <>
                    <button ref={ref} type="button">Trigger</button>
                    <SetRowActionMenu
                        isOpen={true}
                        onClose={vi.fn()}
                        set={{ id: 1, type: 'regular', weight: '20', reps: '10', rpe: '', completed: false }}
                        exInstanceId={10}
                        lang="es"
                        onUpdate={vi.fn()}
                        onChangeType={vi.fn()}
                        onAddSetBelow={vi.fn()}
                        onDeleteSet={vi.fn()}
                        anchorRef={ref}
                    />
                </>
            );
        };

        render(<MenuHost />);
        expect(screen.getByText('Añadir serie debajo')).toBeInTheDocument();
        expect(screen.getByText('Myorep')).toBeInTheDocument();
        expect(screen.getByText('Myorep Match')).toBeInTheDocument();
        expect(screen.queryByTestId('menu-unilateral-side-btn')).not.toBeInTheDocument();

        fireEvent.click(screen.getByTestId('menu-more-options-btn'));
        expect(screen.getByTestId('menu-unilateral-side-btn')).toBeInTheDocument();
        expect(screen.getByText('Drop Set')).toBeInTheDocument();
    });

    it('computes weekly working sets matrix excluding warmups and skipped sets and supports 3w Resensitization', () => {
        const program: ProgramDay[] = [
            {
                id: 'd1',
                dayName: { es: 'Día 1', en: 'Day 1' },
                slots: [
                    { muscle: 'CHEST', setTarget: 3, exerciseId: 'bp_bar' },
                    { muscle: 'BACK', setTarget: 4, exerciseId: 'lat_pull' },
                ],
            },
        ];
        const logs: Log[] = [
            {
                id: 1,
                mesoId: 300,
                dayIdx: 0,
                week: 1,
                name: 'W1',
                startTime: 100,
                endTime: 200,
                duration: 600,
                exercises: [
                    {
                        id: 'bp_bar',
                        instanceId: 1,
                        name: 'Bench',
                        muscle: 'CHEST',
                        sets: [
                            { id: 1, weight: 60, reps: 10, rpe: 3, completed: true, type: 'warmup' },
                            { id: 2, weight: 80, reps: 10, rpe: 3, completed: true, type: 'regular' },
                            { id: 3, weight: 80, reps: 10, rpe: 3, completed: true, type: 'regular' },
                            { id: 4, weight: 80, reps: 10, rpe: 3, completed: true, type: 'regular', skipped: true },
                        ],
                    },
                    {
                        id: 'lat_pull',
                        instanceId: 2,
                        name: 'Lat Pulldown',
                        muscle: 'BACK',
                        sets: [
                            { id: 5, weight: 50, reps: 10, rpe: 3, completed: true, type: 'regular' },
                            { id: 6, weight: 50, reps: 10, rpe: 3, completed: true, type: 'regular' },
                            { id: 7, weight: 50, reps: 10, rpe: 3, completed: true, type: 'regular' },
                            { id: 8, weight: 50, reps: 10, rpe: 3, completed: true, type: 'regular' },
                        ],
                    },
                ],
            },
            {
                id: 2,
                mesoId: 300,
                dayIdx: 0,
                week: 2,
                name: 'W2',
                startTime: 300,
                endTime: 400,
                duration: 600,
                exercises: [
                    {
                        id: 'bp_bar',
                        instanceId: 3,
                        name: 'Bench',
                        muscle: 'CHEST',
                        sets: [
                            { id: 9, weight: 80, reps: 10, rpe: 2, completed: true, type: 'regular' },
                            { id: 10, weight: 80, reps: 10, rpe: 2, completed: true, type: 'regular' },
                            { id: 11, weight: 80, reps: 10, rpe: 2, completed: true, type: 'regular' },
                            { id: 12, weight: 80, reps: 10, rpe: 2, completed: true, type: 'regular' },
                        ],
                    },
                ],
            },
        ];

        const res = computeMesocycleMuscleWeeklyStats({
            logs,
            activeMeso: mockActiveMeso,
            program,
            lang: 'es',
        });

        expect(res.columns.map((c) => c.label)).toEqual(['S1', 'S2', 'S3', 'S4', 'DL']);
        const chestRow = res.rows.find((r) => r.muscle === 'CHEST')!;
        // W1 = 2 (excluded 1 warmup + 1 skipped), W2 = 4 -> avg = 3
        expect(chestRow.weeklyCounts).toEqual([2, 4, 0, 0, 0]);
        expect(chestRow.avgSets).toBe(3);

        // 3-week Resensitization shows S1, S2, DL
        const resen = computeMesocycleMuscleWeeklyStats({
            logs: [],
            activeMeso: { ...mockActiveMeso, rpPhase: 'resensitization', targetWeeks: 3, duration: 3 },
            program,
            lang: 'es',
        });
        expect(resen.columns.map((c) => c.label)).toEqual(['S1', 'S2', 'DL']);

        render(
            <MuscleGroupStatsMatrix
                logs={logs}
                activeMeso={mockActiveMeso}
                program={program}
                lang="es"
            />
        );
        const matrixEl = screen.getByTestId('muscle-group-stats-matrix');
        expect(within(matrixEl).getByTestId('muscle-matrix-row-CHEST')).toHaveTextContent('3');
        expect(within(matrixEl).getByTestId('muscle-matrix-row-CHEST')).toHaveTextContent('4');

        // Renders inside StatsVolumeTab in 'plan' scope
        render(
            <StatsVolumeTab
                stats={{
                    statsScope: 'plan',
                    lang: 'es',
                    t: TRANSLATIONS.es,
                    volumeData: [['CHEST', 3]],
                    overviewWeeks: 2,
                    loadingOverview: false,
                    maxVal: 12,
                    safeLogs: logs,
                    activeMeso: mockActiveMeso,
                    activeSession: null,
                    program,
                } as any}
            />
        );
        expect(screen.getAllByTestId('muscle-group-stats-matrix')).toHaveLength(2);
    });

    it('renders mesoSummary sheet with MuscleGroupStatsMatrix from WorkoutMain menu', () => {
        const activeSession: ActiveSession = {
            id: 99,
            dayIdx: 0,
            week: 2,
            name: '2 · Día 1: Pecho y Espalda',
            startTime: Date.now() - 60000,
            mesoId: 300,
            exercises: [
                {
                    id: 'bp_bar',
                    instanceId: 101,
                    name: 'Bench',
                    muscle: 'CHEST',
                    sets: [{ id: 1, weight: 80, reps: 10, rpe: 2, completed: true, type: 'regular' }],
                },
            ],
        };
        const state: any = {
            onBack: vi.fn(),
            onOpenReorder: vi.fn(),
            sessionExercises: activeSession.exercises,
            openMenuId: null,
            setOpenMenuId: vi.fn(),
            setShowFinishModal: vi.fn(),
            setReplacingExId: vi.fn(),
            setAddingExercise: vi.fn(),
            linkingId: null,
            setLinkingId: vi.fn(),
            setEditingMuscleId: vi.fn(),
            setWarmupExId: vi.fn(),
            setDetailExercise: vi.fn(),
            handleSetUpdate: vi.fn(),
            handleAddSet: vi.fn(),
            handleDeleteSet: vi.fn(),
            updateSession: vi.fn(),
            exercises: [],
            logs: [],
            lang: 'es',
            config: {},
            activeSession,
            t: TRANSLATIONS.es,
            w: TRANSLATIONS.es.workoutImpl,
            stageConfig: {},
            isCalisthenicsSession: false,
            supersetColorIndexes: {},
            handleSetTypeChange: vi.fn(),
            sortableItems: ['101'],
            activeExerciseId: null,
            handleToggleExpand: vi.fn(),
            handleSetComplete: vi.fn(),
            handleReorder: vi.fn(),
            ctrl: { setShowDiscardConfirm: vi.fn() },
        };

        render(<WorkoutMain state={state} />);
        // Finish CTA is present in scroll area
        expect(screen.getByTestId('workout-finish-btn')).toBeInTheDocument();

        // Open ⋮ menu -> Resumen del ciclo -> shows MuscleGroupStatsMatrix
        fireEvent.click(screen.getByLabelText('Opciones de sesión'));
        fireEvent.click(screen.getByText('Resumen del ciclo'));
        expect(screen.getByTestId('muscle-group-stats-matrix')).toBeInTheDocument();
        expect(screen.getByTestId('muscle-matrix-row-CHEST')).toBeInTheDocument();
    });
});
