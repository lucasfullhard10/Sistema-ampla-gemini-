import React, { useMemo, useState } from 'react';
import { Edit2, Paperclip, Plus, Trash2 } from 'lucide-react';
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
import { HorizontalBarChart } from '../components/ui/Charts';
import { removeMaintenance, saveMaintenance } from '../services/operationService';
import {
  FileAttachment,
  MaintenanceRecord,
  MaintenanceStatus,
  MaintenanceType,
} from '../types/models';
import {
  filesToAttachments,
  formatCurrencyBRL,
  formatDateBR,
  formatPlateDisplay,
  todayISO,
} from '../utils/formatters';

const MAINT_TYPES: MaintenanceType[] = [
  'Preventiva',
  'Corretiva',
  'Elétrica',
  'Mecânica',
  'Pneus',
  'Documentação',
  'Outros',
];

const MAINT_STATUSES: MaintenanceStatus[] = [
  'ABERTA',
  'EM ANDAMENTO',
  'AGUARDANDO PEÇAS',
  'CONCLUÍDA',
];

const PAGE_SIZE = 10;

export const MaintenanceView: React.FC = () => {
  const { snapshot, refreshData, notify, confirmAction } = useApp();

  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MaintenanceRecord | null>(null);

  const [vehicleId, setVehicleId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [type, setType] = useState<MaintenanceType>('Preventiva');
  const [problemDescription, setProblemDescription] = useState('');
  const [openedDate, setOpenedDate] = useState(todayISO());
  const [entryDate, setEntryDate] = useState(todayISO());
  const [expectedCompletionDate, setExpectedCompletionDate] = useState('');
  const [completionDate, setCompletionDate] = useState('');
  const [cost, setCost] = useState<number>(0);
  const [workshopOrResponsible, setWorkshopOrResponsible] = useState('');
  const [status, setStatus] = useState<MaintenanceStatus>('ABERTA');
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [updateVehicleAvailability, setUpdateVehicleAvailability] = useState(true);
  const [saving, setSaving] = useState(false);

  const metrics = useMemo(() => {
    const open = snapshot.maintenances.filter((m) => m.status !== 'CONCLUÍDA');
    const closed = snapshot.maintenances.filter((m) => m.status === 'CONCLUÍDA');
    const stoppedVehicles = new Set(open.map((m) => m.vehicleId)).size;
    const totalCost = snapshot.maintenances.reduce((sum, m) => sum + (m.cost || 0), 0);

    const byMonth = new Map<string, number>();
    snapshot.maintenances.forEach((m) => {
      const ym = m.openedDate.slice(0, 7);
      byMonth.set(ym, (byMonth.get(ym) ?? 0) + (m.cost || 0));
    });
    const monthlyItems = Array.from(byMonth.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([ym, value]) => ({ label: ym.split('-').reverse().join('/'), value }));

    return {
      openCount: open.length,
      closedCount: closed.length,
      stoppedVehicles,
      totalCost,
      monthlyItems,
    };
  }, [snapshot.maintenances]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.maintenances
      .filter((m) => {
        if (filterType !== 'ALL' && m.type !== filterType) return false;
        if (filterStatus !== 'ALL' && m.status !== filterStatus) return false;
        if (!q) return true;
        return (
          m.plate.toLowerCase().includes(q) ||
          m.problemDescription.toLowerCase().includes(q) ||
          m.workshopOrResponsible.toLowerCase().includes(q) ||
          (m.driverName ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.openedDate.localeCompare(a.openedDate));
  }, [snapshot.maintenances, filterType, filterStatus, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNew = () => {
    setEditing(null);
    const v = snapshot.vehicles[0];
    setVehicleId(v?.id ?? '');
    setDriverId(v?.driverId ?? '');
    setType('Preventiva');
    setProblemDescription('');
    setOpenedDate(todayISO());
    setEntryDate(todayISO());
    setExpectedCompletionDate('');
    setCompletionDate('');
    setCost(0);
    setWorkshopOrResponsible('');
    setStatus('ABERTA');
    setNotes('');
    setAttachments([]);
    setUpdateVehicleAvailability(true);
    setFormOpen(true);
  };

  const openEdit = (m: MaintenanceRecord) => {
    setEditing(m);
    setVehicleId(m.vehicleId);
    setDriverId(m.driverId ?? '');
    setType(m.type);
    setProblemDescription(m.problemDescription);
    setOpenedDate(m.openedDate);
    setEntryDate(m.entryDate);
    setExpectedCompletionDate(m.expectedCompletionDate ?? '');
    setCompletionDate(m.completionDate ?? '');
    setCost(m.cost);
    setWorkshopOrResponsible(m.workshopOrResponsible);
    setStatus(m.status);
    setNotes(m.notes ?? '');
    setAttachments(m.attachments ?? []);
    setUpdateVehicleAvailability(m.updateVehicleAvailability);
    setFormOpen(true);
  };

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const added = await filesToAttachments(e.target.files);
    setAttachments((prev) => [...prev, ...added]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = snapshot.vehicles.find((item) => item.id === vehicleId);
    if (!v) {
      notify('error', 'Selecione um veículo cadastrado.');
      return;
    }
    if (!problemDescription.trim()) {
      notify('error', 'Descreva o problema ou serviço de manutenção.');
      return;
    }
    const d = snapshot.drivers.find((item) => item.id === driverId);
    setSaving(true);
    try {
      await saveMaintenance({
        id: editing?.id,
        vehicleId: v.id,
        plate: v.plate,
        driverId: d?.id,
        driverName: d?.fullName,
        type,
        problemDescription: problemDescription.trim(),
        openedDate,
        entryDate,
        expectedCompletionDate: expectedCompletionDate || undefined,
        completionDate: status === 'CONCLUÍDA' ? completionDate || todayISO() : completionDate || undefined,
        cost: Number(cost) || 0,
        workshopOrResponsible: workshopOrResponsible.trim() || 'Oficina Externa',
        status,
        notes: notes.trim() || undefined,
        attachments,
        updateVehicleAvailability,
        isDemo: editing?.isDemo,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', 'Manutenção salva e status da frota atualizado.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar manutenção.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (m: MaintenanceRecord) => {
    confirmAction({
      title: `Excluir manutenção de ${formatPlateDisplay(m.plate)}`,
      description: 'Deseja excluir este registro de manutenção?',
      onConfirm: async () => {
        await removeMaintenance(m);
        await refreshData();
        notify('success', 'Manutenção removida.');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Manutenção de Veículos"
        subtitle="Controle de ordens preventivas e corretivas, custos, oficinas e bloqueio automático de disponibilidade"
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Nova Manutenção
          </button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 grid grid-cols-2 gap-3 content-start">
          <KpiCard label="Manutenções abertas" value={metrics.openCount} accent="amber" />
          <KpiCard label="Manutenções concluídas" value={metrics.closedCount} accent="green" />
          <KpiCard label="Veículos parados" value={metrics.stoppedVehicles} accent="red" />
          <KpiCard label="Total de custos" value={formatCurrencyBRL(metrics.totalCost)} />
        </div>
        <HorizontalBarChart
          title="Histórico Mensal de Custos"
          subtitle="Somatório por mês de abertura"
          items={metrics.monthlyItems}
          valueFormatter={(v) => formatCurrencyBRL(v)}
          barColor="#0f172a"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Pesquisar por placa, problema, motorista ou oficina..."
        />
        <select
          value={filterType}
          onChange={(e) => {
            setFilterType(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os tipos</option>
          {MAINT_TYPES.map((t) => (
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
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os status</option>
          {MAINT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhuma manutenção registrada"
          description="Registre manutenções preventivas ou corretivas para controlar custos e atualizar a disponibilidade do veículo."
          actionLabel={snapshot.maintenances.length === 0 ? 'Abrir Manutenção' : undefined}
          onAction={snapshot.maintenances.length === 0 ? openNew : undefined}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Placa / Tipo</th>
                  <th className="py-3 px-4">Descrição do problema</th>
                  <th className="py-3 px-4">Datas</th>
                  <th className="py-3 px-4">Oficina / Resp.</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">
                        {formatPlateDisplay(m.plate)}
                      </div>
                      <div className="text-xs text-slate-500">{m.type}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-800 max-w-xs">
                      <div className="line-clamp-2">{m.problemDescription}</div>
                      {m.attachments.length > 0 && (
                        <div className="text-[11px] text-emerald-700 mt-0.5 inline-flex items-center gap-1">
                          <Paperclip className="w-3 h-3" /> {m.attachments.length} anexo(s)
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs tabular-nums text-slate-600 whitespace-nowrap">
                      <div>Entrada: {formatDateBR(m.entryDate)}</div>
                      <div>
                        {m.completionDate
                          ? `Concl.: ${formatDateBR(m.completionDate)}`
                          : m.expectedCompletionDate
                          ? `Prev.: ${formatDateBR(m.expectedCompletionDate)}`
                          : 'Sem previsão'}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">
                      {m.workshopOrResponsible}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                      {formatCurrencyBRL(m.cost)}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusTag status={m.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(m)}
                        className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(m)}
                        className="p-1.5 rounded text-slate-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Editar Manutenção · ${formatPlateDisplay(editing.plate)}` : 'Nova Ordem de Manutenção'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Veículo *</label>
              <select
                required
                value={vehicleId}
                onChange={(e) => {
                  setVehicleId(e.target.value);
                  const v = snapshot.vehicles.find((item) => item.id === e.target.value);
                  if (v?.driverId) setDriverId(v.driverId);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Selecione...</option>
                {snapshot.vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {formatPlateDisplay(v.plate)} · {v.model}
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
                <option value="">Opcional</option>
                {snapshot.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tipo de manutenção
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as MaintenanceType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {MAINT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Descrição do problema / serviço *
            </label>
            <textarea
              required
              rows={2}
              value={problemDescription}
              onChange={(e) => setProblemDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Abertura</label>
              <input
                type="date"
                value={openedDate}
                onChange={(e) => setOpenedDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Entrada</label>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Prev. conclusão</label>
              <input
                type="date"
                value={expectedCompletionDate}
                onChange={(e) => setExpectedCompletionDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Conclusão</label>
              <input
                type="date"
                value={completionDate}
                onChange={(e) => setCompletionDate(e.target.value)}
                className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Valor do serviço (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={cost}
                onChange={(e) => setCost(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Oficina ou responsável
              </label>
              <input
                type="text"
                value={workshopOrResponsible}
                onChange={(e) => setWorkshopOrResponsible(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MaintenanceStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {MAINT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={updateVehicleAvailability}
              onChange={(e) => setUpdateVehicleAvailability(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700"
            />
            Atualizar automaticamente status do veículo e disponibilidade de hoje para{' '}
            <strong>{status === 'CONCLUÍDA' ? 'DISPONÍVEL' : 'EM MANUTENÇÃO'}</strong>
          </label>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Anexos e fotografias (salvos localmente)
            </label>
            <input
              type="file"
              multiple
              accept="image/*,.pdf"
              onChange={handleFiles}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200"
            />
            {attachments.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 px-2.5 py-1 bg-slate-100 rounded text-xs"
                  >
                    <span className="truncate max-w-[160px]">{att.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                      }
                      className="text-red-700 hover:underline"
                    >
                      Remover
                    </button>
                  </div>
                ))}
              </div>
            )}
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
              {saving ? 'Salvando...' : 'Salvar Manutenção'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
