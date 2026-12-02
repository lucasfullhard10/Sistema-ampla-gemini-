import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Edit2, Eye, Plus, Trash2 } from 'lucide-react';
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
import { removeVehicle, saveVehicle } from '../services/operationService';
import { Vehicle, VehicleStatus, VehicleType } from '../types/models';
import {
  formatCurrencyBRL,
  formatDateBR,
  formatNumberBR,
  formatPlateDisplay,
  normalizePlate,
  todayISO,
} from '../utils/formatters';

const VEHICLE_TYPES: VehicleType[] = [
  'Truck',
  'Toco',
  'VUC',
  'Van',
  'Van Furgão',
  'Van Master',
  'Outros',
];

const VEHICLE_STATUSES: VehicleStatus[] = [
  'DISPONÍVEL',
  'EM OPERAÇÃO',
  'EM MANUTENÇÃO',
  'INDISPONÍVEL',
  'BACKLOG',
];

const PAGE_SIZE = 10;

export const VehiclesView: React.FC = () => {
  const {
    snapshot,
    refreshData,
    notify,
    confirmAction,
    selectedVehicleIdForNav,
    setSelectedVehicleIdForNav,
  } = useApp();

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [sortField, setSortField] = useState<'plate' | 'type' | 'status' | 'palletCount'>('plate');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [detailVehicle, setDetailVehicle] = useState<Vehicle | null>(null);
  const [detailTab, setDetailTab] = useState<
    'resumo' | 'dts' | 'manutencoes' | 'checklists' | 'inspecoes'
  >('resumo');

  // Form state
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [brand, setBrand] = useState('');
  const [type, setType] = useState<VehicleType>('Truck');
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [loadCapacityKg, setLoadCapacityKg] = useState<number>(6000);
  const [allowedWeightKg, setAllowedWeightKg] = useState<number>(10000);
  const [palletCount, setPalletCount] = useState<number>(8);
  const [driverId, setDriverId] = useState<string>('');
  const [status, setStatus] = useState<VehicleStatus>('DISPONÍVEL');
  const [registrationDate, setRegistrationDate] = useState<string>(todayISO());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (selectedVehicleIdForNav) {
      const found = snapshot.vehicles.find((v) => v.id === selectedVehicleIdForNav);
      if (found) {
        setDetailVehicle(found);
        setDetailTab('resumo');
      }
      setSelectedVehicleIdForNav(null);
    }
  }, [selectedVehicleIdForNav, setSelectedVehicleIdForNav, snapshot.vehicles]);

  const driverMap = useMemo(() => {
    const m = new Map<string, string>();
    snapshot.drivers.forEach((d) => m.set(d.id, d.fullName));
    return m;
  }, [snapshot.drivers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = snapshot.vehicles.filter((v) => {
      if (filterType !== 'ALL' && v.type !== filterType) return false;
      if (filterStatus !== 'ALL' && v.status !== filterStatus) return false;
      if (!q) return true;
      const dName = v.driverId ? (driverMap.get(v.driverId) ?? '').toLowerCase() : '';
      return (
        v.plate.toLowerCase().includes(q) ||
        formatPlateDisplay(v.plate).toLowerCase().includes(q) ||
        v.model.toLowerCase().includes(q) ||
        v.brand.toLowerCase().includes(q) ||
        dName.includes(q)
      );
    });

    list.sort((a, b) => {
      const av = a[sortField];
      const bv = b[sortField];
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortAsc ? av - bv : bv - av;
      }
      return sortAsc
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
    return list;
  }, [snapshot.vehicles, filterType, filterStatus, search, driverMap, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNewForm = () => {
    setEditing(null);
    setPlate('');
    setModel('');
    setBrand('');
    setType('Truck');
    setYear(new Date().getFullYear());
    setLoadCapacityKg(6000);
    setAllowedWeightKg(10000);
    setPalletCount(8);
    setDriverId('');
    setStatus('DISPONÍVEL');
    setRegistrationDate(todayISO());
    setNotes('');
    setFormOpen(true);
  };

  const openEditForm = (v: Vehicle) => {
    setEditing(v);
    setPlate(v.plate);
    setModel(v.model);
    setBrand(v.brand);
    setType(v.type);
    setYear(v.year);
    setLoadCapacityKg(v.loadCapacityKg);
    setAllowedWeightKg(v.allowedWeightKg);
    setPalletCount(v.palletCount);
    setDriverId(v.driverId ?? '');
    setStatus(v.status);
    setRegistrationDate(v.registrationDate);
    setNotes(v.notes ?? '');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPlate = normalizePlate(plate);
    if (cleanPlate.length < 7) {
      notify('error', 'Informe uma placa válida com 7 caracteres (ex: ABC1D23 ou ABC1234).');
      return;
    }
    if (!model.trim() || !brand.trim()) {
      notify('error', 'Preencha marca e modelo do veículo.');
      return;
    }

    setSaving(true);
    try {
      await saveVehicle({
        id: editing?.id,
        plate: cleanPlate,
        model: model.trim(),
        brand: brand.trim(),
        type,
        year: Number(year) || new Date().getFullYear(),
        loadCapacityKg: Number(loadCapacityKg) || 0,
        allowedWeightKg: Number(allowedWeightKg) || 0,
        palletCount: Number(palletCount) || 0,
        driverId: driverId || undefined,
        status,
        registrationDate,
        notes: notes.trim() || undefined,
        isDemo: editing?.isDemo,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', editing ? 'Veículo atualizado com sucesso.' : 'Veículo cadastrado com sucesso.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar veículo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (v: Vehicle) => {
    confirmAction({
      title: `Excluir veículo ${formatPlateDisplay(v.plate)}`,
      description:
        'Deseja excluir este veículo do cadastro? Registros históricos (DTs, checklists, manutenções) permanecerão no banco para auditoria.',
      onConfirm: async () => {
        await removeVehicle(v);
        await refreshData();
        if (detailVehicle?.id === v.id) setDetailVehicle(null);
        notify('success', `Veículo ${formatPlateDisplay(v.plate)} excluído.`);
      },
    });
  };

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortAsc(!sortAsc);
    else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  // Detail sheet computed relations
  const detailData = useMemo(() => {
    if (!detailVehicle) return null;
    const p = normalizePlate(detailVehicle.plate);
    const dts = snapshot.dts
      .filter((d) => d.vehicleId === detailVehicle.id || normalizePlate(d.plate) === p)
      .sort((a, b) => b.operationDate.localeCompare(a.operationDate));
    const maints = snapshot.maintenances
      .filter((m) => m.vehicleId === detailVehicle.id || normalizePlate(m.plate) === p)
      .sort((a, b) => b.openedDate.localeCompare(a.openedDate));
    const chks = snapshot.checklists
      .filter((c) => c.vehicleId === detailVehicle.id || normalizePlate(c.plate) === p)
      .sort((a, b) => b.date.localeCompare(a.date));
    const blitz = snapshot.blitz
      .filter((b) => b.vehicleId === detailVehicle.id || normalizePlate(b.plate) === p)
      .sort((a, b) => b.date.localeCompare(a.date));
    const visits = snapshot.routeVisits
      .filter((r) => r.vehicleId === detailVehicle.id || normalizePlate(r.plate) === p)
      .sort((a, b) => b.date.localeCompare(a.date));
    const occs = snapshot.occurrences
      .filter((o) => o.vehicleId === detailVehicle.id || normalizePlate(o.plate) === p)
      .sort((a, b) => b.date.localeCompare(a.date));

    const lastDt = dts[0];
    return { dts, maints, chks, blitz, visits, occs, lastDt };
  }, [detailVehicle, snapshot]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cadastro de Veículos"
        subtitle="Frota operacional, capacidades, motoristas vinculados e ficha técnica individual"
        actions={
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo Veículo
          </button>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <KpiCard label="Total da frota" value={snapshot.vehicles.length} />
        <KpiCard
          label="Disponíveis"
          value={snapshot.vehicles.filter((v) => v.status === 'DISPONÍVEL').length}
          accent="green"
        />
        <KpiCard
          label="Em operação"
          value={snapshot.vehicles.filter((v) => v.status === 'EM OPERAÇÃO').length}
        />
        <KpiCard
          label="Em manutenção"
          value={snapshot.vehicles.filter((v) => v.status === 'EM MANUTENÇÃO').length}
          accent="amber"
        />
        <KpiCard
          label="Indisponíveis / Backlog"
          value={
            snapshot.vehicles.filter(
              (v) => v.status === 'INDISPONÍVEL' || v.status === 'BACKLOG'
            ).length
          }
          accent="red"
        />
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={(val) => {
            setSearch(val);
            setPage(1);
          }}
          placeholder="Pesquisar por placa, modelo, marca ou motorista..."
        />
        <select
          value={filterType}
          onChange={(e) => {
            setFilterType(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800"
        >
          <option value="ALL">Todos os tipos</option>
          {VEHICLE_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={filterStatus}
          onChange={(e) => {
            setFilterStatus(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-800"
        >
          <option value="ALL">Todos os status</option>
          {VEHICLE_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum veículo encontrado"
          description={
            snapshot.vehicles.length === 0
              ? 'Cadastre o primeiro veículo da Ampla Service para vinculá-lo a motoristas, DTs, checklists e manutenções.'
              : 'Nenhum veículo corresponde aos filtros aplicados.'
          }
          actionLabel={snapshot.vehicles.length === 0 ? 'Cadastrar Veículo' : undefined}
          onAction={snapshot.vehicles.length === 0 ? openNewForm : undefined}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('plate')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Placa <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Marca / Modelo</th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('type')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Tipo <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">Capacidade</th>
                  <th className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => toggleSort('palletCount')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Paletes <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4">Motorista vinculado</th>
                  <th className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleSort('status')}
                      className="inline-flex items-center gap-1 hover:text-slate-900"
                    >
                      Status <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((v) => (
                  <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                      {formatPlateDisplay(v.plate)}
                      {v.isDemo && (
                        <span className="ml-1.5 text-[10px] font-sans text-slate-500">[DEMO]</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">
                      <div className="font-medium">
                        {v.brand} {v.model}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">Ano {v.year}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">{v.type}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {formatNumberBR(v.loadCapacityKg)} kg
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 font-medium">
                      {v.palletCount}
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">
                      {v.driverId ? driverMap.get(v.driverId) ?? '—' : 'Sem motorista'}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusTag status={v.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailVehicle(v);
                            setDetailTab('resumo');
                          }}
                          title="Ficha individual do veículo"
                          className="p-1.5 rounded text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditForm(v)}
                          title="Editar veículo"
                          className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(v)}
                          title="Excluir veículo"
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

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Editar Veículo · ${formatPlateDisplay(editing.plate)}` : 'Novo Veículo'}
        subtitle="Dados cadastrais e técnicos integrados com os módulos operacionais"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Placa *</label>
              <input
                type="text"
                required
                maxLength={8}
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                placeholder="ABC1D23"
                className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Marca *</label>
              <input
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="Mercedes-Benz, VW..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Modelo *</label>
              <input
                type="text"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Atego 2426, Delivery..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tipo de veículo
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as VehicleType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {VEHICLE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ano</label>
              <input
                type="number"
                min={1980}
                max={2035}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Status operacional
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as VehicleStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {VEHICLE_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Capacidade de carga (kg)
              </label>
              <input
                type="number"
                min={0}
                value={loadCapacityKg}
                onChange={(e) => setLoadCapacityKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Peso permitido / PBT (kg)
              </label>
              <input
                type="number"
                min={0}
                value={allowedWeightKg}
                onChange={(e) => setAllowedWeightKg(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quantidade de paletes
              </label>
              <input
                type="number"
                min={0}
                value={palletCount}
                onChange={(e) => setPalletCount(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Motorista vinculado
              </label>
              <select
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Sem motorista vinculado</option>
                {snapshot.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} ({d.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data de cadastro
              </label>
              <input
                type="date"
                value={registrationDate}
                onChange={(e) => setRegistrationDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Observações</label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Informações complementares, restrições de circulação, implemento..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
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
              {saving ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Cadastrar Veículo'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Individual Vehicle Operational Sheet Modal */}
      <Modal
        open={Boolean(detailVehicle)}
        onClose={() => setDetailVehicle(null)}
        title={
          detailVehicle
            ? `Ficha Operacional · ${formatPlateDisplay(detailVehicle.plate)}`
            : ''
        }
        subtitle={
          detailVehicle
            ? `${detailVehicle.brand} ${detailVehicle.model} (${detailVehicle.type}, ${detailVehicle.year})`
            : ''
        }
        maxWidthClass="max-w-4xl"
      >
        {detailVehicle && detailData && (
          <div className="space-y-5">
            {/* Sub-navigation tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
              {(
                [
                  ['resumo', 'Resumo Técnico'],
                  ['dts', `DTs (${detailData.dts.length})`],
                  ['manutencoes', `Manutenções (${detailData.maints.length})`],
                  ['checklists', `Checklists (${detailData.chks.length})`],
                  [
                    'inspecoes',
                    `Blitz, Visitas e Ocorr. (${
                      detailData.blitz.length + detailData.visits.length + detailData.occs.length
                    })`,
                  ],
                ] as const
              ).map(([tabKey, label]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setDetailTab(tabKey)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    detailTab === tabKey
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {detailTab === 'resumo' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <KpiCard label="DTs realizadas" value={detailData.dts.length} />
                  <KpiCard
                    label="DTs abertas/rota"
                    value={
                      detailData.dts.filter((d) => d.status === 'ABERTA' || d.status === 'EM ROTA')
                        .length
                    }
                  />
                  <KpiCard
                    label="DTs encerradas"
                    value={detailData.dts.filter((d) => d.status === 'FINALIZADA').length}
                    accent="green"
                  />
                  <KpiCard
                    label="Última rota"
                    value={
                      detailData.lastDt ? formatDateBR(detailData.lastDt.operationDate) : 'Sem rota'
                    }
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border border-slate-200 rounded-lg p-4">
                  <div>
                    <span className="text-xs text-slate-500">Status atual</span>
                    <div className="mt-1">
                      <StatusTag status={detailVehicle.status} />
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Motorista vinculado</span>
                    <div className="mt-1 font-medium text-slate-900">
                      {detailVehicle.driverId
                        ? driverMap.get(detailVehicle.driverId) ?? '—'
                        : 'Não vinculado'}
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Capacidade / PBT / Paletes</span>
                    <div className="mt-1 font-mono tabular-nums text-slate-900">
                      {formatNumberBR(detailVehicle.loadCapacityKg)} kg · PBT{' '}
                      {formatNumberBR(detailVehicle.allowedWeightKg)} kg ·{' '}
                      {detailVehicle.palletCount} paletes
                    </div>
                  </div>
                  <div>
                    <span className="text-xs text-slate-500">Última operação (DT)</span>
                    <div className="mt-1 text-slate-900">
                      {detailData.lastDt
                        ? `DT ${detailData.lastDt.dtNumber} (${detailData.lastDt.destination || detailData.lastDt.origin})`
                        : 'Nenhuma operação registrada'}
                    </div>
                  </div>
                  {detailVehicle.notes && (
                    <div className="sm:col-span-2">
                      <span className="text-xs text-slate-500">Observações</span>
                      <div className="mt-1 text-slate-700">{detailVehicle.notes}</div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {detailTab === 'dts' && (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                {detailData.dts.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">
                    Nenhuma DT vinculada a este veículo.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3">Nº DT</th>
                        <th className="py-2.5 px-3">Data Operação</th>
                        <th className="py-2.5 px-3">Motorista</th>
                        <th className="py-2.5 px-3">Origem / Destino</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailData.dts.map((dt) => (
                        <tr key={dt.id}>
                          <td className="py-2 px-3 font-mono font-semibold">{dt.dtNumber}</td>
                          <td className="py-2 px-3 tabular-nums">
                            {formatDateBR(dt.operationDate)}
                          </td>
                          <td className="py-2 px-3">{dt.driverName || '—'}</td>
                          <td className="py-2 px-3">
                            {dt.origin} → {dt.destination || '—'}
                          </td>
                          <td className="py-2 px-3">
                            <StatusTag status={dt.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {detailTab === 'manutencoes' && (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                {detailData.maints.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">
                    Nenhuma manutenção registrada para este veículo.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3">Abertura</th>
                        <th className="py-2.5 px-3">Tipo</th>
                        <th className="py-2.5 px-3">Descrição</th>
                        <th className="py-2.5 px-3 text-right">Custo</th>
                        <th className="py-2.5 px-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailData.maints.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 px-3 tabular-nums">{formatDateBR(m.openedDate)}</td>
                          <td className="py-2 px-3 font-medium">{m.type}</td>
                          <td className="py-2 px-3">{m.problemDescription}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {formatCurrencyBRL(m.cost)}
                          </td>
                          <td className="py-2 px-3">
                            <StatusTag status={m.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {detailTab === 'checklists' && (
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                {detailData.chks.length === 0 ? (
                  <p className="p-6 text-sm text-slate-500 text-center">
                    Nenhum checklist realizado para este veículo.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3">Data / Hora</th>
                        <th className="py-2.5 px-3">Motorista</th>
                        <th className="py-2.5 px-3">Responsável</th>
                        <th className="py-2.5 px-3 text-right">KM</th>
                        <th className="py-2.5 px-3">Não conformidades</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailData.chks.map((c) => {
                        const ncCount = Object.values(c.items).filter(
                          (val) => val === 'NÃO CONFORME'
                        ).length;
                        return (
                          <tr key={c.id}>
                            <td className="py-2 px-3 tabular-nums">
                              {formatDateBR(c.date)} {c.time}
                            </td>
                            <td className="py-2 px-3">{c.driverName}</td>
                            <td className="py-2 px-3">{c.inspectorName}</td>
                            <td className="py-2 px-3 text-right font-mono tabular-nums">
                              {formatNumberBR(c.mileage)}
                            </td>
                            <td className="py-2 px-3">
                              <StatusTag
                                status={ncCount > 0 ? `${ncCount} NÃO CONFORME` : 'CONFORME'}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {detailTab === 'inspecoes' && (
              <div className="space-y-4 text-xs">
                <div>
                  <h4 className="font-semibold text-slate-900 mb-2">
                    Blitz ({detailData.blitz.length})
                  </h4>
                  {detailData.blitz.length === 0 ? (
                    <p className="text-slate-500">Nenhuma blitz registrada.</p>
                  ) : (
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {detailData.blitz.map((b) => (
                        <div key={b.id} className="p-3 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold">
                              Blitz de {b.blitzType === 'SAIDA' ? 'Saída' : 'Retorno'}
                            </span>{' '}
                            · {formatDateBR(b.date)} {b.time} · Resp.: {b.responsible}
                          </div>
                          <StatusTag status={b.result} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-semibold text-slate-900 mb-2">
                    Visitas em Rota ({detailData.visits.length})
                  </h4>
                  {detailData.visits.length === 0 ? (
                    <p className="text-slate-500">Nenhuma visita registrada.</p>
                  ) : (
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {detailData.visits.map((r) => (
                        <div key={r.id} className="p-3">
                          <div className="font-semibold">
                            {formatDateBR(r.date)} · {r.location} (Resp.: {r.visitorName})
                          </div>
                          <div className="text-slate-600 mt-0.5">{r.situationFound}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <h4 className="font-semibold text-slate-900 mb-2">
                    Ocorrências ({detailData.occs.length})
                  </h4>
                  {detailData.occs.length === 0 ? (
                    <p className="text-slate-500">Nenhuma ocorrência registrada.</p>
                  ) : (
                    <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                      {detailData.occs.map((o) => (
                        <div key={o.id} className="p-3 flex items-center justify-between gap-2">
                          <div>
                            <span className="font-mono font-semibold">{o.occurrenceNumber}</span> ·{' '}
                            {o.category} · {formatDateBR(o.date)}
                            <div className="text-slate-600">{o.description}</div>
                          </div>
                          <StatusTag status={o.status} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
