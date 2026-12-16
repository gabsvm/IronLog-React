// U5: SetRow standard gym / cardio mode, moved verbatim from components/workout/SetRow.tsx.
import React, { useState, useRef, useCallback } from 'react';
import { Icon } from '../../ui/Icon';
import { pickLang } from '../../../utils/i18n';
import { SetRowActionMenu } from './SetRowActionMenu';
import type { SetRowState } from './useSetRowState';

export const SetRowStandard: React.FC<{ state: SetRowState }> = ({ state }) => {
    const {
        set,
        exInstanceId,
        onUpdate,
        onChangeType,
        lang,
        showRIR,
        t,
        isDone,
        isSkipped,
        isNextSet,
        setType,
        effectiveBadgeLabel,
        storedWeight,
        localWeight,
        setLocalWeight,
        localReps,
        setLocalReps,
        localRpe,
        setLocalRpe,
        activeFieldRef,
        weightRef,
        repsRef,
        scheduleCommit,
        handleToggleComplete,
        handleWeightKeyDown,
        handleWeightBlur,
        handleBlur,
        onSwipeTouchStart,
        onSwipeTouchMove,
        onSwipeTouchEnd,
        handleRowClick,
        weightPlaceholder,
        repsPlaceholder,
        predictiveTarget,
        prescriptionHint,
        prevText,
        badgeAriaLabel,
        completeSetAriaLabel,
        SwipeOverlay,
        onAddSet,
        onDeleteSet,
        onModifySets,
    } = state;

    const [menuOpen, setMenuOpen] = useState(false);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const handleCloseMenu = useCallback(() => setMenuOpen(false), []);

    return (
        <div
            id={`set-row-${set.id}`}
            onTouchStart={onSwipeTouchStart}
            onTouchMove={onSwipeTouchMove}
            onTouchEnd={onSwipeTouchEnd}
            onClick={handleRowClick}
            className={`relative transition-colors ${isSkipped ? 'opacity-55' : ''} ${
                isNextSet && !isDone && !isSkipped ? 'bg-surface-elevated/55' : ''
            }`}
            data-testid={isSkipped ? `set-skipped-${set.id}` : undefined}
        >
            {isNextSet && !isDone && !isSkipped && (
                <span
                    aria-hidden="true"
                    data-testid="active-set-strata"
                    className="pointer-events-none absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-primary-500"
                />
            )}
            {SwipeOverlay}
            {/* Target text rendered before weight input for accessibility & unit tests */}
            {prescriptionHint && (
                <span data-testid="set-target" className="sr-only text-[11px]">
                    {prescriptionHint}
                </span>
            )}
            {prevText && prevText !== '—' && (
                <span className="sr-only">{prevText}</span>
            )}
            <div
                className={`grid ${
                    showRIR
                        ? 'grid-cols-[32px_1fr_1fr_44px_44px]'
                        : 'grid-cols-[32px_1fr_1fr_44px]'
                } items-center gap-3 px-4 py-2 transition-colors`}
            >
                {/* Left cell (32px): Per-Set ⋮ Menu Button + Set Type Indicator */}
                <div className="relative flex justify-center">
                    <button
                        ref={buttonRef}
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            setMenuOpen((prev) => !prev);
                        }}
                        className="relative flex h-8 w-7 items-center justify-center rounded-[6px] text-zinc-400 hover:bg-surface-elevated hover:text-white transition-colors"
                        aria-label={badgeAriaLabel}
                    >
                        {setType === 'regular' ? (
                            <Icon name="MoreVertical" size={16} />
                        ) : (
                            <span
                                className={`flex items-center gap-0.5 text-[11px] font-bold ${
                                    setType === 'myorep'
                                        ? 'text-purple-300'
                                        : setType === 'myorep_match' || setType === 'cluster'
                                            ? 'text-emerald-300'
                                            : setType === 'drop'
                                                ? 'text-amber-300'
                                                : setType === 'lengthened_partials'
                                                    ? 'text-sky-300'
                                                    : 'text-primary-400'
                                }`}
                            >
                                <span>{effectiveBadgeLabel}</span>
                                <span className="text-[9px] text-zinc-500 leading-none">⋮</span>
                            </span>
                        )}
                    </button>

                    {menuOpen && (
                        <SetRowActionMenu
                            isOpen={true}
                            onClose={handleCloseMenu}
                            anchorRef={buttonRef}
                            set={set}
                            exInstanceId={exInstanceId}
                            lang={lang}
                            onUpdate={onUpdate}
                            onChangeType={onChangeType}
                            onAddSetBelow={
                                onAddSet
                                    ? () => onAddSet(exInstanceId)
                                    : onModifySets
                                    ? () => onModifySets(exInstanceId, 1)
                                    : undefined
                            }
                            onDeleteSet={
                                onDeleteSet
                                    ? () => onDeleteSet(exInstanceId, set.id)
                                    : onModifySets
                                    ? () => onModifySets(exInstanceId, -1)
                                    : undefined
                            }
                        />
                    )}
                </div>

                {/* Weight Input Box */}
                <div>
                    <input
                        ref={weightRef}
                        type="number"
                        inputMode="decimal"
                        disabled={isSkipped}
                        className={`h-10 w-full rounded-[8px] border text-center text-[15px] outline-none tabular-nums transition-colors ${
                            isSkipped
                                ? 'border-dashed border-zinc-700 bg-transparent font-medium text-zinc-500'
                                : isDone
                                    ? 'border-transparent bg-transparent font-medium text-muted'
                                    : isNextSet
                                        ? 'bg-surface-app border-border-strong font-semibold text-[rgb(var(--text-primary))] placeholder:text-muted focus:border-primary-500'
                                        : 'bg-surface-base border-border-subtle font-medium text-[rgb(var(--text-primary))] placeholder:text-muted focus:border-primary-500'
                        }`}
                        placeholder={isSkipped ? pickLang(lang, { es: 'Saltada', en: 'Skipped' }) : weightPlaceholder}
                        aria-label={t.weight}
                        value={isSkipped ? '' : localWeight}
                        onChange={(e) => {
                            setLocalWeight(e.target.value);
                            scheduleCommit('weight', storedWeight(e.target.value), 180);
                        }}
                        onKeyDown={handleWeightKeyDown}
                        onBlur={() => handleWeightBlur(localWeight)}
                        onFocus={() => {
                            activeFieldRef.current = 'weight';
                        }}
                        enterKeyHint="next"
                    />
                </div>

                {/* Reps Input Box */}
                <div>
                    <input
                        ref={repsRef}
                        type="number"
                        inputMode="numeric"
                        disabled={isSkipped}
                        className={`h-10 w-full rounded-[8px] border text-center text-[15px] outline-none tabular-nums transition-colors ${
                            isSkipped
                                ? 'border-dashed border-zinc-700 bg-transparent font-medium text-zinc-500'
                                : isDone
                                    ? 'border-transparent bg-transparent font-medium text-muted'
                                    : isNextSet
                                        ? 'bg-surface-app border-border-strong font-semibold text-[rgb(var(--text-primary))] placeholder:text-muted focus:border-primary-500'
                                        : 'bg-surface-base border-border-subtle font-medium text-[rgb(var(--text-primary))] placeholder:text-muted focus:border-primary-500'
                        }`}
                        placeholder={isSkipped ? '—' : repsPlaceholder}
                        aria-label={t.reps}
                        value={isSkipped ? '' : localReps}
                        onChange={(e) => {
                            setLocalReps(e.target.value);
                            scheduleCommit('reps', e.target.value, 180);
                        }}
                        onBlur={() => handleBlur('reps', localReps)}
                        onFocus={() => {
                            activeFieldRef.current = 'reps';
                        }}
                        enterKeyHint="done"
                    />
                </div>

                {/* Optional RIR Input Box */}
                {showRIR && (
                    <div>
                        <input
                            type="number"
                            inputMode="decimal"
                            disabled={isSkipped}
                            className={`h-10 w-full rounded-[8px] border text-center text-[15px] outline-none tabular-nums transition-colors ${
                                isSkipped
                                    ? 'border-dashed border-zinc-700 bg-transparent font-medium text-zinc-500'
                                    : isDone
                                        ? 'border-transparent bg-transparent font-medium text-muted'
                                        : isNextSet
                                            ? 'bg-surface-app border-border-strong font-semibold text-[rgb(var(--text-primary))] placeholder:text-muted focus:border-primary-500'
                                            : 'bg-surface-base border-border-subtle font-medium text-[rgb(var(--text-primary))] placeholder:text-muted focus:border-primary-500'
                            }`}
                            placeholder={isSkipped ? '—' : 'RIR'}
                            aria-label="RIR"
                            value={isSkipped ? '' : localRpe}
                            onChange={(e) => {
                                setLocalRpe(e.target.value);
                                scheduleCommit('rpe', e.target.value, 180);
                            }}
                            onBlur={() => handleBlur('rpe', localRpe)}
                            enterKeyHint="done"
                        />
                    </div>
                )}

                {/* Right cell (44px): Checkbox for LOG or Skip dash */}
                <div className="flex justify-center">
                    <button
                        type="button"
                        onClick={(e) => {
                            if (isSkipped) {
                                e.stopPropagation();
                                onUpdate(exInstanceId, set.id, 'skipped', false);
                            } else {
                                handleToggleComplete();
                            }
                        }}
                        className={`relative flex h-6 w-6 items-center justify-center rounded-[6px] border-[1.5px] transition-colors active:scale-[0.98] after:absolute after:-inset-2 after:content-[''] ${
                            isSkipped
                                ? 'border-zinc-600 bg-zinc-800 text-zinc-400'
                                : isDone
                                    ? 'bg-primary-500 border-primary-500 text-zinc-950'
                                    : 'border-zinc-600 bg-transparent hover:border-zinc-400'
                        }`}
                        aria-pressed={Boolean(isDone)}
                        aria-label={isSkipped ? pickLang(lang, { es: 'Restaurar serie', en: 'Restore set' }) : completeSetAriaLabel}
                    >
                        {isSkipped ? (
                            <Icon name="Minus" size={13} strokeWidth={2.5} />
                        ) : isDone ? (
                            <Icon name="Check" size={14} strokeWidth={2.75} />
                        ) : null}
                    </button>
                </div>
            </div>
            {(predictiveTarget || set.limitingSide) && !isDone && !isSkipped && (
                <div className="px-3 pb-2 -mt-1 flex items-center justify-end gap-1.5 flex-wrap">
                    {set.limitingSide && (
                        <button
                            type="button"
                            data-testid="unilateral-side-toggle"
                            onClick={(e) => {
                                e.stopPropagation();
                                const nextSide = set.limitingSide === 'L' ? 'R' : undefined;
                                onUpdate(exInstanceId, set.id, 'limitingSide', nextSide);
                            }}
                            className="inline-flex items-center gap-1 rounded-[4px] border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[11px] font-bold text-zinc-200 hover:text-white"
                        >
                            {pickLang(lang, { es: `Lado: ${set.limitingSide}`, en: `Side: ${set.limitingSide}` })}
                        </button>
                    )}
                    {predictiveTarget && (
                        <div data-testid="predictive-match-pill" className="inline-flex items-center gap-1">
                            <span className="inline-flex items-center gap-1 rounded-[4px] border border-primary-500/35 bg-primary-500/12 px-2 py-0.5 text-[11px] font-bold text-primary-300 tabular-nums">
                                {predictiveTarget.mode === 'rir'
                                    ? pickLang(lang, { es: `Objetivo ajustado: ${predictiveTarget.targetRir} RIR`, en: `Matched target: ${predictiveTarget.targetRir} RIR` })
                                    : pickLang(lang, { es: `Objetivo recalculado: ${predictiveTarget.targetReps} reps`, en: `Predictive target: ${predictiveTarget.targetReps} reps` })}
                            </span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};
