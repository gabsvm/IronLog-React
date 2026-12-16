import React from 'react';
import { useApp, useSyncStatus } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { TRANSLATIONS } from '../../../constants';
import { Icon } from '../../ui/Icon';
import { CsvImportSheet } from '../CsvImportSheet';
import { AutoBackupList } from '../AutoBackupList';
import { DriveBackupCard } from '../DriveBackupCard';
import { useStore } from '../../../lib/store';
import { resolveWeightUnit } from '../../../utils/units';
import { shareFileOrDownload } from '../../../utils/shareFile';
import { todayLocalDateKey } from '../../../utils/localDate';
import { buildTrainingCsv } from '../../../services/trainingCsv';
import { useCsvImportFlow } from '../useCsvImportFlow';

interface DataSectionProps {
    onExport: () => void;
    onImportFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
    onForceSync: () => void;
    isSyncing: boolean;
    syncStatusText: string;
}

/** Q18: "Datos" section, moved verbatim from ProfileSheet; S3: CSV import flow in useCsvImportFlow. */
export const DataSection: React.FC<DataSectionProps> = ({
    onExport, onImportFile, onForceSync, isSyncing, syncStatusText,
}) => {
    const appState = useApp();
    const { lang, config, logs } = appState;
    const activeMeso = useStore((state) => state.activeMeso);
    const activeSession = useStore((state) => state.activeSession);
    const { isOnline } = useSyncStatus();
    const { user } = useAuth();
    const t = TRANSLATIONS[lang];
    const ty = t.you;

    const { csvError, csvStatus, handleImportCsvFile, sheetProps } = useCsvImportFlow();

    // Q12: training CSV export (one row per completed set, chosen unit in header).
    // Deliberately does NOT stamp the backup reminder: this is a partial export.
    const handleExportCsv = () => {
        const unit = resolveWeightUnit(config);
        const csv = buildTrainingCsv(logs, unit);
        const filename = `mevra_history_${todayLocalDateKey()}.csv`;
        void shareFileOrDownload(csv, filename, 'text/csv');
    };

    return (
        <div id="profile-section-data">
            <div className="label-reference px-1 mb-1.5">{ty.data}</div>
            <div className="card-reference rounded-[12px] border border-border-subtle bg-surface-raised divide-y divide-border-subtle overflow-hidden">
                <div className="p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-muted">{ty.cloudStatus}</span>
                        {user && (
                            <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${isOnline ? 'text-zinc-200' : 'text-amber-400'}`}>
                                <span className={`h-1.5 w-1.5 rounded-full ${isOnline ? 'bg-primary-500' : 'bg-amber-400'}`} aria-hidden="true" />
                                {isOnline ? ty.online : ty.offline}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-[8px] bg-surface-elevated border border-border-subtle flex items-center justify-center text-zinc-300 shrink-0">
                            <Icon name="Cloud" size={16} strokeWidth={1.75} />
                        </span>
                        <div className="flex-1 min-w-0 text-xs text-muted truncate">
                            {syncStatusText}
                        </div>
                    </div>
                    {user && (
                        <button
                            type="button"
                            onClick={onForceSync}
                            disabled={isSyncing}
                            className="w-full mt-2 py-2.5 bg-primary-500/10 text-primary-600 dark:text-primary-400 rounded-[8px] text-xs font-semibold flex items-center justify-center gap-2 border border-primary-500/20 active:scale-[0.98] transition-colors"
                        >
                            <Icon name="RefreshCw" size={14} strokeWidth={1.75} className={isSyncing ? "animate-spin" : ""} />
                            {isSyncing ? ty.syncing : ty.syncNow}
                        </button>
                    )}
                </div>
                <div className="p-3.5">
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={onExport}
                            className="min-h-11 bg-[rgb(var(--surface-elevated))] border border-border-subtle rounded-[8px] text-xs font-medium flex items-center justify-center gap-2 hover:bg-primary-500/10 transition-colors"
                            aria-label={t.export}
                        >
                            <Icon name="Download" size={14} strokeWidth={1.75} /> {t.export}
                        </button>
                        <label className="min-h-11 bg-[rgb(var(--surface-elevated))] border border-border-subtle rounded-[8px] text-xs font-medium cursor-pointer text-center flex items-center justify-center gap-2 hover:bg-primary-500/10 focus-within:ring-2 focus-within:ring-primary-500 transition-colors">
                            <Icon name="Upload" size={14} strokeWidth={1.75} /> {t.import}
                            <input type="file" onChange={onImportFile} accept=".json" className="sr-only" />
                        </label>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mt-2">
                        <button
                            type="button"
                            onClick={handleExportCsv}
                            className="min-h-11 bg-[rgb(var(--surface-elevated))] border border-border-subtle rounded-[8px] text-xs font-medium flex items-center justify-center gap-2 hover:bg-primary-500/10 transition-colors"
                            aria-label={t.csv.exportBtn}
                        >
                            <Icon name="Download" size={14} strokeWidth={1.75} /> {t.csv.exportBtn}
                        </button>
                        <label className="min-h-11 bg-[rgb(var(--surface-elevated))] border border-border-subtle rounded-[8px] text-xs font-medium cursor-pointer text-center flex items-center justify-center gap-2 hover:bg-primary-500/10 focus-within:ring-2 focus-within:ring-primary-500 transition-colors">
                            <Icon name="Upload" size={14} strokeWidth={1.75} /> {t.csv.importBtn}
                            <input type="file" onChange={handleImportCsvFile} accept=".csv,text/csv" className="sr-only" />
                        </label>
                    </div>
                    {csvError && (
                        <p role="alert" className="mt-2 text-xs font-semibold text-red-500">{csvError}</p>
                    )}
                    {csvStatus && !csvError && (
                        <p role="status" className="mt-2 text-xs font-semibold text-primary-400">{csvStatus}</p>
                    )}
                </div>
            </div>
            <div className="mt-2">
                <AutoBackupList lang={lang} />
            </div>
            <div className="mt-2">
                <DriveBackupCard
                    lang={lang}
                    getState={() => {
                        const {
                            program, exercises, userProfile, personalTemplates, rpFeedback,
                        } = appState;
                        const {
                            nutritionLogs, cardioSessions, bodyLogs, macroGoals, nutritionGoal, customFoods,
                        } = appState.getNutritionSnapshot ? appState.getNutritionSnapshot() : (appState as any);
                        return {
                            program, exercises, logs, activeMeso, activeSession,
                            userProfile, nutritionLogs, cardioSessions, bodyLogs, macroGoals, nutritionGoal,
                            personalTemplates, customFoods, rpFeedback, config,
                        };
                    }}
                />
            </div>

            {sheetProps && <CsvImportSheet {...sheetProps} />}
        </div>
    );
};
