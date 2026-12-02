import React, { useMemo, useState } from 'react';
import { CheckCircle2, Edit2, FileUp, Plus, Search, Trash2, Truck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  PaginationBar,
  SearchInput,
  StatusTag,
} from '../components/ui/CommonUI';
import { removeDT, saveDT } from '../services/operationService';
import { DTStatus, TransportDocument } from '../types/models';
import {
  formatDateBR,
  formatPlateDisplay,
  normalizePlate,
  nowTimeHHMM,
  todayISO,
} from '../utils/formatters';

const DT_STATUSES: DTStatus[] = ['ABERTA', 'EM ROTA', 'PENDENTE', 'FINALIZADA', 'CANCELADA'];
const PAGE_SIZE = 10;

export const DTsView: React.FC = () => {
  const { snapshot, refreshData, notify, confirmAction, settings, setActiveModule } = useApp();

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterVehicleId, setFilterVehicleId] = useState('ALL');
  const [filterDriverId, setFilterDriverId] = useState('ALL');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TransportDocument | null>(null);
  const [vehicleHistoryModal, setVehicleHistoryModal] = useState<string | null>(null);

  // Form
  const [dtNumber, setDtNumber] = useState('');
  const [issueDate, setIssueDate] = useState(todayISO());
  const [operationDate, setOperationDate] = useState(todayISO());
  const [vehicleId, setVehicleId] = useState('');
  const [plate, setPlate] = useState('');
  const [driverId, setDriverId] = useState('');
  const [driverName, setDriverName] = useState('');
  const [origin, setOrigin] = useState('CD Heineken');
  const [destination, setDestination] = useState('');
  const [client, setClient] = useState(settings.defaultClient);
  const [operationUnit, setOperationUnit] = useState(settings.defaultOperationUnit);
  const [deliveryCount, setDeliveryCount] = useState<number>(1);
  const [status, setStatus] = useState<DTStatus>('ABERTA');
  const [departureTime, setDepartureTime] = useState('06:00');
  const [returnTime, setReturnTime] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const vehiclesWithoutDtToday = useMemo(() => {
    const today = todayISO();
    const platesWithDt = new Set(
      snapshot.dts
        .filter((d) => d.operationDate === today && d.status !== 'CANCELADA')
        .map((d) => normalizePlate(d.plate))
    );
    return snapshot.vehicles.filter(
      (v) => v.status !== 'EM MANUTENÇÃO' && !platesWithDt.has(normalizePlate(v.plate))
    );
  }, [snapshot.vehicles, snapshot.dts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.dts
      .filter((d) => {
        if (filterStatus !== 'ALL' && d.status !== filterStatus) return false;
        if (filterVehicleId !== 'ALL' && d.vehicleId !== filterVehicleId) return false;
        if (filterDriverId !== 'ALL' && d.driverId !== filterDriverId) return false;
        if (startDate && d.operationDate < startDate) return false;
        if (endDate && d.operationDate > endDate) return false;
        if (!q) return true;
        return (
          d.dtNumber.toLowerCase().includes(q) ||
          d.plate.toLowerCase().includes(q) ||
          formatPlateDisplay(d.plate).toLowerCase().includes(q) ||
          d.driverName.toLowerCase().includes(q) ||
          d.destination.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.operationDate.localeCompare(a.operationDate));
  }, [
    snapshot.dts,
    filterStatus,
    filterVehicleId,
    filterDriverId,
    startDate,
    endDate,
    search,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNew = (preVehicleId?: string) => {
    setEditing(null);
    const v =
      snapshot.vehicles.find((x) => x.id === preVehicleId) ?? snapshot.vehicles[0] ?? null;
    const drv = v?.driverId ? snapshot.drivers.find((d) => d.id === v.driverId) : undefined;
    setDtNumber('');
    setIssueDate(todayISO());
    setOperationDate(todayISO());
    setVehicleId(v?.id ?? '');
    setPlate(v?.plate ?? '');
    setDriverId(drv?.id ?? '');
    setDriverName(drv?.fullName ?? '');
    setOrigin('CD Heineken');
    setDestination('');
    setClient(settings.defaultClient);
    setOperationUnit(settings.defaultOperationUnit);
    setDeliveryCount(1);
    setStatus('ABERTA');
    setDepartureTime('06:00');
    setReturnTime('');
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (d: TransportDocument) => {
    setEditing(d);
    setDtNumber(d.dtNumber);
    setIssueDate(d.issueDate);
    setOperationDate(d.operationDate);
    setVehicleId(d.vehicleId ?? '');
    setPlate(d.plate);
    setDriverId(d.driverId ?? '');
    setDriverName(d.driverName);
    setOrigin(d.origin);
    setDestination(d.destination);
    setClient(d.client);
    setOperationUnit(d.operationUnit);
    setDeliveryCount(d.deliveryCount ?? 1);
    setStatus(d.status);
    setDepartureTime(d.departureTime ?? '');
    setReturnTime(d.returnTime ?? '');
    setNotes(d.notes ?? '');
    setFormOpen(true);
  };

  const handleVehicleSelect = (vId: string) => {
    setVehicleId(vId);
    const v = snapshot.vehicles.find((item) => item.id === vId);
    if (v) {
      setPlate(v.plate);
      if (v.driverId) {
        const d = snapshot.drivers.find((drv) => drv.id === v.driverId);
        if (d) {
          setDriverId(d.id);
          setDriverName(d.fullName);
        }
      }
    }
  };

  const handleDriverSelect = (dId: string) => {
    setDriverId(dId);
    const d = snapshot.drivers.find((item) => item.id === dId);
    if (d) setDriverName(d.fullName);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dtNumber.trim()) {
      notify('error', 'Informe o número da DT.');
      return;
    }
    if (!plate.trim()) {
      notify('error', 'Informe ou selecione a placa do veículo.');
      return;
    }
    setSaving(true);
    try {
      await saveDT({
        id: editing?.id,
        dtNumber: dtNumber.trim(),
        issueDate,
        operationDate,
        vehicleId: vehicleId || undefined,
        plate: normalizePlate(plate),
        driverId: driverId || undefined,
        driverName: driverName.trim(),
        origin: origin.trim(),
        destination: destination.trim(),
        client: client.trim(),
        operationUnit: operationUnit.trim(),
        deliveryCount: Number(deliveryCount) || 0,
        status,
        departureTime: departureTime || undefined,
        returnTime: returnTime || undefined,
        notes: notes.trim() || undefined,
        importedFromPdf: editing?.importedFromPdf,
        isDemo: editing?.isDemo,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', editing ? 'DT atualizada.' : 'DT cadastrada e vinculada à operação.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar DT.');
    } finally {
      setSaving(false);
    }
  };

  const handleCloseDT = async (dt: TransportDocument) => {
    try {
      await saveDT({
        ...dt,
        status: 'FINALIZADA',
        returnTime: dt.returnTime || nowTimeHHMM(),
      });
      await refreshData();
      notify('success', `DT ${dt.dtNumber} encerrada com sucesso.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao encerrar DT.');
    }
  };

  const handleDelete = (dt: TransportDocument) => {
    confirmAction({
      title: `Excluir DT ${dt.dtNumber}`,
      description: `Remover permanentemente a DT ${dt.dtNumber} (${formatPlateDisplay(dt.plate)})?`,
      onConfirm: async () => {
        await removeDT(dt);
        await refreshData();
        notify('success', `DT ${dt.dtNumber} excluída.`);
      },
    });
  };

  const vehicleHistoryData = useMemo(() => {
    if (!vehicleHistoryModal) return null;
    const v = snapshot.vehicles.find((x) => x.id === vehicleHistoryModal);
    if (!v) return null;
    const list = snapshot.dts
      .filter((d) => d.vehicleId === v.id || normalizePlate(d.plate) === normalizePlate(v.plate))
      .sort((a, b) => b.operationDate.localeCompare(a.operationDate));
    return {
      vehicle: v,
      list,
      openCount: list.filter((d) => d.status === 'ABERTA' || d.status === 'EM ROTA').length,
      closedCount: list.filter((d) => d.status === 'FINALIZADA').length,
      lastOp: list[0],
    };
  }, [vehicleHistoryModal, snapshot]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Gestão de DTs — Documentos de Transporte"
        subtitle="Emissão, acompanhamento em rota, encerramento e controle de DTs por veículo e motorista"
        actions={
          <>
            <button
              type="button"
              onClick={() => setActiveModule('dt-import')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <FileUp className="w-4 h-4" />
              Importar PDF (Heineken Ships)
            </button>
            <button
              type="button"
              onClick={() => openNew()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Nova DT
            </button>
          </>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <KpiCard label="Total de DTs" value={snapshot.dts.length} />
        <KpiCard
          label="Abertas / Em Rota"
          value={snapshot.dts.filter((d) => d.status === 'ABERTA' || d.status === 'EM ROTA').length}
        />
        <KpiCard
          label="Pendentes"
          value={snapshot.dts.filter((d) => d.status === 'PENDENTE').length}
          accent="amber"
        />
        <KpiCard
          label="Finalizadas"
          value={snapshot.dts.filter((d) => d.status === 'FINALIZADA').length}
          accent="green"
        />
        <KpiCard
          label="Veículos sem DT hoje"
          value={vehiclesWithoutDtToday.length}
          accent={vehiclesWithoutDtToday.length > 0 ? 'amber' : 'green'}
        />
      </div>

      {/* Vehicles without DT today */}
      {vehiclesWithoutDtToday.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h2 className="text-xs font-semibold text-slate-700">
              Veículos ativos sem DT na data de hoje ({formatDateBR(todayISO())})
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {vehiclesWithoutDtToday.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => openNew(v.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-200 rounded-md transition-colors"
              >
                <Truck className="w-3.5 h-3.5" />
                <span className="font-mono font-semibold">{formatPlateDisplay(v.plate)}</span>
                <span className="text-slate-500">· Criar DT</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Pesquisar por número da DT, placa, motorista ou destino..."
        />
        <select
          value={filterStatus}
          onChange={(e) => {
            setFilterStatus(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os status</option>
          {DT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={filterVehicleId}
          onChange={(e) => {
            setFilterVehicleId(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os veículos</option>
          {snapshot.vehicles.map((v) => (
            <option key={v.id} value={v.id}>
              {formatPlateDisplay(v.plate)}
            </option>
          ))}
        </select>
        <select
          value={filterDriverId}
          onChange={(e) => {
            setFilterDriverId(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os motoristas</option>
          {snapshot.drivers.map((d) => (
            <option key={d.id} value={d.id}>
              {d.fullName}
            </option>
          ))}
        </select>
        <div className="flex items-center gap-1.5 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-2 border border-slate-300 rounded-lg"
            title="Data inicial"
          />
          <span className="text-slate-400">a</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-2 border border-slate-300 rounded-lg"
            title="Data final"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum Documento de Transporte encontrado"
          description="Cadastre uma nova DT manualmente ou importe os PDFs da operação Heineken Ships."
          actionLabel="Nova DT"
          onAction={() => openNew()}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nº DT</th>
                  <th className="py-3 px-4">Operação</th>
                  <th className="py-3 px-4">Placa / Motorista</th>
                  <th className="py-3 px-4">Rota / Entregas</th>
                  <th className="py-3 px-4">Horários</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((dt) => (
                  <tr key={dt.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {dt.dtNumber}
                      {dt.importedFromPdf && (
                        <div className="text-[10px] font-sans text-emerald-700">PDF</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs tabular-nums whitespace-nowrap">
                      <div className="font-medium text-slate-900">
                        {formatDateBR(dt.operationDate)}
                      </div>
                      <div className="text-slate-500">{dt.operationUnit}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-slate-900">
                          {formatPlateDisplay(dt.plate)}
                        </span>
                        {dt.vehicleId && (
                          <button
                            type="button"
                            onClick={() => setVehicleHistoryModal(dt.vehicleId ?? null)}
                            title="Histórico de DTs deste veículo"
                            className="text-[11px] text-emerald-700 hover:underline"
                          >
                            <Search className="w-3 h-3 inline" />
                          </button>
                        )}
                      </div>
                      <div className="text-xs text-slate-600">{dt.driverName || 'Sem motorista'}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">
                      <div className="font-medium text-slate-900">
                        {dt.origin} → {dt.destination || '—'}
                      </div>
                      <div className="text-slate-500 tabular-nums">
                        {dt.client} · {dt.deliveryCount ?? 0} entrega(s)
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      Saída: {dt.departureTime || '—'}
                      <br />
                      Ret.: {dt.returnTime || '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusTag status={dt.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {dt.status !== 'FINALIZADA' && dt.status !== 'CANCELADA' && (
                          <button
                            type="button"
                            onClick={() => handleCloseDT(dt)}
                            title="Encerrar DT"
                            className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(dt)}
                          title="Editar DT"
                          className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(dt)}
                          title="Excluir DT"
                          className="p-1.5 rounded text-slate-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Create/Edit DT Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Editar DT ${editing.dtNumber}` : 'Novo Documento de Transporte (DT)'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Número da DT *
              </label>
              <input
                type="text"
                required
                value={dtNumber}
                onChange={(e) => setDtNumber(e.target.value)}
                placeholder="Ex: 8845120"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data de emissão
              </label>
              <input
                type="date"
                value={issueDate}
                onChange={(e) => setIssueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data da operação *
              </label>
              <input
                type="date"
                required
                value={operationDate}
                onChange={(e) => setOperationDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Veículo cadastrado
              </label>
              <select
                value={vehicleId}
                onChange={(e) => handleVehicleSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Selecionar veículo (ou informe placa abaixo)</option>
                {snapshot.vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {formatPlateDisplay(v.plate)} · {v.brand} {v.model} ({v.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Placa *</label>
              <input
                type="text"
                required
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                placeholder="ABC1D23"
                className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Motorista cadastrado
              </label>
              <select
                value={driverId}
                onChange={(e) => handleDriverSelect(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Selecionar motorista...</option>
                {snapshot.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome do motorista
              </label>
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Origem</label>
              <input
                type="text"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Destino</label>
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cliente</label>
              <input
                type="text"
                value={client}
                onChange={(e) => setClient(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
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
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Qtd. de entregas
              </label>
              <input
                type="number"
                min={0}
                value={deliveryCount}
                onChange={(e) => setDeliveryCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DTStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {DT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Horário de saída
              </label>
              <input
                type="time"
                value={departureTime}
                onChange={(e) => setDepartureTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Horário de retorno
              </label>
              <input
                type="time"
                value={returnTime}
                onChange={(e) => setReturnTime(e.target.value)}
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
              {saving ? 'Salvando...' : 'Salvar DT'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Vehicle DT History Modal */}
      <Modal
        open={Boolean(vehicleHistoryModal)}
        onClose={() => setVehicleHistoryModal(null)}
        title={
          vehicleHistoryData
            ? `Controle de DTs · ${formatPlateDisplay(vehicleHistoryData.vehicle.plate)}`
            : ''
        }
        maxWidthClass="max-w-3xl"
      >
        {vehicleHistoryData && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <KpiCard label="DTs realizadas" value={vehicleHistoryData.list.length} />
              <KpiCard label="DTs abertas/rota" value={vehicleHistoryData.openCount} />
              <KpiCard
                label="DTs encerradas"
                value={vehicleHistoryData.closedCount}
                accent="green"
              />
              <KpiCard
                label="Última rota"
                value={
                  vehicleHistoryData.lastOp
                    ? formatDateBR(vehicleHistoryData.lastOp.operationDate)
                    : '—'
                }
              />
            </div>

            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
              {vehicleHistoryData.list.map((d) => (
                <div key={d.id} className="p-3 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-semibold">DT {d.dtNumber}</span> ·{' '}
                    {formatDateBR(d.operationDate)} · {d.origin} → {d.destination || '—'} · Mot.:{' '}
                    {d.driverName || '—'}
                  </div>
                  <StatusTag status={d.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
