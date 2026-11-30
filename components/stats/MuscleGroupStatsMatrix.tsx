import React, { useMemo } from 'react';
import { MuscleTag } from '../ui/MuscleTag';
import { pickLang } from '../../utils/i18n';
import { resolveMuscleLabel } from '../../utils/muscle';
import { computeMesocycleMuscleWeeklyStats } from '../../utils/muscleWeeklyStats';
import type { ActiveSession, Log, MesoCycle, ProgramDay } from '../../types';

export interface MuscleGroupStatsMatrixProps {
    logs: readonly Log[];
    activeMeso: MesoCycle | null;
    program?: readonly ProgramDay[];
    activeSession?: ActiveSession | null;
    lang: 'en' | 'es';
    compact?: boolean;
}

export const MuscleGroupStatsMatrix: React.FC<MuscleGroupStatsMatrixProps> = ({
    logs,
    activeMeso,
    program,
    activeSession,
    lang,
    compact = false,
}) => {
    const matrix = useMemo(
        () =>
            computeMesocycleMuscleWeeklyStats({
                logs,
                activeMeso,
                program,
                activeSession,
                lang,
            }),
        [logs, activeMeso, program, activeSession, lang]
    );

    if (!activeMeso || matrix.rows.length === 0) {
        return (
            <div
                data-testid="muscle-group-stats-empty"
                className="rounded-[6px] border border-border-subtle bg-surface-raised/60 p-4 text-center text-xs text-zinc-400"
            >
                {pickLang(lang, {
                    es: 'Completa tus primeras series para ver la evolución semanal por músculo.',
                    en: 'Complete your first working sets to track weekly muscle volume.',
                })}
            </div>
        );
    }

    const colTemplate = `minmax(88px, 1.4fr) repeat(${matrix.columns.length}, minmax(26px, 1fr))`;
    const scaleMax = Math.max(12, matrix.maxSets);

    return (
        <div data-testid="muscle-group-stats-matrix" className="w-full overflow-x-auto">
            <div className="min-w-[290px]">
                {/* Header row */}
                <div
                    className="grid items-end gap-1.5 border-b border-border-subtle pb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500"
                    style={{ gridTemplateColumns: colTemplate }}
                >
                    <div className="text-left">
                        {pickLang(lang, { es: 'Músculo', en: 'Muscle' })}
                    </div>
                    {matrix.columns.map((col) => (
                        <div
                            key={col.week}
                            className={`text-center font-mono ${
                                col.isDeload ? 'text-amber-400' : 'text-zinc-400'
                            }`}
                        >
                            {col.label}
                        </div>
                    ))}
                </div>

                {/* Per-muscle weekly bar-block rows */}
                <div className="divide-y divide-border-subtle/50">
                    {matrix.rows.map((row) => {
                        const priority = activeMeso.musclePriorities?.[row.muscle];
                        return (
                            <div
                                key={row.muscle}
                                data-testid={`muscle-matrix-row-${row.muscle}`}
                                className={`grid items-end gap-1.5 ${compact ? 'py-2' : 'py-2.5'}`}
                                style={{ gridTemplateColumns: colTemplate }}
                            >
                                <div className="min-w-0 pr-1">
                                    <MuscleTag
                                        label={resolveMuscleLabel(row.muscle, lang)}
                                        muscle={row.muscle}
                                        priority={priority}
                                        className="max-w-full truncate px-1.5 py-0.5 text-[9px]"
                                    />
                                    <div className="mt-1 flex items-baseline gap-1">
                                        <span className="font-mono text-xs font-black text-white tabular-nums">
                                            {row.avgSets}
                                        </span>
                                        <span className="text-[10px] font-medium text-zinc-400">
                                            {pickLang(lang, { es: 'prom', en: 'avg sets' })}
                                        </span>
                                    </div>
                                </div>

                                {row.weeklyCounts.map((count, idx) => {
                                    const col = matrix.columns[idx];
                                    if (count <= 0) {
                                        return (
                                            <div
                                                key={col.week}
                                                className="flex h-10 items-end justify-center pb-0.5"
                                            >
                                                <span className="font-mono text-[11px] font-bold text-zinc-600 tabular-nums">
                                                    0
                                                </span>
                                            </div>
                                        );
                                    }

                                    const heightPx = Math.max(18, Math.min(40, Math.round((count / scaleMax) * 40)));
                                    const toneClass = col.isDeload
                                        ? 'bg-amber-400/25 border border-amber-400/40 text-amber-200'
                                        : count >= 14
                                            ? 'bg-zinc-200 text-zinc-950'
                                            : count >= 10
                                                ? 'bg-zinc-400 text-zinc-950'
                                                : 'bg-zinc-600 text-white';

                                    return (
                                        <div
                                            key={col.week}
                                            className="flex h-10 items-end justify-center"
                                        >
                                            <div
                                                style={{ height: `${heightPx}px` }}
                                                className={`flex w-full items-end justify-center rounded-[3px] pb-0.5 font-mono text-[11px] font-extrabold tabular-nums transition-all ${toneClass}`}
                                            >
                                                {count}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
