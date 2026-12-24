// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { stripUndefined } from '../../services/syncHelpers';
import { usePersistedState } from '../../hooks/usePersistedState';
import {
    EXERCISE_SFR_STORAGE_KEY,
    loadExerciseSfrHistory,
    mergeExerciseSfrHistory,
    recordExerciseSfrFeedback,
} from '../../utils/rpAutoregulation';
import { AppProvider, useAppActions, useApp } from '../../context/AppContext';

const idbStore = new Map<string, unknown>();

vi.mock('idb-keyval', () => ({
    get: vi.fn(async (key: string) => idbStore.get(key)),
    set: vi.fn(async (key: string, val: unknown) => { idbStore.set(key, val); }),
    del: vi.fn(async (key: string) => { idbStore.delete(key); }),
    clear: vi.fn(async () => { idbStore.clear(); }),
}));

vi.mock('../../context/AuthContext', () => ({
    useAuth: () => ({
        user: null,
        subscription: { isPro: false },
    }),
}));

describe('Phase 4 optimization & architecture tests', () => {
    beforeEach(() => {
        idbStore.clear();
        localStorage.clear();
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it('stripUndefined matches JSON.stringify Firestore sanitization semantics', () => {
        const date = new Date('2026-01-15T12:00:00.000Z');
        const input = {
            keepNull: null,
            keepBool: false,
            keepNum: 42,
            keepStr: 'hello',
            dropUndef: undefined,
            dropFn: () => 123,
            dropSym: Symbol('x'),
            nanToNull: Number.NaN,
            infToNull: Number.POSITIVE_INFINITY,
            negInfToNull: Number.NEGATIVE_INFINITY,
            date,
            nested: {
                ok: 'yes',
                nope: undefined,
            },
            arr: [1, undefined, () => {}, Symbol('a'), Number.NaN, { a: 1, b: undefined }],
        };

        const cleaned = stripUndefined(input);
        expect(cleaned).toEqual({
            keepNull: null,
            keepBool: false,
            keepNum: 42,
            keepStr: 'hello',
            nanToNull: null,
            infToNull: null,
            negInfToNull: null,
            date: '2026-01-15T12:00:00.000Z',
            nested: { ok: 'yes' },
            arr: [1, null, null, null, null, { a: 1 }],
        });
        expect('dropUndef' in (cleaned as Record<string, unknown>)).toBe(false);
        expect('dropFn' in (cleaned as Record<string, unknown>)).toBe(false);
        expect('dropSym' in (cleaned as Record<string, unknown>)).toBe(false);
        expect(JSON.parse(JSON.stringify(input))).toEqual(cleaned);
    });

    it('usePersistedState shares a single global visibilitychange/pagehide listener pair and flushes all pending writes', async () => {
        vi.useFakeTimers();
        const idb = await import('idb-keyval');
        const setSpy = vi.mocked(idb.set);
        setSpy.mockClear();

        const docAddSpy = vi.spyOn(document, 'addEventListener');
        const docRemoveSpy = vi.spyOn(document, 'removeEventListener');
        const winAddSpy = vi.spyOn(window, 'addEventListener');
        const winRemoveSpy = vi.spyOn(window, 'removeEventListener');

        const setters: Array<(v: number) => void> = [];
        const MultiHookHarness: React.FC = () => {
            const [, set0] = usePersistedState('k0', 0, 5000);
            const [, set1] = usePersistedState('k1', 0, 5000);
            const [, set2] = usePersistedState('k2', 0, 5000);
            const [, set3] = usePersistedState('k3', 0, 5000);
            const [, set4] = usePersistedState('k4', 0, 5000);
            setters.length = 0;
            setters.push(set0, set1, set2, set3, set4);
            return <div data-testid="harness">ok</div>;
        };

        const { unmount } = render(<MultiHookHarness />);

        const visAdded = docAddSpy.mock.calls.filter(([evt]) => evt === 'visibilitychange').length;
        const pagehideAdded = winAddSpy.mock.calls.filter(([evt]) => evt === 'pagehide').length;
        expect(visAdded).toBe(1);
        expect(pagehideAdded).toBe(1);

        act(() => {
            setters.forEach((setter, idx) => setter(idx + 10));
        });

        // Debounced writes should not have flushed yet
        expect(setSpy).not.toHaveBeenCalled();

        // Simulate app backgrounding via visibilitychange -> hidden
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        act(() => {
            document.dispatchEvent(new Event('visibilitychange'));
        });

        expect(setSpy).toHaveBeenCalledWith('k0', 10);
        expect(setSpy).toHaveBeenCalledWith('k1', 11);
        expect(setSpy).toHaveBeenCalledWith('k2', 12);
        expect(setSpy).toHaveBeenCalledWith('k3', 13);
        expect(setSpy).toHaveBeenCalledWith('k4', 14);

        // Queue one more write and trigger pagehide (separate act so updater runs before pagehide)
        setSpy.mockClear();
        act(() => {
            setters[2](99);
        });
        act(() => {
            window.dispatchEvent(new Event('pagehide'));
        });
        expect(setSpy).toHaveBeenCalledWith('k2', 99);

        unmount();

        const visRemoved = docRemoveSpy.mock.calls.filter(([evt]) => evt === 'visibilitychange').length;
        const pagehideRemoved = winRemoveSpy.mock.calls.filter(([evt]) => evt === 'pagehide').length;
        expect(visRemoved).toBe(1);
        expect(pagehideRemoved).toBe(1);
    });

    it('loadExerciseSfrHistory caches parsed data until raw localStorage changes or helper writes', () => {
        localStorage.removeItem(EXERCISE_SFR_STORAGE_KEY);
        const parseSpy = vi.spyOn(JSON, 'parse');

        // Seed initial value directly via localStorage
        localStorage.setItem(
            EXERCISE_SFR_STORAGE_KEY,
            JSON.stringify({
                bench: { jointPain: 1, pump: 2, updatedAt: 1000, count: 1, avgJointPain: 1, avgPump: 2 },
            }),
        );

        const first = loadExerciseSfrHistory();
        expect(first.bench?.pump).toBe(2);
        expect(parseSpy).toHaveBeenCalledTimes(1);

        // Second & third reads with unchanged storage hit the cache (no JSON.parse)
        const second = loadExerciseSfrHistory();
        const third = loadExerciseSfrHistory();
        expect(second).toBe(first);
        expect(third).toBe(first);
        expect(parseSpy).toHaveBeenCalledTimes(1);

        // recordExerciseSfrFeedback updates cache immediately
        recordExerciseSfrFeedback('bench', { jointPain: 2, pump: 1 });
        const afterRecord = loadExerciseSfrHistory();
        expect(afterRecord.bench?.count).toBe(2);
        expect(afterRecord.bench?.jointPain).toBe(2);
        expect(parseSpy).toHaveBeenCalledTimes(1);

        // mergeExerciseSfrHistory updates cache immediately
        mergeExerciseSfrHistory({
            squat: { jointPain: 0, pump: 2, updatedAt: 9999999999999, count: 1, avgJointPain: 0, avgPump: 2 },
        });
        const afterMerge = loadExerciseSfrHistory();
        expect(afterMerge.squat?.pump).toBe(2);
        expect(parseSpy).toHaveBeenCalledTimes(1);

        // Direct localStorage.removeItem invalidates cache on next read
        localStorage.removeItem(EXERCISE_SFR_STORAGE_KEY);
        expect(loadExerciseSfrHistory()).toEqual({});
    });

    it('useAppActions consumers do not re-render when logs state updates', async () => {
        idbStore.set('il_prog_v16', [{ id: 'd1', dayName: { en: 'Day 1', es: 'Día 1' }, slots: [] }]);
        idbStore.set('il_ex_v16', [{ id: 'bench', name: { en: 'Bench', es: 'Banca' }, muscle: 'CHEST' }]);
        idbStore.set('il_logs_v16', []);
        idbStore.set('il_rp_fb_v1', {});
        idbStore.set('il_onboarded_v2', true);
        idbStore.set('il_profile_v1', {
            experience: 'intermediate',
            daysPerWeek: 4,
            goal: 'hypertrophy',
            sessionDuration: 'medium',
        });

        let actionConsumerRenders = 0;
        const ActionsOnlyChild = React.memo(() => {
            actionConsumerRenders += 1;
            const { setLogs } = useAppActions();
            return (
                <button
                    type="button"
                    data-testid="add-log-btn"
                    onClick={() =>
                        setLogs((prev) => [
                            ...prev,
                            {
                                id: prev.length + 1,
                                dayIdx: 0,
                                name: 'Session',
                                startTime: Date.now(),
                                endTime: Date.now(),
                                duration: 600,
                                mesoId: 1,
                                week: 1,
                                exercises: [],
                            },
                        ])
                    }
                >
                    add
                </button>
            );
        });

        const LogsCountReader: React.FC = () => {
            const { logs } = useApp();
            return <div data-testid="logs-count">{logs.length}</div>;
        };

        render(
            <AppProvider>
                <ActionsOnlyChild />
                <LogsCountReader />
            </AppProvider>,
        );

        await waitFor(() => {
            expect(screen.getByTestId('logs-count')).toHaveTextContent('0');
        });

        const rendersAfterMount = actionConsumerRenders;
        fireEvent.click(screen.getByTestId('add-log-btn'));

        await waitFor(() => {
            expect(screen.getByTestId('logs-count')).toHaveTextContent('1');
        });

        expect(actionConsumerRenders).toBe(rendersAfterMount);
    });
});
