import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  Database,
  FileUp,
  Plus,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { KpiCard, PageHeader, StatusTag } from '../components/ui/CommonUI';
import {
  DonutChart,
  HorizontalBarChart,
  TrendPoint,
  VerticalTrendChart,
} from '../components/ui/Charts';
import { seedDemoDataset } from '../services/demoSeedService';
import { removeAllDemoData } from '../services/operationService';
import { formatDateBR, formatDateTimeBR, todayISO } from '../utils/formatters';

type PeriodPreset =
  | 'TODAY'
  | 'YESTERDAY'
  | 'LAST_7'
  | 'LAST_30'
  | 'THIS_MONTH'
  | 'LAST_MONTH'
  | 'CUSTOM';

function computeDateRange(
  preset: PeriodPreset,
  customStart: string,
  customEnd: string
): { start: string; end: string; label: string } {
  const now = new Date();
  const fmt = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  if (preset === 'TODAY') {
    const t = fmt(now);
    return { start: t, end: t, label: 'Hoje' };
  }
  if (preset === 'YESTERDAY') {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    const s = fmt(y);
    return { start: s, end: s, label: 'Ontem' };
  }
  if (preset === 'LAST_7') {
    const s = new Date(now);
    s.setDate(s.getDate() - 6);
    return { start: fmt(s), end: fmt(now), label: 'Últimos 7 dias' };
  }
  if (preset === 'LAST_30') {
    const s = new Date(now);
    s.setDate(s.getDate() - 29);
    return { start: fmt(s), end: fmt(now), label: 'Últimos 30 dias' };
  }
  if (preset === 'THIS_MONTH') {
    const s = new Date(now.getFullYear(), now.getMonth(), 1);
    return { start: fmt(s), end: fmt(now), label: 'Mês atual' };
  }
  if (preset === 'LAST_MONTH') {
    const s = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const e = new Date(now.getFullYear(), now.getMonth(), 0);
    return { start: fmt(s), end: fmt(e), label: 'Mês anterior' };
  }
  return {
    start: customStart || todayISO(),
    end: customEnd || todayISO(),
    label: `${formatDateBR(customStart)} a ${formatDateBR(customEnd)}`,
  };
}

function inRange(dateStr: string | undefined, start: string, end: string): boolean {
  if (!dateStr) return false;
  const d = dateStr.slice(0, 10);
  return d >= start && d <= end;
}

