import React from 'react';
import { useAppPreferences } from '../../../context/AppContext';
import { TRANSLATIONS } from '../../../constants';
import { pickLang } from '../../../utils/i18n';
import { Icon } from '../../ui/Icon';
import { ColorPill } from './ColorPill';

/** Q18: "Apariencia" section, moved verbatim from ProfileSheet. */
export const AppearanceSection: React.FC = () => {
    const {
        lang, setLang, theme, setTheme, colorTheme, setColorTheme,
        effectsMode, setEffectsMode, resolvedEffects,
    } = useAppPreferences();
    const t = TRANSLATIONS[lang];
    const ty = t.you;
    const isEnglish = pickLang(lang, { en: true, es: false });
    const isSpanish = pickLang(lang, { en: false, es: true });

    return (
        <div id="profile-section-appearance">
            <div className="label-reference px-1 mb-1.5">{ty.appearance}</div>
            <div className="card-reference rounded-[12px] border border-border-subtle bg-surface-raised divide-y divide-border-subtle overflow-hidden mb-3">
                <div className="p-3.5">
                    <div className="text-xs font-medium text-muted mb-2">{t.theme}</div>
                    <div className="seg-reference grid grid-cols-3 gap-1 p-1 rounded-[8px] bg-surface-app/60 border border-border-subtle">
                        <button
                            type="button"
                            aria-pressed={theme === 'dark'}
                            onClick={() => setTheme('dark')}
                            className={`min-h-11 rounded-[6px] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                                theme === 'dark'
                                    ? 'bg-surface-elevated text-white border border-border-strong'
                                    : 'text-muted hover:text-white'
                            }`}
                        >
                            <Icon name="Moon" size={14} strokeWidth={1.75} /> {ty.themeDark}
                        </button>
                        <button
                            type="button"
                            aria-pressed={theme === 'light'}
                            onClick={() => setTheme('light')}
                            className={`min-h-11 rounded-[6px] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                                theme === 'light'
                                    ? 'bg-surface-elevated text-white border border-border-strong'
                                    : 'text-muted hover:text-white'
                            }`}
                        >
                            <Icon name="Sun" size={14} strokeWidth={1.75} /> {ty.themeLight}
                        </button>
                        <button
                            type="button"
                            aria-pressed={theme === 'system'}
                            onClick={() => setTheme('system')}
                            className={`min-h-11 rounded-[6px] text-xs font-medium flex items-center justify-center gap-1.5 transition-colors ${
                                theme === 'system'
                                    ? 'bg-surface-elevated text-white border border-border-strong'
                                    : 'text-muted hover:text-white'
                            }`}
                        >
                            <Icon name="Smartphone" size={14} strokeWidth={1.75} /> {ty.themeAuto}
                        </button>
                    </div>
                </div>

                <div className="p-3.5">
                    <div className="text-xs font-medium text-muted mb-2.5">{ty.accent}</div>
                    <div className="grid grid-cols-3 gap-y-4 gap-x-2 text-center text-xs">
                        <ColorPill color="bg-[#c4f13a]" checkDark label={ty.pillIron} active={colorTheme === 'iron'} onClick={() => setColorTheme('iron')} />
                        <ColorPill color="bg-[#378add]" label={ty.pillOcean} active={colorTheme === 'ocean'} onClick={() => setColorTheme('ocean')} />
                        <ColorPill color="bg-[#1d9e75]" label={ty.pillForest} active={colorTheme === 'forest'} onClick={() => setColorTheme('forest')} />
                        <ColorPill color="bg-[#8f4fc9]" label={ty.pillRoyal} active={colorTheme === 'royal'} onClick={() => setColorTheme('royal')} />
                        <ColorPill color="bg-[#d4631a]" label={ty.pillSunset} active={colorTheme === 'sunset'} onClick={() => setColorTheme('sunset')} />
                        <ColorPill color="bg-[#5f6068]" label={ty.pillMono} active={colorTheme === 'monochrome'} onClick={() => setColorTheme('monochrome')} />
                    </div>
                </div>

                <div className="p-3.5">
                    <div className="text-xs font-medium text-muted mb-2">{t.language}</div>
                    <div className="seg-reference grid grid-cols-2 gap-1 p-1 rounded-[8px] bg-surface-app/60 border border-border-subtle">
                        <button
                            type="button"
                            aria-pressed={isEnglish}
                            onClick={() => setLang('en')}
                            className={`min-h-10 rounded-[6px] text-xs font-medium flex items-center justify-center transition-colors ${
                                isEnglish
                                    ? 'bg-surface-elevated text-white border border-border-strong'
                                    : 'text-muted hover:text-white'
                            }`}
                        >
                            English
                        </button>
                        <button
                            type="button"
                            aria-pressed={isSpanish}
                            onClick={() => setLang('es')}
                            className={`min-h-10 rounded-[6px] text-xs font-medium flex items-center justify-center transition-colors ${
                                isSpanish
                                    ? 'bg-surface-elevated text-white border border-border-strong'
                                    : 'text-muted hover:text-white'
                            }`}
                        >
                            Español
                        </button>
                    </div>
                </div>
            </div>

            <div className="card-reference rounded-[12px] border border-border-subtle bg-surface-raised p-3.5 space-y-3">
                <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                        <Icon name="Zap" size={16} strokeWidth={1.75} />
                    </span>
                    <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-white">{ty.effectsTitle}</div>
                        <div className="text-xs text-muted truncate">
                            {effectsMode === 'system' && ty.effectsSystemDesc}
                            {effectsMode === 'full' && ty.effectsFullDesc}
                            {effectsMode === 'balanced' && ty.effectsBalancedDesc}
                            {effectsMode === 'reduced' && ty.effectsReducedDesc}
                        </div>
                    </div>
                    <span className="chip-reference text-xs font-medium text-muted">
                        {({ full: ty.effectsFull, balanced: ty.effectsBalanced, reduced: ty.effectsReduced } as Record<string, string>)[resolvedEffects] ?? resolvedEffects}
                    </span>
                </div>

                <div className="seg-reference grid grid-cols-4 gap-1 p-1 rounded-[8px] bg-surface-app/60 border border-border-subtle">
                    <button
                        type="button"
                        aria-pressed={effectsMode === 'system'}
                        onClick={() => setEffectsMode('system')}
                        className={`min-h-11 py-2 px-1 rounded-[6px] text-xs flex flex-col items-center justify-center gap-1 transition-colors ${
                            effectsMode === 'system'
                                ? 'bg-surface-elevated text-white border border-border-strong font-medium'
                                : 'text-muted hover:text-white'
                        }`}
                    >
                        <Icon name="Cpu" size={14} strokeWidth={1.75} />
                        <span>{ty.effectsSystem}</span>
                    </button>
                    <button
                        type="button"
                        aria-pressed={effectsMode === 'full'}
                        onClick={() => setEffectsMode('full')}
                        className={`min-h-11 py-2 px-1 rounded-[6px] text-xs flex flex-col items-center justify-center gap-1 transition-colors ${
                            effectsMode === 'full'
                                ? 'bg-surface-elevated text-white border border-border-strong font-medium'
                                : 'text-muted hover:text-white'
                        }`}
                    >
                        <Icon name="Zap" size={14} strokeWidth={1.75} />
                        <span>{ty.effectsFull}</span>
                    </button>
                    <button
                        type="button"
                        aria-pressed={effectsMode === 'balanced'}
                        onClick={() => setEffectsMode('balanced')}
                        className={`min-h-11 py-2 px-1 rounded-[6px] text-xs flex flex-col items-center justify-center gap-1 transition-colors ${
                            effectsMode === 'balanced'
                                ? 'bg-surface-elevated text-white border border-border-strong font-medium'
                                : 'text-muted hover:text-white'
                        }`}
                    >
                        <Icon name="Layers" size={14} strokeWidth={1.75} />
                        <span>{ty.effectsBalanced}</span>
                    </button>
                    <button
                        type="button"
                        aria-pressed={effectsMode === 'reduced'}
                        onClick={() => setEffectsMode('reduced')}
                        className={`min-h-11 py-2 px-1 rounded-[6px] text-xs flex flex-col items-center justify-center gap-1 transition-colors ${
                            effectsMode === 'reduced'
                                ? 'bg-surface-elevated text-white border border-border-strong font-medium'
                                : 'text-muted hover:text-white'
                        }`}
                    >
                        <Icon name="EyeOff" size={14} strokeWidth={1.75} />
                        <span>{ty.effectsReduced}</span>
                    </button>
                </div>
                <p className="text-[11px] text-muted leading-relaxed px-1">
                    {effectsMode === 'system' && ty.effectsSystemLong}
                    {effectsMode === 'full' && ty.effectsFullLong}
                    {effectsMode === 'balanced' && ty.effectsBalancedLong}
                    {effectsMode === 'reduced' && ty.effectsReducedLong}
                </p>
            </div>
        </div>
    );
};
