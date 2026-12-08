// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db } from '../../utils/db';
import { dirtySyncState } from '../../services/dirtySyncState';
import { offlineSyncQueue } from '../../services/offlineSyncQueue';
import { getExerciseByIdMap, resolveExerciseId } from '../../utils/exerciseLibrary';
import { ICON_MAP } from '../../components/ui/Icon';
import type { ExerciseDef } from '../../types';

describe('Package 1 Perf, Icon & Cloud Sync Hardening', () => {
    beforeEach(async () => {
        await db.clear();
    });

    it('serializes concurrent dirtySyncState.mark calls without losing sections', async () => {
        // Simulate logs, activeMeso, and rpFeedback mutating in the same commit
        await Promise.all([
            dirtySyncState.mark(['logs']),
            dirtySyncState.mark(['activeMeso']),
            dirtySyncState.mark(['rpFeedback']),
        ]);

        const dirty = await dirtySyncState.list();
        expect(dirty).toEqual(expect.arrayContaining(['logs', 'activeMeso', 'rpFeedback']));
        expect(dirty).toHaveLength(3);

        await Promise.all([
            dirtySyncState.clear(['activeMeso']),
            dirtySyncState.mark(['program']),
        ]);
        const nextDirty = await dirtySyncState.list();
        expect(nextDirty).toEqual(expect.arrayContaining(['logs', 'rpFeedback', 'program']));
        expect(nextDirty).not.toContain('activeMeso');
    });

    it('serializes concurrent offlineSyncQueue enqueues without clobbering entries', async () => {
        await Promise.all([
            offlineSyncQueue.enqueueIdentity('u1', 'user@example.com'),
            offlineSyncQueue.enqueueSessionSnapshot('u1', { id: 1, name: 'Push A' } as any, 1000),
            offlineSyncQueue.enqueueStateSnapshot('u1', { logs: [] }, ['logs']),
            offlineSyncQueue.enqueueStateSnapshot('u1', { program: [] }, ['program']),
        ]);

        const entries = await offlineSyncQueue.list();
        expect(entries).toHaveLength(3);
        const stateEntry = entries.find((e) => e.type === 'UPLOAD_STATE_SNAPSHOT');
        expect(stateEntry?.type === 'UPLOAD_STATE_SNAPSHOT' ? stateEntry.payload.sections : []).toEqual(
            expect.arrayContaining(['logs', 'program']),
        );
    });

    it('resolves exercise canonical ids with cached WeakMap lookups safely', () => {
        const lib: ExerciseDef[] = [
            { id: 'bp_1', name: 'Bench', muscle: 'CHEST' },
            { id: 'bp_old', name: 'Old Bench', muscle: 'CHEST', mergedInto: 'bp_1' },
            { id: 'bp_legacy', name: 'Legacy Bench', muscle: 'CHEST', mergedInto: 'bp_old' },
            { id: 'cycle_a', name: 'Cycle A', muscle: 'BACK', mergedInto: 'cycle_b' },
            { id: 'cycle_b', name: 'Cycle B', muscle: 'BACK', mergedInto: 'cycle_a' },
        ];

        const map1 = getExerciseByIdMap(lib);
        const map2 = getExerciseByIdMap(lib);
        expect(map1).toBe(map2);
        expect(map1.get('bp_1')?.name).toBe('Bench');

        expect(resolveExerciseId(lib, 'bp_legacy')).toBe('bp_1');
        expect(resolveExerciseId(lib, 'bp_legacy')).toBe('bp_1');
        expect(resolveExerciseId(lib, 'unknown_ex')).toBe('unknown_ex');
        expect(resolveExerciseId(lib, 'cycle_a')).toBe('cycle_b');
    });

    it('registers all muscle hint icons used in ExerciseDetailModal', () => {
        const requiredIcons = ['ChevronsDown', 'CornerRightDown', 'CircleDot', 'Triangle', 'Crosshair', 'Layers', 'Layout', 'Zap', 'TrendingUp', 'TrendingDown', 'ArrowDown', 'Activity'];
        const iconsMap = ICON_MAP as Record<string, unknown>;
        for (const name of requiredIcons) {
            expect(iconsMap[name], `Missing icon in ICON_MAP: ${name}`).toBeDefined();
        }
        vi.restoreAllMocks();
    });
});
