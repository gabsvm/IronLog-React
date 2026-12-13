import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../ui/Icon';
import { MuscleTag } from '../ui/MuscleTag';
import { TRANSLATIONS } from '../../constants';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import type {
    ExerciseFeedbackEntry,
    MesoCycle,
    MuscleGroup,
    MuscleSessionFeedback,
    SessionExercise,
} from '../../types';
import { getTranslated } from '../../utils';
import { pickLang } from '../../utils/i18n';
import {
    computePriorityAwareSetDelta,
    explainPriorityAwareSetDelta,
    getRpRatingClamp,
} from '../../utils/rpAutoregulation';
import type { ExerciseFeedbackScope } from '../../utils/rpFeedbackEngine';

export interface RpInlineFeedbackPayload {
    exerciseInstanceId: number;
    exerciseId: string;
    muscle: MuscleGroup;
    jointPain: number;
    soreness?: number;
    pump?: number;
    workload?: number;
    manualOverride?: number;
}

interface RpFeedbackSheetProps {
    open: boolean;
    exercise: SessionExercise | null;
    scope: ExerciseFeedbackScope | null;
    existingExerciseFeedback?: ExerciseFeedbackEntry;
    existingMuscleFeedback?: MuscleSessionFeedback;
    activeMeso?: MesoCycle | null;
    lang: 'en' | 'es';
    onSave: (payload: RpInlineFeedbackPayload) => void;
    onCancel: () => void;
}

type HelpKey = 'joint' | 'soreness' | 'pump' | 'volume';

const HELP_COPY: Record<HelpKey, { es: string; en: string }> = {
    joint: {
        es: 'Evalúa molestias articulares o de tendón durante este ejercicio. Dolor moderado o alto frena la progresión de series y señala alternativas con mejor SFR.',
        en: 'Tracks joint or tendon discomfort during this exercise. Moderate or high pain throttles set progression and flags higher-SFR alternatives.',
    },
    soreness: {
        es: 'Mide si las agujetas de tu sesión anterior ya se recuperaron hoy. No cambia tus series de hoy, pero ajusta la semana siguiente.',
        en: 'Measures whether soreness from your previous session healed before today. It does not shrink today’s workout, and calibrates future sets.',
    },
    pump: {
        es: 'El bombeo local refleja si el músculo objetivo acumuló buena tensión y metabolitos durante las series de hoy.',
        en: 'Local pump reflects how well the target muscle received productive tension and metabolic work today.',
    },
    volume: {
        es: 'Indica cómo de manejable fue el volumen total de hoy para este músculo y ajusta las series recomendadas para tu siguiente exposición.',
        en: 'Rates how manageable today’s total muscle volume felt and drives your set count adjustment next exposure.',
    },
};

