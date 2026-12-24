import React from 'react';
import { Sheet } from '../../components/ui/Sheet';
import { Button } from '../../components/ui/Button';
import { MuscleGroupStatsMatrix } from '../../components/stats/MuscleGroupStatsMatrix';
import { pickLang } from '../../utils/i18n';
import type { ActiveSession, Lang, Log, MesoCycle, ProgramDay } from '../../types';

export type WorkoutSubSheetType =
    | 'mesoNotes'
    | 'renameMeso'
    | 'mesoSummary'
    | 'workoutNote'
    | 'relabelDay'
    | 'bodyweight'
    | 'endMesoConfirm'
    | null;

interface WorkoutSubSheetsProps {
    activeSubSheet: WorkoutSubSheetType;
    setActiveSubSheet: (sheet: WorkoutSubSheetType) => void;
    draftText: string;
    setDraftText: (text: string) => void;
    handleSaveSubSheet: () => void;
    activeMeso: MesoCycle | null;
    setActiveMeso: ((updater: MesoCycle | null | ((prev: MesoCycle | null) => MesoCycle | null)) => void) | undefined;
    activeSession: ActiveSession;
    setActiveSession: ((updater: ActiveSession | null | ((prev: ActiveSession | null) => ActiveSession | null)) => void) | undefined;
    logs: Log[];
    program?: ProgramDay[];
    totalWeeks: number;
    mesoSummaryStats: { sessions: number; totalSets: number };
    unitLbl: string;
    lang: Lang;
    cancelLabel: string;
    onBack?: () => void;
}

export const WorkoutSubSheets: React.FC<WorkoutSubSheetsProps> = ({
    activeSubSheet,
    setActiveSubSheet,
    draftText,
    setDraftText,
    handleSaveSubSheet,
    activeMeso,
    setActiveMeso,
    activeSession,
    setActiveSession,
    logs,
    program,
    totalWeeks,
    mesoSummaryStats,
    unitLbl,
    lang,
    cancelLabel,
    onBack,
}) => {
    if (!activeSubSheet) return null;

    const title =
        activeSubSheet === 'mesoNotes' ? pickLang(lang, { es: 'Notas del mesociclo', en: 'Mesocycle notes' })
        : activeSubSheet === 'renameMeso' ? pickLang(lang, { es: 'Renombrar mesociclo', en: 'Rename mesocycle' })
        : activeSubSheet === 'mesoSummary' ? pickLang(lang, { es: 'Estadísticas por músculo', en: 'Muscle group stats' })
        : activeSubSheet === 'workoutNote' ? pickLang(lang, { es: 'Nota del entrenamiento', en: 'Workout note' })
        : activeSubSheet === 'relabelDay' ? pickLang(lang, { es: 'Renombrar día', en: 'Relabel workout' })
        : activeSubSheet === 'bodyweight' ? pickLang(lang, { es: 'Registrar peso corporal', en: 'Log bodyweight' })
        : pickLang(lang, { es: 'Finalizar mesociclo', en: 'End mesocycle' });

    return (
        <Sheet
            open={true}
            onOpenChange={(o) => { if (!o) setActiveSubSheet(null); }}
            title={title}
            accent="primary"
            footer={
                activeSubSheet === 'mesoSummary' ? (
                    <Button fullWidth onClick={() => setActiveSubSheet(null)}>
                        {pickLang(lang, { es: 'Cerrar', en: 'Close' })}
                    </Button>
                ) : activeSubSheet === 'endMesoConfirm' ? (
                    <div className="flex gap-3">
                        <Button variant="secondary" fullWidth onClick={() => setActiveSubSheet(null)}>{cancelLabel}</Button>
                        <Button
                            fullWidth
                            onClick={() => {
                                setActiveMeso?.(prev => prev ? { ...prev, completedAt: Date.now() } : null);
                                setActiveSubSheet(null);
                                setActiveSession?.(null);
                                setActiveMeso?.(null);
                                onBack?.();
                            }}
                        >
                            {pickLang(lang, { es: 'Finalizar', en: 'End meso' })}
                        </Button>
                    </div>
                ) : (
                    <div className="flex gap-3">
                        <Button variant="secondary" fullWidth onClick={() => setActiveSubSheet(null)}>{cancelLabel}</Button>
                        <Button fullWidth onClick={handleSaveSubSheet}>{pickLang(lang, { es: 'Guardar', en: 'Save' })}</Button>
                    </div>
                )
            }
        >
            <div className="p-4 space-y-3">
                {(activeSubSheet === 'mesoNotes' || activeSubSheet === 'workoutNote') && (
                    <textarea
                        rows={4}
                        autoFocus
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        placeholder={pickLang(lang, { es: 'Escribe tus notas aquí…', en: 'Write your notes here…' })}
                        className="w-full rounded-[8px] border border-border-subtle bg-surface-raised p-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-primary-500 resize-none"
                    />
                )}
                {(activeSubSheet === 'renameMeso' || activeSubSheet === 'relabelDay') && (
                    <input
                        type="text"
                        autoFocus
                        value={draftText}
                        onChange={(e) => setDraftText(e.target.value)}
                        className="w-full rounded-[8px] border border-border-subtle bg-surface-raised p-3 text-sm font-bold text-white outline-none focus:border-primary-500"
                    />
                )}
                {activeSubSheet === 'bodyweight' && (
                    <div className="flex items-center gap-2">
                        <input
                            type="number"
                            inputMode="decimal"
                            autoFocus
                            value={draftText}
                            onChange={(e) => setDraftText(e.target.value)}
                            placeholder="75"
                            className="flex-1 rounded-[8px] border border-border-subtle bg-surface-raised p-3 text-base font-bold text-white outline-none focus:border-primary-500 tabular-nums"
                        />
                        <span className="text-sm font-bold uppercase text-zinc-400">{unitLbl}</span>
                    </div>
                )}
                {activeSubSheet === 'mesoSummary' && activeMeso && (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 rounded-[6px] border border-border-subtle bg-surface-raised/70 px-3 py-2 text-xs">
                            <span className="font-semibold text-zinc-300 truncate">
                                {pickLang(lang, {
                                    es: `Semana ${activeMeso.week}/${totalWeeks} · ${mesoSummaryStats.sessions} sesiones`,
                                    en: `Week ${activeMeso.week}/${totalWeeks} · ${mesoSummaryStats.sessions} sessions`,
                                })}
                            </span>
                            <span className="font-mono font-bold text-emerald-400 shrink-0 tabular-nums">
                                {`${mesoSummaryStats.totalSets} ${pickLang(lang, { es: 'series', en: 'sets' })}`}
                            </span>
                        </div>
                        <MuscleGroupStatsMatrix
                            logs={logs || []}
                            activeMeso={activeMeso}
                            program={program}
                            activeSession={activeSession}
                            lang={pickLang(lang, { en: 'en', es: 'es' })}
                            compact
                        />
                    </div>
                )}
                {activeSubSheet === 'endMesoConfirm' && (
                    <p className="text-sm text-zinc-300 leading-relaxed">
                        {pickLang(lang, {
                            es: 'Al finalizar este mesociclo pasarás a Mesociclos para planear el siguiente ciclo conservando todo tu historial.',
                            en: 'Ending this mesocycle returns you to Mesocycles to plan your next block while keeping all logged history.',
                        })}
                    </p>
                )}
            </div>
        </Sheet>
    );
};
