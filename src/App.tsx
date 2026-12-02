/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { DashboardView } from './modules/DashboardView';
import { VehiclesView } from './modules/VehiclesView';
import { DriversView } from './modules/DriversView';
import { AvailabilityView } from './modules/AvailabilityView';
import { MaintenanceView } from './modules/MaintenanceView';
import { DTsView } from './modules/DTsView';
import { DTImportView } from './modules/DTImportView';
import { ChecklistsView } from './modules/ChecklistsView';
import { BlitzView } from './modules/BlitzView';
import { RouteVisitsView } from './modules/RouteVisitsView';
import { OccurrencesView } from './modules/OccurrencesView';
import { AggregatesView } from './modules/AggregatesView';
import { DocumentsView } from './modules/DocumentsView';
import { TrainingsView } from './modules/TrainingsView';
import { ReportsView } from './modules/ReportsView';
import { AuditView } from './modules/AuditView';
import { BackupView } from './modules/BackupView';
import { SettingsView } from './modules/SettingsView';
import { StorageInfoView } from './modules/StorageInfoView';

const MainShell: React.FC = () => {
  const { activeModule, loading } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return <DashboardView />;
      case 'vehicles':
        return <VehiclesView />;
      case 'drivers':
        return <DriversView />;
      case 'availability':
        return <AvailabilityView />;
      case 'maintenance':
        return <MaintenanceView />;
      case 'dts':
        return <DTsView />;
      case 'dt-import':
        return <DTImportView />;
      case 'checklists':
        return <ChecklistsView />;
      case 'blitz-exit':
        return <BlitzView blitzType="SAIDA" />;
      case 'blitz-return':
        return <BlitzView blitzType="RETORNO" />;
      case 'route-visits':
        return <RouteVisitsView />;
      case 'occurrences':
        return <OccurrencesView />;
      case 'aggregates':
        return <AggregatesView />;
      case 'documents':
        return <DocumentsView />;
      case 'trainings':
        return <TrainingsView />;
      case 'reports':
        return <ReportsView />;
      case 'audit':
        return <AuditView />;
      case 'backup':
        return <BackupView />;
      case 'settings':
        return <SettingsView />;
      case 'storage-info':
        return <StorageInfoView />;
      default:
        return <DashboardView />;
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar mobileOpen={mobileMenuOpen} onCloseMobile={() => setMobileMenuOpen(false)} />
      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {loading ? (
            <div className="space-y-4">
              <div className="h-10 w-72 bg-slate-200 rounded animate-pulse" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-lg animate-pulse" />
            </div>
          ) : (
            renderModule()
          )}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainShell />
    </AppProvider>
  );
}
