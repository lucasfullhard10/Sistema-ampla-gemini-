import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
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
import { removeBlitz, saveBlitz } from '../services/operationService';
import { exportBlitzPdf } from '../services/exportService';
import { BlitzRecord, BlitzResult, FileAttachment, InspectionAnswer } from '../types/models';
import {
  filesToAttachments,
  formatDateBR,
  formatPlateDisplay,
  nowTimeHHMM,
  todayISO,
} from '../utils/formatters';

const EXIT_ITEMS = [
  'CNH',
  'Documentação do veículo',
  'Uso de EPIs',
  'Cinto de segurança',
  'Condições dos pneus',
  'Condições do veículo',
  'Equipamentos obrigatórios',
  'Condições de segurança',
];

const RETURN_ITEMS = [
  'Condições do veículo após a rota',
  'Ausência de novos danos identificados',
  'Ausência de avarias na carroceria/baú',
  'Condições dos pneus',
  'Uso/integridade dos EPIs',
  'Documentação em ordem',
  'Sem ocorrências pendentes durante a operação',
];

const PAGE_SIZE = 10;

export const BlitzView: React.FC<{ blitzType: 'SAIDA' | 'RETORNO' }> = ({ blitzType }) => {
  const { snapshot, refreshData, notify, confirmAction } = useApp();

  const [search, setSearch] = useState('');
  const [filterResult, setFilterResult] = useState('ALL');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);

  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(nowTimeHHMM());
  const [vehicleId, setVehicleId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [driverName, setDriverName] = useState('');
  const [responsible, setResponsible] = useState('');
  const [items, setItems] = useState<Record<string, InspectionAnswer>>({});
  const [result, setResult] = useState<BlitzResult>('APROVADO');
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<FileAttachment[]>([]);
  const [saving, setSaving] = useState(false);

  const itemList = blitzType === 'SAIDA' ? EXIT_ITEMS : RETURN_ITEMS;
  const titleLabel = blitzType === 'SAIDA' ? 'Blitz de Saída' : 'Blitz de Retorno';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.blitz
      .filter((b) => b.blitzType === blitzType)
      .filter((b) => {
        if (filterResult !== 'ALL' && b.result !== filterResult) return false;
        if (!q) return true;
        return (
          b.plate.toLowerCase().includes(q) ||
          b.driverName.toLowerCase().includes(q) ||
          b.responsible.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  }, [snapshot.blitz, blitzType, filterResult, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openNew = () => {
    const v = snapshot.vehicles[0];
    const d = v?.driverId ? snapshot.drivers.find((x) => x.id === v.driverId) : undefined;
    setDate(todayISO());
    setTime(nowTimeHHMM());
    setVehicleId(v?.id ?? '');
    setDriverId(d?.id ?? '');
    setDriverName(d?.fullName ?? '');
    setResponsible('');
    const init: Record<string, InspectionAnswer> = {};
    itemList.forEach((it) => {
      init[it] = 'CONFORME';
    });
    setItems(init);
    setResult('APROVADO');
    setNotes('');
    setPhotos([]);
    setFormOpen(true);
  };

  const handlePhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const added = await filesToAttachments(e.target.files);
    setPhotos((prev) => [...prev, ...added]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = snapshot.vehicles.find((x) => x.id === vehicleId);
    if (!v) {
      notify('error', 'Selecione um veículo.');
      return;
    }
    if (!responsible.trim()) {
      notify('error', 'Informe o responsável pela blitz.');
      return;
    }

    setSaving(true);
    try {
      await saveBlitz({
        blitzType,
        date,
        time,
        vehicleId: v.id,
        plate: v.plate,
        driverId: driverId || undefined,
        driverName: driverName.trim() || 'Não informado',
        responsible: responsible.trim(),
        items,
        result,
        notes: notes.trim() || undefined,
        photos,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', `${titleLabel} registrada com sucesso.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao registrar blitz.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (b: BlitzRecord) => {
    confirmAction({
      title: `Excluir ${titleLabel} · ${formatPlateDisplay(b.plate)}`,
      description: `Deseja remover este registro de inspeção de ${formatDateBR(b.date)}?`,
      onConfirm: async () => {
        await removeBlitz(b);
        await refreshData();
        notify('success', 'Registro de blitz excluído.');
      },
    });
  };

  const allOfType = snapshot.blitz.filter((b) => b.blitzType === blitzType);

  return (
    <div className="space-y-5">
      <PageHeader
        title={titleLabel}
        subtitle={
          blitzType === 'SAIDA'
            ? 'Inspeção pré-operação: CNH, EPIs, documentação, pneus e segurança'
            : 'Inspeção pós-rota: condições do veículo, avarias, pneus e ocorrências'
        }
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Registrar {titleLabel}
          </button>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KpiCard label="Total realizadas" value={allOfType.length} />
        <KpiCard
          label="Aprovadas"
          value={allOfType.filter((b) => b.result === 'APROVADO').length}
          accent="green"
        />
        <KpiCard
          label="Com ressalvas"
          value={allOfType.filter((b) => b.result === 'APROVADO COM RESSALVAS').length}
          accent="amber"
        />
        <KpiCard
          label="Reprovadas"
          value={allOfType.filter((b) => b.result === 'REPROVADO').length}
          accent="red"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Pesquisar por placa, motorista ou responsável..."
        />
        <select
          value={filterResult}
          onChange={(e) => {
            setFilterResult(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os resultados</option>
          <option value="APROVADO">APROVADO</option>
          <option value="APROVADO COM RESSALVAS">APROVADO COM RESSALVAS</option>
          <option value="REPROVADO">REPROVADO</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={`Nenhuma ${titleLabel} registrada`}
          description="Registre inspeções operacionais e gere relatórios individuais em PDF."
          actionLabel={`Nova ${titleLabel}`}
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Placa</th>
                  <th className="py-3 px-4">Motorista</th>
                  <th className="py-3 px-4">Responsável</th>
                  <th className="py-3 px-4">Resultado</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 text-xs tabular-nums whitespace-nowrap">
                      {formatDateBR(b.date)} · {b.time}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                      {formatPlateDisplay(b.plate)}
                    </td>
                    <td className="py-2.5 px-4 text-slate-800">{b.driverName}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">{b.responsible}</td>
                    <td className="py-2.5 px-4">
                      <StatusTag status={b.result} />
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => exportBlitzPdf(b)}
                        title="Gerar PDF"
                        className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(b)}
                        title="Excluir"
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
        title={`Registrar ${titleLabel}`}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Resultado *</label>
              <select
                value={result}
                onChange={(e) => setResult(e.target.value as BlitzResult)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="APROVADO">APROVADO</option>
                <option value="APROVADO COM RESSALVAS">APROVADO COM RESSALVAS</option>
                <option value="REPROVADO">REPROVADO</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Veículo *</label>
              <select
                required
                value={vehicleId}
                onChange={(e) => {
                  setVehicleId(e.target.value);
                  const v = snapshot.vehicles.find((x) => x.id === e.target.value);
                  if (v?.driverId) {
                    const d = snapshot.drivers.find((drv) => drv.id === v.driverId);
                    if (d) {
                      setDriverId(d.id);
                      setDriverName(d.fullName);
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
                Responsável pela blitz *
              </label>
              <input
                type="text"
                required
                value={responsible}
                onChange={(e) => setResponsible(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
            {itemList.map((it) => (
              <div
                key={it}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <span className="font-medium text-slate-800">{it}</span>
                <div className="flex items-center gap-1.5">
                  {(['CONFORME', 'NÃO CONFORME', 'NÃO APLICÁVEL'] as InspectionAnswer[]).map(
                    (ans) => (
                      <button
                        key={ans}
                        type="button"
                        onClick={() => setItems((prev) => ({ ...prev, [it]: ans }))}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap ${
                          items[it] === ans
                            ? ans === 'CONFORME'
                              ? 'bg-emerald-700 text-white'
                              : ans === 'NÃO CONFORME'
                              ? 'bg-red-700 text-white'
                              : 'bg-slate-800 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {ans}
                      </button>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Fotografias da inspeção
            </label>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handlePhotos}
              className="block w-full text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-slate-700"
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
              {saving ? 'Salvando...' : `Salvar ${titleLabel}`}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
