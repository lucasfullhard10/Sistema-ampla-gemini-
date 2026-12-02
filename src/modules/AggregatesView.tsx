import React, { useMemo, useState } from 'react';
import { AlertTriangle, Edit2, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  SearchInput,
  StatusTag,
} from '../components/ui/CommonUI';
import { removeAggregate, saveAggregate } from '../services/operationService';
import { AggregateRecord, AggregateStatus, VehicleType } from '../types/models';
import { formatCPF, formatDateBR, formatPlateDisplay, normalizePlate, todayISO } from '../utils/formatters';

const AGG_STATUSES: AggregateStatus[] = [
  'EM PESQUISA',
  'ENVIANDO DOCUMENTOS',
  'AGUARDANDO FICHA DE EPIs',
  'LIBERADO',
];

const DOC_CHECKLIST = ['CRLV', 'CNH Motorista', 'ANTT', 'ASO', 'Ficha de EPIs', 'Seguro', 'Comprovante Endereço'];

const VEHICLE_TYPES: VehicleType[] = ['Truck', 'Toco', 'VUC', 'Van', 'Van Furgão', 'Van Master', 'Outros'];

export const AggregatesView: React.FC = () => {
  const { snapshot, refreshData, notify, confirmAction } = useApp();

  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AggregateRecord | null>(null);

  const [ownerName, setOwnerName] = useState('');
  const [driverName, setDriverName] = useState('');
  const [cpf, setCpf] = useState('');
  const [phone, setPhone] = useState('');
  const [plate, setPlate] = useState('');
  const [model, setModel] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('VUC');
  const [inclusionDate, setInclusionDate] = useState(todayISO());
  const [receivedDocuments, setReceivedDocuments] = useState<string[]>([]);
  const [pendingItems, setPendingItems] = useState('');
  const [status, setStatus] = useState<AggregateStatus>('ENVIANDO DOCUMENTOS');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const counts = useMemo(() => {
    const total = snapshot.aggregates.length;
    const inProcess = snapshot.aggregates.filter((a) => a.status === 'EM PESQUISA').length;
    const waitingDocs = snapshot.aggregates.filter(
      (a) => a.status === 'ENVIANDO DOCUMENTOS' || a.status === 'AGUARDANDO FICHA DE EPIs'
    ).length;
    const released = snapshot.aggregates.filter((a) => a.status === 'LIBERADO').length;
    return { total, inProcess, waitingDocs, released };
  }, [snapshot.aggregates]);

  const pendingAlerts = useMemo(
    () =>
      snapshot.aggregates.filter(
        (a) => a.status !== 'LIBERADO' && (Boolean(a.pendingItems.trim()) || a.receivedDocuments.length < 5)
      ),
    [snapshot.aggregates]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.aggregates
      .filter((a) => {
        if (filterStatus !== 'ALL' && a.status !== filterStatus) return false;
        if (!q) return true;
        return (
          a.ownerName.toLowerCase().includes(q) ||
          a.driverName.toLowerCase().includes(q) ||
          a.plate.toLowerCase().includes(q) ||
          a.model.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.inclusionDate.localeCompare(a.inclusionDate));
  }, [snapshot.aggregates, filterStatus, search]);

  const openNew = () => {
    setEditing(null);
    setOwnerName('');
    setDriverName('');
    setCpf('');
    setPhone('');
    setPlate('');
    setModel('');
    setVehicleType('VUC');
    setInclusionDate(todayISO());
    setReceivedDocuments([]);
    setPendingItems('');
    setStatus('ENVIANDO DOCUMENTOS');
    setNotes('');
    setFormOpen(true);
  };

  const openEdit = (a: AggregateRecord) => {
    setEditing(a);
    setOwnerName(a.ownerName);
    setDriverName(a.driverName);
    setCpf(a.cpf);
    setPhone(a.phone);
    setPlate(a.plate);
    setModel(a.model);
    setVehicleType(a.vehicleType);
    setInclusionDate(a.inclusionDate);
    setReceivedDocuments(a.receivedDocuments);
    setPendingItems(a.pendingItems);
    setStatus(a.status);
    setNotes(a.notes ?? '');
    setFormOpen(true);
  };

  const toggleDoc = (doc: string) => {
    setReceivedDocuments((prev) =>
      prev.includes(doc) ? prev.filter((x) => x !== doc) : [...prev, doc]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ownerName.trim() || !driverName.trim() || !plate.trim()) {
      notify('error', 'Informe proprietário, motorista e placa.');
      return;
    }
    setSaving(true);
    try {
      await saveAggregate({
        id: editing?.id,
        ownerName: ownerName.trim(),
        driverName: driverName.trim(),
        cpf: formatCPF(cpf),
        phone: phone.trim(),
        plate: normalizePlate(plate),
        model: model.trim(),
        vehicleType,
        inclusionDate,
        receivedDocuments,
        pendingItems: pendingItems.trim(),
        status,
        notes: notes.trim() || undefined,
        isDemo: editing?.isDemo,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', 'Cadastro de agregado salvo.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar agregado.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (a: AggregateRecord) => {
    confirmAction({
      title: `Excluir agregado ${formatPlateDisplay(a.plate)}`,
      description: `Remover o processo de agregamento de ${a.ownerName}?`,
      onConfirm: async () => {
        await removeAggregate(a);
        await refreshData();
        notify('success', 'Agregado removido.');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Agregados e Documentação"
        subtitle="Acompanhamento de inclusão de novos veículos agregados, pesquisa, EPIs e pendências documentais"
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo Agregado
          </button>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KpiCard label="Veículos cadastrados" value={counts.total} />
        <KpiCard label="Em processo (Pesquisa)" value={counts.inProcess} />
        <KpiCard label="Aguardando docs / EPIs" value={counts.waitingDocs} accent="amber" />
        <KpiCard label="Liberados para operar" value={counts.released} accent="green" />
      </div>

      {/* Visual Funnel Stage Overview */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h2 className="text-xs font-semibold text-slate-700 mb-3">
          Esteira Visual do Processo de Agregamento
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          {AGG_STATUSES.map((stage) => {
            const stageItems = snapshot.aggregates.filter((a) => a.status === stage);
            return (
              <div key={stage} className="border border-slate-200 rounded-lg p-3 bg-slate-50/70">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-800">{stage}</span>
                  <span className="font-mono text-xs font-bold text-slate-900">
                    {stageItems.length}
                  </span>
                </div>
                <div className="space-y-1.5">
                  {stageItems.length === 0 ? (
                    <div className="text-[11px] text-slate-400">Nenhum veículo nesta etapa</div>
                  ) : (
                    stageItems.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => openEdit(it)}
                        className="w-full text-left bg-white border border-slate-200 hover:border-emerald-600 rounded px-2.5 py-1.5 text-xs transition-colors"
                      >
                        <div className="font-mono font-semibold text-slate-900">
                          {formatPlateDisplay(it.plate)} · {it.vehicleType}
                        </div>
                        <div className="text-slate-600 truncate">{it.driverName}</div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {pendingAlerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold mb-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            Documentação pendente em {pendingAlerts.length} agregado(s)
          </div>
          <div className="space-y-1">
            {pendingAlerts.map((a) => (
              <div key={a.id}>
                <span className="font-mono font-semibold">{formatPlateDisplay(a.plate)}</span> (
                {a.ownerName}) — {a.pendingItems || 'Faltam documentos obrigatórios do checklist.'}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Pesquisar por proprietário, motorista, placa ou modelo..."
        />
        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os status</option>
          {AGG_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum veículo agregado encontrado"
          description="Cadastre novos veículos agregados para acompanhar pesquisa, documentação e liberação."
          actionLabel="Novo Agregado"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Placa / Veículo</th>
                  <th className="py-3 px-4">Proprietário / Motorista</th>
                  <th className="py-3 px-4">Inclusão</th>
                  <th className="py-3 px-4">Docs Recebidos / Pendências</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-slate-900">
                        {formatPlateDisplay(a.plate)}
                      </div>
                      <div className="text-xs text-slate-500">
                        {a.model} · {a.vehicleType}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <div className="font-medium text-slate-900">{a.ownerName}</div>
                      <div className="text-slate-600">
                        Mot.: {a.driverName} · {a.phone}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-xs tabular-nums text-slate-700">
                      {formatDateBR(a.inclusionDate)}
                    </td>
                    <td className="py-2.5 px-4 text-xs">
                      <div className="text-slate-800">
                        {a.receivedDocuments.length} doc(s):{' '}
                        {a.receivedDocuments.join(', ') || 'Nenhum'}
                      </div>
                      {a.pendingItems && (
                        <div className="text-amber-800 mt-0.5">Pendência: {a.pendingItems}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusTag status={a.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(a)}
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
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Editar Agregado · ${formatPlateDisplay(editing.plate)}` : 'Novo Agregado'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome do proprietário *
              </label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Motorista *</label>
              <input
                type="text"
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">CPF</label>
              <input
                type="text"
                value={cpf}
                onChange={(e) => setCpf(formatCPF(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Telefone</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Data de inclusão
              </label>
              <input
                type="date"
                value={inclusionDate}
                onChange={(e) => setInclusionDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Placa *</label>
              <input
                type="text"
                required
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Modelo</label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as AggregateStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {AGG_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Documentos recebidos
            </label>
            <div className="flex flex-wrap gap-2">
              {DOC_CHECKLIST.map((doc) => {
                const checked = receivedDocuments.includes(doc);
                return (
                  <button
                    key={doc}
                    type="button"
                    onClick={() => toggleDoc(doc)}
                    className={`px-2.5 py-1.5 text-xs rounded border transition-colors ${
                      checked
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {doc}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Pendências</label>
            <input
              type="text"
              value={pendingItems}
              onChange={(e) => setPendingItems(e.target.value)}
              placeholder="Descreva documentos ou pendências faltantes..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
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
              {saving ? 'Salvando...' : 'Salvar Agregado'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
