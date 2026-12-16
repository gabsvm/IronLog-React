import React, { Suspense } from 'react';
import { Icon } from '../components/ui/Icon';
import { Button } from '../components/ui/Button';
import { HomeRecapStrip } from './home/HomeRecapStrip';
import { resolveWeightUnit } from '../utils/units';
import { useHomeViewState, type HomeViewProps } from './home/useHomeViewState';
import { HomeEmptyState } from './home/HomeEmptyState';
import { HomeTopSection } from './home/HomeTopSection';
import { HomeWeekDayList } from './home/HomeWeekDayList';
import { pickLang } from '../utils/i18n';
import { getTranslated } from '../utils';

// S6: state lives in views/home/useHomeViewState; render blocks in views/home/.
export type { HomeViewProps } from './home/useHomeViewState';

const HomeMesosView = React.lazy(() => import('./home/HomeMesosView').then(m => ({ default: m.HomeMesosView })));

const GuidelinesModal = React.lazy(() => import('./home/GuidelinesModal').then(m => ({ default: m.GuidelinesModal })));
const ProgramBlockTransition = React.lazy(() => import('../components/programs/ProgramBlockTransition').then(m => ({ default: m.ProgramBlockTransition })));
const PlanActionsSheet = React.lazy(() => import('../components/home/PlanActionsSheet').then(m => ({ default: m.PlanActionsSheet })));
const HomeMesoSettingsModal = React.lazy(() => import('./home/HomeMesoSettingsModal').then(m => ({ default: m.HomeMesoSettingsModal })));
const ProgramHub = React.lazy(() => import('../components/programs/ProgramHub').then((module) => ({ default: module.ProgramHub })));
const TutorialOverlay = React.lazy(() => import('../components/ui/TutorialOverlay').then(m => ({ default: m.TutorialOverlay })));
const PaywallModal = React.lazy(() => import('../components/pro/PaywallModal').then(m => ({ default: m.PaywallModal })));
const ConfirmModal = React.lazy(() => import('../components/ui/ConfirmModal').then(m => ({ default: m.ConfirmModal })));
const TemplateSelector = React.lazy(() => import('./home/TemplateSelector').then(m => ({ default: m.TemplateSelector })));

export interface HomeViewPropsWithSubView extends HomeViewProps {
    initialSubView?: 'workout' | 'mesos' | 'templates';
}

