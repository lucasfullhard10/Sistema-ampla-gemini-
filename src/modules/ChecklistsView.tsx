import React, { useMemo, useRef, useState } from 'react';
import { Camera, Download, Eye, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EmptyState,
  Modal,
  PageHeader,
  PaginationBar,
  SearchInput,
  StatusTag,
} from '../components/ui/CommonUI';
import { removeChecklist, saveChecklist } from '../services/operationService';
import { exportChecklistPdf } from '../services/exportService';
import { ChecklistRecord, InspectionAnswer } from '../types/models';
import {
  compressImageIfNeeded,
  formatCPF,
  formatDateBR,
  formatNumberBR,
  formatPlateDisplay,
  nowTimeHHMM,
  todayISO,
} from '../utils/formatters';

const CHECKLIST_ITEMS = [
  'Pneus',
  'Faróis',
  'Lanternas',
  'Retrovisores',
  'Para-brisa',
  'Limpadores',
  'Freios',
  'Cintos de segurança',
  'Extintor',
  'Documentação',
  'Carroceria',
  'Baú',
  'Condições gerais do veículo',
];

const PAGE_SIZE = 10;

export const ChecklistsView: React.FC = () => {
  const { snapshot, refreshData, notify, confirmAction } = useApp();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [viewItem, setViewItem] = useState<ChecklistRecord | null>(null);

  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(nowTimeHHMM());
  const [vehicleId, setVehicleId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [driverName, setDriverName] = useState('');
  const [mileage, setMileage] = useState<number>(0);
  const [inspectorName, setInspectorName] = useState('');
  const [inspectorCpf, setInspectorCpf] = useState('');
  const [photos, setPhotos] = useState<ChecklistRecord['photos']>({});
  const [items, setItems] = useState<Record<string, InspectionAnswer>>({});
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.checklists
      .filter((c) => {
        if (!q) return true;
        return (
          c.plate.toLowerCase().includes(q) ||
          c.driverName.toLowerCase().includes(q) ||
          c.inspectorName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  }, [snapshot.checklists, search]);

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
    setMileage(0);
    setInspectorName('');
    setInspectorCpf('');
    setPhotos({});
    const initialItems: Record<string, InspectionAnswer> = {};
    CHECKLIST_ITEMS.forEach((it) => {
      initialItems[it] = 'CONFORME';
    });
    setItems(initialItems);
    setNotes('');
    setFormOpen(true);
  };

  const handlePhotoUpload = async (
    slot: keyof ChecklistRecord['photos'],
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageIfNeeded(file, 1024);
    setPhotos((prev) => ({ ...prev, [slot]: dataUrl }));
  };

  const startDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawingRef.current = true;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  };

  const moveDraw = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = snapshot.vehicles.find((x) => x.id === vehicleId);
    if (!v) {
      notify('error', 'Selecione um veículo cadastrado.');
      return;
    }
    if (!inspectorName.trim() || !inspectorCpf.trim()) {
      notify('error', 'Informe o nome e o CPF do responsável pela inspeção.');
      return;
    }

    const sigUrl = canvasRef.current ? canvasRef.current.toDataURL('image/png') : undefined;

    setSaving(true);
    try {
      const saved = await saveChecklist({
        date,
        time,
        vehicleId: v.id,
        plate: v.plate,
        driverId: driverId || undefined,
        driverName: driverName.trim() || 'Não informado',
        mileage: Number(mileage) || 0,
        inspectorName: inspectorName.trim(),
        inspectorCpf: formatCPF(inspectorCpf),
        inspectorSignature: sigUrl,
        photos,
        items,
        notes: notes.trim() || undefined,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', 'Checklist salvo localmente com sucesso.');
      setViewItem(saved);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar checklist.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (c: ChecklistRecord) => {
    confirmAction({
      title: `Excluir checklist de ${formatPlateDisplay(c.plate)}`,
      description: `Deseja excluir a inspeção do dia ${formatDateBR(c.date)}?`,
      onConfirm: async () => {
        await removeChecklist(c);
        await refreshData();
        notify('success', 'Checklist excluído.');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Checklist de Veículos"
        subtitle="Inspeção de itens de segurança, 4 fotografias obrigatórias, assinatura e geração de relatório em PDF"
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo Checklist
          </button>
        }
      />

      <div className="bg-white border border-slate-200 rounded-lg p-3 flex items-center gap-3">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Pesquisar histórico por placa, motorista ou responsável..."
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum checklist registrado"
          description="Realize inspeções veiculares com registro fotográfico e gere relatórios em PDF."
          actionLabel="Realizar Checklist"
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
                  <th className="py-3 px-4 text-right">Quilometragem</th>
                  <th className="py-3 px-4">Responsável</th>
                  <th className="py-3 px-4">Situação</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((c) => {
                  const nc = Object.values(c.items).filter((v) => v === 'NÃO CONFORME').length;
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/80">
                      <td className="py-2.5 px-4 text-xs tabular-nums whitespace-nowrap">
                        {formatDateBR(c.date)} · {c.time}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900">
                        {formatPlateDisplay(c.plate)}
                      </td>
                      <td className="py-2.5 px-4 text-slate-800">{c.driverName}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatNumberBR(c.mileage)} km
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700">
                        {c.inspectorName}
                        <div className="text-slate-400 font-mono">{c.inspectorCpf}</div>
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusTag status={nc > 0 ? `${nc} NÃO CONFORME` : 'CONFORME'} />
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setViewItem(c)}
                          title="Visualizar checklist"
                          className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => exportChecklistPdf(c)}
                          title="Baixar PDF"
                          className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(c)}
                          title="Excluir"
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
          <PaginationBar
            page={page}
            totalPages={totalPages}
            totalItems={filtered.length}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* New Checklist Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Novo Checklist de Veículo"
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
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
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Quilometragem (km) *
              </label>
              <input
                type="number"
                required
                min={0}
                value={mileage}
                onChange={(e) => setMileage(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                Responsável pela inspeção *
              </label>
              <input
                type="text"
                required
                value={inspectorName}
                onChange={(e) => setInspectorName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                CPF do responsável *
              </label>
              <input
                type="text"
                required
                value={inspectorCpf}
                onChange={(e) => setInspectorCpf(formatCPF(e.target.value))}
                placeholder="000.000.000-00"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {/* 4 Required Photos */}
          <div>
            <h3 className="text-xs font-semibold text-slate-800 mb-2">
              Fotografias do veículo (Frente, Traseira, Lateral Direita, Lateral Esquerda)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(
                [
                  ['front', '1. Frente'],
                  ['rear', '2. Traseira'],
                  ['rightSide', '3. Lateral Direita'],
                  ['leftSide', '4. Lateral Esquerda'],
                ] as const
              ).map(([slot, label]) => (
                <label
                  key={slot}
                  className="border border-dashed border-slate-300 rounded-lg p-3 flex flex-col items-center justify-center text-center cursor-pointer hover:border-emerald-600 bg-slate-50/70 min-h-[110px]"
                >
                  {photos[slot] ? (
                    <img
                      src={photos[slot]}
                      alt={label}
                      className="w-full h-20 object-cover rounded mb-1.5"
                    />
                  ) : (
                    <Camera className="w-5 h-5 text-slate-400 mb-1.5" />
                  )}
                  <span className="text-xs font-medium text-slate-700">{label}</span>
                  <span className="text-[10px] text-slate-500">
                    {photos[slot] ? 'Alterar foto' : 'Anexar foto'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handlePhotoUpload(slot, e)}
                    className="hidden"
                  />
                </label>
              ))}
            </div>
          </div>

          {/* 13 Inspection Items */}
          <div>
            <h3 className="text-xs font-semibold text-slate-800 mb-2">Itens de Inspeção</h3>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {CHECKLIST_ITEMS.map((item) => (
                <div
                  key={item}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-slate-800">{item}</span>
                  <div className="flex items-center gap-1.5">
                    {(['CONFORME', 'NÃO CONFORME', 'NÃO APLICÁVEL'] as InspectionAnswer[]).map(
                      (ans) => (
                        <button
                          key={ans}
                          type="button"
                          onClick={() => setItems((prev) => ({ ...prev, [item]: ans }))}
                          className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                            items[item] === ans
                              ? ans === 'CONFORME'
                                ? 'bg-emerald-700 text-white'
                                : ans === 'NÃO CONFORME'
                                ? 'bg-red-700 text-white'
                                : 'bg-slate-800 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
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

          {/* Signature Pad */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700">
                Assinatura do responsável
              </label>
              <button
                type="button"
                onClick={clearSignature}
                className="text-xs text-slate-600 hover:text-slate-900 underline"
              >
                Limpar assinatura
              </button>
            </div>
            <canvas
              ref={canvasRef}
              width={520}
              height={110}
              onPointerDown={startDraw}
              onPointerMove={moveDraw}
              onPointerUp={endDraw}
              onPointerLeave={endDraw}
              className="w-full max-w-lg h-28 border border-slate-300 rounded-lg bg-white touch-none cursor-crosshair"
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
              {saving ? 'Salvando...' : 'Concluir e Salvar Checklist'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Checklist Detail Modal */}
      <Modal
        open={Boolean(viewItem)}
        onClose={() => setViewItem(null)}
        title={viewItem ? `Checklist · ${formatPlateDisplay(viewItem.plate)}` : ''}
        subtitle={
          viewItem
            ? `${formatDateBR(viewItem.date)} às ${viewItem.time} · KM ${formatNumberBR(viewItem.mileage)}`
            : ''
        }
        maxWidthClass="max-w-3xl"
      >
        {viewItem && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <strong>Motorista:</strong> {viewItem.driverName} · <strong>Responsável:</strong>{' '}
                {viewItem.inspectorName} (CPF: {viewItem.inspectorCpf})
              </div>
              <button
                type="button"
                onClick={() => exportChecklistPdf(viewItem)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                Gerar PDF
              </button>
            </div>

            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {Object.entries(viewItem.items).map(([k, v]) => (
                <div key={k} className="px-3 py-2 flex items-center justify-between">
                  <span className="font-medium text-slate-800">{k}</span>
                  <StatusTag status={v} />
                </div>
              ))}
            </div>

            {(viewItem.photos.front ||
              viewItem.photos.rear ||
              viewItem.photos.rightSide ||
              viewItem.photos.leftSide) && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(
                  [
                    ['Frente', viewItem.photos.front],
                    ['Traseira', viewItem.photos.rear],
                    ['Lat. Direita', viewItem.photos.rightSide],
                    ['Lat. Esquerda', viewItem.photos.leftSide],
                  ] as const
                ).map(([lbl, src]) =>
                  src ? (
                    <div key={lbl} className="border border-slate-200 rounded p-1.5">
                      <img src={src} alt={lbl} className="w-full h-24 object-cover rounded" />
                      <div className="text-center mt-1 text-slate-600">{lbl}</div>
                    </div>
                  ) : null
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
