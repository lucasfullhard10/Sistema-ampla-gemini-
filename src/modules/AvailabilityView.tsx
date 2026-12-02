import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit2,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  SearchInput,
  StatusTag,
} from '../components/ui/CommonUI';
import { DonutChart } from '../components/ui/Charts';
import {
  computeAvailabilityAlerts,
  removeAvailability,
  saveAvailability,
  syncAvailabilityBatchFromVehicles,
} from '../services/operationService';
import { AvailabilityStatus, FleetAvailability } from '../types/models';
import {
  formatDateBR,
  formatNumberBR,
  formatPlateDisplay,
  normalizePlate,
  nowTimeHHMM,
  todayISO,
} from '../utils/formatters';

const AVAIL_STATUSES: AvailabilityStatus[] = [
  'DISPONÍVEL',
  'INDISPONÍVEL',
  'BACKLOG',
  'EM MANUTENÇÃO',
];

export const AvailabilityView: React.FC = () => {
  const { snapshot, refreshData, notify, confirmAction, settings, setActiveModule } = useApp();

  const [dateFilter, setDateFilter] = useState<string>(todayISO());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<FleetAvailability | null>(null);

  const [vehicleId, setVehicleId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(nowTimeHHMM());
  const [status, setStatus] = useState<AvailabilityStatus>('DISPONÍVEL');
  const [dtId, setDtId] = useState('');
  const [operationUnit, setOperationUnit] = useState(settings.defaultOperationUnit);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.availability
      .filter((a) => {
        if (dateFilter && a.date !== dateFilter) return false;
        if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
        if (!q) return true;
        return (
          a.plate.toLowerCase().includes(q) ||
          formatPlateDisplay(a.plate).toLowerCase().includes(q) ||
          (a.driverName ?? '').toLowerCase().includes(q) ||
          (a.dtNumber ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.plate.localeCompare(b.plate));
  }, [snapshot.availability, dateFilter, statusFilter, search]);

  const dateAlerts = useMemo(
    () => computeAvailabilityAlerts(snapshot, dateFilter || undefined),
    [snapshot, dateFilter]
  );

  const counts = useMemo(() => {
    const base = filtered;
    const disp = base.filter((a) => a.status === 'DISPONÍVEL').length;
    const indisp = base.filter((a) => a.status === 'INDISPONÍVEL').length;
    const backlog = base.filter((a) => a.status === 'BACKLOG').length;
    const manut = base.filter((a) => a.status === 'EM MANUTENÇÃO').length;
    const semRota = base.filter((a) => a.status === 'DISPONÍVEL' && !a.dtNumber && !a.hasRoute).length;
    return { disp, indisp, backlog, manut, semRota };
  }, [filtered]);

  const openNewForm = () => {
    setEditing(null);
    const firstVeh = snapshot.vehicles[0];
    setVehicleId(firstVeh?.id ?? '');
    setDriverId(firstVeh?.driverId ?? '');
    setDate(dateFilter || todayISO());
    setTime(nowTimeHHMM());
    setStatus('DISPONÍVEL');
    setDtId('');
    setOperationUnit(settings.defaultOperationUnit);
    setNotes('');
    setFormOpen(true);
  };

  const openEditForm = (rec: FleetAvailability) => {
    setEditing(rec);
    setVehicleId(rec.vehicleId);
    setDriverId(rec.driverId ?? '');
    setDate(rec.date);
    setTime(rec.time);
    setStatus(rec.status);
    setDtId(rec.dtId ?? '');
    setOperationUnit(rec.operationUnit);
    setNotes(rec.notes ?? '');
    setFormOpen(true);
  };

  const handleVehicleSelect = (vId: string) => {
    setVehicleId(vId);
    const v = snapshot.vehicles.find((item) => item.id === vId);
    if (v?.driverId) setDriverId(v.driverId);
    if (v?.status === 'EM MANUTENÇÃO') setStatus('EM MANUTENÇÃO');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = snapshot.vehicles.find((item) => item.id === vehicleId);
    if (!v) {
      notify('error', 'Selecione um veículo cadastrado.');
      return;
    }
    const d = snapshot.drivers.find((item) => item.id === driverId);
    const dt = snapshot.dts.find((item) => item.id === dtId);

    setSaving(true);
    try {
      await saveAvailability({
        id: editing?.id,
        date,
        time,
        vehicleId: v.id,
        plate: v.plate,
        driverId: d?.id,
        driverName: d?.fullName,
        vehicleType: v.type,
        loadCapacityKg: v.loadCapacityKg,
        palletCount: v.palletCount,
        status,
        hasRoute: Boolean(dt),
        dtId: dt?.id,
        dtNumber: dt?.dtNumber,
        operationUnit: operationUnit.trim() || 'Heineken Ships',
        notes: notes.trim() || undefined,
        isDemo: editing?.isDemo,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', 'Disponibilidade atualizada.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar disponibilidade.');
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateFromFleet = async () => {
    if (snapshot.vehicles.length === 0) {
      notify('info', 'Cadastre veículos primeiro para gerar o espelho de disponibilidade.');
      return;
    }
    const targetDate = dateFilter || todayISO();
    const created = await syncAvailabilityBatchFromVehicles(
      targetDate,
      settings.defaultOperationUnit
    );
    await refreshData();
    notify(
      'success',
      created > 0
        ? `${created} registro(s) de disponibilidade gerados para ${formatDateBR(targetDate)}.`
        : `Todos os veículos já possuem disponibilidade registrada em ${formatDateBR(targetDate)}.`
    );
  };

  const handleDelete = (rec: FleetAvailability) => {
    confirmAction({
      title: `Remover disponibilidade de ${formatPlateDisplay(rec.plate)}`,
      description: `Remover o registro do dia ${formatDateBR(rec.date)}?`,
      onConfirm: async () => {
        await removeAvailability(rec);
        await refreshData();
        notify('success', 'Registro de disponibilidade removido.');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Central de Disponibilidade da Frota"
        subtitle="Acompanhamento diário da operação Heineken com conferência automática de rota e DT"
        actions={
          <>
            <button
              type="button"
              onClick={handleGenerateFromFleet}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Gerar Espelho da Frota ({formatDateBR(dateFilter || todayISO())})
            </button>
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Registrar Disponibilidade
            </button>
          </>
        }
      />

      {/* Heineken Operation Summary + Pie Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-3 gap-3 content-start">
          <KpiCard label="Disponíveis" value={counts.disp} accent="green" />
          <KpiCard label="Disponível sem Rota / DT" value={counts.semRota} accent={counts.semRota > 0 ? 'amber' : 'green'} />
          <KpiCard label="Indisponíveis" value={counts.indisp} accent="red" />
          <KpiCard label="Backlog" value={counts.backlog} />
          <KpiCard label="Em manutenção" value={counts.manut} accent="amber" />
          <KpiCard
            label="Inconsistências detectadas"
            value={dateAlerts.length}
            accent={dateAlerts.length > 0 ? 'red' : 'green'}
          />
        </div>

        <DonutChart
          title="Distribuição — Operação Heineken"
          subtitle={dateFilter ? `Data: ${formatDateBR(dateFilter)}` : 'Todas as datas'}
          centerLabel="Veículos"
          slices={[
            { label: 'Disponíveis', value: counts.disp, color: '#15803d' },
            { label: 'Indisponíveis', value: counts.indisp, color: '#dc2626' },
            { label: 'Backlog', value: counts.backlog, color: '#475569' },
            { label: 'Em manutenção', value: counts.manut, color: '#d97706' },
          ]}
        />
      </div>

      {/* Consistency Alerts */}
      {dateAlerts.length > 0 && (
        <div className="bg-white border border-amber-300 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Conferência Operacional Automática ({dateAlerts.length} sinalização(ões))
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('dts')}
              className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              Ir para Gestão de DTs
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {dateAlerts.map((alt) => (
              <div
                key={alt.id}
                className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <StatusTag status={alt.severity} />
                  <span className="font-semibold text-slate-900">{alt.title}</span>
                  <span className="text-slate-600">{alt.description}</span>
                </div>
                {alt.availabilityId && (
                  <button
                    type="button"
                    onClick={() => {
                      const rec = snapshot.availability.find((x) => x.id === alt.availabilityId);
                      if (rec) openEditForm(rec);
                    }}
                    className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded shrink-0 self-start sm:self-center"
                  >
                    Ajustar registro
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filters + View Switch */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-800"
        />
        {dateFilter && (
          <button
            type="button"
            onClick={() => setDateFilter('')}
            className="text-xs text-slate-600 hover:text-slate-900 underline"
          >
            Ver todas as datas
          </button>
        )}
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Filtrar por placa, motorista ou DT..."
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-800"
        >
          <option value="ALL">Todos os status</option>
          {AVAIL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md ${
              viewMode === 'table' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Tabela
          </button>
          <button
            type="button"
            onClick={() => setViewMode('cards')}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md ${
              viewMode === 'cards' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            Cards
          </button>
        </div>
      </div>

      {/* Data Table / Cards */}
      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum registro de disponibilidade para o filtro"
          description="Clique em 'Gerar Espelho da Frota' para preencher automaticamente todos os veículos cadastrados nesta data."
          actionLabel="Gerar Espelho da Frota"
          onAction={handleGenerateFromFleet}
        />
      ) : viewMode === 'table' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Placa</th>
                  <th className="py-3 px-4">Motorista</th>
                  <th className="py-3 px-4">Tipo / Cap. / Paletes</th>
                  <th className="py-3 px-4">Possui Rota / DT</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((a) => {
                  const semDtAlert = a.status === 'DISPONÍVEL' && !a.dtNumber && !a.hasRoute;
                  return (
                    <tr key={a.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 text-xs tabular-nums whitespace-nowrap">
                        <div className="font-medium text-slate-900">{formatDateBR(a.date)}</div>
                        <div className="text-slate-500">{a.time}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {formatPlateDisplay(a.plate)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">
                        {a.driverName || <span className="text-red-700 text-xs">Sem motorista</span>}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700 tabular-nums">
                        {a.vehicleType} · {formatNumberBR(a.loadCapacityKg)} kg · {a.palletCount} plt
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        {a.dtNumber ? (
                          <span className="font-mono font-semibold text-emerald-800">
                            Sim · DT {a.dtNumber}
                          </span>
                        ) : semDtAlert ? (
                          <StatusTag status="DISPONÍVEL SEM ROTA / SEM DT" />
                        ) : (
                          <span className="text-slate-500">Não</span>
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusTag status={a.status} />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditForm(a)}
                          className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(a)}
                          className="p-1.5 rounded text-slate-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((a) => {
            const semDtAlert = a.status === 'DISPONÍVEL' && !a.dtNumber && !a.hasRoute;
            return (
              <div
                key={a.id}
                className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono font-bold text-base text-slate-900">
                      {formatPlateDisplay(a.plate)}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {a.vehicleType} · {a.palletCount} paletes · {formatNumberBR(a.loadCapacityKg)} kg
                    </div>
                  </div>
                  <StatusTag status={a.status} />
                </div>

                <div className="text-xs text-slate-700 space-y-1 border-t border-slate-100 pt-2.5">
                  <div>
                    <strong>Motorista:</strong> {a.driverName || 'Não vinculado'}
                  </div>
                  <div>
                    <strong>Data/Hora:</strong> {formatDateBR(a.date)} às {a.time}
                  </div>
                  <div>
                    <strong>DT vinculada:</strong>{' '}
                    {a.dtNumber ? (
                      <span className="font-mono font-semibold text-emerald-800">{a.dtNumber}</span>
                    ) : (
                      'Nenhuma'
                    )}
                  </div>
                  {semDtAlert && (
                    <div className="pt-1">
                      <StatusTag status="DISPONÍVEL SEM ROTA / SEM DT" />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => openEditForm(a)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(a)}
                    className="px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded"
                  >
                    Excluir
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Form */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Editar Disponibilidade · ${formatPlateDisplay(editing.plate)}` : 'Registrar Disponibilidade'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Veículo *</label>
              <select
                required
                value={vehicleId}
                onChange={(e) => handleVehicleSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Selecione um veículo...</option>
                {snapshot.vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {formatPlateDisplay(v.plate)} · {v.brand} {v.model} ({v.type})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Motorista</label>
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Sem motorista</option>
                {snapshot.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Data *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Horário *</label>
              <input
                type="time"
                required
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status *</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AvailabilityStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {AVAIL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                DT vinculada (opcional)
              </label>
              <select
                value={dtId}
                onChange={(e) => setDtId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Sem DT vinculada</option>
                {snapshot.dts
                  .filter((d) => d.status !== 'CANCELADA')
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      DT {d.dtNumber} · {formatPlateDisplay(d.plate)} ({formatDateBR(d.operationDate)})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Unidade operacional
              </label>
              <input
                type="text"
                value={operationUnit}
                onChange={(e) => setOperationUnit(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Observações</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar Disponibilidade'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
