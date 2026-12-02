import React from 'react';
import {
  Activity,
  AlertOctagon,
  ArchiveRestore,
  BarChart3,
  CalendarCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FileUp,
  GraduationCap,
  HardDrive,
  History,
  LayoutDashboard,
  MapPin,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserPlus,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { ModuleId } from '../../types/models';
import { useApp } from '../../context/AppContext';

interface NavGroup {
  label: string;
  items: { id: ModuleId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: 'VISÃO GERAL',
    items: [{ id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    label: 'FROTA',
    items: [
      { id: 'vehicles', label: 'Veículos', icon: Truck },
      { id: 'drivers', label: 'Motoristas', icon: Users },
      { id: 'availability', label: 'Disponibilidade', icon: CalendarCheck },
      { id: 'maintenance', label: 'Manutenção', icon: Wrench },
    ],
  },
  {
    label: 'OPERAÇÃO',
    items: [
      { id: 'dts', label: 'Gestão de DTs', icon: FileText },
      { id: 'dt-import', label: 'Importação de DTs', icon: FileUp },
      { id: 'checklists', label: 'Checklist de veículos', icon: ClipboardCheck },
      { id: 'blitz-exit', label: 'Blitz de saída', icon: ShieldCheck },
      { id: 'blitz-return', label: 'Blitz de retorno', icon: ShieldAlert },
      { id: 'route-visits', label: 'Visita em rota', icon: MapPin },
      { id: 'occurrences', label: 'Tratativas e ocorrências', icon: AlertOctagon },
    ],
  },
  {
    label: 'CADASTROS E CONTROLES',
    items: [
      { id: 'aggregates', label: 'Agregados', icon: UserPlus },
      { id: 'documents', label: 'Documentos e vencimentos', icon: CheckSquare },
      { id: 'trainings', label: 'Treinamentos', icon: GraduationCap },
    ],
  },
  {
    label: 'GESTÃO',
    items: [
      { id: 'reports', label: 'Relatórios', icon: FileSpreadsheet },
      { id: 'audit', label: 'Histórico operacional', icon: History },
    ],
  },
  {
    label: 'SISTEMA',
    items: [
      { id: 'backup', label: 'Backup e restauração', icon: ArchiveRestore },
      { id: 'settings', label: 'Configurações', icon: Settings },
      { id: 'storage-info', label: 'Armazenamento local', icon: HardDrive },
    ],
  },
];

export const Sidebar: React.FC<{
  mobileOpen: boolean;
  onCloseMobile: () => void;
}> = ({ mobileOpen, onCloseMobile }) => {
  const { activeModule, setActiveModule, settings, updateSettings, todayAlerts, expiryItems } =
    useApp();
  const collapsed = settings.sidebarCollapsed;

  const expiredCount = expiryItems.filter((d) => d.bucket === 'VENCIDO').length;

  const getBadgeCount = (id: ModuleId): number => {
    if (id === 'availability') return todayAlerts.length;
    if (id === 'documents') return expiredCount;
    return 0;
  };

  const renderContent = (isMobile = false) => (
    <div className="flex flex-col h-full bg-slate-950 text-slate-200 select-none">
      {/* Brand Area */}
      <div className="flex items-center justify-between px-4 h-16 border-b border-slate-800 shrink-0">
        {(!collapsed || isMobile) && (
          <div className="flex items-center gap-2.5 min-w-0">
            {settings.companyLogoDataUrl ? (
              <img
                src={settings.companyLogoDataUrl}
                alt="Logotipo Ampla Service"
                referrerPolicy="no-referrer"
                className="h-8 w-8 object-contain rounded bg-white p-0.5 shrink-0"
              />
            ) : (
              <div className="h-8 w-8 rounded bg-emerald-700 flex items-center justify-center text-white font-bold text-sm shrink-0">
                AS
              </div>
            )}
            <div className="min-w-0">
              <div className="text-sm font-bold text-white tracking-tight truncate">
                AMPLA SERVICE
              </div>
              <div className="text-[11px] text-slate-400 truncate">Gestão Operacional</div>
            </div>
          </div>
        )}

        {collapsed && !isMobile && (
          <div className="mx-auto h-8 w-8 rounded bg-emerald-700 flex items-center justify-center text-white font-bold text-sm">
            AS
          </div>
        )}

        {isMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Fechar menu"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => updateSettings({ sidebarCollapsed: !collapsed })}
            aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            title={collapsed ? 'Expandir menu' : 'Recolher menu'}
            className={`p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors ${
              collapsed ? 'hidden' : ''
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <div className="px-2.5 mb-1.5 text-[10px] font-semibold tracking-wider text-slate-500">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeModule === item.id;
                const badge = getBadgeCount(item.id);

                return (
                  <button
                    key={item.id}
                    type="button"
                    title={collapsed && !isMobile ? item.label : undefined}
                    onClick={() => {
                      setActiveModule(item.id);
                      if (isMobile) onCloseMobile();
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                      isActive
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-300 hover:text-white hover:bg-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-white' : 'text-slate-400'
                        }`}
                      />
                      {(!collapsed || isMobile) && (
                        <span className="truncate whitespace-nowrap">{item.label}</span>
                      )}
                    </span>
                    {(!collapsed || isMobile) && badge > 0 && (
                      <span
                        className={`px-1.5 py-0.5 text-[11px] font-mono tabular-nums rounded shrink-0 ${
                          isActive
                            ? 'bg-emerald-900 text-emerald-100'
                            : 'bg-red-900/70 text-red-200'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Expand button when collapsed */}
      {collapsed && !isMobile && (
        <div className="p-2 border-t border-slate-800 flex justify-center">
          <button
            type="button"
            onClick={() => updateSettings({ sidebarCollapsed: false })}
            aria-label="Expandir menu lateral"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-slate-800 transition-all duration-150 ${
          collapsed ? 'w-[68px]' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/60" onClick={onCloseMobile} />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{renderContent(true)}</div>
        </div>
      )}
    </>
  );
};

export { Activity, BarChart3 };