export const DashboardView: React.FC = () => {
  const {
    snapshot,
    refreshData,
    setActiveModule,
    settings,
    backupOverdue,
    todayAlerts,
    expiryItems,
    hasDemoRecords,
    notify,
    confirmAction,
  } = useApp();

  const [preset, setPreset] = useState<PeriodPreset>('LAST_30');
  const [customStart, setCustomStart] = useState<string>(todayISO());
  const [customEnd, setCustomEnd] = useState<string>(todayISO());
  const [busyDemo, setBusyDemo] = useState(false);

  const range = useMemo(
    () => computeDateRange(preset, customStart, customEnd),
    [preset, customStart, customEnd]
  );

  const metrics = useMemo(() => {
    const { start, end } = range;
    const totalVehicles = snapshot.vehicles.length;
    const availableVehicles = snapshot.vehicles.filter((v) => v.status === 'DISPONÍVEL').length;
    const unavailableVehicles = snapshot.vehicles.filter(
      (v) => v.status === 'INDISPONÍVEL'
    ).length;
    const maintenanceVehicles = snapshot.vehicles.filter(
      (v) => v.status === 'EM MANUTENÇÃO'
    ).length;
    const operatingVehicles = snapshot.vehicles.filter(
      (v) => v.status === 'EM OPERAÇÃO'
    ).length;

    const dtsInPeriod = snapshot.dts.filter((d) => inRange(d.operationDate, start, end));
    const dtVehicleIds = new Set(dtsInPeriod.filter((d) => d.status !== 'CANCELADA').map((d) => d.vehicleId));
    const dtPlates = new Set(dtsInPeriod.filter((d) => d.status !== 'CANCELADA').map((d) => d.plate));

    const vehiclesWithRoute = snapshot.vehicles.filter(
      (v) => dtVehicleIds.has(v.id) || dtPlates.has(v.plate)
    ).length;
    const vehiclesWithoutRoute = Math.max(0, totalVehicles - vehiclesWithRoute);

    const openDts = dtsInPeriod.filter(
      (d) => d.status === 'ABERTA' || d.status === 'EM ROTA'
    ).length;
    const closedDts = dtsInPeriod.filter((d) => d.status === 'FINALIZADA').length;
    const pendingDts = dtsInPeriod.filter((d) => d.status === 'PENDENTE').length;

    const checklistsDone = snapshot.checklists.filter((c) => inRange(c.date, start, end));
    const checkedPlates = new Set(checklistsDone.map((c) => c.plate));
    const checklistsMissing = snapshot.vehicles.filter(
      (v) => v.status !== 'EM MANUTENÇÃO' && !checkedPlates.has(v.plate)
    ).length;

    const occurrencesInPeriod = snapshot.occurrences.filter((o) =>
      inRange(o.date, start, end)
    );
    const openOccurrences = snapshot.occurrences.filter(
      (o) => o.status !== 'RESOLVIDA'
    ).length;
    const expiredDocs = expiryItems.filter((d) => d.bucket === 'VENCIDO').length;
    const operationalPendencies = todayAlerts.length + openOccurrences + expiredDocs;

    // Availability distribution
    const availInPeriod = snapshot.availability.filter((a) => inRange(a.date, start, end));
    const availCounts = {
      disponivel:
        availInPeriod.length > 0
          ? availInPeriod.filter((a) => a.status === 'DISPONÍVEL').length
          : availableVehicles + operatingVehicles,
      indisponivel:
        availInPeriod.length > 0
          ? availInPeriod.filter((a) => a.status === 'INDISPONÍVEL').length
          : unavailableVehicles,
      backlog:
        availInPeriod.length > 0
          ? availInPeriod.filter((a) => a.status === 'BACKLOG').length
          : snapshot.vehicles.filter((v) => v.status === 'BACKLOG').length,
      manutencao:
        availInPeriod.length > 0
          ? availInPeriod.filter((a) => a.status === 'EM MANUTENÇÃO').length
          : maintenanceVehicles,
    };

    // Maintenances by type in period
    const maintInPeriod = snapshot.maintenances.filter((m) =>
      inRange(m.openedDate, start, end)
    );
    const maintByTypeMap = new Map<string, number>();
    for (const m of maintInPeriod) {
      maintByTypeMap.set(m.type, (maintByTypeMap.get(m.type) ?? 0) + 1);
    }

    // Occurrences by category in period
    const occByCatMap = new Map<string, number>();
    for (const o of occurrencesInPeriod) {
      occByCatMap.set(o.category, (occByCatMap.get(o.category) ?? 0) + 1);
    }

    // Daily trend for availability & productivity (up to last 10 active/recent dates in range)
    const dateSet = new Set<string>();
    availInPeriod.forEach((a) => dateSet.add(a.date));
    dtsInPeriod.forEach((d) => dateSet.add(d.operationDate));
    checklistsDone.forEach((c) => dateSet.add(c.date));
    const sortedDates = Array.from(dateSet).sort().slice(-10);

    const availHistoryPoints: TrendPoint[] = sortedDates.map((dt) => {
      const dayAv = availInPeriod.filter((a) => a.date === dt);
      return {
        label: dt.slice(5).split('-').reverse().join('/'),
        primary: dayAv.filter((a) => a.status === 'DISPONÍVEL').length,
        secondary: dayAv.filter((a) => a.status !== 'DISPONÍVEL').length,
      };
    });

    const productivityPoints: TrendPoint[] = sortedDates.map((dt) => {
      const dayDts = dtsInPeriod.filter((d) => d.operationDate === dt);
      const dayChks = checklistsDone.filter((c) => c.date === dt);
      return {
        label: dt.slice(5).split('-').reverse().join('/'),
        primary: dayDts.filter((d) => d.status === 'FINALIZADA' || d.status === 'EM ROTA').length,
        secondary: dayChks.length,
      };
    });

    return {
      totalVehicles,
      availableVehicles,
      unavailableVehicles,
      maintenanceVehicles,
      operatingVehicles,
      vehiclesWithRoute,
      vehiclesWithoutRoute,
      totalDrivers: snapshot.drivers.length,
      openDts,
      closedDts,
      pendingDts,
      checklistsDoneCount: checklistsDone.length,
      checklistsMissing,
      occurrencesCount: occurrencesInPeriod.length,
      operationalPendencies,
      availCounts,
      maintByType: Array.from(maintByTypeMap.entries()).map(([label, value]) => ({
        label,
        value,
      })),
      occByCat: Array.from(occByCatMap.entries()).map(([label, value]) => ({
        label,
        value,
      })),
      availHistoryPoints,
      productivityPoints,
    };
  }, [snapshot, range, todayAlerts.length, expiryItems]);

  const isDatabaseEmpty =
    snapshot.vehicles.length === 0 &&
    snapshot.drivers.length === 0 &&
    snapshot.dts.length === 0;

  const handleLoadDemo = async () => {
    setBusyDemo(true);
    try {
      await seedDemoDataset();
      await refreshData();
      notify('success', 'Registros de demonstração [DEMO] carregados localmente.');
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Falha ao carregar demonstração.');
    } finally {
      setBusyDemo(false);
    }
  };

  const handleClearDemo = () => {
    confirmAction({
      title: 'Remover registros de demonstração',
      description:
        'Esta ação remove apenas os registros identificados como [DEMO]. Todos os cadastros reais criados por você serão preservados.',
      confirmLabel: 'Remover apenas DEMO',
      onConfirm: async () => {
        const count = await removeAllDemoData();
        await refreshData();
        notify('success', `${count} registro(s) [DEMO] removidos.`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Painel Gerencial da Operação"
        subtitle={`Acompanhamento consolidado da frota, DTs, inspeções e pendências · Período: ${range.label}`}
        actions={
          <>
            <button
              type="button"
              onClick={() => setActiveModule('dts')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nova DT
            </button>
            <button
              type="button"
              onClick={() => setActiveModule('dt-import')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              <FileUp className="w-4 h-4" />
              Importar DT (PDF)
            </button>
          </>
        }
      />

      {/* Local storage & backup warning + Demo banner */}
      <div className="space-y-3">
        {backupOverdue && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 text-xs text-amber-950">
            <div className="flex items-start sm:items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                <strong>Armazenamento local ativo:</strong> os dados ficam salvos neste navegador
                (IndexedDB).{' '}
                {settings.lastBackupAt
                  ? `Último backup em ${formatDateTimeBR(settings.lastBackupAt)}.`
                  : 'Nenhum backup manual foi exportado ainda.'}{' '}
                Exporte cópias periódicas em JSON para evitar perda de dados.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('backup')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-amber-900 text-white hover:bg-amber-950 rounded-lg shrink-0 whitespace-nowrap"
            >
              <ArchiveRestore className="w-3.5 h-3.5" />
              Ir para Backup
            </button>
          </div>
        )}

        {isDatabaseEmpty && (
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white border border-slate-200 rounded-lg px-5 py-4">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Base operacional local pronta para uso
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Inicie cadastrando seus veículos e motoristas reais ou carregue um conjunto de
                  demonstração (identificado explicitamente como [DEMO]) para testar relatórios e
                  automações.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setActiveModule('vehicles')}
                className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap"
              >
                Cadastrar Veículo
              </button>
              <button
                type="button"
                disabled={busyDemo}
                onClick={handleLoadDemo}
                className="px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50 whitespace-nowrap"
              >
                {busyDemo ? 'Carregando...' : 'Carregar Dados DEMO'}
              </button>
            </div>
          </div>
        )}

        {hasDemoRecords && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 text-slate-100 rounded-lg px-4 py-2.5 text-xs">
            <span>
              Modo de demonstração ativo: registros marcados com <strong>[DEMO]</strong> são
              ilustrativos e não representam dados reais da Ampla Service.
            </span>
            <button
              type="button"
              onClick={handleClearDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white font-medium shrink-0 whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Limpar Registros DEMO
            </button>
          </div>
        )}
      </div>

      {/* Period Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['TODAY', 'Hoje'],
              ['YESTERDAY', 'Ontem'],
              ['LAST_7', 'Últimos 7 dias'],
              ['LAST_30', 'Últimos 30 dias'],
              ['THIS_MONTH', 'Mês atual'],
              ['LAST_MONTH', 'Mês anterior'],
              ['CUSTOM', 'Personalizado'],
            ] as [PeriodPreset, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setPreset(key)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                preset === key
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {preset === 'CUSTOM' && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-800"
            />
            <span className="text-slate-500">até</span>
            <input
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-md text-slate-800"
            />
          </div>
        )}
      </div>

      {/* 14 Main Operational KPIs */}
      <section aria-label="Indicadores Operacionais">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
          <KpiCard
            label="Veículos cadastrados"
            value={metrics.totalVehicles}
            onClick={() => setActiveModule('vehicles')}
          />
          <KpiCard
            label="Disponíveis"
            value={metrics.availableVehicles}
            accent="green"
            onClick={() => setActiveModule('availability')}
          />
          <KpiCard
            label="Em operação"
            value={metrics.operatingVehicles}
            accent="dark"
            onClick={() => setActiveModule('dts')}
          />
          <KpiCard
            label="Indisponíveis"
            value={metrics.unavailableVehicles}
            accent="red"
            onClick={() => setActiveModule('availability')}
          />
          <KpiCard
            label="Em manutenção"
            value={metrics.maintenanceVehicles}
            accent="amber"
            onClick={() => setActiveModule('maintenance')}
          />
          <KpiCard
            label="Veículos sem rota"
            value={metrics.vehiclesWithoutRoute}
            accent={metrics.vehiclesWithoutRoute > 0 ? 'amber' : 'neutral'}
            detail="No período filtrado"
            onClick={() => setActiveModule('availability')}
          />
          <KpiCard
            label="Motoristas"
            value={metrics.totalDrivers}
            onClick={() => setActiveModule('drivers')}
          />
          <KpiCard
            label="DTs abertas / rota"
            value={metrics.openDts}
            accent="dark"
            onClick={() => setActiveModule('dts')}
          />
          <KpiCard
            label="DTs encerradas"
            value={metrics.closedDts}
            accent="green"
            onClick={() => setActiveModule('dts')}
          />
          <KpiCard
            label="DTs pendentes"
            value={metrics.pendingDts}
            accent={metrics.pendingDts > 0 ? 'amber' : 'neutral'}
            onClick={() => setActiveModule('dts')}
          />
          <KpiCard
            label="Checklists realizados"
            value={metrics.checklistsDoneCount}
            accent="green"
            onClick={() => setActiveModule('checklists')}
          />
          <KpiCard
            label="Checklists pendentes"
            value={metrics.checklistsMissing}
            accent={metrics.checklistsMissing > 0 ? 'amber' : 'neutral'}
            detail="Veículos sem inspeção"
            onClick={() => setActiveModule('checklists')}
          />
          <KpiCard
            label="Ocorrências (período)"
            value={metrics.occurrencesCount}
            onClick={() => setActiveModule('occurrences')}
          />
          <KpiCard
            label="Pendências operacionais"
            value={metrics.operationalPendencies}
            accent={metrics.operationalPendencies > 0 ? 'red' : 'green'}
            detail="Alertas, ocorr. e docs"
            onClick={() => setActiveModule('availability')}
          />
        </div>
      </section>

      {/* Alerts Preview Strip if any */}
      {todayAlerts.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-4 mb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Conferência Automática de Disponibilidade (Hoje)
              </h2>
              <p className="text-xs text-slate-500">
                Inconsistências identificadas entre disponibilidade da frota, DTs e manutenção.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('availability')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Abrir central de disponibilidade
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {todayAlerts.slice(0, 4).map((alert) => (
              <div
                key={alert.id}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <StatusTag status={alert.severity} />
                  <span className="font-semibold text-slate-900">{alert.title}</span>
                  <span className="text-slate-600">{alert.description}</span>
                </div>
                <span className="font-mono text-slate-500 shrink-0">{alert.plate}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8 Interactive Charts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Disponibilidade da frota */}
        <DonutChart
          title="1. Disponibilidade da Frota"
          subtitle="Distribuição operacional no período selecionado"
          centerLabel="Registros"
          slices={[
            { label: 'Disponível', value: metrics.availCounts.disponivel, color: '#15803d' },
            { label: 'Indisponível', value: metrics.availCounts.indisponivel, color: '#dc2626' },
            { label: 'Backlog', value: metrics.availCounts.backlog, color: '#475569' },
            { label: 'Em manutenção', value: metrics.availCounts.manutencao, color: '#d97706' },
          ]}
        />

        {/* 2. Veículos disponíveis x indisponíveis */}
        <DonutChart
          title="2. Veículos Disponíveis x Indisponíveis"
          subtitle="Comparativo direto da frota cadastrada"
          centerLabel="Frota"
          slices={[
            {
              label: 'Aptos (Disponíveis + Operação)',
              value: metrics.availableVehicles + metrics.operatingVehicles,
              color: '#16a34a',
            },
            {
              label: 'Parados (Indisponível + Manut.)',
              value: metrics.unavailableVehicles + metrics.maintenanceVehicles,
              color: '#0f172a',
            },
          ]}
        />

        {/* 3. Veículos com rota x sem rota */}
        <DonutChart
          title="3. Veículos com Rota x Sem Rota"
          subtitle="Vinculação a DTs ativas no período"
          centerLabel="Veículos"
          slices={[
            { label: 'Com rota (DT vinculada)', value: metrics.vehiclesWithRoute, color: '#15803d' },
            { label: 'Sem rota', value: metrics.vehiclesWithoutRoute, color: '#94a3b8' },
          ]}
        />

        {/* 4. DTs abertas x encerradas */}
        <DonutChart
          title="4. DTs Abertas x Encerradas"
          subtitle="Status dos Documentos de Transporte no período"
          centerLabel="DTs"
          slices={[
            { label: 'Abertas / Em Rota', value: metrics.openDts, color: '#0f172a' },
            { label: 'Finalizadas', value: metrics.closedDts, color: '#15803d' },
            { label: 'Pendentes', value: metrics.pendingDts, color: '#d97706' },
          ]}
        />

        {/* 5. Histórico de disponibilidade por período */}
        <VerticalTrendChart
          title="5. Histórico de Disponibilidade por Período"
          subtitle="Comparativo diário de veículos disponíveis x não disponíveis"
          points={metrics.availHistoryPoints}
          primaryLabel="Disponíveis"
          secondaryLabel="Indisp. / Manut. / Backlog"
          primaryColor="#15803d"
          secondaryColor="#dc2626"
        />

        {/* 6. Manutenções realizadas */}
        <HorizontalBarChart
          title="6. Manutenções por Tipo"
          subtitle="Ordens de manutenção abertas no período"
          items={metrics.maintByType}
          barColor="#0f172a"
        />

        {/* 7. Ocorrências por categoria */}
        <HorizontalBarChart
          title="7. Ocorrências por Categoria"
          subtitle="Registros operacionais e tratativas no período"
          items={metrics.occByCat}
          barColor="#d97706"
        />

        {/* 8. Produtividade operacional */}
        <VerticalTrendChart
          title="8. Produtividade Operacional"
          subtitle="DTs em rota/finalizadas x Checklists realizados por data"
          points={metrics.productivityPoints}
          primaryLabel="DTs Ativas/Finalizadas"
          secondaryLabel="Checklists"
          primaryColor="#15803d"
          secondaryColor="#0f172a"
        />
      </section>
    </div>
  );
};