export const HomeView: React.FC<HomeViewPropsWithSubView> = (props) => {
    const state = useHomeViewState(props);
    const { onEditProgram, onStartFreeSession, logs, lang, tutorialProgress, markTutorialSeen, config, activeMeso, t, h, checkPro, showPaywall, setShowPaywall, featureAttempted, showCompleteModal, setShowCompleteModal, showMesoSettings, setShowMesoSettings, showPlanActions, setShowPlanActions, showTemplateSelector, setShowTemplateSelector, handleOpenTemplateSelector, handleSelectTemplate, handleSelectProgram, handleCreateCustom, personalTemplates, globalTemplates, skipConfirmationId, setSkipConfirmationId, showGuidelines, setShowGuidelines, transitionBlock, showKongHub, setShowKongHub, closeTransition, currentGuidelineImages, currentGuideId, safeProgram, safeLogs, confirmSkip, handleFinishMeso, handleAdvanceToNextStage, nextStage, handleFinishWeek, homeTutorialSteps, selectedDayIdx, startSession, activeSession, uniqueDaysDone, handleSkipClick } = state;

    React.useEffect(() => {
        if (props.initialSubView === 'mesos' || props.initialSubView === 'workout') {
            setShowTemplateSelector(false);
        }
    }, [props.initialSubView, setShowTemplateSelector]);

    if (props.initialSubView === 'templates') {
        return (
            <div className="pb-28">
                <Suspense fallback={null}>
                    <TemplateSelector
                        inline
                        onClose={() => setShowTemplateSelector(false)}
                        onSelectTemplate={(tpl) => {
                            if (handleSelectTemplate(tpl) && typeof window !== 'undefined') {
                                window.dispatchEvent(new CustomEvent('gainslab:navigate', { detail: { view: 'home' } }));
                            }
                        }}
                        onSelectProgram={(programId) => {
                            handleSelectProgram(programId);
                            if (typeof window !== 'undefined') {
                                window.dispatchEvent(new CustomEvent('gainslab:navigate', { detail: { view: 'home' } }));
                            }
                        }}
                        onCreateCustom={handleCreateCustom}
                        checkPro={checkPro}
                        lang={lang}
                        t={t}
                        templates={[...personalTemplates, ...globalTemplates]}
                    />
                </Suspense>
                {showPaywall && (
                    <Suspense fallback={null}>
                        <PaywallModal onClose={() => setShowPaywall(false)} feature={featureAttempted} />
                    </Suspense>
                )}
            </div>
        );
    }

    if (!activeMeso) {
        return <HomeEmptyState state={state} />;
    }

    return (
        <div className="px-4 space-y-4 pb-28 pt-2">
            {props.initialSubView === 'mesos' ? (
                <Suspense fallback={null}>
                    <HomeMesosView state={state} />
                </Suspense>
            ) : (
                <>
                    <HomeTopSection state={state} />

                    {/* 3. Week day rows */}
                    <HomeWeekDayList state={state} />

                    {/* 4. Primary action for the selected day */}
                    {safeProgram[selectedDayIdx] && (
                        <div className="flex items-stretch gap-2">
                            <button
                                id="tut-up-next"
                                data-testid="home-train-action"
                                type="button"
                                onClick={() => startSession(selectedDayIdx)}
                                className="expressive-press flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-[10px] bg-primary-500 px-4 text-sm font-semibold text-zinc-950 transition-colors hover:bg-primary-400 active:scale-[0.98]"
                            >
                                <Icon name={activeSession && activeSession.mesoId === activeMeso.id && activeSession.dayIdx === selectedDayIdx ? 'Play' : uniqueDaysDone.has(selectedDayIdx) ? 'Repeat' : 'ArrowRight'} size={18} strokeWidth={1.75} />
                                <span>{activeSession && activeSession.mesoId === activeMeso.id && activeSession.dayIdx === selectedDayIdx ? h.resume : uniqueDaysDone.has(selectedDayIdx) ? h.trainAgain : `${pickLang(lang, { es: 'Entrenar', en: 'Train' })} ${String(getTranslated(safeProgram[selectedDayIdx].dayName, lang))}`}</span>
                            </button>
                            {!uniqueDaysDone.has(selectedDayIdx) && !(activeSession && activeSession.mesoId === activeMeso.id && activeSession.dayIdx === selectedDayIdx) && (
                                <button
                                    type="button"
                                    onClick={(event) => handleSkipClick(event, selectedDayIdx)}
                                    aria-label={t.skipSession}
                                    title={t.skipSession}
                                    className="flex min-h-[48px] w-12 shrink-0 items-center justify-center rounded-[10px] border border-border-subtle bg-surface-raised text-secondary hover:text-[rgb(var(--text-primary))] transition-colors"
                                >
                                    <Icon name="SkipForward" size={18} strokeWidth={1.75} />
                                </button>
                            )}
                        </div>
                    )}

                    {/* 4b. Week at a glance (Q16): done/planned, streak, last session. */}
                    <HomeRecapStrip
                        logs={safeLogs}
                        meso={activeMeso}
                        plannedDays={safeProgram.length}
                        lang={lang}
                        t={t}
                        unit={resolveWeightUnit(config)}
                    />

                    {/* 5. Secondary Quick Start */}
                    <div className="space-y-3 pt-2">
                        {onStartFreeSession && (
                            <button
                                type="button"
                                data-testid="home-free-session"
                                onClick={onStartFreeSession}
                                className="w-full flex min-h-[48px] items-center gap-3 rounded-[12px] border border-border-subtle bg-surface-raised px-4 py-3 hover:border-border-strong active:scale-[0.98] transition-colors"
                            >
                                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-border-subtle bg-surface-elevated text-secondary">
                                    <Icon name="Dumbbell" size={16} strokeWidth={1.75} />
                                </span>
                                <span className="flex-1 text-left text-[13px] font-medium text-[rgb(var(--text-primary))]">
                                    {h.freeRow}
                                </span>
                                <Icon name="ChevronRight" size={16} strokeWidth={1.75} className="text-muted shrink-0" />
                            </button>
                        )}
                    </div>

                    <Suspense fallback={null}>
                        <TutorialOverlay
                            steps={homeTutorialSteps}
                            isActive={!tutorialProgress.home}
                            onComplete={() => markTutorialSeen('home')}
                        />
                    </Suspense>
                </>
            )}

            {/* --- MODALS --- */}

            {showPaywall && (
                <Suspense fallback={null}>
                    <PaywallModal onClose={() => setShowPaywall(false)} feature={featureAttempted} />
                </Suspense>
            )}

            {/* Guidelines Modal */}
            {showGuidelines && (
                <Suspense fallback={null}>
                    <GuidelinesModal
                        isOpen={showGuidelines}
                        onClose={() => setShowGuidelines(false)}
                        images={currentGuidelineImages || undefined}
                        guideId={currentGuideId}
                        lang={lang}
                        activeMeso={activeMeso}
                    />
                </Suspense>
            )}

            {/* Skip Confirmation */}
            <Suspense fallback={null}>
                <ConfirmModal
                    isOpen={skipConfirmationId !== null}
                    title={t.skipDay}
                    description={t.skipDayConfirm}
                    onConfirm={confirmSkip}
                    onCancel={() => setSkipConfirmationId(null)}
                    confirmText={t.skipDay}
                    cancelText={t.cancel}
                    variant="danger"
                />
            </Suspense>

            {/* Plan Actions Sheet */}
            {showPlanActions && (
                <Suspense fallback={null}>
                    <PlanActionsSheet
                        open={showPlanActions}
                        onClose={() => setShowPlanActions(false)}
                        lang={lang}
                        planName={activeMeso?.name}
                        week={activeMeso?.week}
                        totalWeeks={activeMeso?.targetWeeks || activeMeso?.duration}
                        onConfigure={() => {
                            setShowPlanActions(false);
                            setShowMesoSettings(true);
                        }}
                        onEditProgram={() => {
                            setShowPlanActions(false);
                            onEditProgram();
                        }}
                        onChangeTemplate={() => {
                            setShowPlanActions(false);
                            handleOpenTemplateSelector();
                        }}
                    />
                </Suspense>
            )}

            {showTemplateSelector && (
                <Suspense fallback={null}>
                    <TemplateSelector
                        onClose={() => setShowTemplateSelector(false)}
                        onSelectTemplate={handleSelectTemplate}
                        onSelectProgram={handleSelectProgram}
                        onCreateCustom={handleCreateCustom}
                        checkPro={checkPro}
                        lang={lang}
                        t={t}
                        templates={[...personalTemplates, ...globalTemplates]}
                    />
                </Suspense>
            )}

            {/* MESO SETTINGS MODAL */}
            {showMesoSettings && (
                <Suspense fallback={null}>
                    <HomeMesoSettingsModal state={state} />
                </Suspense>
            )}

            {showCompleteModal && (
                <div className="fixed inset-0 z-modal bg-black/80 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in">
                    <div className="glass-panel w-full max-w-sm rounded-2xl p-6 text-center space-y-4">
                        {showCompleteModal === 'meso' ? (
                            <>
                                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                                    <Icon name="Trophy" size={24} />
                                </div>
                                <div>
                                    <h3 className="text-white font-black text-xl">
                                        {pickLang(lang, { es: '¡Mesociclo completado!', en: 'Mesocycle complete!' })}
                                    </h3>
                                    <p className="text-zinc-400 text-xs mt-1.5 leading-relaxed">
                                        {t.finishMesoConfirm}
                                    </p>
                                </div>
                                <div className="space-y-2 pt-1">
                                    {nextStage && (
                                        <Button
                                            fullWidth
                                            data-testid="advance-next-rp-stage-btn"
                                            onClick={() => {
                                                handleAdvanceToNextStage();
                                            }}
                                        >
                                            {pickLang(lang, {
                                                es: `AVANZAR A ${nextStage.label.es.toUpperCase()}${nextStage.defaultWeeks ? ` (${nextStage.defaultWeeks} SEM)` : ''} →`,
                                                en: `ADVANCE TO ${nextStage.label.en.toUpperCase()}${nextStage.defaultWeeks ? ` (${nextStage.defaultWeeks}W)` : ''} →`,
                                            })}
                                        </Button>
                                    )}
                                    <Button
                                        variant={nextStage ? 'secondary' : 'primary'}
                                        fullWidth
                                        onClick={() => {
                                            handleFinishMeso();
                                            if (typeof window !== 'undefined') {
                                                window.dispatchEvent(new CustomEvent('gainslab:navigate', { detail: { view: 'mesos' } }));
                                            }
                                        }}
                                    >
                                        {pickLang(lang, { es: 'PLANIFICAR SIGUIENTE MESOCICLO', en: 'PLAN MY NEXT MESOCYCLE' })}
                                    </Button>
                                    <Button
                                        variant="secondary"
                                        fullWidth
                                        onClick={() => {
                                            handleFinishMeso();
                                            if (typeof window !== 'undefined') {
                                                window.dispatchEvent(new CustomEvent('gainslab:navigate', { detail: { view: 'stats' } }));
                                            }
                                        }}
                                    >
                                        {pickLang(lang, { es: 'VER ESTADÍSTICAS DEL CICLO', en: 'VIEW MESOCYCLE STATS' })}
                                    </Button>
                                    <button
                                        type="button"
                                        onClick={() => setShowCompleteModal(null)}
                                        className="w-full py-2 text-xs font-semibold text-zinc-400 hover:text-white transition-colors"
                                    >
                                        {t.cancel}
                                    </button>
                                </div>
                            </>
                        ) : ( // 'week'
                            <>
                                <h3 className="text-white font-bold text-xl mb-2">{t.completeWeek}</h3>
                                <p className="text-zinc-400 text-sm mb-6">{t.completeWeekConfirm}</p>
                                <div className="flex gap-3">
                                    <Button variant="secondary" onClick={() => setShowCompleteModal(null)} fullWidth>{t.cancel}</Button>
                                    <Button onClick={handleFinishWeek} fullWidth>{h.nextWeek}</Button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
            {transitionBlock && (
                <Suspense fallback={null}>
                    <ProgramBlockTransition blockNumber={transitionBlock} onClose={closeTransition} lang={lang} />
                </Suspense>
            )}
            {showKongHub && activeMeso && <Suspense fallback={null}><ProgramHub meso={activeMeso} logs={logs} lang={lang} onClose={() => setShowKongHub(false)} /></Suspense>}
        </div>
    );
};
