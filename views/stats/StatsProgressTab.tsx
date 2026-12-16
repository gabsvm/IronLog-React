// S6: "progress" tab, moved verbatim from views/StatsViewImpl.tsx.
import { pickLang } from '../../utils/i18n';
import React from 'react';
import { TRANSLATIONS } from '../../constants';
import { MuscleGroup } from '../../types';
import { ProgressChart } from '../../components/stats/ProgressChart';
import { getTranslated } from '../../utils';
import { Icon } from '../../components/ui/Icon';
import { formatSets } from '../../utils/statsOverview';
import { toDisplay } from '../../utils/units';
import type { StatsData } from './useStatsData';
import { chartMetricLabel } from './statsHelpers';
import { PersonalRecordRow } from './StatsWidgets';
import { RepMaxTable } from './RepMaxTable';
import { formatInteger } from '../../utils/i18n';

export const StatsProgressTab: React.FC<{ stats: StatsData }> = ({ stats }) => {
    const { lang, t, s, unit, weightSuffix, selectedExId, setSelectedExId, chartMetric, setChartMetric, setShowPicker, setPickerSearch, availableExercises, chartPoints, loadingOverview, loadingChart, currentEx, hasExerciseHistory, prHistory, showAllPRs, setShowAllPRs, displayedPRs, metricButtons, selectedExerciseInsight, repMaxRows, exercisePlateaus, sfrRanking } = stats;
    return (
        <>
                <>
                    <div id="tut-progress-chart" className="overflow-hidden rounded-[12px] border border-border-subtle bg-surface-raised p-4 sm:p-5">
                <div className="mb-5 flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-border-subtle bg-surface-elevated text-primary-400">
                                <Icon name="TrendingUp" size={16} strokeWidth={1.75} />
                            </div>
                            <div>
                                <h3 className="text-sm font-semibold text-white">{t.statsProgress}</h3>
                                <p className="text-xs font-medium text-muted">
                                    {hasExerciseHistory
                                        ? `${availableExercises.length} ${s.trackedEx}`
                                        : s.noHistory}
                                </p>
                            </div>
                        </div>

                        <div className="flex rounded-[8px] border border-border-subtle bg-surface-base p-0.5">
                            {metricButtons.map(metric => (
                                <button
                                    key={metric}
                                    onClick={() => setChartMetric(metric)}
                                    className={`rounded-[6px] min-h-7 px-2.5 text-[11px] font-semibold transition-colors ${
                                        chartMetric === metric
                                            ? 'bg-primary-500 text-zinc-950'
                                            : 'text-zinc-400 hover:text-white'
                                    }`}
                                >
                                    {chartMetricLabel(metric)}
                                </button>
                            ))}
                        </div>
                    </div>

                    <button
                        onClick={() => { setPickerSearch(''); setShowPicker(true); }}
                        className="flex w-full items-center justify-between rounded-[8px] border border-border-subtle bg-surface-base px-3.5 py-2.5 text-left text-white outline-none transition-colors active:bg-surface-elevated focus:border-primary-500 focus:ring-1 focus:ring-primary-500"
                    >
                        <span className="truncate text-sm font-semibold">
                            {loadingOverview
                                ? t.loading
                                : currentEx ? getTranslated(currentEx.name, lang) : t.selectEx}
                        </span>
                        <Icon name="CornerDownRight" size={16} strokeWidth={1.75} className="text-zinc-400" />
                    </button>
                </div>

                {selectedExId && hasExerciseHistory ? (
                    <ProgressChart
                        dataPoints={chartPoints}
                        metric={chartMetric as any}
                        loading={loadingChart}
                        unit={unit}
                    />
                ) : (
                    <div className="flex h-60 flex-col items-center justify-center rounded-[10px] border border-dashed border-border-subtle bg-surface-base/40 px-6 text-center">
                        <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-[8px] bg-surface-raised text-zinc-500">
                            <Icon name="BarChart3" size={20} strokeWidth={1.75} />
                        </div>
                        <p className="text-sm font-semibold text-[rgb(var(--text-primary))]">
                            {s.noChartEx}
                        </p>
                        <p className="mt-1 text-xs text-zinc-500">
                            {s.noChartHint}
                        </p>
                    </div>
                )}
            </div>

            {Array.isArray(exercisePlateaus) && exercisePlateaus.length > 0 && (
                <div
                    data-testid="plateau-alert-card"
                    className="rounded-[12px] border border-amber-500/30 bg-amber-500/10 p-4 space-y-2.5"
                >
                    <div className="flex items-center gap-2 text-amber-300">
                        <Icon name="AlertTriangle" size={15} strokeWidth={1.75} className="shrink-0" />
                        <h3 className="text-sm font-semibold">
                            {pickLang(lang, { es: 'Alertas de plateau (e1RM estancado)', en: 'Plateau alerts (stalled e1RM)' })}
                        </h3>
                    </div>
                    <div className="space-y-2">
                        {exercisePlateaus.map((alert) => (
                            <div
                                key={alert.exerciseId}
                                className="flex items-center justify-between gap-3 rounded-[8px] border border-amber-500/25 bg-surface-base/80 px-3 py-2"
                            >
                                <div className="min-w-0">
                                    <p className="text-xs font-semibold text-white truncate">
                                        {alert.exerciseName}
                                        <span className="ml-2 text-amber-300 tabular-nums">
                                            {`${Math.round(toDisplay(alert.latestE1rmKg, unit))} / ${Math.round(toDisplay(alert.bestE1rmKg, unit))} ${weightSuffix}`}
                                        </span>
                                    </p>
                                    <p className="text-xs text-zinc-300 leading-snug mt-0.5">
                                        {alert.suggestion[lang]}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedExId?.(alert.exerciseId)}
                                    className="shrink-0 rounded-[8px] border border-amber-500/35 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/15 transition-colors"
                                >
                                    {pickLang(lang, { es: 'Inspeccionar', en: 'Inspect' })}
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {Array.isArray(sfrRanking) && sfrRanking.length > 0 && (
                <div
                    data-testid="sfr-ranking-card"
                    className="rounded-[12px] border border-border-subtle bg-surface-raised p-4 space-y-2.5"
                >
                    <div className="flex items-center justify-between gap-2">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                            <Icon name="Trophy" size={14} strokeWidth={1.75} className="text-zinc-400" />
                            <span>{pickLang(lang, { es: 'Ranking histórico SFR', en: 'Historical SFR ranking' })}</span>
                        </h3>
                        <span className="text-xs font-medium text-zinc-400">
                            {pickLang(lang, { es: 'Estímulo / Fatiga', en: 'Stimulus / Fatigue' })}
                        </span>
                    </div>
                    <div className="space-y-1.5">
                        {sfrRanking.slice(0, 5).map((entry) => (
                            <div
                                key={entry.exerciseId}
                                className={`flex items-center justify-between gap-3 rounded-[8px] border px-3 py-2 ${
                                    entry.jointPainWarning
                                        ? 'border-amber-500/30 bg-amber-500/10'
                                        : 'border-border-subtle bg-surface-base/70'
                                }`}
                            >
                                <span className="text-xs font-semibold text-white truncate">{entry.exerciseName}</span>
                                <span className={`shrink-0 font-mono text-xs font-semibold tabular-nums ${entry.jointPainWarning ? 'text-amber-300' : 'text-primary-300'}`}>
                                    {`SFR ${entry.sfrScore}`}
                                    {entry.jointPainWarning ? ` · ${pickLang(lang, { es: 'Dolor art.', en: 'Joint nag' })}` : ''}
                                </span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {selectedExerciseInsight && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-[12px] border border-border-subtle bg-surface-raised p-4 sm:p-5">
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                            <Icon name="Scale" size={14} strokeWidth={1.75} className="text-zinc-400" />
                            {s.volumeBasisTitle}
                        </h3>
                        <p className="text-sm leading-relaxed text-[rgb(var(--text-secondary))]">
                            {selectedExerciseInsight.volumeBasis}
                        </p>
                        {selectedExerciseInsight.totalVolume > 0 && (
                            <div className="mt-4 rounded-[8px] border border-border-subtle/50 bg-surface-base px-3.5 py-2.5">
                                <div className="text-xs font-medium text-muted">
                                    {s.totalLoad}
                                </div>
                                <div className="mt-1 font-mono text-2xl font-semibold tabular-nums tracking-tight text-[rgb(var(--text-primary))]">
                                    {formatInteger(toDisplay(selectedExerciseInsight.totalVolume, unit), lang)} {weightSuffix}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="rounded-[12px] border border-border-subtle bg-surface-raised p-4 sm:p-5">
                        <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
                            <Icon name="Award" size={14} strokeWidth={1.75} className="text-zinc-400" />
                            {s.currentLevel}
                        </h3>
                        <div className="flex items-center justify-between gap-3">
                            <div>
                                <div className="text-2xl font-semibold capitalize tracking-tight text-[rgb(var(--text-primary))]">
                                    {(selectedExerciseInsight.level && (t.statsLevels as Record<string, string>)[selectedExerciseInsight.level]) || s.unrated}
                                </div>
                                <p className="mt-1 text-sm text-zinc-400">
                                    {selectedExerciseInsight.rationale || s.notEnoughHistory}
                                </p>
                            </div>
                            <div className="rounded-[8px] border border-border-subtle/50 bg-surface-base px-3.5 py-2.5 text-right">
                                <div className="text-xs font-medium text-muted">
                                    {s.weeklyMuscleSets}
                                </div>
                                <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                                    {formatSets(selectedExerciseInsight.muscleWeeklySets, lang)}
                                </div>
                                <div className="mt-1 text-xs font-semibold text-primary-300">
                                    {selectedExerciseInsight.volumeStatus.label}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {repMaxRows.length > 0 && <RepMaxTable rows={repMaxRows} unit={unit} lang={lang} labels={s} />}

            {prHistory.length > 0 && (
                <div className="rounded-[12px] border border-border-subtle bg-surface-raised p-4 sm:p-5">
                    <div className="mb-5 flex items-center justify-between">
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                            <Icon name="Trophy" size={14} strokeWidth={1.75} className="text-zinc-400" />
                            {s.prTitle}
                        </h3>
                        <span className="text-xs font-medium text-zinc-500">{s.prEst}</span>
                    </div>

                    <div className="space-y-2">
                        {displayedPRs.map(([exId, pr]) => {
                            const dateStr = new Date(pr.date).toLocaleDateString(pickLang(lang, { es: 'es-ES', en: 'en-US' }), {
                                month: 'short',
                                day: 'numeric',
                                year: '2-digit'
                            });
                            return (
                                <PersonalRecordRow
                                    key={exId}
                                    name={pr.name}
                                    muscleLabel={TRANSLATIONS[lang].muscle[pr.muscle as MuscleGroup]}
                                    dateStr={dateStr}
                                    weight={pr.weight}
                                    reps={pr.reps}
                                    e1rm={pr.e1rm}
                                    unit={unit}
                                />
                            );
                        })}
                    </div>

                    {prHistory.length > 6 && (
                        <button
                            onClick={() => setShowAllPRs(v => !v)}
                            className="mt-3 w-full rounded-[8px] border border-border-subtle bg-surface-base py-2 text-center text-xs font-medium text-zinc-400 hover:text-white transition-colors"
                        >
                            {showAllPRs
                                ? s.showLess
                                : `↓ ${s.showAll} (${prHistory.length})`}
                        </button>
                    )}
                </div>
            )}
                </>
        </>
    );
};
