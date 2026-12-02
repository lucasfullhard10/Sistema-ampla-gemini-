import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppSettings, ModuleId } from '../types/models';
import {
  computeAvailabilityAlerts,
  computeDocumentExpiries,
  loadSystemSnapshot,
  SystemSnapshot,
  AvailabilityAlert,
  DocumentExpiryItem,
} from '../services/operationService';
import { isBackupOverdue, loadSettings, saveSettings } from '../services/settingsService';
import { todayISO } from '../utils/formatters';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ConfirmDialogState {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

interface AppContextValue {
  activeModule: ModuleId;
  setActiveModule: (module: ModuleId) => void;
  snapshot: SystemSnapshot;
  loading: boolean;
  refreshData: () => Promise<void>;
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;
  backupOverdue: boolean;
  todayAlerts: AvailabilityAlert[];
  allAlerts: AvailabilityAlert[];
  expiryItems: DocumentExpiryItem[];
  hasDemoRecords: boolean;
  notify: (type: ToastMessage['type'], text: string) => void;
  confirmAction: (opts: Omit<ConfirmDialogState, 'open'>) => void;
  selectedVehicleIdForNav: string | null;
  setSelectedVehicleIdForNav: (id: string | null) => void;
  selectedDriverIdForNav: string | null;
  setSelectedDriverIdForNav: (id: string | null) => void;
}

const EMPTY_SNAPSHOT: SystemSnapshot = {
  vehicles: [],
  drivers: [],
  availability: [],
  dts: [],
  maintenances: [],
  checklists: [],
  blitz: [],
  routeVisits: [],
  occurrences: [],
  aggregates: [],
  operationalDocuments: [],
  trainings: [],
  auditLogs: [],
};

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [snapshot, setSnapshot] = useState<SystemSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState<boolean>(true);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [selectedVehicleIdForNav, setSelectedVehicleIdForNav] = useState<string | null>(null);
  const [selectedDriverIdForNav, setSelectedDriverIdForNav] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState>({
    open: false,
    title: '',
    description: '',
    onConfirm: () => {},
  });

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `tst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const data = await loadSystemSnapshot();
      setSnapshot(data);
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Erro ao carregar dados do IndexedDB.'
      );
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    const next = saveSettings(partial);
    setSettings(next);
  }, []);

  const confirmAction = useCallback((opts: Omit<ConfirmDialogState, 'open'>) => {
    setConfirmState({ ...opts, open: true });
  }, []);

  const todayAlerts = computeAvailabilityAlerts(snapshot, todayISO());
  const allAlerts = computeAvailabilityAlerts(snapshot);
  const expiryItems = computeDocumentExpiries(snapshot);
  const backupOverdue = isBackupOverdue(settings);

  const hasDemoRecords =
    snapshot.vehicles.some((v) => v.isDemo) ||
    snapshot.drivers.some((d) => d.isDemo) ||
    snapshot.dts.some((d) => d.isDemo);

  return (
    <AppContext.Provider
      value={{
        activeModule,
        setActiveModule,
        snapshot,
        loading,
        refreshData,
        settings,
        updateSettings,
        backupOverdue,
        todayAlerts,
        allAlerts,
        expiryItems,
        hasDemoRecords,
        notify,
        confirmAction,
        selectedVehicleIdForNav,
        setSelectedVehicleIdForNav,
        selectedDriverIdForNav,
        setSelectedDriverIdForNav,
      }}
    >
      {children}

      {/* Global Toast Container */}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start justify-between gap-3 px-4 py-3 rounded-lg border text-sm shadow-lg transition-all ${
              t.type === 'success'
                ? 'bg-emerald-950 text-white border-emerald-800'
                : t.type === 'error'
                ? 'bg-red-950 text-white border-red-800'
                : 'bg-slate-900 text-white border-slate-700'
            }`}
          >
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              className="text-xs text-slate-300 hover:text-white shrink-0"
            >
              Fechar
            </button>
          </div>
        ))}
      </div>

      {/* Global Confirmation Dialog */}
      {confirmState.open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">{confirmState.title}</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {confirmState.description}
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmState((s) => ({ ...s, open: false }))}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  setConfirmState((s) => ({ ...s, open: false }));
                  await fn();
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
              >
                {confirmState.confirmLabel ?? 'Confirmar exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp deve ser usado dentro de AppProvider.');
  return ctx;
}
