// T2: ExercisesView state, effects and handlers, moved verbatim from
// views/ExercisesView.tsx (the view is now an orchestrator).
import { useState, useMemo, useDeferredValue, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { useStore } from '../../lib/store';
import { TRANSLATIONS } from '../../constants';
import { Icon } from '../../components/ui/Icon';
import { MuscleGroup, ExerciseDef, VolumeCountingMode, EquipmentType } from '../../types';
import { getTranslated } from '../../utils';
import { pickLang } from '../../utils/i18n';
import { ALL_EQUIPMENT_TYPES, getEquipmentLabel, inferExerciseEquipment } from '../../utils/equipment';
import { getExerciseByIdMap, matchesExerciseQuery, mergeExercises, suggestDuplicatePairs, unmergeExercise } from '../../utils/exerciseLibrary';
import { triggerHaptic } from '../../utils/audio';
import { statsCache } from '../../services/statsCache';
import { analyzeExerciseReferences, archiveExercise, unarchiveExercise, deleteCustomExercise, isBuiltInExercise, executeExerciseReplacement, ExerciseReferenceReport } from '../../services/exerciseReferenceService';
import { MuscleTag } from '../../components/ui/MuscleTag';
import { resolveMuscleLabel } from '../../utils/muscle';

export interface ExercisesViewProps {
    onBack: () => void;
}

export const useExercisesViewState = ({ onBack }: ExercisesViewProps) => {
    const { exercises, setExercises, lang, program, setProgram, personalTemplates, setPersonalTemplates } = useApp();
    const activeMeso = useStore(state => state.activeMeso);
    const setActiveMeso = useStore(state => state.setActiveMeso);
    const t = TRANSLATIONS[lang];
    const ev = t.exercisesView;

    const [mode, setMode] = useState<'list' | 'create'>('list');
    const [searchQuery, setSearchQuery] = useState('');
    const deferredSearchQuery = useDeferredValue(searchQuery);
    const [selectedMuscle, setSelectedMuscle] = useState<MuscleGroup | 'ALL'>('ALL');
    const [selectedEquipment, setSelectedEquipment] = useState<EquipmentType | 'ALL'>('ALL');
    const [filterCategory, setFilterCategory] = useState<'all' | 'custom' | 'archived'>('all');

    // Detail Modal State
    const [detailEx, setDetailEx] = useState<ExerciseDef | null>(null);
    const [detailInitialTab, setDetailInitialTab] = useState<'guide' | 'edit' | 'history'>('guide');
    const openDetail = useCallback((ex: ExerciseDef, tab: 'guide' | 'edit' | 'history' = 'guide') => {
        setDetailInitialTab(tab);
        setDetailEx(ex);
    }, []);

    // Delete / Archive / Replace Modal State
    const [pendingDeleteReport, setPendingDeleteReport] = useState<ExerciseReferenceReport | null>(null);
    const [unreferencedDeleteId, setUnreferencedDeleteId] = useState<string | null>(null);
    const [replacingExerciseId, setReplacingExerciseId] = useState<string | null>(null);
    const [pendingReplacementCandidate, setPendingReplacementCandidate] = useState<ExerciseDef | null>(null);

    // Merge State (Q14): mergingExerciseId is the duplicate that folds into
    // mergeCandidate. Logs are never rewritten; reads resolve through the
    // pointer and caches are invalidated so charts recompute.
    const [mergingExerciseId, setMergingExerciseId] = useState<string | null>(null);
    const [mergeCandidate, setMergeCandidate] = useState<ExerciseDef | null>(null);

    // Create State
    const [newName, setNewName] = useState('');
    const [newMuscle, setNewMuscle] = useState<MuscleGroup>('CHEST');
    const [newEquipment, setNewEquipment] = useState<EquipmentType>('machine');
    const [newIsBodyweight, setNewIsBodyweight] = useState<boolean>(false);
    const [newVolumeCountingMode, setNewVolumeCountingMode] = useState<VolumeCountingMode>('total');

    const handleCreate = () => {
        if (!newName.trim()) return;
        const resolvedEquipment: EquipmentType = newIsBodyweight && newEquipment !== 'bodyweight_loadable'
            ? 'bodyweight'
            : newEquipment;
        const newEx: ExerciseDef = {
            id: `custom_${Date.now()}`,
            name: newName.trim(),
            muscle: newMuscle,
            equipment: resolvedEquipment,
            isBodyweight: newIsBodyweight,
            volumeCountingMode: newVolumeCountingMode,
            isCustom: true,
        };
        setExercises(prev => [...prev, newEx]);
        setMode('list');
        setNewName('');
        setNewEquipment('machine');
        setNewIsBodyweight(false);
        triggerHaptic('success');
    };

    const handleInitiateDelete = useCallback((ex: ExerciseDef) => {
        if (isBuiltInExercise(ex.id, exercises)) {
            return;
        }

        const report = analyzeExerciseReferences(ex.id, {
            exercises,
            program,
            activeMeso,
            personalTemplates,
        });

        if (report.totalReferences > 0) {
            setPendingDeleteReport(report);
        } else {
            setUnreferencedDeleteId(ex.id);
        }
    }, [exercises, program, activeMeso, personalTemplates]);

    const handleConfirmPermanentDelete = () => {
        if (!unreferencedDeleteId) return;
        const result = deleteCustomExercise(exercises, unreferencedDeleteId);
        if (result.success) {
            setExercises(result.updatedExercises);
            triggerHaptic('medium');
        }
        setUnreferencedDeleteId(null);
    };

    const handleArchiveFromReport = (exId: string) => {
        setExercises(prev => archiveExercise(prev, exId));
        setPendingDeleteReport(null);
        triggerHaptic('medium');
    };

    const handleStartReplaceFlow = (exId: string) => {
        setReplacingExerciseId(exId);
        setPendingDeleteReport(null);
    };

    const handleExecuteReplacement = (oldExId: string, newExId: string) => {
        const result = executeExerciseReplacement({
            oldExerciseId: oldExId,
            newExerciseId: newExId,
            deleteOldExercise: true,
            exercises,
            program,
            activeMeso,
            personalTemplates,
        });

        setExercises(result.updatedExercises);
        setProgram(result.updatedProgram);
        if (result.updatedActiveMeso) {
            setActiveMeso(result.updatedActiveMeso);
        }
        setPersonalTemplates(result.updatedPersonalTemplates);

        setPendingReplacementCandidate(null);
        setReplacingExerciseId(null);
        triggerHaptic('success');
    };

    const handleUnarchive = useCallback((exId: string) => {
        setExercises(prev => unarchiveExercise(prev, exId));
        triggerHaptic('success');
    }, [setExercises]);

    const handleStartMerge = useCallback((exId: string) => {
        setMergingExerciseId(exId);
        setMergeCandidate(null);
    }, []);

    const handleCancelMerge = () => {
        setMergingExerciseId(null);
        setMergeCandidate(null);
    };

    const handleConfirmMerge = () => {
        if (!mergingExerciseId || !mergeCandidate) return;
        setExercises(prev => mergeExercises(prev, mergingExerciseId, mergeCandidate.id));
        void statsCache.invalidateChartCache();
        setMergingExerciseId(null);
        setMergeCandidate(null);
        triggerHaptic('success');
    };

    const handleUnmerge = useCallback((exId: string) => {
        setExercises(prev => unmergeExercise(prev, exId));
        void statsCache.invalidateChartCache();
        triggerHaptic('success');
    }, [setExercises]);

    const duplicateSuggestions = useMemo(
        () => suggestDuplicatePairs(exercises).slice(0, 3),
        [exercises],
    );

    const exerciseById = useMemo(() => getExerciseByIdMap(exercises), [exercises]);

    const filteredExercises = useMemo(() => {
        const qTrimmed = deferredSearchQuery.trim();
        return exercises
            .filter(ex => {
                if (filterCategory === 'custom') {
                    return !isBuiltInExercise(ex.id, exercises);
                }
                if (filterCategory === 'archived') {
                    return !!ex.archived;
                }
                // 'all' includes active exercises (not archived by default, unless searching)
                if (!qTrimmed && ex.archived) {
                    return false;
                }
                return true;
            })
            .filter(ex => {
                if (selectedMuscle !== 'ALL' && ex.muscle !== selectedMuscle) {
                    return false;
                }
                if (selectedEquipment !== 'ALL' && inferExerciseEquipment(ex) !== selectedEquipment) {
                    return false;
                }
                // Accent-insensitive search across names in both languages plus
                // library aliases (Q14).
                return matchesExerciseQuery(ex, deferredSearchQuery);
            })
            .sort((a, b) => {
                const na = getTranslated(a.name, lang);
                const nb = getTranslated(b.name, lang);
                return na.localeCompare(nb);
            });
    }, [exercises, filterCategory, selectedMuscle, selectedEquipment, deferredSearchQuery, lang]);

    const Row = useCallback((_index: number, ex: ExerciseDef) => {
        const isBuiltIn = isBuiltInExercise(ex.id, exercises);
        const isArchived = !!ex.archived;
        const isMerged = !!ex.mergedInto;
        const mergeTargetName = isMerged
            ? getTranslated(exerciseById.get(String(ex.mergedInto))?.name ?? ex.mergedInto ?? '', lang)
            : '';

        return (
            <div className="px-4 py-1.5" key={ex.id}>
                <div className="w-full rounded-[12px] border border-border-subtle bg-surface-raised hover:border-border-strong px-4 py-3 flex items-center justify-between transition-colors">
                    {/* Main card button (no nested buttons inside!) */}
                    <button
                        type="button"
                        onClick={() => openDetail(ex, 'guide')}
                        className="flex-1 min-w-0 text-left pr-2 flex flex-col justify-center focus:outline-none"
                        aria-label={pickLang(lang, { es: `Detalles de ${getTranslated(ex.name, lang)}`, en: `Details of ${getTranslated(ex.name, lang)}` })}
                    >
                        {/* Top of row: MuscleTag + badges */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <MuscleTag label={resolveMuscleLabel(ex.muscle, lang)} muscle={ex.muscle} />
                            {ex.isBodyweight && (
                                <span className="inline-flex items-center rounded-[6px] border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[11px] font-medium text-sky-300">
                                    BW
                                </span>
                            )}
                            {!isBuiltIn && !isArchived && (
                                <span className="inline-flex items-center rounded-[6px] border border-primary-500/30 bg-primary-500/12 px-2 py-0.5 text-[11px] font-medium text-primary-400">
                                    {ev.badgeCustom}
                                </span>
                            )}
                            {isArchived && (
                                <span className="inline-flex items-center rounded-[6px] border border-amber-500/30 bg-amber-500/12 px-2 py-0.5 text-[11px] font-medium text-amber-400">
                                    {ev.badgeArchived}
                                </span>
                            )}
                            {isMerged && (
                                <span
                                    className="inline-flex items-center rounded-[6px] border border-border-subtle bg-surface-elevated px-2 py-0.5 text-[11px] font-medium text-secondary"
                                    title={t.merge.mergedInto.replace('{target}', String(mergeTargetName))}
                                >
                                    {t.merge.badge}
                                </span>
                            )}
                        </div>

                        {/* Below tag: exercise title + subtle equipment/counting mode subtitle */}
                        <div className="mt-1 min-w-0">
                            <div className="font-semibold text-[15px] text-[rgb(var(--text-primary))] truncate">
                                {getTranslated(ex.name, lang)}
                            </div>
                            <div className="text-xs font-normal text-muted mt-0.5 truncate">
                                {getEquipmentLabel(inferExerciseEquipment(ex), lang)}
                                {ex.volumeCountingMode === 'per_side' ? ` · ${ev.countPerSide} (×2)` : ''}
                            </div>
                        </div>
                    </button>

                    {/* Action buttons (Cleanly adjacent, NOT nested) */}
                    <div className="flex items-center gap-1 shrink-0">
                        {isArchived ? (
                            <button
                                type="button"
                                onClick={() => handleUnarchive(ex.id)}
                                className="flex h-9 w-9 items-center justify-center text-secondary hover:text-primary-400 transition-colors rounded-[8px] hover:bg-surface-elevated"
                                title={ev.unarchive}
                                aria-label={ev.unarchive}
                            >
                                <Icon name="ArchiveRestore" size={16} strokeWidth={1.75} />
                            </button>
                        ) : null}

                        {!isBuiltIn && (
                            <button
                                type="button"
                                onClick={() => handleInitiateDelete(ex)}
                                className="flex h-9 w-9 items-center justify-center text-secondary hover:text-red-400 transition-colors rounded-[8px] hover:bg-red-950/30"
                                title={ev.deleteArchive}
                                aria-label={ev.deleteEx}
                            >
                                <Icon name="Trash2" size={16} strokeWidth={1.75} />
                            </button>
                        )}

                        {isMerged ? (
                            <button
                                type="button"
                                onClick={() => handleUnmerge(ex.id)}
                                className="flex h-9 w-9 items-center justify-center text-secondary hover:text-[rgb(var(--text-primary))] transition-colors rounded-[8px] hover:bg-surface-elevated"
                                title={t.merge.unmerge}
                                aria-label={`${t.merge.unmerge}: ${getTranslated(ex.name, lang)}`}
                            >
                                <Icon name="Unlink" size={16} strokeWidth={1.75} />
                            </button>
                        ) : !isArchived ? (
                            <button
                                type="button"
                                onClick={() => handleStartMerge(ex.id)}
                                className="flex h-9 w-9 items-center justify-center text-secondary hover:text-[rgb(var(--text-primary))] transition-colors rounded-[8px] hover:bg-surface-elevated"
                                title={t.merge.button}
                                aria-label={`${t.merge.button}: ${getTranslated(ex.name, lang)}`}
                            >
                                <Icon name="Link" size={16} strokeWidth={1.75} />
                            </button>
                        ) : null}

                        <button
                            type="button"
                            data-testid={`edit-exercise-btn-${ex.id}`}
                            onClick={(e) => {
                                e.stopPropagation();
                                openDetail(ex, 'edit');
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-[8px] text-secondary hover:bg-surface-elevated hover:text-[rgb(var(--text-primary))] transition-colors"
                            title={pickLang(lang, { es: 'Editar ejercicio', en: 'Edit exercise' })}
                            aria-label={`${pickLang(lang, { es: 'Editar', en: 'Edit' })}: ${getTranslated(ex.name, lang)}`}
                        >
                            <Icon name="Pencil" size={16} strokeWidth={1.75} />
                        </button>

                        <button
                            type="button"
                            onClick={() => openDetail(ex, 'guide')}
                            className="flex h-9 w-9 items-center justify-center text-secondary hover:text-[rgb(var(--text-primary))] rounded-[8px] hover:bg-surface-elevated transition-colors"
                            aria-label={pickLang(lang, { es: 'Ver detalles', en: 'View details' })}
                        >
                            <Icon name="ChevronRight" size={16} strokeWidth={1.75} />
                        </button>
                    </div>
                </div>
            </div>
        );
    }, [exercises, exerciseById, lang, t, ev, openDetail, handleUnarchive, handleInitiateDelete, handleUnmerge, handleStartMerge]);

    return {
        exerciseById,
        onBack,
        exercises,
        setExercises,
        lang,
        program,
        setProgram,
        personalTemplates,
        setPersonalTemplates,
        activeMeso,
        setActiveMeso,
        t,
        ev,
        mode,
        setMode,
        searchQuery,
        setSearchQuery,
        selectedMuscle,
        setSelectedMuscle,
        selectedEquipment,
        setSelectedEquipment,
        equipmentTypes: ALL_EQUIPMENT_TYPES,
        filterCategory,
        setFilterCategory,
        detailEx,
        setDetailEx,
        detailInitialTab,
        openDetail,
        pendingDeleteReport,
        setPendingDeleteReport,
        unreferencedDeleteId,
        setUnreferencedDeleteId,
        replacingExerciseId,
        setReplacingExerciseId,
        pendingReplacementCandidate,
        setPendingReplacementCandidate,
        mergingExerciseId,
        setMergingExerciseId,
        mergeCandidate,
        setMergeCandidate,
        newName,
        setNewName,
        newMuscle,
        setNewMuscle,
        newEquipment,
        setNewEquipment,
        newIsBodyweight,
        setNewIsBodyweight,
        newVolumeCountingMode,
        setNewVolumeCountingMode,
        handleCreate,
        handleInitiateDelete,
        handleConfirmPermanentDelete,
        handleArchiveFromReport,
        handleStartReplaceFlow,
        handleExecuteReplacement,
        handleUnarchive,
        handleStartMerge,
        handleCancelMerge,
        handleConfirmMerge,
        handleUnmerge,
        duplicateSuggestions,
        filteredExercises,
        Row,
    };
};

export type ExercisesViewState = ReturnType<typeof useExercisesViewState>;
