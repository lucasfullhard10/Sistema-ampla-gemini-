import React, { useMemo, useState } from 'react';
import { Edit2, Paperclip, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  SearchInput,
} from '../components/ui/CommonUI';
import { removeTraining, saveTraining } from '../services/operationService';
import { FileAttachment, TrainingRecord } from '../types/models';
import { filesToAttachments, formatDateBR, nowTimeHHMM, todayISO } from '../utils/formatters';

const INITIAL_THEMES = [
  'Direção defensiva',
  'Álcool: se beber, não dirija',
  'Uso de EPIs',
  'Reciclagem operacional',
  'Armazém',
  'Carga e descarga',
];

export const TrainingsView: React.FC = () => {
  const { snapshot, refreshData, notify, confirmAction } = useApp();

  const [search, setSearch] = useState('');
  const [filterTheme, setFilterTheme] = useState('ALL');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<TrainingRecord | null>(null);

  const [name, setName] = useState('');
  const [theme, setTheme] = useState(INITIAL_THEMES[0]);
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(nowTimeHHMM());
  const [responsible, setResponsible] = useState('');
  const [selectedDriverIds, setSelectedDriverIds] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return snapshot.trainings
      .filter((t) => {
        if (filterTheme !== 'ALL' && t.theme !== filterTheme) return false;
        if (!q) return true;
        return (
          t.name.toLowerCase().includes(q) ||
          t.theme.toLowerCase().includes(q) ||
          t.responsible.toLowerCase().includes(q) ||
          t.participantNames.some((p) => p.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [snapshot.trainings, filterTheme, search]);

  const totalParticipations = useMemo(
    () => snapshot.trainings.reduce((acc, t) => acc + t.participantNames.length, 0),
    [snapshot.trainings]
  );

  const openNew = () => {
    setEditing(null);
    setName('');
    setTheme(INITIAL_THEMES[0]);
    setDate(todayISO());
    setTime(nowTimeHHMM());
    setResponsible('');
    setSelectedDriverIds([]);
    setDescription('');
    setNotes('');
    setAttachments([]);
    setFormOpen(true);
  };

  const openEdit = (t: TrainingRecord) => {
    setEditing(t);
    setName(t.name);
    setTheme(t.theme);
    setDate(t.date);
    setTime(t.time);
    setResponsible(t.responsible);
    setSelectedDriverIds(t.participantDriverIds);
    setDescription(t.description);
    setNotes(t.notes ?? '');
    setAttachments(t.attachments ?? []);
    setFormOpen(true);
  };

  const toggleParticipant = (driverId: string) => {
    setSelectedDriverIds((prev) =>
      prev.includes(driverId) ? prev.filter((id) => id !== driverId) : [...prev, driverId]
    );
  };

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const added = await filesToAttachments(e.target.files);
    setAttachments((prev) => [...prev, ...added]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !responsible.trim()) {
      notify('error', 'Informe o nome do treinamento e o responsável.');
      return;
    }

    const participantNames = selectedDriverIds
      .map((id) => snapshot.drivers.find((d) => d.id === id)?.fullName)
      .filter((x): x is string => Boolean(x));

    setSaving(true);
    try {
      await saveTraining({
        id: editing?.id,
        name: name.trim(),
        theme,
        date,
        time,
        responsible: responsible.trim(),
        participantDriverIds: selectedDriverIds,
        participantNames,
        description: description.trim(),
        notes: notes.trim() || undefined,
        attachments,
        isDemo: editing?.isDemo,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', 'Treinamento registrado.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar treinamento.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (t: TrainingRecord) => {
    confirmAction({
      title: `Excluir treinamento "${t.name}"`,
      description: 'Remover este registro do histórico de treinamentos?',
      onConfirm: async () => {
        await removeTraining(t);
        await refreshData();
        notify('success', 'Treinamento excluído.');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Controle de Treinamentos"
        subtitle="Programas de direção defensiva, EPIs, reciclagem, segurança e lista de motoristas participantes"
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Registrar Treinamento
          </button>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <KpiCard label="Treinamentos realizados" value={snapshot.trainings.length} />
        <KpiCard label="Total de participações" value={totalParticipations} accent="green" />
        <KpiCard
          label="Temas abordados"
          value={new Set(snapshot.trainings.map((t) => t.theme)).size}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Pesquisar por nome, tema, instrutor ou motorista..."
        />
        <select
          value={filterTheme}
          onChange={(e) => setFilterTheme(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os temas</option>
          {INITIAL_THEMES.map((th) => (
            <option key={th} value={th}>
              {th}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum treinamento registrado"
          description="Registre treinamentos de direção defensiva, uso de EPIs, reciclagem operacional e vincule os motoristas participantes."
          actionLabel="Registrar Treinamento"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Treinamento / Tema</th>
                  <th className="py-3 px-4">Responsável</th>
                  <th className="py-3 px-4">Participantes</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 text-xs tabular-nums whitespace-nowrap">
                      {formatDateBR(t.date)} · {t.time}
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{t.name}</div>
                      <div className="text-xs text-emerald-800">{t.theme}</div>
                      {t.attachments.length > 0 && (
                        <div className="text-[11px] text-slate-500 mt-0.5 inline-flex items-center gap-1">
                          <Paperclip className="w-3 h-3" /> {t.attachments.length} anexo(s)
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">{t.responsible}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">
                      <span className="font-mono font-semibold text-slate-900">
                        {t.participantNames.length}
                      </span>{' '}
                      motorista(s)
                      <div className="text-slate-500 line-clamp-1">
                        {t.participantNames.join(', ') || 'Sem participantes'}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="p-1.5 rounded text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(t)}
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
        title={editing ? `Editar Treinamento` : 'Registrar Treinamento'}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome do treinamento *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tema</label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {INITIAL_THEMES.map((th) => (
                  <option key={th} value={th}>
                    {th}
                  </option>
                ))}
              </select>
            </div>
          </div>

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
              <label className="block text-xs font-medium text-slate-700 mb-1">Horário</label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Responsável / Instrutor *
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

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Motoristas participantes ({selectedDriverIds.length} selecionado(s))
            </label>
            {snapshot.drivers.length === 0 ? (
              <p className="text-xs text-slate-500">Nenhum motorista cadastrado ainda.</p>
            ) : (
              <div className="max-h-40 overflow-y-auto border border-slate-200 rounded-lg p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {snapshot.drivers.map((d) => {
                  const checked = selectedDriverIds.includes(d.id);
                  return (
                    <label
                      key={d.id}
                      className={`flex items-center gap-2 px-2.5 py-1.5 rounded text-xs cursor-pointer ${
                        checked ? 'bg-emerald-50 text-emerald-900 font-medium' : 'hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleParticipant(d.id)}
                        className="rounded border-slate-300 text-emerald-700"
                      />
                      <span className="truncate">{d.fullName}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Descrição</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Anexos e fotografias (lista de presença, certificados...)
            </label>
            <input
              type="file"
              multiple
              accept="image/*,.pdf"
              onChange={handleFiles}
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
              {saving ? 'Salvando...' : 'Salvar Treinamento'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
