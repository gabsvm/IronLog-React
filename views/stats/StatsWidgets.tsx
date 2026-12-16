// S6: presentational Stats widgets, moved verbatim from views/StatsViewImpl.tsx.
import React from 'react';
import { TRANSLATIONS } from '../../constants';
import { MuscleGroup } from '../../types';
import { Icon } from '../../components/ui/Icon';
import { StatsScope } from '../../utils/statsScope';
import { formatSets } from '../../utils/statsOverview';
import { toDisplay, unitLabel } from '../../utils/units';
import type { WeightUnit } from '../../types';
import { getVolumeZone } from './statsHelpers';

interface VolumeMuscleListProps {
    volumeData: [string, number][];
    maxVal: number;
    lang: 'es' | 'en';
}

interface VolumeAverageCaptionProps {
    weeks: number;
    scope: StatsScope;
    lang: 'es' | 'en';
}

// Small transparency line under the volume title: which weeks the weekly
// average was computed over, and in which scope.
export const VolumeAverageCaption: React.FC<VolumeAverageCaptionProps> = ({ weeks, scope, lang }) => {
    const t = TRANSLATIONS[lang];
    const scopeLabel = scope === 'plan' ? t.statsScopePlan : t.statsScopeHistory;
    const text = weeks <= 1
        ? `${t.volumeAvgThisWeek} · ${scopeLabel}`
        : `${t.volumeAvgWeeks.replace('{weeks}', String(weeks))} · ${scopeLabel}`;
    return (
        <p className="mt-1 text-xs font-medium text-muted">{text}</p>
    );
};

// Cardio is not a muscle: it stays in the cached counts (calcs untouched)
// but is filtered out of the displayed volume list.
export const VolumeMuscleList: React.FC<VolumeMuscleListProps> = ({ volumeData, maxVal, lang }) => (
    <div className="space-y-3.5">
        {volumeData.filter(([muscle]) => muscle !== 'CARDIO').map(([muscle, count]) => {
            const zone = getVolumeZone(count);
            const scale = Math.max(0, Math.min(1, maxVal > 0 ? count / maxVal : 0));
            return (
                <div key={muscle} className="group flex items-center gap-3">
                    <div className="w-24 truncate text-right text-xs font-medium text-muted">
                        {TRANSLATIONS[lang].muscle[muscle as MuscleGroup]}
                    </div>
                    <div className="relative h-2 flex-1 overflow-hidden rounded-[4px] bg-surface-elevated">
                        <div
                            className={`h-full w-full origin-left rounded-[4px] transition-transform duration-300 ${zone.color}`}
                            style={{ transform: `scaleX(${scale})` }}
                        />
                    </div>
                    <div className={`w-8 text-right text-xs font-mono font-semibold tabular-nums ${zone.textColor}`}>{formatSets(count, lang)}</div>
                </div>
            );
        })}
    </div>
);

export interface PersonalRecordRowProps {
    name: string;
    muscleLabel: string;
    dateStr: string;
    weight: number;
    reps: number;
    e1rm: number;
    /** Display unit (stored values are kg). */
    unit?: WeightUnit;
}

export const PersonalRecordRow: React.FC<PersonalRecordRowProps> = ({
    name,
    muscleLabel,
    dateStr,
    weight,
    reps,
    e1rm,
    unit = 'kg',
}) => (
    <div className="flex items-center gap-3 border-b border-border-subtle/50 py-2.5 last:border-0">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-border-subtle bg-surface-elevated text-primary-400">
            <Icon name="Trophy" size={15} strokeWidth={1.75} />
        </div>
        <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-white">{name}</p>
            <p className="text-xs font-medium text-muted">
                {muscleLabel} · {dateStr}
            </p>
        </div>
        <div className="shrink-0 text-right">
            <p className="font-mono text-sm font-semibold tabular-nums text-white">
                {toDisplay(weight, unit)}<span className="ml-0.5 text-[11px] text-zinc-500">{unitLabel(unit).toLowerCase()}</span>
            </p>
            <p className="text-[11px] text-zinc-500 tabular-nums">
                x{reps} · <span className="font-semibold text-primary-400">{Math.round(toDisplay(e1rm, unit))}{unitLabel(unit).toLowerCase()}</span>
            </p>
        </div>
    </div>
);
