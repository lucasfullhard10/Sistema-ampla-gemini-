import React, { useMemo, useState } from 'react';
import { AlertTriangle, Edit2, Eye, Plus, Trash2 } from 'lucide-react';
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
import { removeDriver, saveDriver } from '../services/operationService';
import { Driver, DriverStatus } from '../types/models';
import {
  classifyExpiry,
  daysUntil,
  formatCPF,
  formatDateBR,
  formatPlateDisplay,
} from '../utils/formatters';

const DRIVER_STATUSES: DriverStatus[] = [
  'ATIVO',
  'INATIVO',
  'EM PROCESSO',
  'BLOQUEIO OPERACIONAL',
];

const PAGE_SIZE = 10;

export const DriversView: React.FC = () => {
  const { snapshot, refreshData, notify, confirmAction } = useApp();

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [detailDriver, setDetailDriver] = useState<Driver | null>(null);
  const [detailTab, setDetailTab] = useState<
    'resumo' | 'dts' | 'checklists' | 'blitz' | 'visitas' | 'ocorrencias'
  >('resumo');

  // Form fields
  const [fullName, setFullName] = useState('');
  const [cpf, setCpf] = useState('');
  const [phone, setPhone] = useState('');
  const [cnhNumber, setCnhNumber] = useState('');
  const [cnhCategory, setCnhCategory] = useState('D');
  const [cnhExpiry, setCnhExpiry] = useState('');
  const [asoNumber, setAsoNumber] = useState('');
  const [asoExpiry, setAsoExpiry] = useState('');
  const [integrationStatus, setIntegrationStatus] =
    useState<Driver['integrationStatus']>('APROVADA');
  const [integrationExpiry, setIntegrationExpiry] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [status, setStatus] = useState<DriverStatus>('ATIVO');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const vehicleMap = useMemo(() => {
    const m = new Map<string, string>();
    snapshot.vehicles.forEach((v) => m.set(v.id, `${formatPlateDisplay(v.plate)} (${v.model})`));
    return m;
  }, [snapshot.vehicles]);

  const expiringDriversAlerts = useMemo(() => {
    const list: { driver: Driver; doc: string; days: number }[] = [];
    for (const d of snapshot.drivers) {
      if (d.cnhExpiry) {
        const diff = daysUntil(d.cnhExpiry);
        if (diff !== null && diff <= 30) list.push({ driver: d, doc: 'CNH', days: diff });
      }
      if (d.asoExpiry) {
        const diff = daysUntil(d.asoExpiry);
        if (diff !== null && diff <= 30) list.push({ driver: d, doc: 'ASO', days: diff });
      }
      if (d.integrationExpiry && d.integrationStatus !== 'NÃO APLICÁVEL') {
        const diff = daysUntil(d.integrationExpiry);
        if (diff !== null && diff <= 30) list.push({ driver: d, doc: 'Integração', days: diff });
      }
    }
    return list.sort((a, b) => a.days - b.days);
  }, [snapshot.drivers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.drivers.filter((d) => {
      if (filterStatus !== 'ALL' && d.status !== filterStatus) return false;
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        d.cpf.toLowerCase().includes(q) ||
        d.cnhNumber.toLowerCase().includes(q) ||
        d.phone.toLowerCase().includes(q)
      );
    });
  }, [snapshot.drivers, filterStatus, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNewForm = () => {
    setEditing(null);
    setFullName('');
    setCpf('');
    setPhone('');
    setCnhNumber('');
    setCnhCategory('D');
    setCnhExpiry('');
    setAsoNumber('');
    setAsoExpiry('');
    setIntegrationStatus('APROVADA');
    setIntegrationExpiry('');
    setVehicleId('');
    setStatus('ATIVO');
    setNotes('');
    setFormOpen(true);
  };

  const openEditForm = (d: Driver) => {
    setEditing(d);
    setFullName(d.fullName);
    setCpf(d.cpf);
    setPhone(d.phone);
    setCnhNumber(d.cnhNumber);
    setCnhCategory(d.cnhCategory);
    setCnhExpiry(d.cnhExpiry);
    setAsoNumber(d.asoNumber);
    setAsoExpiry(d.asoExpiry);
    setIntegrationStatus(d.integrationStatus);
    setIntegrationExpiry(d.integrationExpiry ?? '');
    setVehicleId(d.vehicleId ?? '');
    setStatus(d.status);
    setNotes(d.notes ?? '');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      notify('error', 'Informe o nome completo do motorista.');
      return;
    }
    setSaving(true);
    try {
      await saveDriver({
        id: editing?.id,
        fullName: fullName.trim(),
        cpf: formatCPF(cpf),
        phone: phone.trim(),
        cnhNumber: cnhNumber.trim(),
        cnhCategory,
        cnhExpiry,
        asoNumber: asoNumber.trim(),
        asoExpiry,
        integrationStatus,
        integrationExpiry: integrationExpiry || undefined,
        vehicleId: vehicleId || undefined,
        status,
        notes: notes.trim() || undefined,
        isDemo: editing?.isDemo,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', editing ? 'Motorista atualizado.' : 'Motorista cadastrado.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar motorista.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (d: Driver) => {
    confirmAction({
      title: `Excluir motorista ${d.fullName}`,
      description: 'Deseja excluir este motorista do cadastro?',
      onConfirm: async () => {
        await removeDriver(d);
        await refreshData();
        if (detailDriver?.id === d.id) setDetailDriver(null);
        notify('success', `Motorista ${d.fullName} excluído.`);
      },
    });
  };

  const detailData = useMemo(() => {
    if (!detailDriver) return null;
    const matchDriver = (id?: string, name?: string) =>
      id === detailDriver.id ||
      (Boolean(name) && name?.toLowerCase() === detailDriver.fullName.toLowerCase());

    const dts = snapshot.dts.filter((d) => matchDriver(d.driverId, d.driverName));
    const chks = snapshot.checklists.filter((c) => matchDriver(c.driverId, c.driverName));
    const blitz = snapshot.blitz.filter((b) => matchDriver(b.driverId, b.driverName));
    const visits = snapshot.routeVisits.filter((r) => matchDriver(r.driverId, r.driverName));
    const occs = snapshot.occurrences.filter((o) => matchDriver(o.driverId, o.driverName));
    const usedPlates = Array.from(
      new Set([
        ...(detailDriver.vehicleId
          ? [
              snapshot.vehicles.find((v) => v.id === detailDriver.vehicleId)?.plate ?? '',
            ].filter(Boolean)
          : []),
        ...dts.map((d) => d.plate),
        ...chks.map((c) => c.plate),
      ])
    ).filter(Boolean);

    return { dts, chks, blitz, visits, occs, usedPlates };
  }, [detailDriver, snapshot]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cadastro de Motoristas"
        subtitle="Documentação, validade de CNH/ASO/Integração, vínculo de veículos e histórico operacional"
        actions={
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo Motorista
          </button>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KpiCard label="Motoristas cadastrados" value={snapshot.drivers.length} />
        <KpiCard
          label="Ativos"
          value={snapshot.drivers.filter((d) => d.status === 'ATIVO').length}
          accent="green"
        />
        <KpiCard
          label="Em processo"
          value={snapshot.drivers.filter((d) => d.status === 'EM PROCESSO').length}
          accent="amber"
        />
        <KpiCard
          label="Bloqueio operacional"
          value={snapshot.drivers.filter((d) => d.status === 'BLOQUEIO OPERACIONAL').length}
          accent="red"
        />
      </div>

      {/* Automatic Expiration Alerts */}
      {expiringDriversAlerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-950 mb-2">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            Alertas automáticos de vencimento (CNH, ASO e Integração em até 30 dias)
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
            {expiringDriversAlerts.slice(0, 6).map((item) => (
              <div
                key={`${item.driver.id}_${item.doc}`}
                className="flex items-center justify-between bg-white border border-amber-200/80 rounded px-3 py-2"
              >
                <span className="font-medium text-slate-900 truncate pr-2">
                  {item.driver.fullName} · {item.doc}
                </span>
                <StatusTag
                  status={
                    item.days < 0
                      ? `VENCIDO (${Math.abs(item.days)}d)`
                      : `VENCE EM ${item.days}d`
                  }
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Status Filter */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Pesquisar por nome, CPF, CNH ou telefone..."
        />
        <select
          value={filterStatus}
          onChange={(e) => {
            setFilterStatus(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-800"
        >
          <option value="ALL">Todos os status</option>
          {DRIVER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum motorista encontrado"
          description="Cadastre motoristas para acompanhar validade de CNH, ASO, integração e vincular às rotas e veículos."
          actionLabel={snapshot.drivers.length === 0 ? 'Cadastrar Motorista' : undefined}
          onAction={snapshot.drivers.length === 0 ? openNewForm : undefined}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nome / CPF</th>
                  <th className="py-3 px-4">CNH / Validade</th>
                  <th className="py-3 px-4">ASO / Validade</th>
                  <th className="py-3 px-4">Integração</th>
                  <th className="py-3 px-4">Veículo vinculado</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((d) => {
                  const cnhBucket = classifyExpiry(d.cnhExpiry);
                  const asoBucket = classifyExpiry(d.asoExpiry);
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-slate-900">{d.fullName}</div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          {d.cpf || 'CPF não inf.'} · {d.phone || 'Sem tel.'}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <div className="font-mono text-slate-800">
                          Cat. {d.cnhCategory} · {d.cnhNumber || '—'}
                        </div>
                        <div
                          className={`tabular-nums ${
                            cnhBucket === 'VENCIDO'
                              ? 'text-red-700 font-semibold'
                              : cnhBucket !== 'EM_DIA'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-500'
                          }`}
                        >
                          Venc.: {formatDateBR(d.cnhExpiry)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <div className="text-slate-800">{d.asoNumber || '—'}</div>
                        <div
                          className={`tabular-nums ${
                            asoBucket === 'VENCIDO'
                              ? 'text-red-700 font-semibold'
                              : asoBucket !== 'EM_DIA'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-500'
                          }`}
                        >
                          Venc.: {formatDateBR(d.asoExpiry)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        <StatusTag status={d.integrationStatus} />
                        {d.integrationExpiry && (
                          <div className="text-slate-500 tabular-nums mt-0.5">
                            Até {formatDateBR(d.integrationExpiry)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-mono text-slate-800">
                        {d.vehicleId ? vehicleMap.get(d.vehicleId) ?? '—' : 'Sem veículo'}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusTag status={d.status} />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailDriver(d);
                              setDetailTab('resumo');
                            }}
                            title="Histórico do motorista"
                            className="p-1.5 rounded text-slate-600 hover:text-emerald-700 hover:bg-emerald-50"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(d)}
                            title="Editar motorista"
                            className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(d)}
                            title="Excluir motorista"
                            className="p-1.5 rounded text-slate-500 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Driver Form Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Editar Motorista · ${editing.fullName}` : 'Novo Motorista'}
        subtitle="Controle cadastral, habilitação, exames e vínculo operacional"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome completo *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">CPF</label>
              <input
                type="text"
                value={cpf}
                onChange={(e) => setCpf(formatCPF(e.target.value))}
                placeholder="000.000.000-00"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Telefone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(11) 99999-9999"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Número CNH</label>
              <input
                type="text"
                value={cnhNumber}
                onChange={(e) => setCnhNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Cat. CNH</label>
                <select
                  value={cnhCategory}
                  onChange={(e) => setCnhCategory(e.target.value)}
                  className="w-full px-2.5 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {['B', 'C', 'D', 'E', 'AB', 'AC', 'AD', 'AE'].map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Validade CNH</label>
                <input
                  type="date"
                  value={cnhExpiry}
                  onChange={(e) => setCnhExpiry(e.target.value)}
                  className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nº / Ref. ASO</label>
              <input
                type="text"
                value={asoNumber}
                onChange={(e) => setAsoNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Validade ASO</label>
              <input
                type="date"
                value={asoExpiry}
                onChange={(e) => setAsoExpiry(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Integração</label>
              <select
                value={integrationStatus}
                onChange={(e) =>
                  setIntegrationStatus(e.target.value as Driver['integrationStatus'])
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="APROVADA">APROVADA</option>
                <option value="PENDENTE">PENDENTE</option>
                <option value="VENCIDA">VENCIDA</option>
                <option value="NÃO APLICÁVEL">NÃO APLICÁVEL</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Venc. Integração
              </label>
              <input
                type="date"
                value={integrationExpiry}
                onChange={(e) => setIntegrationExpiry(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Veículo vinculado
              </label>
              <select
                value={vehicleId}
                onChange={(e) => setVehicleId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Sem veículo vinculado</option>
                {snapshot.vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {formatPlateDisplay(v.plate)} · {v.brand} {v.model}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DriverStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {DRIVER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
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
              {saving ? 'Salvando...' : editing ? 'Salvar Alterações' : 'Cadastrar Motorista'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Driver History Modal */}
      <Modal
        open={Boolean(detailDriver)}
        onClose={() => setDetailDriver(null)}
        title={detailDriver ? `Histórico do Motorista · ${detailDriver.fullName}` : ''}
        subtitle={detailDriver ? `CPF ${detailDriver.cpf || '—'} · CNH Cat. ${detailDriver.cnhCategory}` : ''}
        maxWidthClass="max-w-4xl"
      >
        {detailDriver && detailData && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-3">
              {(
                [
                  ['resumo', 'Resumo e Veículos'],
                  ['dts', `DTs (${detailData.dts.length})`],
                  ['checklists', `Checklists (${detailData.chks.length})`],
                  ['blitz', `Blitz (${detailData.blitz.length})`],
                  ['visitas', `Visitas em Rota (${detailData.visits.length})`],
                  ['ocorrencias', `Ocorrências (${detailData.occs.length})`],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setDetailTab(k)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap ${
                    detailTab === k
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {detailTab === 'resumo' && (
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <KpiCard label="DTs realizadas" value={detailData.dts.length} />
                  <KpiCard label="Checklists" value={detailData.chks.length} />
                  <KpiCard label="Blitz registradas" value={detailData.blitz.length} />
                  <KpiCard label="Ocorrências" value={detailData.occs.length} />
                </div>
                <div className="border border-slate-200 rounded-lg p-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-600">
                    Veículos utilizados / vinculados
                  </div>
                  <div className="flex flex-wrap gap-2 font-mono text-xs">
                    {detailData.usedPlates.length === 0 ? (
                      <span className="text-slate-500 font-sans">Nenhum veículo registrado.</span>
                    ) : (
                      detailData.usedPlates.map((p) => (
                        <span key={p} className="px-2.5 py-1 bg-slate-100 rounded text-slate-900">
                          {formatPlateDisplay(p)}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {detailTab === 'dts' && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {detailData.dts.length === 0 ? (
                  <p className="p-6 text-center text-slate-500">Nenhuma DT realizada.</p>
                ) : (
                  detailData.dts.map((dt) => (
                    <div key={dt.id} className="p-3 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-semibold">DT {dt.dtNumber}</span> ·{' '}
                        {formatPlateDisplay(dt.plate)} · {formatDateBR(dt.operationDate)} ·{' '}
                        {dt.destination || dt.origin}
                      </div>
                      <StatusTag status={dt.status} />
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'checklists' && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {detailData.chks.length === 0 ? (
                  <p className="p-6 text-center text-slate-500">Nenhum checklist registrado.</p>
                ) : (
                  detailData.chks.map((c) => (
                    <div key={c.id} className="p-3 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-semibold">{formatPlateDisplay(c.plate)}</span>{' '}
                        · {formatDateBR(c.date)} {c.time} · Resp.: {c.inspectorName}
                      </div>
                      <span className="font-mono tabular-nums">{c.mileage} km</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'blitz' && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {detailData.blitz.length === 0 ? (
                  <p className="p-6 text-center text-slate-500">Nenhuma blitz registrada.</p>
                ) : (
                  detailData.blitz.map((b) => (
                    <div key={b.id} className="p-3 flex items-center justify-between">
                      <div>
                        Blitz {b.blitzType === 'SAIDA' ? 'Saída' : 'Retorno'} ·{' '}
                        {formatPlateDisplay(b.plate)} · {formatDateBR(b.date)}
                      </div>
                      <StatusTag status={b.result} />
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'visitas' && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {detailData.visits.length === 0 ? (
                  <p className="p-6 text-center text-slate-500">Nenhuma visita em rota.</p>
                ) : (
                  detailData.visits.map((v) => (
                    <div key={v.id} className="p-3">
                      <div className="font-semibold">
                        {formatDateBR(v.date)} · {formatPlateDisplay(v.plate)} · {v.location}
                      </div>
                      <div className="text-slate-600 mt-0.5">{v.situationFound}</div>
                    </div>
                  ))
                )}
              </div>
            )}

            {detailTab === 'ocorrencias' && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {detailData.occs.length === 0 ? (
                  <p className="p-6 text-center text-slate-500">Nenhuma ocorrência registrada.</p>
                ) : (
                  detailData.occs.map((o) => (
                    <div key={o.id} className="p-3 flex items-center justify-between">
                      <div>
                        <span className="font-mono font-semibold">{o.occurrenceNumber}</span> ·{' '}
                        {o.category} · {formatDateBR(o.date)}
                        <div className="text-slate-600">{o.description}</div>
                      </div>
                      <StatusTag status={o.status} />
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
