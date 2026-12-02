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
import { removeOccurrence, saveOccurrence } from '../services/operationService';
import {
  FileAttachment,
  OccurrenceCategory,
  OccurrenceRecord,
  OccurrenceStatus,
} from '../types/models';
import {
  filesToAttachments,
  formatDateBR,
  formatPlateDisplay,
  normalizePlate,
  todayISO,
} from '../utils/formatters';

const CATEGORIES: OccurrenceCategory[] = [
  'Problema de entrega',
  'Devolução',
  'Atraso',
  'Avaria',
  'Falta de vasilhames',
  'Problema com documentação',
  'Problema com veículo',
  'Problema operacional',
  'Outros',
];

const STATUSES: OccurrenceStatus[] = [
  'ABERTA',
  'EM TRATATIVA',
  'AGUARDANDO RETORNO',
  'RESOLVIDA',
  'NÃO RESOLVIDA',
];

const PAGE_SIZE = 10;

export const OccurrencesView: React.FC = () => {
  const { snapshot, refreshData, notify, confirmAction } = useApp();

  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<OccurrenceRecord | null>(null);

  const [occurrenceNumber, setOccurrenceNumber] = useState('');
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState<OccurrenceCategory>('Problema de entrega');
  const [dtId, setDtId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [plate, setPlate] = useState('');
  const [driverId, setDriverId] = useState('');
  const [driverName, setDriverName] = useState('');
  const [description, setDescription] = useState('');
  const [responsible, setResponsible] = useState('');
  const [deadline, setDeadline] = useState('');
  const [status, setStatus] = useState<OccurrenceStatus>('ABERTA');
  const [solutionApplied, setSolutionApplied] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [saving, setSaving] = useState(false);

  const metrics = useMemo(() => {
    const total = snapshot.occurrences.length;
    const resolved = snapshot.occurrences.filter((o) => o.status === 'RESOLVIDA');
    const unresolved = snapshot.occurrences.filter((o) => o.status !== 'RESOLVIDA');
    const pct = total > 0 ? Math.round((resolved.length / total) * 100) : 0;

    let avgDays = 0;
    const durations: number[] = [];
    resolved.forEach((o) => {
      if (o.resolvedAt && o.date) {
        const d1 = new Date(`${o.date.slice(0, 10)}T00:00:00`).getTime();
        const d2 = new Date(`${o.resolvedAt.slice(0, 10)}T00:00:00`).getTime();
        if (!Number.isNaN(d1) && !Number.isNaN(d2)) {
          durations.push(Math.max(0, Math.round((d2 - d1) / (1000 * 60 * 60 * 24))));
        }
      }
    });
    if (durations.length > 0) {
      avgDays = Number(
        (durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1)
      );
    }

    const byCategory = new Map<string, number>();
    const byDriver = new Map<string, number>();
    snapshot.occurrences.forEach((o) => {
      byCategory.set(o.category, (byCategory.get(o.category) ?? 0) + 1);
      const drv = o.driverName || 'Não informado';
      byDriver.set(drv, (byDriver.get(drv) ?? 0) + 1);
    });

    return {
      total,
      resolvedCount: resolved.length,
      unresolvedCount: unresolved.length,
      pct,
      avgDays,
      catItems: Array.from(byCategory.entries()).map(([label, value]) => ({ label, value })),
      drvItems: Array.from(byDriver.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([label, value]) => ({ label, value })),
    };
  }, [snapshot.occurrences]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.occurrences
      .filter((o) => {
        if (filterCat !== 'ALL' && o.category !== filterCat) return false;
        if (filterStatus !== 'ALL' && o.status !== filterStatus) return false;
        if (!q) return true;
        return (
          o.occurrenceNumber.toLowerCase().includes(q) ||
          o.plate.toLowerCase().includes(q) ||
          o.driverName.toLowerCase().includes(q) ||
          o.description.toLowerCase().includes(q) ||
          (o.dtNumber ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [snapshot.occurrences, filterCat, filterStatus, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNew = () => {
    setEditing(null);
    const nextNum = `OCR-${new Date().getFullYear()}-${String(
      snapshot.occurrences.length + 1
    ).padStart(3, '0')}`;
    setOccurrenceNumber(nextNum);
    setDate(todayISO());
    setCategory('Problema de entrega');
    setDtId('');
    setVehicleId('');
    setPlate('');
    setDriverId('');
    setDriverName('');
    setDescription('');
    setResponsible('');
    setDeadline('');
    setStatus('ABERTA');
    setSolutionApplied('');
    setAttachments([]);
    setFormOpen(true);
  };

  const openEdit = (o: OccurrenceRecord) => {
    setEditing(o);
    setOccurrenceNumber(o.occurrenceNumber);
    setDate(o.date);
    setCategory(o.category);
    setDtId(o.dtId ?? '');
    setVehicleId(o.vehicleId ?? '');
    setPlate(o.plate);
    setDriverId(o.driverId ?? '');
    setDriverName(o.driverName);
    setDescription(o.description);
    setResponsible(o.responsible);
    setDeadline(o.deadline ?? '');
    setStatus(o.status);
    setSolutionApplied(o.solutionApplied ?? '');
    setAttachments(o.attachments ?? []);
    setFormOpen(true);
  };

  const handleSelectDt = (selectedDtId: string) => {
    setDtId(selectedDtId);
    const dt = snapshot.dts.find((d) => d.id === selectedDtId);
    if (dt) {
      setVehicleId(dt.vehicleId ?? '');
      setPlate(dt.plate);
      setDriverId(dt.driverId ?? '');
      setDriverName(dt.driverName);
    }
  };

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const added = await filesToAttachments(e.target.files);
    setAttachments((prev) => [...prev, ...added]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!occurrenceNumber.trim() || !description.trim()) {
      notify('error', 'Informe o número e a descrição da ocorrência.');
      return;
    }
    const dt = snapshot.dts.find((d) => d.id === dtId);
    setSaving(true);
    try {
      await saveOccurrence({
        id: editing?.id,
        occurrenceNumber: occurrenceNumber.trim(),
        date,
        category,
        vehicleId: vehicleId || undefined,
        plate: normalizePlate(plate),
        driverId: driverId || undefined,
        driverName: driverName.trim() || 'Não informado',
        dtId: dt?.id,
        dtNumber: dt?.dtNumber,
        description: description.trim(),
        responsible: responsible.trim() || 'Operação Ampla',
        deadline: deadline || undefined,
        status,
        solutionApplied: solutionApplied.trim() || undefined,
        resolvedAt: editing?.resolvedAt,
        attachments,
        isDemo: editing?.isDemo,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', 'Ocorrência salva com sucesso.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar ocorrência.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (o: OccurrenceRecord) => {
    confirmAction({
      title: `Excluir ocorrência ${o.occurrenceNumber}`,
      description: 'Deseja excluir permanentemente este registro de ocorrência?',
      onConfirm: async () => {
        await removeOccurrence(o);
        await refreshData();
        notify('success', 'Ocorrência excluída.');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tratativas e Ocorrências Operacionais"
        subtitle="Acompanhamento de desvios, avarias, atrasos, vasilhames e SLA de resolução vinculado às DTs"
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Registrar Ocorrência
          </button>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <KpiCard label="Total de ocorrências" value={metrics.total} />
        <KpiCard label="Resolvidas" value={metrics.resolvedCount} accent="green" />
        <KpiCard
          label="Não resolvidas / Abertas"
          value={metrics.unresolvedCount}
          accent={metrics.unresolvedCount > 0 ? 'amber' : 'green'}
        />
        <KpiCard label="Percentual de resolução" value={`${metrics.pct}%`} accent="green" />
        <KpiCard label="Tempo médio resolução" value={`${metrics.avgDays} dias`} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <HorizontalBarChart
          title="Ocorrências por Categoria"
          items={metrics.catItems}
          barColor="#d97706"
        />
        <HorizontalBarChart
          title="Ocorrências por Motorista"
          items={metrics.drvItems}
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
          placeholder="Pesquisar por número, DT, placa, motorista ou descrição..."
        />
        <select
          value={filterCat}
          onChange={(e) => {
            setFilterCat(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todas as categorias</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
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
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhuma ocorrência encontrada"
          description="Registre ocorrências operacionais e acompanhe prazos e tratativas."
          actionLabel={snapshot.occurrences.length === 0 ? 'Nova Ocorrência' : undefined}
          onAction={snapshot.occurrences.length === 0 ? openNew : undefined}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Nº / Data</th>
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4">Placa / DT / Motorista</th>
                  <th className="py-3 px-4">Descrição / Solução</th>
                  <th className="py-3 px-4">Responsável / Prazo</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 text-xs whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">
                        {o.occurrenceNumber}
                      </div>
                      <div className="text-slate-500 tabular-nums">{formatDateBR(o.date)}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs font-medium text-slate-800">
                      {o.category}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <div className="font-mono font-semibold text-slate-900">
                        {o.plate ? formatPlateDisplay(o.plate) : '—'}
                        {o.dtNumber ? ` · DT ${o.dtNumber}` : ''}
                      </div>
                      <div className="text-slate-600">{o.driverName}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 max-w-xs">
                      <div className="line-clamp-2">{o.description}</div>
                      {o.solutionApplied && (
                        <div className="text-emerald-800 mt-0.5 line-clamp-1">
                          Solução: {o.solutionApplied}
                        </div>
                      )}
                      {o.attachments.length > 0 && (
                        <div className="text-slate-500 mt-0.5 inline-flex items-center gap-1">
                          <Paperclip className="w-3 h-3" /> {o.attachments.length} anexo(s)
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 whitespace-nowrap">
                      <div>{o.responsible}</div>
                      <div className="text-slate-500 tabular-nums">
                        {o.deadline ? `Prazo: ${formatDateBR(o.deadline)}` : 'Sem prazo'}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusTag status={o.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(o)}
                        className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(o)}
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
        title={editing ? `Editar Ocorrência ${editing.occurrenceNumber}` : 'Nova Ocorrência'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nº Ocorrência *
              </label>
              <input
                type="text"
                required
                value={occurrenceNumber}
                onChange={(e) => setOccurrenceNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as OccurrenceCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                DT relacionada (opcional)
              </label>
              <select
                value={dtId}
                onChange={(e) => handleSelectDt(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Sem DT vinculada</option>
                {snapshot.dts.map((d) => (
                  <option key={d.id} value={d.id}>
                    DT {d.dtNumber} · {formatPlateDisplay(d.plate)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Veículo</label>
              <select
                value={vehicleId}
                onChange={(e) => {
                  setVehicleId(e.target.value);
                  const v = snapshot.vehicles.find((x) => x.id === e.target.value);
                  if (v) {
                    setPlate(v.plate);
                    if (v.driverId) {
                      const drv = snapshot.drivers.find((d) => d.id === v.driverId);
                      if (drv) {
                        setDriverId(drv.id);
                        setDriverName(drv.fullName);
                      }
                    }
                  }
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
                onChange={(e) => {
                  setDriverId(e.target.value);
                  const d = snapshot.drivers.find((x) => x.id === e.target.value);
                  if (d) setDriverName(d.fullName);
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="">{driverName || 'Selecione...'}</option>
                {snapshot.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Descrição *</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Responsável pela tratativa
              </label>
              <input
                type="text"
                value={responsible}
                onChange={(e) => setResponsible(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Prazo</label>
              <input
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OccurrenceStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Solução aplicada
            </label>
            <textarea
              rows={2}
              value={solutionApplied}
              onChange={(e) => setSolutionApplied(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Anexos</label>
            <input
              type="file"
              multiple
              accept="image/*,.pdf"
              onChange={handleFiles}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700"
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
              {saving ? 'Salvando...' : 'Salvar Ocorrência'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
