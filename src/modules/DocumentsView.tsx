import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  EmptyState,
  KpiCard,
  Modal,
  PageHeader,
  SearchInput,
  StatusTag,
} from '../components/ui/CommonUI';
import {
  removeOperationalDocument,
  saveOperationalDocument,
} from '../services/operationService';
import { FileAttachment, OperationalDocument } from '../types/models';
import {
  ExpiryBucket,
  filesToAttachments,
  formatDateBR,
  formatPlateDisplay,
  todayISO,
} from '../utils/formatters';

export const DocumentsView: React.FC = () => {
  const { snapshot, expiryItems, refreshData, notify, confirmAction } = useApp();

  const [bucketFilter, setBucketFilter] = useState<'ALL' | ExpiryBucket>('ALL');
  const [entityFilter, setEntityFilter] = useState<'ALL' | 'MOTORISTA' | 'VEICULO' | 'OPERACIONAL'>('ALL');
  const [search, setSearch] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [entityType, setEntityType] = useState<'VEICULO' | 'MOTORISTA' | 'OPERACIONAL'>('VEICULO');
  const [entityId, setEntityId] = useState('');
  const [entityLabel, setEntityLabel] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [documentNumber, setDocumentNumber] = useState('');
  const [issueDate, setIssueDate] = useState(todayISO());
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [attachment, setAttachment] = useState<FileAttachment | undefined>(undefined);
  const [saving, setSaving] = useState(false);

  const counts = useMemo(() => {
    return {
      vencido: expiryItems.filter((i) => i.bucket === 'VENCIDO').length,
      d7: expiryItems.filter((i) => i.bucket === '7_DIAS').length,
      d15: expiryItems.filter((i) => i.bucket === '15_DIAS').length,
      d30: expiryItems.filter((i) => i.bucket === '30_DIAS').length,
      emDia: expiryItems.filter((i) => i.bucket === 'EM_DIA').length,
    };
  }, [expiryItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expiryItems.filter((i) => {
      if (bucketFilter !== 'ALL' && i.bucket !== bucketFilter) return false;
      if (entityFilter !== 'ALL' && i.entityType !== entityFilter) return false;
      if (!q) return true;
      return (
        i.entityLabel.toLowerCase().includes(q) ||
        i.documentName.toLowerCase().includes(q) ||
        (i.documentNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [expiryItems, bucketFilter, entityFilter, search]);

  const bucketTag = (bucket: ExpiryBucket, days: number) => {
    if (bucket === 'VENCIDO') return `VENCIDO (${Math.abs(days)}d)`;
    if (bucket === '7_DIAS') return `VENCE EM 7 DIAS (${days}d)`;
    if (bucket === '15_DIAS') return `VENCE EM 15 DIAS (${days}d)`;
    if (bucket === '30_DIAS') return `VENCE EM 30 DIAS (${days}d)`;
    return 'EM DIA';
  };

  const openNew = () => {
    setEntityType('VEICULO');
    const firstVeh = snapshot.vehicles[0];
    setEntityId(firstVeh?.id ?? '');
    setEntityLabel(firstVeh ? `${formatPlateDisplay(firstVeh.plate)} (${firstVeh.model})` : '');
    setDocumentName('');
    setDocumentNumber('');
    setIssueDate(todayISO());
    setExpiryDate('');
    setNotes('');
    setAttachment(undefined);
    setFormOpen(true);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    const list = await filesToAttachments(e.target.files);
    setAttachment(list[0]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!documentName.trim() || !expiryDate || !entityLabel.trim()) {
      notify('error', 'Preencha vínculo, nome do documento e data de vencimento.');
      return;
    }
    setSaving(true);
    try {
      await saveOperationalDocument({
        entityType,
        entityId: entityId || undefined,
        entityLabel: entityLabel.trim(),
        documentName: documentName.trim(),
        documentNumber: documentNumber.trim() || undefined,
        issueDate: issueDate || undefined,
        expiryDate,
        notes: notes.trim() || undefined,
        attachment,
      });
      await refreshData();
      setFormOpen(false);
      notify('success', 'Documento cadastrado na central de vencimentos.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao salvar documento.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOpDoc = (docIdRaw: string) => {
    const realId = docIdRaw.replace(/^opdoc_/, '');
    const found = snapshot.operationalDocuments.find((d) => d.id === realId);
    if (!found) return;
    confirmAction({
      title: `Excluir documento "${found.documentName}"`,
      description: `Remover este documento de ${found.entityLabel}?`,
      onConfirm: async () => {
        await removeOperationalDocument(found);
        await refreshData();
        notify('success', 'Documento excluído.');
      },
    });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Documentos e Vencimentos"
        subtitle="Central consolidada de CNH, ASO, Integração, documentos de veículos (CRLV, tacógrafo, ANTT) e operacionais"
        actions={
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo Documento
          </button>
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <KpiCard
          label="Vencidos"
          value={counts.vencido}
          accent={counts.vencido > 0 ? 'red' : 'green'}
          onClick={() => setBucketFilter(bucketFilter === 'VENCIDO' ? 'ALL' : 'VENCIDO')}
        />
        <KpiCard
          label="Vencendo em 7 dias"
          value={counts.d7}
          accent={counts.d7 > 0 ? 'amber' : 'neutral'}
          onClick={() => setBucketFilter(bucketFilter === '7_DIAS' ? 'ALL' : '7_DIAS')}
        />
        <KpiCard
          label="Vencendo em 15 dias"
          value={counts.d15}
          accent={counts.d15 > 0 ? 'amber' : 'neutral'}
          onClick={() => setBucketFilter(bucketFilter === '15_DIAS' ? 'ALL' : '15_DIAS')}
        />
        <KpiCard
          label="Vencendo em 30 dias"
          value={counts.d30}
          onClick={() => setBucketFilter(bucketFilter === '30_DIAS' ? 'ALL' : '30_DIAS')}
        />
        <KpiCard
          label="Em dia (> 30 dias)"
          value={counts.emDia}
          accent="green"
          onClick={() => setBucketFilter(bucketFilter === 'EM_DIA' ? 'ALL' : 'EM_DIA')}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3">
        <SearchInput
          value={search}
          onChange={setSearch}
          placeholder="Pesquisar por motorista, placa, documento ou número..."
        />
        <select
          value={bucketFilter}
          onChange={(e) => setBucketFilter(e.target.value as 'ALL' | ExpiryBucket)}
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todas as faixas</option>
          <option value="VENCIDO">Vencidos</option>
          <option value="7_DIAS">Vencendo em 7 dias</option>
          <option value="15_DIAS">Vencendo em 15 dias</option>
          <option value="30_DIAS">Vencendo em 30 dias</option>
          <option value="EM_DIA">Em dia</option>
        </select>
        <select
          value={entityFilter}
          onChange={(e) =>
            setEntityFilter(e.target.value as 'ALL' | 'MOTORISTA' | 'VEICULO' | 'OPERACIONAL')
          }
          className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">Todos os tipos</option>
          <option value="MOTORISTA">Motoristas (CNH/ASO/Integração)</option>
          <option value="VEICULO">Veículos</option>
          <option value="OPERACIONAL">Operacional</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum documento encontrado nesta faixa"
          description="Os vencimentos de CNH, ASO e Integração dos motoristas aparecem aqui automaticamente, além dos documentos veiculares cadastrados."
          actionLabel="Cadastrar Documento"
          onAction={openNew}
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Categoria</th>
                  <th className="py-3 px-4">Motorista / Veículo / Referência</th>
                  <th className="py-3 px-4">Documento</th>
                  <th className="py-3 px-4">Validade</th>
                  <th className="py-3 px-4">Situação</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-4 text-xs font-medium text-slate-600">
                      {item.entityType}
                    </td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{item.entityLabel}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-800">
                      <div>{item.documentName}</div>
                      {item.documentNumber && (
                        <div className="font-mono text-slate-500">Nº {item.documentNumber}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-slate-800">
                      {formatDateBR(item.expiryDate)}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusTag status={bucketTag(item.bucket, item.daysRemaining)} />
                    </td>
                    <td className="py-2.5 px-4 text-right text-xs">
                      {item.source === 'OPERACIONAL' ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteOpDoc(item.id)}
                          title="Excluir documento"
                          className="p-1.5 rounded text-slate-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ) : (
                        <span className="text-slate-400">Cadastro Motorista</span>
                      )}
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
        title="Cadastrar Documento e Vencimento"
        subtitle="Documentos de veículos (CRLV, Cronotacógrafo, ANTT, Seguro) ou documentos operacionais"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipo</label>
              <select
                value={entityType}
                onChange={(e) => {
                  const val = e.target.value as OperationalDocument['entityType'];
                  setEntityType(val);
                  setEntityId('');
                  setEntityLabel('');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="VEICULO">Veículo</option>
                <option value="MOTORISTA">Motorista</option>
                <option value="OPERACIONAL">Operacional / Empresa</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {entityType === 'VEICULO'
                  ? 'Selecionar Veículo'
                  : entityType === 'MOTORISTA'
                  ? 'Selecionar Motorista'
                  : 'Referência / Unidade *'}
              </label>
              {entityType === 'VEICULO' ? (
                <select
                  value={entityId}
                  onChange={(e) => {
                    setEntityId(e.target.value);
                    const v = snapshot.vehicles.find((x) => x.id === e.target.value);
                    if (v) setEntityLabel(`${formatPlateDisplay(v.plate)} (${v.model})`);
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
              ) : entityType === 'MOTORISTA' ? (
                <select
                  value={entityId}
                  onChange={(e) => {
                    setEntityId(e.target.value);
                    const d = snapshot.drivers.find((x) => x.id === e.target.value);
                    if (d) setEntityLabel(d.fullName);
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">Selecione...</option>
                  {snapshot.drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  required
                  value={entityLabel}
                  onChange={(e) => setEntityLabel(e.target.value)}
                  placeholder="Ex: Ampla Service — Matriz"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nome do documento *
              </label>
              <input
                type="text"
                required
                value={documentName}
                onChange={(e) => setDocumentName(e.target.value)}
                placeholder="Ex: CRLV 2026, Cronotacógrafo, ANTT..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Número</label>
              <input
                type="text"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
                Data de vencimento *
              </label>
              <input
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Anexo (opcional)</label>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={handleFile}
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
              {saving ? 'Salvando...' : 'Salvar Documento'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
