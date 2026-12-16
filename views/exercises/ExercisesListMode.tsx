// T2: library list mode (search, filters, list), moved from views/ExercisesView.tsx.
import React from 'react';
import { Virtuoso } from 'react-virtuoso';
import { TRANSLATIONS, MUSCLE_GROUPS } from '../../constants';
import { Icon } from '../../components/ui/Icon';
import { getTranslated } from '../../utils';
import { pickLang } from '../../utils/i18n';
import type { ExercisesViewState } from './useExercisesViewState';

export const ExercisesListMode: React.FC<{ state: ExercisesViewState }> = ({ state }) => {
    const { exerciseById, lang, t, ev, searchQuery, setSearchQuery, selectedMuscle, setSelectedMuscle, selectedEquipment, setSelectedEquipment, equipmentTypes, filterCategory, setFilterCategory, setMergingExerciseId, setMergeCandidate, duplicateSuggestions, filteredExercises, Row } = state;
    return (
        <>
            <div className="flex flex-1 min-h-0 flex-col relative">
                {/* Controls: Search and Filter Chips */}
                <div className="sticky top-0 z-20 shrink-0 space-y-3 border-b border-border-subtle bg-surface-base/95 p-4 backdrop-blur-md">
                    {/* Search input */}
                    <div className="relative">
                        <Icon name="Search" size={16} strokeWidth={1.75} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            placeholder={ev.searchPh}
                            className="h-10 w-full rounded-[8px] bg-surface-raised border border-border-subtle pl-10 pr-9 text-sm text-[rgb(var(--text-primary))] placeholder-muted focus:border-primary-500 outline-none font-normal transition-colors"
                        />
                        {searchQuery && (
                            <button
                                onClick={() => setSearchQuery('')}
                                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-[6px] text-muted hover:text-[rgb(var(--text-primary))] transition-colors"
                                aria-label={pickLang(lang, { es: 'Limpiar búsqueda', en: 'Clear search' })}
                            >
                                <Icon name="X" size={14} strokeWidth={1.75} />
                            </button>
                        )}
                    </div>

                    {/* Category filter tabs */}
                    <div className="grid grid-cols-3 gap-1 rounded-[8px] border border-border-subtle bg-surface-raised p-1">
                        {(['all', 'custom', 'archived'] as const).map(cat => (
                            <button
                                key={cat}
                                onClick={() => setFilterCategory(cat)}
                                className={`rounded-[6px] py-1.5 text-xs font-medium transition-colors ${
                                    filterCategory === cat
                                        ? 'border border-border-strong bg-surface-elevated text-[rgb(var(--text-primary))]'
                                        : 'text-muted hover:text-[rgb(var(--text-primary))]'
                                }`}
                            >
                                {cat === 'all'
                                    ? ev.filterAll
                                    : cat === 'custom'
                                    ? ev.filterCustom
                                    : ev.filterArchived}
                            </button>
                        ))}
                    </div>

                    {/* Muscle filter horizontal scroll */}
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                        <button
                            onClick={() => setSelectedMuscle('ALL')}
                            className={`shrink-0 whitespace-nowrap rounded-[6px] px-3 py-1.5 text-xs transition-colors ${
                                selectedMuscle === 'ALL'
                                    ? 'bg-primary-500 text-zinc-950 font-semibold'
                                    : 'bg-surface-raised border border-border-subtle text-secondary font-medium hover:text-[rgb(var(--text-primary))]'
                            }`}
                        >
                            {ev.allMuscles}
                        </button>
                        {Object.values(MUSCLE_GROUPS).map(m => (
                            <button
                                onClick={() => setSelectedMuscle(m)}
                                className={`shrink-0 whitespace-nowrap rounded-[6px] px-3 py-1.5 text-xs transition-colors ${
                                    selectedMuscle === m
                                        ? 'bg-primary-500 text-zinc-950 font-semibold'
                                        : 'bg-surface-raised border border-border-subtle text-secondary font-medium hover:text-[rgb(var(--text-primary))]'
                                }`}
                                key={m}
                            >
                                {TRANSLATIONS[lang].muscle[m]}
                            </button>
                        ))}
                    </div>

                    {/* Equipment filter chips (9 RP types) */}
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar py-0.5" data-testid="exercises-equipment-chips">
                        <button
                            type="button"
                            onClick={() => setSelectedEquipment('ALL')}
                            className={`shrink-0 whitespace-nowrap rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                                selectedEquipment === 'ALL'
                                    ? 'border border-border-strong bg-surface-elevated text-[rgb(var(--text-primary))]'
                                    : 'bg-surface-raised border border-border-subtle text-muted hover:text-[rgb(var(--text-primary))]'
                            }`}
                        >
                            {pickLang(lang, { es: 'Todo equipo', en: 'All types' })}
                        </button>
                        {equipmentTypes.map(eq => (
                            <button
                                key={eq.id}
                                type="button"
                                onClick={() => setSelectedEquipment(eq.id)}
                                className={`shrink-0 whitespace-nowrap rounded-[6px] px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                                    selectedEquipment === eq.id
                                        ? 'border border-border-strong bg-surface-elevated text-[rgb(var(--text-primary))]'
                                        : 'bg-surface-raised border border-border-subtle text-muted hover:text-[rgb(var(--text-primary))]'
                                }`}
                            >
                                {pickLang(lang, eq.label)}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Duplicate suggestions (Q14) */}
                {duplicateSuggestions.length > 0 && (
                    <div className="shrink-0 px-4 pt-3 space-y-2">
                        <p className="text-xs font-medium text-muted">
                            {t.merge.suggestionsTitle}
                        </p>
                        {duplicateSuggestions.map(s => {
                            const source = exerciseById.get(String(s.sourceId));
                            const target = exerciseById.get(String(s.targetId));
                            if (!source || !target) return null;
                            return (
                                <div
                                    key={`${s.sourceId}>${s.targetId}`}
                                    className="flex items-center justify-between gap-2 rounded-[12px] border border-border-subtle bg-surface-raised px-3.5 py-2.5"
                                >
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-xs font-medium text-[rgb(var(--text-primary))]">
                                            {getTranslated(source.name, lang)}
                                            <span className="mx-1 text-muted">→</span>
                                            {getTranslated(target.name, lang)}
                                        </p>
                                        <p className="text-[11.5px] text-muted">
                                            {s.reason === 'same-name' ? t.merge.reasonSameName : t.merge.reasonSharedAlias}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setMergingExerciseId(source.id);
                                            setMergeCandidate(target);
                                        }}
                                        className="shrink-0 rounded-[8px] border border-primary-500/35 bg-primary-500/10 px-3 py-1.5 text-xs font-medium text-primary-400 hover:bg-primary-500/20 transition-colors"
                                        aria-label={`${t.merge.confirmAction}: ${getTranslated(source.name, lang)} → ${getTranslated(target.name, lang)}`}
                                    >
                                        {t.merge.confirmAction}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* List */}
                <div className="relative flex-1 min-h-0">
                    {filteredExercises.length === 0 ? (
                        <div className="h-48 flex flex-col items-center justify-center text-center p-6 text-zinc-500">
                            <Icon name="Dumbbell" size={32} className="mb-2 opacity-40" />
                            <p className="text-sm font-bold text-zinc-400 uppercase tracking-tight">
                                {ev.noResults}
                            </p>
                        </div>
                    ) : (
                        <Virtuoso
                            style={{ height: '100%' }}
                            data={filteredExercises}
                            itemContent={Row}
                        />
                    )}
                </div>
            </div>
        </>
    );
};
