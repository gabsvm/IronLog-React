import React, { useState } from 'react';
import { Icon } from '../ui/Icon';
import { SetRow } from './SetRow';
import { SessionExercise, WorkoutSet, SetType, CardioType } from '../../types';
import { TRANSLATIONS } from '../../constants';
import { pickLang } from '../../utils/i18n';

interface Props {
    ex: SessionExercise;
    regularSets: WorkoutSet[];
    completedCount?: number;

    // Display-state
    isCardio: boolean;
    isInterval: boolean;
    cardioMode: CardioType;
    unit: 'kg' | 'lb';
    unitLabel: string;
    isEMOM: boolean;
    isMyorep: boolean;
    isCluster: boolean;
    isSpecialProtocol: boolean;
    activeEmomMinute: number;
    nextSetIdx: number;
    setBadgeLabels: (string | undefined)[];
    isDeload?: boolean;
    sessionWeek?: number;
    bodyWeightKg?: number;
    weekTargetRir?: number;

    // Handlers
    onSetUpdate: (exId: number, setId: number, field: keyof WorkoutSet, value: any) => void;
    onSetComplete: (exId: number, setId: number) => void;
    onSetTypeChange: (exId: number, setId: number, type: SetType) => void;
    onAddSet?: (id: number) => void;
    onDeleteSet?: (exId: number, setId: number) => void;
    onModifySets?: (exId: number, delta: number) => void;

    // Config/i18n
    config: any;
    stageConfig: any;
    t: any;
    lang: 'en' | 'es';
    tutorialId?: string;
}

/**
 * Sets section of an ExerciseCard: column header row + the list of SetRow.
 * Extracted from SortableExerciseCard to keep that orchestrator focused on layout/state.
 */
