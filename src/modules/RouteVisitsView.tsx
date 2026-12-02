import React, { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EmptyState,
  Modal,
  PageHeader,
  PaginationBar,
  SearchInput,
} from '../components/ui/CommonUI';
import { removeRouteVisit, saveRouteVisit } from '../services/operationService';
import { exportRouteVisitPdf } from '../services/exportService';
import { FileAttachment, RouteVisitRecord } from '../types/models';
import {
  filesToAttachments,
  formatDateBR,
  formatPlateDisplay,
  nowTimeHHMM,
  todayISO,
} from '../utils/formatters';

const PAGE_SIZE = 10;

export const RouteVisitsView: React.FC = () => {
  const { snapshot, refreshData, notify, confirmAction } = useApp();

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);

  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(nowTimeHHMM());
  const [vehicleId, setVehicleId] = useState('');
  const [driverId, setDriverId] = useState('');
  const [driverName, setDriverName] = useState('');
  const [visitorName, setVisitorName] = useState('');
  const [location, setLocation] = useState('');
  const [vehicleConditions, setVehicleConditions] = useState('Boas condições operacionais');
  const [driverConditions, setDriverConditions] = useState('Uniformizado e com EPIs completos');
  const [procedureCompliance, setProcedureCompliance] = useState('Conforme procedimentos');
  const [safetyAssessment, setSafetyAssessment] = useState('Área sinalizada adequadamente');
  const [improvementPoints, setImprovementPoints] = useState('');
  const [situationFound, setSituationFound] = useState('');
  const [necessaryActions, setNecessaryActions] = useState('');
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<FileAttachment[]>([]);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.routeVisits
      .filter((r) => {
        if (!q) return true;
        return (
          r.plate.toLowerCase().includes(q) ||
          r.driverName.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q) ||
          r.visitorName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  }, [snapshot.routeVisits, search]);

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
    setVisitorName('');
    setLocation('');
    setVehicleConditions('Boas condições operacionais');
    setDriverConditions('Uniformizado e com EPIs completos');
    setProcedureCompliance('Conforme procedimentos');
    setSafetyAssessment('Área sinalizada adequadamente');
    setImprovementPoints('');
    setSituationFound('');
    setNecessaryActions('');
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
    if (!visitorName.trim() || !location.trim() || !situationFound.trim()) {
      notify('error', 'Preencha responsável, local da visita e situação encontrada.');
      return;
    }

    setSaving(true);
    try {
      await saveRouteVisit({
        date,
        time,
        vehicleId: v.id,
        plate: v.plate,
        driverId: driverId || undefined,
        driverName: driverName.trim() || 'Não informado',
        visitorName: visitorName.trim(),
        location: location.trim(),
        vehicleConditions: vehicleConditions.trim(),
        driverConditions: driverConditions.trim(),
        procedureCompliance: procedureCompliance.trim(),
        safetyAssessment: safetyAssessment.trim(),
        improvementPoints: improvementPoints.trim(),
        situationFound: situationFound.trim(),
        necessaryActions: necessaryActions.trim(),
        notes: notes.trim() || undefined,
        photos,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', 'Visita em rota registrada.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar visita.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (r: RouteVisitRecord) => {
    confirmAction({
      title: `Excluir visita em rota · ${formatPlateDisplay(r.plate)}`,
      description: `Remover registro da visita de ${formatDateBR(r.date)} em ${r.location}?`,
      onConfirm: async () => {
        await removeRouteVisit(r);
        await refreshData();
        notify('success', 'Visita excluída.');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Visita em Rota"
        subtitle="Acompanhamento de campo das operações, segurança, postura, veículo e comprovante em PDF"
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Registrar Visita em Rota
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
          placeholder="Pesquisar por placa, motorista, local ou responsável..."
        />
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhuma visita em rota registrada"
          description="Registre acompanhamentos em campo e emita comprovantes visuais em PDF."
          actionLabel="Registrar Visita"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Placa / Motorista</th>
                  <th className="py-3 px-4">Local da visita</th>
                  <th className="py-3 px-4">Situação encontrada</th>
                  <th className="py-3 px-4">Responsável</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 text-xs tabular-nums whitespace-nowrap">
                      {formatDateBR(r.date)} · {r.time}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-semibold text-slate-900">
                        {formatPlateDisplay(r.plate)}
                      </div>
                      <div className="text-xs text-slate-600">{r.driverName}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-800">{r.location}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-700 max-w-xs">
                      <div className="line-clamp-2">{r.situationFound}</div>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">{r.visitorName}</td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => exportRouteVisitPdf(r)}
                        title="Comprovante PDF"
                        className="p-1.5 rounded text-emerald-700 hover:bg-emerald-50"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(r)}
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
        title="Registrar Visita em Rota"
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Horário</label>
              <input
                type="time"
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
                <option value="">Selecionar...</option>
                {snapshot.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Responsável pela visita *
              </label>
              <input
                type="text"
                required
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Local da visita *
              </label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Endereço, cliente ou região"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Condições do veículo
              </label>
              <input
                type="text"
                value={vehicleConditions}
                onChange={(e) => setVehicleConditions(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Condições do motorista durante a operação
              </label>
              <input
                type="text"
                value={driverConditions}
                onChange={(e) => setDriverConditions(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cumprimento dos procedimentos
              </label>
              <input
                type="text"
                value={procedureCompliance}
                onChange={(e) => setProcedureCompliance(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Segurança</label>
              <input
                type="text"
                value={safetyAssessment}
                onChange={(e) => setSafetyAssessment(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Situação encontrada *
            </label>
            <textarea
              required
              rows={2}
              value={situationFound}
              onChange={(e) => setSituationFound(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Pontos de melhoria
              </label>
              <textarea
                rows={2}
                value={improvementPoints}
                onChange={(e) => setImprovementPoints(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Ações / tratativas necessárias
              </label>
              <textarea
                rows={2}
                value={necessaryActions}
                onChange={(e) => setNecessaryActions(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fotografias</label>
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
              {saving ? 'Salvando...' : 'Salvar Visita'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
