import { AppSettings } from '../types/models';

const SETTINGS_KEY = 'ampla_service_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  sidebarCollapsed: false,
  defaultOperationUnit: 'Heineken — Operação Dedicada',
  defaultClient: 'Heineken Brasil',
  lastBackupAt: null,
  backupReminderDays: 3,
  companyLogoDataUrl: null,
  companySubtitle: 'Gestão Operacional e Logística',
  demoNoticeDismissed: false,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial: Partial<AppSettings>): AppSettings {
  const current = loadSettings();
  const next = { ...current, ...partial };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  return next;
}

export function resetSettings(): AppSettings {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS };
}

export function isBackupOverdue(settings: AppSettings): boolean {
  if (!settings.lastBackupAt) return true;
  const last = new Date(settings.lastBackupAt).getTime();
  if (Number.isNaN(last)) return true;
  const diffDays = (Date.now() - last) / (1000 * 60 * 60 * 24);
  return diffDays >= settings.backupReminderDays;
}
