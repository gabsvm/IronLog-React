import React, { useState, useRef, useEffect } from 'react';
import { TRANSLATIONS, MUSCLE_GROUPS } from '../../constants';
import { Icon } from '../../components/ui/Icon';
import { getMuscleBarColor } from '../../components/ui/MuscleTag';
import { getTranslated } from '../../utils';
import { pickLang } from '../../utils/i18n';
import type { ProgramEditState } from './useProgramEditState';

export const ProgramEditDays: React.FC<{ state: ProgramEditState }> = ({ state }) => {
    const {
        program,
        lang,
        exercises,
        t,
        isEditingActiveRoutine,
        setPickingForSlot,
        setDayToDelete,
        handleUpdateDayName,
        handleToggleRestDay,
        flushSave,
        handleAddDay,
        handleAddSlot,
        handleRemoveSlot,
        handleMoveSlot,
        handleUpdateSlot,
        handleAutoRecommendDay,
        handleValidateAndOpenStartModal,
        musclePriorities,
        setShowPrioritiesStep,
        splitConflicts,
        handleAutoFixConflicts,
        onBack,
    } = state;

    const [activeDayIdx, setActiveDayIdx] = useState(0);
    const [setsDraftMap, setSetsDraftMap] = useState<Record<string, string>>({});
    const prevLengthRef = useRef(program.length);

    useEffect(() => {
        if (program.length > prevLengthRef.current) {
            setActiveDayIdx(program.length - 1);
        }
        prevLengthRef.current = program.length;
    }, [program.length]);

    if (program.length === 0) {
        return (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
                <div className="w-12 h-12 rounded-[10px] bg-surface-raised border border-border-subtle flex items-center justify-center text-primary-400 mb-3">
                    <Icon name="Calendar" size={22} strokeWidth={1.75} />
                </div>
                <h3 className="text-base font-semibold text-white mb-1">
                    {pickLang(lang, { es: 'No hay días en la rutina', en: 'No days in routine' })}
                </h3>
                <p className="text-xs text-zinc-400 mb-4 max-w-xs">
                    {pickLang(lang, {
                        es: 'Añade tu primer día de entrenamiento para comenzar a estructurar tu plan.',
                        en: 'Add your first workout day to start building your routine.',
                    })}
                </p>
                <button
                    type="button"
                    onClick={handleAddDay}
                    className="rounded-[10px] bg-primary-500 text-zinc-950 font-semibold px-5 py-2.5 text-xs hover:bg-primary-400 active:scale-[0.98] transition-colors"
                >
                    <Icon name="Plus" size={14} strokeWidth={1.75} className="inline mr-1" />
                    {t.addDay || 'Add Day'}
                </button>
            </div>
        );
    }

    const currentIdx = Math.min(activeDayIdx, Math.max(0, program.length - 1));
    const currentDay = program[currentIdx];
    const dayNameEs = String(getTranslated(currentDay.dayName, 'es') || '').toLowerCase();
    const dayNameEn = String(getTranslated(currentDay.dayName, 'en') || '').toLowerCase();
    const isRestDay = Boolean(
        dayNameEs.includes('descanso') || dayNameEn.includes('rest') ||
        (Array.isArray(currentDay.slots) && currentDay.slots.length === 0 && (dayNameEs === '' || dayNameEn === ''))
    );

    return (
        <div className="relative flex flex-1 flex-col overflow-hidden">
            {/* Top: Horizontal Segmented Day Selector Bar (1:1 RP builder-4.png) */}
            <div className="shrink-0 p-3 pb-2 bg-surface-app">
                <div className="grid grid-flow-col auto-cols-fr gap-1 rounded-[10px] bg-surface-raised p-1 border border-border-subtle overflow-x-auto no-scrollbar">
                    {program.map((day, idx) => {
                        const isSelected = idx === currentIdx;
                        const fallbackLabel = `${pickLang(lang, { es: 'Día', en: 'Day' })} ${idx + 1}`;
                        const label = getTranslated(day.dayName, lang) || fallbackLabel;
                        return (
                            <button
                                key={day.id}
                                type="button"
                                onClick={() => setActiveDayIdx(idx)}
                                className={`px-3 py-1.5 rounded-[8px] text-xs transition-colors truncate text-center ${
                                    isSelected
                                        ? 'bg-primary-500 text-zinc-950 font-semibold'
                                        : 'text-zinc-400 hover:text-white hover:bg-surface-elevated font-medium'
                                }`}
                            >
                                {label}
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        onClick={handleAddDay}
                        className="px-2.5 py-1.5 rounded-[8px] text-xs font-medium text-primary-500 hover:bg-primary-500/10 transition-colors flex items-center justify-center shrink-0"
                        title={t.addDay || 'Add Day'}
                        aria-label={t.addDay || 'Add Day'}
                    >
                        <Icon name="Plus" size={14} strokeWidth={1.75} />
                    </button>
                </div>
            </div>

            {/* Day Name Input + Rest Day Toggle + Delete Day */}
            <div className="shrink-0 px-4 py-2 flex items-center justify-between gap-3 border-b border-border-subtle/50 bg-surface-app">
                <input
                    className="bg-transparent font-semibold text-[17px] text-white outline-none flex-1 min-w-0 placeholder:text-zinc-500"
                    value={String(getTranslated(currentDay.dayName, lang) || '')}
                    onChange={(e) => handleUpdateDayName(currentDay.id, e.target.value)}
                    placeholder={TRANSLATIONS[lang].copy.programEdit.dayName}
                />
                <div className="flex items-center gap-1.5 shrink-0">
                    {(currentDay.slots || []).length > 0 && (
                        <button
                            type="button"
                            data-testid="program-auto-recommend-btn"
                            onClick={() => handleAutoRecommendDay(currentDay.id)}
                            title={pickLang(lang, { es: 'Auto-recomendar ejercicios', en: 'Auto-recommend exercises' })}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-medium bg-primary-500/12 border border-primary-500/30 text-primary-300 hover:bg-primary-500/20 active:scale-[0.98] transition-colors"
                        >
                            <Icon name="Zap" size={12} strokeWidth={1.75} />
                            <span>{pickLang(lang, { es: 'Auto', en: 'Auto' })}</span>
                        </button>
                    )}
                    {!isEditingActiveRoutine && (
                        <button
                            type="button"
                            onClick={() => setShowPrioritiesStep(true)}
                            title={pickLang(lang, { es: 'Prioridades musculares', en: 'Muscle priorities' })}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-xs font-medium bg-surface-elevated border border-border-subtle text-zinc-300 hover:text-white transition-colors"
                        >
                            <Icon name="SlidersHorizontal" size={13} strokeWidth={1.75} />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => handleToggleRestDay(currentDay.id, currentIdx, !isRestDay)}
                        className={`px-2.5 py-1.5 rounded-[8px] text-xs font-medium border transition-colors ${
                            isRestDay
                                ? 'bg-amber-500/15 border-amber-500/30 text-amber-400'
                                : 'bg-surface-elevated border-border-subtle text-zinc-400 hover:text-zinc-200'
                        }`}
                    >
                        {isRestDay
                            ? pickLang(lang, { es: 'Descanso', en: 'Rest Day' })
                            : pickLang(lang, { es: '+ Descanso', en: '+ Rest Day' })}
                    </button>
                    <button
                        type="button"
                        onClick={() => setDayToDelete(currentDay.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-[8px] text-zinc-500 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        aria-label={t.delete}
                        title={t.delete}
                    >
                        <Icon name="Trash2" size={16} strokeWidth={1.75} />
                    </button>
                </div>
            </div>

            {/* Flat Muscle / Exercise Slot Rows (builder-4.png) */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 pb-6 scroll-container">
                {splitConflicts.length > 0 && (
                    <div
                        data-testid="split-conflict-guardrail"
                        className="rounded-[12px] border border-amber-500/35 bg-amber-500/12 p-3.5 space-y-2"
                    >
                        <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2 text-xs font-medium text-amber-200">
                                <Icon name="AlertTriangle" size={15} strokeWidth={1.75} className="shrink-0 text-amber-400 mt-0.5" />
                                <span>{splitConflicts[0].description[lang]}</span>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={handleAutoFixConflicts}
                            className="rounded-[8px] bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:brightness-110 transition-colors"
                        >
                            {pickLang(lang, { es: 'Reordenar automáticamente', en: 'Auto-reorder split' })}
                        </button>
                    </div>
                )}
                {(currentDay.slots || []).length === 0 ? (
                    <div className="text-center py-12 px-4 rounded-[12px] border border-dashed border-border-subtle bg-surface-raised/40">
                        <p className="text-sm font-semibold text-zinc-200 mb-1">
                            {isRestDay
                                ? pickLang(lang, { es: 'Día de descanso', en: 'Rest day' })
                                : pickLang(lang, { es: 'Día sin ejercicios', en: 'Empty day' })}
                        </p>
                        <p className="text-xs font-normal text-zinc-400">
                            {isRestDay
                                ? pickLang(lang, { es: 'Recuperación programada sin series asignadas', en: 'Scheduled recovery day with no active sets' })
                                : pickLang(lang, { es: 'No hay ejercicios para este día', en: 'No exercises for this day yet' })}
                        </p>
                        <button
                            type="button"
                            onClick={() => handleAddSlot(currentDay.id)}
                            className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[8px] bg-surface-elevated text-xs font-medium text-primary-400 border border-border-subtle hover:bg-surface-elevated/80 transition-colors"
                        >
                            <Icon name="Plus" size={14} strokeWidth={1.75} /> {t.addSlot || 'Add Exercise'}
                        </button>
                    </div>
                ) : (
                    <>
                        {(currentDay.slots || []).map((slot, idx) => {
                            const barColor = getMuscleBarColor(slot.muscle);
                            const exName = slot.exerciseId
                                ? getTranslated((exercises as any[]).find((e) => e.id === slot.exerciseId)?.name, lang)
                                : (TRANSLATIONS[lang].copy.programEdit.selectExercise || 'Select exercise');
                            const slotPriority = musclePriorities?.[slot.muscle];
                            const slotActiveBars = slotPriority === 'maintain' ? 1 : slotPriority === 'grow' ? 2 : 3;
                            const slotKey = `${currentDay.id}-${idx}`;
                            const setsDraft = setsDraftMap[slotKey] ?? String(slot.setTarget || '');

                            return (
                                <div
                                    key={`${currentDay.id}-${slot.muscle}-${slot.exerciseId || 'empty'}-${idx}`}
                                    className="rounded-[12px] border border-border-subtle bg-surface-raised p-3 flex items-center justify-between gap-2.5 transition-colors"
                                >
                                    {/* Left: Slot index + stacked info */}
                                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                        <span
                                            data-testid={`slot-index-${idx}`}
                                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] bg-surface-elevated border border-border-subtle font-mono text-[11px] font-medium text-zinc-400 tabular-nums"
                                        >
                                            {idx + 1}
                                        </span>
                                        <div className="flex-1 min-w-0">
                                            {/* Top line: Neutral Strata Muscle Tag + sets/reps controls */}
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <div
                                                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-border-subtle bg-surface-elevated px-2 py-1 text-xs font-medium text-zinc-200"
                                                >
                                                    <svg
                                                        className="w-2.5 h-2.5 shrink-0"
                                                        style={{ color: barColor }}
                                                        viewBox="0 0 16 16"
                                                        fill="currentColor"
                                                        aria-hidden="true"
                                                    >
                                                        <rect x="2" y="2" width="2.5" height="12" rx="1.25" opacity={slotActiveBars >= 1 ? 1 : 0.25} />
                                                        <rect x="6.75" y="2" width="2.5" height="12" rx="1.25" opacity={slotActiveBars >= 2 ? 1 : 0.25} />
                                                        <rect x="11.5" y="2" width="2.5" height="12" rx="1.25" opacity={slotActiveBars >= 3 ? 1 : 0.25} />
                                                    </svg>
                                                    <select
                                                        className="bg-transparent font-medium text-zinc-200 cursor-pointer border-none outline-none appearance-none"
                                                        value={slot.muscle}
                                                        onChange={(e) => handleUpdateSlot(currentDay.id, idx, 'muscle', e.target.value)}
                                                    >
                                                        {Object.values(MUSCLE_GROUPS).map((m) => (
                                                            <option key={m} value={m} className="bg-zinc-900 text-white font-medium">
                                                                {TRANSLATIONS[lang].muscle[m] || m}
                                                            </option>
                                                        ))}
                                                    </select>
                                                    <Icon name="ChevronDown" size={11} strokeWidth={1.75} className="shrink-0 text-zinc-400 pointer-events-none" />
                                                </div>

                                                <div className="ml-auto flex items-center gap-1.5">
                                                    <div className="flex items-center gap-1 text-xs font-medium text-zinc-400 bg-surface-base rounded-[8px] px-2 py-1 border border-border-subtle">
                                                        <span className="text-[11px] font-medium text-zinc-400">
                                                            {pickLang(lang, { es: 'Series', en: 'Sets' })}
                                                        </span>
                                                        <input
                                                            type="number"
                                                            min={1}
                                                            max={20}
                                                            className="w-6 bg-transparent text-center font-mono text-xs font-semibold tabular-nums text-white outline-none"
                                                            value={setsDraft}
                                                            onChange={(e) => {
                                                                const raw = e.target.value;
                                                                setSetsDraftMap(prev => ({ ...prev, [slotKey]: raw }));
                                                                if (raw === '') return;
                                                                const parsed = Number(raw);
                                                                if (Number.isFinite(parsed) && parsed >= 1) {
                                                                    handleUpdateSlot(currentDay.id, idx, 'setTarget', Math.min(20, Math.round(parsed)));
                                                                }
                                                            }}
                                                            onBlur={() => {
                                                                const parsed = Number(setsDraft);
                                                                const clamped = Number.isFinite(parsed) ? Math.max(1, Math.min(20, Math.round(parsed))) : 1;
                                                                handleUpdateSlot(currentDay.id, idx, 'setTarget', clamped);
                                                                setSetsDraftMap(prev => {
                                                                    const copy = { ...prev };
                                                                    delete copy[slotKey];
                                                                    return copy;
                                                                });
                                                            }}
                                                        />
                                                    </div>
                                                    <div className="flex items-center gap-1 text-xs font-medium text-zinc-400 bg-surface-base rounded-[8px] px-2 py-1 border border-border-subtle">
                                                        <span className="text-[11px] font-medium text-zinc-400">Reps</span>
                                                        <input
                                                            type="text"
                                                            className="w-12 bg-transparent text-center font-mono text-xs font-semibold tabular-nums text-white outline-none"
                                                            value={slot.reps || ''}
                                                            placeholder="8-12"
                                                            onChange={(e) => handleUpdateSlot(currentDay.id, idx, 'reps', e.target.value)}
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Bottom line: Exercise Name */}
                                            <button
                                                type="button"
                                                onClick={() => setPickingForSlot({ dayId: currentDay.id, slotIdx: idx })}
                                                className="mt-2 flex w-full items-center justify-between gap-2 rounded-[8px] bg-surface-elevated/60 border border-border-subtle/70 px-2.5 py-2 text-left text-[13px] font-medium transition-colors hover:border-border-strong hover:bg-surface-elevated"
                                            >
                                                <span className={slot.exerciseId ? 'text-zinc-100 truncate' : 'text-primary-400 truncate'}>
                                                    {exName}
                                                </span>
                                                <Icon name="ChevronRight" size={14} strokeWidth={1.75} className="text-zinc-400 shrink-0" />
                                            </button>
                                        </div>
                                    </div>

                                    {/* Right: Reorder & Delete Slot Buttons */}
                                    <div className="flex items-center gap-0.5 shrink-0">
                                        {idx > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => handleMoveSlot(currentDay.id, idx, -1)}
                                                aria-label={pickLang(lang, { es: 'Subir ejercicio', en: 'Move slot up' })}
                                                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-zinc-400 hover:text-white hover:bg-surface-elevated transition-colors"
                                            >
                                                <Icon name="ChevronUp" size={15} strokeWidth={1.75} />
                                            </button>
                                        )}
                                        {idx < (currentDay.slots || []).length - 1 && (
                                            <button
                                                type="button"
                                                onClick={() => handleMoveSlot(currentDay.id, idx, 1)}
                                                aria-label={pickLang(lang, { es: 'Bajar ejercicio', en: 'Move slot down' })}
                                                className="flex h-8 w-8 items-center justify-center rounded-[8px] text-zinc-400 hover:text-white hover:bg-surface-elevated transition-colors"
                                            >
                                                <Icon name="ChevronDown" size={15} strokeWidth={1.75} />
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => handleRemoveSlot(currentDay.id, idx)}
                                            className="flex h-8 w-8 items-center justify-center rounded-[8px] text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                                            aria-label={t.delete}
                                            title={t.delete}
                                        >
                                            <Icon name="Trash2" size={15} strokeWidth={1.75} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}

                        <button
                            type="button"
                            data-testid="add-slot-inline-btn"
                            onClick={() => handleAddSlot(currentDay.id)}
                            className="w-full rounded-[10px] border border-dashed border-border-strong bg-surface-raised/40 py-3 px-4 text-xs font-medium text-zinc-200 hover:text-white hover:border-primary-500/50 hover:bg-surface-raised/80 active:scale-[0.99] transition-colors flex items-center justify-center gap-2"
                            aria-label={t.addSlot || 'Add exercise'}
                        >
                            <Icon name="Plus" size={15} strokeWidth={1.75} className="text-primary-400" />
                            <span>{t.addSlot || pickLang(lang, { es: 'Añadir ejercicio', en: 'Add exercise' })}</span>
                        </button>
                    </>
                )}
            </div>

            {/* Bottom Primary CTA Button */}
            <div className="shrink-0 border-t border-border-subtle bg-surface-app/95 backdrop-blur-md p-4 pb-safe">
                <button
                    type="button"
                    onClick={() => {
                        if (isEditingActiveRoutine) {
                            flushSave();
                            onBack();
                        } else {
                            flushSave();
                            handleValidateAndOpenStartModal();
                        }
                    }}
                    className="w-full min-h-[48px] rounded-[10px] bg-primary-500 text-zinc-950 font-semibold py-3 hover:bg-primary-400 active:scale-[0.99] transition-colors text-sm"
                >
                    {isEditingActiveRoutine
                        ? pickLang(lang, { es: 'Guardar rutina', en: 'Save routine' })
                        : pickLang(lang, { es: 'Crear mesociclo', en: 'Create mesocycle' })}
                </button>
            </div>
        </div>
    );
};
