// S6: empty state (no active mesocycle), moved verbatim from views/HomeViewImpl.tsx.
import React, { Suspense } from 'react';
import { Icon } from '../../components/ui/Icon';
import { Button } from '../../components/ui/Button';
import type { HomeViewState } from './useHomeViewState';

const TemplateSelector = React.lazy(() => import('./TemplateSelector').then(m => ({ default: m.TemplateSelector })));
const PaywallModal = React.lazy(() => import('../../components/pro/PaywallModal').then(m => ({ default: m.PaywallModal })));

export const HomeEmptyState: React.FC<{ state: HomeViewState }> = ({ state }) => {
    const { onStartFreeSession, globalTemplates, personalTemplates, lang, t, h, checkPro, showPaywall, setShowPaywall, featureAttempted, showTemplateSelector, setShowTemplateSelector, handleOpenTemplateSelector, handleSelectTemplate, handleSelectProgram, handleCreateCustom } = state;
    return (
        <>
            <div className="flex flex-col items-center justify-center h-full p-6 text-center space-y-8 bg-[rgb(var(--surface-app))]">
                <div className="relative z-10 w-full max-w-sm">
                    {/* Hero Card Container */}
                    <div
                        onClick={handleOpenTemplateSelector}
                        className="group w-full aspect-square rounded-[12px] relative overflow-hidden cursor-pointer bg-[rgb(var(--surface-raised))] active:scale-[0.98] transition-colors border border-[rgb(var(--border-subtle))] hover:border-[rgb(var(--border-strong))] flex flex-col items-center justify-center p-8 gap-4"
                    >
                        {/* Clean minimal UI replacing abstract art */}
                        <div className="w-16 h-16 rounded-[10px] bg-primary-500/10 flex items-center justify-center text-primary-500 mb-2">
                            <Icon name="Plus" size={32} strokeWidth={1.75} />
                        </div>
                        
                        <div className="space-y-2">
                            <h2 className="text-2xl font-semibold text-[rgb(var(--text-primary))] tracking-tight">
                                {t.startMeso}
                            </h2>
                            <p className="text-sm text-[rgb(var(--text-secondary))] font-normal">
                                {h.startPlan}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Optional: Quick Action Button below if card isn't obvious enough */}
                <div className="w-full max-w-xs animate-in fade-in slide-in-from-bottom-4 delay-200">
                    <Button onClick={handleOpenTemplateSelector} variant="secondary" fullWidth className="border-[rgb(var(--border-subtle))] bg-[rgb(var(--surface-raised))] hover:bg-primary-500/10">
                        {h.viewTemplates}
                    </Button>
                </div>

                {/* Freestyle / CrossFit / Calisthenics option */}
                {onStartFreeSession && (
                    <div className="w-full max-w-xs animate-in fade-in slide-in-from-bottom-4 delay-300">
                        <button
                            onClick={onStartFreeSession}
                            className="w-full flex items-center gap-3 rounded-[12px] border border-[rgb(var(--border-subtle))] bg-[rgb(var(--surface-raised))] p-4 hover:border-[rgb(var(--border-strong))] active:scale-[0.98] transition-colors"
                        >
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[rgb(var(--surface-elevated))] text-[rgb(var(--text-secondary))]">
                                <Icon name="Dumbbell" size={16} strokeWidth={1.75} />
                            </span>
                            <span className="flex-1 text-left text-[13px] font-medium text-[rgb(var(--text-primary))]">
                                {h.freeRowShort}
                            </span>
                            <Icon name="ChevronRight" size={16} strokeWidth={1.75} className="text-muted" />
                        </button>
                    </div>
                )}

                {/* Modals */}
                {showTemplateSelector && (
                    <Suspense fallback={null}>
                    <TemplateSelector
                        onClose={() => setShowTemplateSelector(false)}
                        onSelectTemplate={handleSelectTemplate}
                        onCreateCustom={handleCreateCustom}
                        templates={[...personalTemplates, ...globalTemplates]}
                        t={t}
                        lang={lang}
                        onSelectProgram={handleSelectProgram}
                        checkPro={checkPro}
                    />
                    </Suspense>
                )}
                {showPaywall && (
                    <Suspense fallback={null}>
                        <PaywallModal onClose={() => setShowPaywall(false)} feature={featureAttempted} />
                    </Suspense>
                )}
            </div>
        </>
    );
};
