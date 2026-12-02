import React from 'react';
import { ArchiveRestore, Menu, ShieldAlert } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ModuleId } from '../../types/models';
import { formatDateTimeBR } from '../../utils/formatters';

const MODULE_TITLES: Record<ModuleId, { section: string; label: string }> = {
  dashboard: { section: 'Visão Geral', label: 'Dashboard Gerencial' },
  vehicles: { section: 'Frota', label: 'Cadastro de Veículos' },
  drivers: { section: 'Frota', label: 'Cadastro de Motoristas' },
  availability: { section: 'Frota', label: 'Disponibilidade da Frota' },
  maintenance: { section: 'Frota', label: 'Manutenção de Veículos' },
  dts: { section: 'Operação', label: 'Gestão de DTs' },
  'dt-import': { section: 'Operação', label: 'Importação de DTs em PDF' },
  checklists: { section: 'Operação', label: 'Checklist de Veículos' },
  'blitz-exit': { section: 'Operação', label: 'Blitz de Saída' },
  'blitz-return': { section: 'Operação', label: 'Blitz de Retorno' },
  'route-visits': { section: 'Operação', label: 'Visita em Rota' },
  occurrences: { section: 'Operação', label: 'Tratativas e Ocorrências' },
  aggregates: { section: 'Cadastros e Controles', label: 'Agregados e Documentação' },
  documents: { section: 'Cadastros e Controles', label: 'Documentos e Vencimentos' },
  trainings: { section: 'Cadastros e Controles', label: 'Treinamentos Operacionais' },
  reports: { section: 'Gestão', label: 'Relatórios Gerenciais' },
  audit: { section: 'Gestão', label: 'Histórico e Auditoria' },
  backup: { section: 'Sistema', label: 'Backup e Restauração' },
  settings: { section: 'Sistema', label: 'Configurações' },
  'storage-info': { section: 'Sistema', label: 'Armazenamento Local' },
};

export const Header: React.FC<{ onOpenMobileMenu: () => void }> = ({ onOpenMobileMenu }) => {
  const { activeModule, setActiveModule, settings, backupOverdue, todayAlerts } = useApp();
  const meta = MODULE_TITLES[activeModule];

  return (
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
      {/* Left: Mobile toggle + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu lateral"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="font-semibold text-slate-900 whitespace-nowrap hidden sm:inline">
            AMPLA SERVICE
          </span>
          <span className="text-slate-300 hidden sm:inline">/</span>
          <span className="text-slate-500 whitespace-nowrap hidden md:inline">{meta.section}</span>
          <span className="text-slate-300 hidden md:inline">/</span>
          <span className="font-medium text-slate-800 truncate">{meta.label}</span>
        </div>
      </div>

      {/* Right: Operational Alert shortcut + Backup Reminder action */}
      <div className="flex items-center gap-2.5 shrink-0">
        {todayAlerts.length > 0 && (
          <button
            type="button"
            onClick={() => setActiveModule('availability')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors whitespace-nowrap"
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span className="tabular-nums">{todayAlerts.length} alerta(s) hoje</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveModule('backup')}
          title={
            settings.lastBackupAt
              ? `Último backup: ${formatDateTimeBR(settings.lastBackupAt)}`
              : 'Nenhum backup realizado neste navegador'
          }
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
            backupOverdue
              ? 'bg-slate-900 text-white hover:bg-slate-800'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          <ArchiveRestore className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden md:inline">
            {backupOverdue ? 'Realizar Backup' : 'Backup em dia'}
          </span>
        </button>
      </div>
    </header>
  );
};
