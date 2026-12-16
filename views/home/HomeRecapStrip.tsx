import { pickLang } from '../../utils/i18n';
import { formatDurationShort } from '../../utils';
import React, { useMemo } from 'react';
import { Icon } from '../../components/ui/Icon';
import { toDisplay, unitLabel } from '../../utils/units';
import { lastSessionSummary, streakWeeks, weekProgress } from '../../utils/homeSummary';
import type { Log, MesoCycle, WeightUnit } from '../../types';

interface Props {
    logs: Log[];
    meso: MesoCycle;
    plannedDays: number;
    lang: 'es' | 'en';
    t: any;
    unit?: WeightUnit;
}

/**
 * Q16: compact week-at-a-glance strip under the Home hero card: this week's
 * done/planned days, current streak of complete weeks, and the last session
 * (date, duration, volume, PRs). Friendly empty state when nothing is logged.
 */
export const HomeRecapStrip: React.FC<Props> = React.memo(({ logs, meso, plannedDays, lang, t, unit = 'kg' }) => {
    const progress = useMemo(
        () => weekProgress(logs, meso.id, meso.week, plannedDays),
        [logs, meso.id, meso.week, plannedDays],
    );
    const streak = useMemo(
        () => streakWeeks(logs, meso.id, meso.week, plannedDays),
        [logs, meso.id, meso.week, plannedDays],
    );
    const last = useMemo(() => lastSessionSummary(logs, meso.id), [logs, meso.id]);
    const w = t.homeRecap;

    const pct = progress.planned > 0 ? Math.min(100, Math.round((progress.done / progress.planned) * 100)) : 0;
    const lastDate = last
        ? new Date(last.date).toLocaleDateString(pickLang(lang, { es: 'es-AR', en: 'en-US' }), { day: 'numeric', month: 'short' })
        : null;
    const lastVolume = last
        ? Math.round(toDisplay(last.volumeKg, unit)).toLocaleString(pickLang(lang, { es: 'es-AR', en: 'en-US' }))
        : null;

    return (
        <section className="rounded-[12px] border border-border-subtle bg-surface-raised p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                    <Icon name="Calendar" size={14} strokeWidth={1.75} className="text-secondary shrink-0" />
                    <h4 className="text-sm font-semibold tracking-tight text-[rgb(var(--text-primary))] truncate">
                        {w.title}
                    </h4>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                    <Icon name="Flame" size={14} strokeWidth={1.75} className={streak > 0 ? 'text-primary-400' : 'text-muted'} />
                    <span className="text-xs font-semibold text-[rgb(var(--text-primary))] tabular-nums">{streak}</span>
                    <span className="text-xs font-normal text-muted">
                        {streak === 1 ? w.streakWeek : w.streakWeeks}
                    </span>
                </div>
            </div>

            <div className="flex items-center gap-3">
                <span className="text-2xl font-semibold tracking-tight text-[rgb(var(--text-primary))] tabular-nums shrink-0">
                    {progress.done}/{progress.planned}
                </span>
                <div
                    className="h-1.5 flex-1 rounded-full bg-surface-elevated overflow-hidden"
                    role="progressbar"
                    aria-valuenow={progress.done}
                    aria-valuemin={0}
                    aria-valuemax={progress.planned}
                    aria-label={w.title}
                >
                    <div
                        className="h-full w-full origin-left rounded-full bg-primary-500 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{ transform: `scaleX(${Math.min(1, Math.max(0, pct / 100))})` }}
                    />
                </div>
            </div>

            {last && lastDate ? (
                <div className="border-t border-border-subtle pt-2.5">
                    <p className="text-xs font-medium text-muted mb-1.5">
                        {w.lastSession}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-secondary flex-wrap tabular-nums">
                        <span className="font-medium text-[rgb(var(--text-primary))]">{lastDate}</span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span aria-label={w.duration}>{last.durationMin > 0 ? formatDurationShort(last.durationMin * 60) : '<1 min'}</span>
                        <span aria-hidden="true" className="text-zinc-600">·</span>
                        <span aria-label={w.volume}>{lastVolume} {unitLabel(unit).toLowerCase()}</span>
                        {last.prCount > 0 && (
                            <span className="inline-flex items-center gap-1 font-medium text-[rgb(var(--text-primary))] rounded-[6px] border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[11px]">
                                <Icon name="Trophy" size={12} strokeWidth={1.75} className="text-muted" />×{last.prCount}
                            </span>
                        )}
                    </div>
                </div>
            ) : (
                <p className="border-t border-border-subtle pt-2.5 text-xs text-muted">{w.empty}</p>
            )}
        </section>
    );
});