export const ExerciseCardSets: React.FC<Props> = React.memo(({
    ex,
    regularSets,
    completedCount = 0,
    isCardio,
    isInterval,
    unit,
    unitLabel,
    isEMOM,
    isMyorep,
    isCluster,
    isSpecialProtocol,
    activeEmomMinute,
    nextSetIdx,
    setBadgeLabels,
    isDeload,
    sessionWeek,
    bodyWeightKg,
    weekTargetRir,
    onSetUpdate,
    onSetComplete,
    onSetTypeChange,
    onAddSet,
    onDeleteSet,
    onModifySets,
    config,
    t,
    lang,
    tutorialId,
}) => {
    const h = TRANSLATIONS[lang].setsHeader;
    const [showRepsInfo, setShowRepsInfo] = useState(false);
    const isAssisted = ex.equipment === 'machine_assistance';
    const firstLoggedReps = Number(regularSets[0]?.reps || 0);
    const myorepMatchTargetReps = firstLoggedReps > 0 ? firstLoggedReps : undefined;
    const isStartingWeight = completedCount === 0;
    const targetRirValue = typeof weekTargetRir === 'number'
        ? weekTargetRir
        : (typeof config?.rpTargetRIR === 'number' ? config.rpTargetRIR : 3);

    return (
    <>
        {/* Column header row */}
        {isCardio ? (
            <div className="grid grid-cols-[28px_44px_1fr_1fr_1fr_36px] items-center gap-1.5 border-b border-border-subtle px-2.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-muted">
                <div className={isEMOM ? 'text-cyan-400' : ''}>#</div>
                <div>{h.prevCol}</div>
                {isInterval ? (
                    <>
                        <div className="text-green-400">{String(t.cardioWork)}</div>
                        <div className="text-blue-400">{String(t.cardioRest)}</div>
                        <div>{String(t.cardioRounds)}</div>
                    </>
                ) : (
                    <>
                        <div>{String(t.cardioTime)}</div>
                        <div>{String(t.cardioDist)}</div>
                        <div>{String(t.cardioSpeed)}</div>
                    </>
                )}
                <div></div>
            </div>
        ) : ex.isIsometric ? (
            <div className="grid grid-cols-[28px_44px_1fr_36px] items-center gap-2 border-b border-border-subtle px-2.5 py-1.5 text-center text-[10px] font-bold uppercase tracking-wider text-muted">
                <div>#</div>
                <div>{h.prevCol}</div>
                <div className="text-violet-400">HOLD TIME</div>
                <div></div>
            </div>
        ) : (
            <>
                <div
                    className={`grid ${
                        config?.showRIR
                            ? 'grid-cols-[32px_1fr_1fr_44px_44px]'
                            : 'grid-cols-[32px_1fr_1fr_44px]'
                    } items-center gap-3 border-t border-b border-border-subtle/80 px-3 py-1.5 text-center text-[11px] font-bold uppercase tracking-wider text-zinc-400`}
                >
                    <div></div>
                    <div>
                        {isAssisted
                            ? `-${unitLabel}`
                            : ex.isBodyweight
                                ? `+${unitLabel}`
                                : pickLang(lang, { es: 'PESO', en: 'WEIGHT' })}
                    </div>
                    <div className="inline-flex items-center justify-center gap-1">
                        <span>REPS</span>
                        <button
                            type="button"
                            data-testid="reps-info-btn"
                            aria-expanded={showRepsInfo}
                            aria-label={pickLang(lang, { es: 'Guía de repeticiones y carga', en: 'Reps and load guidance' })}
                            onClick={(e) => {
                                e.stopPropagation();
                                setShowRepsInfo((prev) => !prev);
                            }}
                            className={`inline-flex h-4 w-4 items-center justify-center rounded-full transition-colors ${
                                showRepsInfo ? 'text-sky-300 bg-sky-500/15' : 'text-zinc-500 hover:text-zinc-200'
                            }`}
                        >
                            <Icon name="Info" size={12} />
                        </button>
                    </div>
                    {config?.showRIR && <div>{String(t.rir)}</div>}
                    <div>LOG</div>
                </div>
                {showRepsInfo && (
                    <div
                        data-testid="reps-info-popover"
                        className="mx-3 mt-1.5 mb-0.5 rounded-[6px] border border-sky-400/35 bg-sky-500/10 px-2.5 py-2 text-[11.5px] leading-snug text-sky-200 flex items-start justify-between gap-2"
                    >
                        <div>
                            <div className="font-bold text-sky-300">
                                {isStartingWeight
                                    ? pickLang(lang, { es: 'Cómo elegir tu peso inicial', en: 'How to choose your starting weight' })
                                    : pickLang(lang, { es: 'Cómo descansar entre series', en: 'How to rest before your next set' })}
                            </div>
                            <p className="mt-0.5 text-sky-200/90">
                                {isStartingWeight
                                    ? pickLang(lang, {
                                          es: `Elige una carga que te deje a ~${targetRirValue} RIR con técnica limpia dentro del rango objetivo.`,
                                          en: `Pick a weight that leaves ~${targetRirValue} RIR with crisp form inside your target rep range.`,
                                      })
                                    : pickLang(lang, {
                                          es: 'Descansa hasta normalizar la respiración y que el músculo objetivo rinda al máximo en la serie siguiente.',
                                          en: 'Rest until breathing normalizes and your target muscle can match or beat your effort.',
                                      })}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setShowRepsInfo(false);
                            }}
                            aria-label={pickLang(lang, { es: 'Cerrar guía', en: 'Close guidance' })}
                            className="shrink-0 rounded p-0.5 text-sky-300/70 hover:text-white"
                        >
                            <Icon name="X" size={12} />
                        </button>
                    </div>
                )}
            </>
        )}

        {/* Sets list */}
        <div className="divide-y divide-border-subtle/60">
            {regularSets.map((set, idx) => (
                <SetRow
                    key={set.id}
                    set={set}
                    exInstanceId={ex.instanceId}
                    onUpdate={onSetUpdate}
                    onToggleComplete={onSetComplete}
                    onChangeType={onSetTypeChange}
                    onAddSet={onAddSet}
                    onDeleteSet={onDeleteSet}
                    onModifySets={onModifySets}
                    lang={lang}
                    isCardio={isCardio}
                    isBodyweight={ex.isBodyweight}
                    equipment={ex.equipment}
                    isDeload={isDeload}
                    sessionWeek={sessionWeek}
                    bodyWeightKg={bodyWeightKg}
                    myorepMatchTargetReps={set.type === 'myorep_match' && idx > 0 ? myorepMatchTargetReps : undefined}
                    isIsometric={ex.isIsometric}
                    isometricTargetSecs={ex.isIsometric ? (ex as any).isometricTargetSecs : undefined}
                    setIndex={idx}
                    badgeLabel={setBadgeLabels[idx]}
                    tutorialId={idx === 0 ? tutorialId : undefined}
                    disableTypeChange={isSpecialProtocol}
                    isActiveProtocolSet={isEMOM && activeEmomMinute === idx + 1}
                    isNextSet={nextSetIdx === idx}
                    showRIR={Boolean(config?.showRIR)}
                    targetRir={targetRirValue}
                    unit={unit}
                />
            ))}
        </div>
    </>
    );
});
