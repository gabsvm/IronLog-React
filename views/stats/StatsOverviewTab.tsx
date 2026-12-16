// S6: "overview" tab, moved verbatim from views/StatsViewImpl.tsx.
import React from 'react';
import { SymmetryRadar } from '../../components/stats/SymmetryRadar';
import { MuscleHeatmapGrid } from '../../components/stats/MuscleHeatmapGrid';
import { WeeklyReportCard } from '../../components/stats/WeeklyReportCard';
import { Icon } from '../../components/ui/Icon';
import { ProLock } from '../../components/pro/ProLock';
import { Doughnut } from 'react-chartjs-2';
import type { StatsData } from './useStatsData';

const DOUGHNUT_OPTIONS = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '75%',
    plugins: { legend: { display: false } },
    elements: { arc: { borderWidth: 0 } },
} as const;

export const StatsOverviewTab: React.FC<{ stats: StatsData }> = ({ stats }) => {
    const { lang, t, s, volumeData, rawMuscleCounts, setTypeDist, loadingOverview, totalSets, hasData, doughnutData, intensityPalette, weeklyReport, weekPRs } = stats;
    return (
        <>
                <>
                    {weeklyReport && (
                        <WeeklyReportCard
                            report={weeklyReport}
                            weekPRs={weekPRs}
                            weekLabel={`${t.week} ${weeklyReport.week}`}
                            lang={lang}
                        />
                    )}
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <div id="tut-radar-chart" className="flex min-h-[320px] h-full flex-col overflow-hidden rounded-[12px] border border-border-subtle bg-surface-raised p-4 sm:p-5">
                            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                                <Icon name="Activity" size={14} strokeWidth={1.75} className="text-zinc-400" /> {t.statsBalance}
                            </h3>
                            <div className="relative flex flex-1 items-center justify-center">
                                <ProLock featureName={t.statsBalance}>
                                    <div className="h-64 w-full">
                                        <SymmetryRadar volumeData={rawMuscleCounts} />
                                    </div>
                                </ProLock>
                            </div>
                        </div>

                        <div className="flex min-h-[320px] h-full flex-col rounded-[12px] border border-border-subtle bg-surface-raised p-4 sm:p-5">
                            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
                                <Icon name="Layers" size={14} strokeWidth={1.75} className="text-zinc-400" /> {t.statsIntensity}
                            </h3>
                            <div className="relative flex flex-1 flex-col items-center justify-center">
                                <ProLock featureName={t.statsIntensity}>
                                    {hasData ? (
                                        <div className="flex w-full flex-col items-center">
                                            <div className="relative h-48 w-48">
                                                <Doughnut
                                                    data={doughnutData}
                                                    options={DOUGHNUT_OPTIONS}
                                                />
                                                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                                    <span className="text-3xl font-semibold tabular-nums tracking-tight text-white">{totalSets}</span>
                                                    <span className="text-xs font-medium text-muted">{t.statsSets}</span>
                                                </div>
                                            </div>
                                            <div className="mt-4 grid w-full grid-cols-2 gap-x-3 gap-y-1.5">
                                                {Object.entries(setTypeDist).map(([type, count], i) => (
                                                    <div key={type} className="flex items-center gap-1.5">
                                                        <span
                                                            className="h-2 w-2 shrink-0 rounded-[2px]"
                                                            style={{ backgroundColor: intensityPalette[i % intensityPalette.length] }}
                                                        />
                                                        <span className="truncate text-xs font-medium text-[rgb(var(--text-secondary))]">
                                                            {(t.types as Record<string, string>)[type] || type}
                                                        </span>
                                                        <span className="ml-auto shrink-0 text-xs font-semibold tabular-nums text-[rgb(var(--text-primary))]">
                                                            {count}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-3 opacity-60 flex flex-col items-center justify-center">
                                            <div className="flex h-32 w-32 items-center justify-center rounded-full border-[12px] border-zinc-800">
                                                <Icon name="CloudOff" size={24} className="text-zinc-600" />
                                            </div>
                                            <span className="text-xs font-medium text-muted">{t.statsNoData}</span>
                                        </div>
                                    )}
                                </ProLock>
                            </div>
                        </div>
                    </div>

                    <div className="rounded-[12px] border border-border-subtle bg-surface-raised p-4 sm:p-5">
                        <div className="mb-5 flex items-center justify-between">
                            <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
                                <Icon name="Grid3x3" size={14} strokeWidth={1.75} className="text-zinc-400" />
                                {s.heatmapTitle}
                            </h3>
                        </div>

                        {loadingOverview ? (
                            <div className="h-48 animate-pulse rounded-[8px] bg-surface-base"></div>
                        ) : (
                            <div>
                                <MuscleHeatmapGrid volumeData={volumeData} lang={lang} />
                            </div>
                        )}
                    </div>
                </>
        </>
    );
};