export const RpFeedbackSheet: React.FC<RpFeedbackSheetProps> = ({
    open,
    exercise,
    scope,
    existingExerciseFeedback,
    existingMuscleFeedback,
    activeMeso,
    lang,
    onSave,
    onCancel,
}) => {
    useEscapeKey(open, onCancel);

    const [jointPain, setJointPain] = useState<number | undefined>(undefined);
    const [soreness, setSoreness] = useState<number | undefined>(undefined);
    const [pump, setPump] = useState<number | undefined>(undefined);
    const [workload, setWorkload] = useState<number | undefined>(undefined);
    const [manualOverride, setManualOverride] = useState<number | undefined>(undefined);
    const [openHelp, setOpenHelp] = useState<HelpKey | null>(null);
    const lastInitKeyRef = useRef<string>('');

    const initKey = open && exercise && scope ? `${exercise.instanceId}:${scope.muscle}` : '';
    const seededJointPain = existingExerciseFeedback?.jointPain;
    const seededSoreness = existingMuscleFeedback?.soreness;
    const seededPump = existingMuscleFeedback?.pump;
    const seededWorkload = existingMuscleFeedback?.workload;
    const seededManualOverride = existingMuscleFeedback?.manualOverride;

    useEffect(() => {
        if (!initKey) {
            lastInitKeyRef.current = '';
            return;
        }
        if (lastInitKeyRef.current === initKey) return;
        lastInitKeyRef.current = initKey;
        setJointPain(seededJointPain);
        setSoreness(seededSoreness);
        setPump(seededPump);
        setWorkload(seededWorkload);
        setManualOverride(seededManualOverride);
        setOpenHelp(null);
    }, [initKey, seededJointPain, seededSoreness, seededPump, seededWorkload, seededManualOverride]);

    if (!open || !exercise || !scope) return null;

    const muscleLabel = String(TRANSLATIONS[lang]?.muscle?.[scope.muscle] || scope.muscle);
    const muscleLower = muscleLabel.toLowerCase();
    const exerciseTitle = String(getTranslated(exercise.name, lang) || exercise.id);
    const ratingClamp = getRpRatingClamp(activeMeso);
    const priority = activeMeso?.musclePriorities?.[scope.muscle];

    const isComplete =
        typeof jointPain === 'number' &&
        (!scope.askSoreness || typeof soreness === 'number') &&
        (!scope.askPump || typeof pump === 'number') &&
        (!scope.askWorkload || typeof workload === 'number');

    const effectiveSorenessForCalc = typeof soreness === 'number'
        ? soreness
        : (typeof existingMuscleFeedback?.soreness === 'number' ? existingMuscleFeedback.soreness : 0);

    const autoAdjustment =
        scope.askPump &&
        scope.askWorkload &&
        typeof jointPain === 'number' &&
        typeof pump === 'number' &&
        typeof workload === 'number'
            ? computePriorityAwareSetDelta({
                  jointPain,
                  soreness: effectiveSorenessForCalc,
                  pump,
                  workload,
                  priority,
                  volumeProfile: activeMeso?.volumeProfile,
                  rpPhase: activeMeso?.rpPhase,
                  ratingClamp,
              })
            : null;

    const effectiveAdjustment = typeof manualOverride === 'number' ? manualOverride : autoAdjustment;
    const explanation =
        autoAdjustment !== null && typeof jointPain === 'number' && typeof pump === 'number' && typeof workload === 'number'
            ? explainPriorityAwareSetDelta({
                  jointPain,
                  soreness: effectiveSorenessForCalc,
                  pump,
                  workload,
                  priority,
                  volumeProfile: activeMeso?.volumeProfile,
                  delta: autoAdjustment,
              })[lang]
            : null;

    const jointPainOptions = [
        { value: 0, label: pickLang(lang, { es: 'Ninguno', en: 'None' }) },
        { value: 1, label: pickLang(lang, { es: 'Leve', en: 'Low pain' }) },
        { value: 2, label: pickLang(lang, { es: 'Moderado', en: 'Moderate pain' }) },
        { value: 3, label: pickLang(lang, { es: 'Mucho', en: 'A lot of pain' }) },
    ];

    const sorenessOptions = [
        { value: 0, label: pickLang(lang, { es: 'Sin agujetas', en: 'Never got sore' }) },
        { value: 1, label: pickLang(lang, { es: 'Curado antes', en: 'Healed a while ago' }) },
        { value: 2, label: pickLang(lang, { es: 'Justo a tiempo', en: 'Healed just on time' }) },
        { value: 3, label: pickLang(lang, { es: '¡Sigo con ellas!', en: "I'm still sore!" }) },
    ];

    const pumpOptions = [
        { value: 0, label: pickLang(lang, { es: 'Bajo bombeo', en: 'Low pump' }) },
        { value: 1, label: pickLang(lang, { es: 'Moderado', en: 'Moderate pump' }) },
        { value: 2, label: pickLang(lang, { es: 'Gran bombeo', en: 'Amazing pump' }) },
    ];

    const volumeOptions = [
        { value: 0, label: pickLang(lang, { es: 'Poco', en: 'Not enough' }) },
        { value: 1, label: pickLang(lang, { es: 'Óptimo', en: 'Just right' }) },
        { value: 2, label: pickLang(lang, { es: 'Al límite', en: 'Pushed my limits' }) },
        { value: 3, label: pickLang(lang, { es: 'Demasiado', en: 'Too much' }) },
    ];

    const overrideValues = ratingClamp === 1 ? [-1, 0, 1] : [-2, -1, 0, 1, 2];

    const renderHelpButton = (key: HelpKey) => {
        const active = openHelp === key;
        return (
            <button
                type="button"
                onClick={() => setOpenHelp((prev) => (prev === key ? null : key))}
                aria-label={pickLang(lang, { es: 'Ayuda', en: 'Help' })}
                aria-expanded={active}
                className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-bold transition-colors ${
                    active
                        ? 'border-primary-500 bg-primary-500/20 text-primary-300'
                        : 'border-border-subtle bg-surface-raised text-zinc-400 hover:text-white'
                }`}
            >
                ?
            </button>
        );
    };

    const handleSubmit = () => {
        if (!isComplete || typeof jointPain !== 'number') return;
        onSave({
            exerciseInstanceId: exercise.instanceId,
            exerciseId: String(exercise.id),
            muscle: scope.muscle,
            jointPain,
            ...(scope.askSoreness ? { soreness } : {}),
            ...(scope.askPump ? { pump } : {}),
            ...(scope.askWorkload ? { workload } : {}),
            ...(typeof manualOverride === 'number' ? { manualOverride } : {}),
        });
    };

    const optionBtnClass = (selected: boolean) =>
        `min-h-[52px] rounded-[6px] border px-2 py-2 text-center text-[11px] leading-tight transition-all active:scale-[0.98] ${
            selected
                ? 'border-primary-500 bg-primary-500 text-zinc-950 font-bold shadow-sm'
                : 'border-border-subtle bg-surface-raised text-zinc-300 font-semibold hover:border-zinc-500'
        }`;

    const sheetNode = (
        <div
            className="fixed inset-0 z-[90] flex items-end justify-center bg-black/75 backdrop-blur-sm"
            data-testid="rp-feedback-sheet"
            onClick={onCancel}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label={pickLang(lang, { es: `Feedback RP: ${muscleLabel}`, en: `RP Feedback: ${muscleLabel}` })}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-t-[16px] border-t border-border-subtle bg-surface-base shadow-2xl flex flex-col max-h-[88vh]"
            >
                <div className="flex justify-center pt-2.5 pb-1">
                    <div className="h-1 w-10 rounded-full bg-zinc-700" />
                </div>

                <div className="flex items-start justify-between gap-3 px-4 pb-3 border-b border-border-subtle/70">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <MuscleTag label={muscleLabel} />
                            <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                                {pickLang(lang, { es: 'Feedback RP', en: 'RP Feedback' })}
                            </span>
                        </div>
                        <h3 className="mt-1 truncate text-base font-black text-white">
                            {exerciseTitle}
                        </h3>
                    </div>
                    <button
                        type="button"
                        onClick={onCancel}
                        aria-label={pickLang(lang, { es: 'Cerrar', en: 'Close' })}
                        className="rounded-[6px] p-1.5 text-zinc-400 hover:bg-surface-raised hover:text-white"
                    >
                        <Icon name="X" size={18} />
                    </button>
                </div>

                <div className="overflow-y-auto px-4 py-4 space-y-5">
                    {/* 1. Joint Pain (every exercise) */}
                    <div>
                        <div className="flex items-center gap-1.5 mb-1">
                            <span className="text-xs font-black uppercase tracking-wider text-white">
                                {pickLang(lang, { es: 'Dolor articular', en: 'Joint pain' })}
                            </span>
                            {renderHelpButton('joint')}
                        </div>
                        {openHelp === 'joint' && (
                            <div className="mb-2 rounded-[6px] border border-primary-500/35 bg-primary-500/10 px-3 py-2 text-xs text-zinc-200 leading-snug">
                                {HELP_COPY.joint[lang]}
                            </div>
                        )}
                        <p className="mb-2 text-xs text-zinc-400">
                            {pickLang(lang, {
                                es: '¿Cuánto dolor articular sentiste al hacer este ejercicio?',
                                en: 'How much joint pain did you experience performing this exercise?',
                            })}
                        </p>
                        <div className="grid grid-cols-4 gap-1.5">
                            {jointPainOptions.map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    data-testid={`rp-fb-joint-${opt.value}`}
                                    aria-pressed={jointPain === opt.value}
                                    onClick={() => setJointPain(opt.value)}
                                    className={optionBtnClass(jointPain === opt.value)}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* 2. Soreness (first exercise of muscle from 2nd exposure onward) */}
                    {scope.askSoreness && (
                        <div>
                            <div className="flex items-center gap-1.5 mb-1">
                                <span className="text-xs font-black uppercase tracking-wider text-white">
                                    {pickLang(lang, {
                                        es: `Agujetas · ${muscleLabel}`,
                                        en: `${muscleLabel} soreness`,
                                    })}
                                </span>
                                {renderHelpButton('soreness')}
                            </div>
                            {openHelp === 'soreness' && (
                                <div className="mb-2 rounded-[6px] border border-primary-500/35 bg-primary-500/10 px-3 py-2 text-xs text-zinc-200 leading-snug">
                                    {HELP_COPY.soreness[lang]}
                                </div>
                            )}
                            <p className="mb-2 text-xs text-zinc-400">
                                {pickLang(lang, {
                                    es: `¿Qué tantas agujetas sentiste en ${muscleLower} tras la sesión anterior?`,
                                    en: `How sore did you get in your ${muscleLower} after training it last time?`,
                                })}
                            </p>
                            <div className="grid grid-cols-4 gap-1.5">
                                {sorenessOptions.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        data-testid={`rp-fb-soreness-${opt.value}`}
                                        aria-pressed={soreness === opt.value}
                                        onClick={() => setSoreness(opt.value)}
                                        className={optionBtnClass(soreness === opt.value)}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* 3. Pump (last exercise of muscle — 3 options left-aligned in 4-col grid) */}
                    {scope.askPump && (
                        <div>
                            <div className="flex items-center gap-1.5 mb-1">
                                <span className="text-xs font-black uppercase tracking-wider text-white">
                                    {pickLang(lang, {
                                        es: `Bombeo · ${muscleLabel}`,
                                        en: `${muscleLabel} pump`,
                                    })}
                                </span>
                                {renderHelpButton('pump')}
                            </div>
                            {openHelp === 'pump' && (
                                <div className="mb-2 rounded-[6px] border border-primary-500/35 bg-primary-500/10 px-3 py-2 text-xs text-zinc-200 leading-snug">
                                    {HELP_COPY.pump[lang]}
                                </div>
                            )}
                            <p className="mb-2 text-xs text-zinc-400">
                                {pickLang(lang, {
                                    es: `¿Qué tanto bombeo sentiste hoy en ${muscleLower}?`,
                                    en: `How much of a pump did you get today in your ${muscleLower}?`,
                                })}
                            </p>
                            <div className="grid grid-cols-4 gap-1.5">
                                {pumpOptions.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        data-testid={`rp-fb-pump-${opt.value}`}
                                        aria-pressed={pump === opt.value}
                                        onClick={() => setPump(opt.value)}
                                        className={optionBtnClass(pump === opt.value)}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* 4. Volume (last exercise of muscle) */}
                    {scope.askWorkload && (
                        <div>
                            <div className="flex items-center gap-1.5 mb-1">
                                <span className="text-xs font-black uppercase tracking-wider text-white">
                                    {pickLang(lang, {
                                        es: `Volumen · ${muscleLabel}`,
                                        en: `${muscleLabel} volume`,
                                    })}
                                </span>
                                {renderHelpButton('volume')}
                            </div>
                            {openHelp === 'volume' && (
                                <div className="mb-2 rounded-[6px] border border-primary-500/35 bg-primary-500/10 px-3 py-2 text-xs text-zinc-200 leading-snug">
                                    {HELP_COPY.volume[lang]}
                                </div>
                            )}
                            <p className="mb-2 text-xs text-zinc-400">
                                {pickLang(lang, {
                                    es: `¿Cómo sentiste el volumen de hoy en ${muscleLower}?`,
                                    en: `How would you rate the volume for your ${muscleLower} today?`,
                                })}
                            </p>
                            <div className="grid grid-cols-4 gap-1.5">
                                {volumeOptions.map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        data-testid={`rp-fb-volume-${opt.value}`}
                                        aria-pressed={workload === opt.value}
                                        onClick={() => setWorkload(opt.value)}
                                        className={optionBtnClass(workload === opt.value)}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Live delta preview + manual override */}
                    {autoAdjustment !== null && effectiveAdjustment !== null && (
                        <div className="rounded-[8px] border border-primary-500/30 bg-primary-500/10 p-3">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-extrabold uppercase tracking-wider text-primary-300">
                                    {pickLang(lang, {
                                        es: 'Ajuste RP sugerido',
                                        en: 'RP set adjustment',
                                    })}
                                </span>
                                <span className="rounded-[4px] bg-primary-500 px-2 py-0.5 text-xs font-black text-zinc-950">
                                    {effectiveAdjustment > 0
                                        ? `+${effectiveAdjustment} ${pickLang(lang, { es: 'series', en: 'sets' })}`
                                        : effectiveAdjustment < 0
                                            ? `${effectiveAdjustment} ${pickLang(lang, { es: 'series', en: 'sets' })}`
                                            : pickLang(lang, { es: 'Mantener', en: 'Keep' })}
                                </span>
                            </div>
                            {explanation && (
                                <p className="mt-1.5 text-xs text-zinc-200 leading-snug">
                                    {explanation}
                                </p>
                            )}
                            <div className="mt-2.5 flex items-center gap-1.5">
                                {overrideValues.map((val) => {
                                    const active = effectiveAdjustment === val;
                                    return (
                                        <button
                                            key={val}
                                            type="button"
                                            onClick={() =>
                                                setManualOverride(val === autoAdjustment ? undefined : val)
                                            }
                                            className={`flex-1 rounded-[4px] border py-1 text-xs font-bold transition-colors ${
                                                active
                                                    ? 'border-primary-500 bg-primary-500 text-zinc-950'
                                                    : 'border-border-subtle bg-surface-base text-zinc-300 hover:border-zinc-500'
                                            }`}
                                        >
                                            {val > 0 ? `+${val}` : String(val)}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>

                <div className="flex items-center justify-end gap-2 px-4 py-3 pb-[calc(0.75rem+var(--safe-area-bottom))] border-t border-border-subtle bg-surface-raised">
                    <button
                        type="button"
                        data-testid="rp-fb-cancel"
                        onClick={onCancel}
                        className="rounded-[6px] border border-border-subtle bg-surface-base px-4 py-2.5 text-xs font-bold text-zinc-300 hover:text-white"
                    >
                        {pickLang(lang, { es: 'Cancelar', en: 'Cancel' })}
                    </button>
                    <button
                        type="button"
                        data-testid="rp-fb-save"
                        disabled={!isComplete}
                        onClick={handleSubmit}
                        className="rounded-[6px] bg-primary-500 px-5 py-2.5 text-xs font-black text-zinc-950 transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        {pickLang(lang, { es: 'Guardar', en: 'Save' })}
                    </button>
                </div>
            </div>
        </div>
    );

    return typeof document !== 'undefined' ? createPortal(sheetNode, document.body) : sheetNode;
};

export default RpFeedbackSheet;
