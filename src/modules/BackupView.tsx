import React, { useState } from 'react';
import { AlertTriangle, Download, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { KpiCard, PageHeader } from '../components/ui/CommonUI';
import { createFullBackupJson, restoreFromBackupJson } from '../services/operationService';
import { formatDateTimeBR } from '../utils/formatters';

export const BackupView: React.FC = () => {
  const { snapshot, settings, backupOverdue, refreshData, notify, confirmAction } = useApp();

  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge'>('replace');
  const [busy, setBusy] = useState(false);

  const totalRecords =
    snapshot.vehicles.length +
    snapshot.drivers.length +
    snapshot.availability.length +
    snapshot.dts.length +
    snapshot.maintenances.length +
    snapshot.checklists.length +
    snapshot.blitz.length +
    snapshot.routeVisits.length +
    snapshot.occurrences.length +
    snapshot.aggregates.length +
    snapshot.operationalDocuments.length +
    snapshot.trainings.length;

  const handleExportBackup = async () => {
    setBusy(true);
    try {
      const { filename, json } = await createFullBackupJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      await refreshData();
      notify('success', `Backup exportado com sucesso (${filename}). Guarde o arquivo em local seguro.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao exportar backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result);
      confirmAction({
        title: 'Confirmar restauração de backup',
        description:
          restoreMode === 'replace'
            ? `O modo "Substituição total" irá substituir todos os dados atuais neste navegador pelo conteúdo do arquivo "${file.name}". Deseja continuar?`
            : `O modo "Mesclar registros" irá importar e atualizar registros a partir de "${file.name}" mantendo os demais dados atuais. Deseja continuar?`,
        confirmLabel: 'Restaurar Backup',
        onConfirm: async () => {
          setBusy(true);
          try {
            const res = await restoreFromBackupJson(content, restoreMode);
            await refreshData();
            notify(
              'success',
              `Backup restaurado: ${res.counts.vehicles ?? 0} veículo(s), ${
                res.counts.drivers ?? 0
              } motorista(s), ${res.counts.dts ?? 0} DT(s).`
            );
          } catch (err) {
            notify('error', err instanceof Error ? err.message : 'Arquivo de backup inválido.');
          } finally {
            setBusy(false);
          }
        },
      });
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Backup e Restauração"
        subtitle="Exportação e restauração completa de todos os registros, imagens e anexos do IndexedDB em arquivo JSON"
      />

      <div
        className={`border rounded-lg p-4 flex items-start gap-3 text-sm ${
          backupOverdue
            ? 'bg-amber-50 border-amber-300 text-amber-950'
            : 'bg-emerald-50 border-emerald-200 text-emerald-950'
        }`}
      >
        <AlertTriangle
          className={`w-5 h-5 shrink-0 mt-0.5 ${
            backupOverdue ? 'text-amber-700' : 'text-emerald-700'
          }`}
        />
        <div>
          <div className="font-semibold">
            Importância do Backup Local ({settings.lastBackupAt ? `Último backup: ${formatDateTimeBR(settings.lastBackupAt)}` : 'Nenhum backup realizado ainda'})
          </div>
          <p className="text-xs mt-1 leading-relaxed">
            Os dados desta versão permanecem salvos localmente apenas neste navegador e dispositivo
            (IndexedDB). Caso o navegador seja formatado, os dados do perfil sejam limpos ou o
            computador apresente falhas, o arquivo JSON exportado aqui é a garantia de recuperação
            integral da operação. Não há sincronização automática entre dispositivos nesta versão.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <KpiCard label="Registros operacionais" value={totalRecords} />
        <KpiCard label="Veículos" value={snapshot.vehicles.length} />
        <KpiCard label="DTs registradas" value={snapshot.dts.length} />
        <KpiCard
          label="Último backup"
          value={settings.lastBackupAt ? formatDateTimeBR(settings.lastBackupAt) : 'Pendente'}
          accent={backupOverdue ? 'amber' : 'green'}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Export Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Exportar Backup Manual (JSON)
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Gera um arquivo JSON completo contendo veículos, motoristas, disponibilidade, DTs,
            manutenções, checklists (incluindo fotos e assinaturas), blitz, visitas em rota,
            ocorrências, agregados, documentos, treinamentos e histórico de auditoria.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={handleExportBackup}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {busy ? 'Gerando arquivo...' : 'Exportar Backup Completo (.json)'}
          </button>
        </div>

        {/* Restore Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            Importar / Restaurar Backup (JSON)
          </h2>
          <p className="text-xs text-slate-600 leading-relaxed">
            Selecione um arquivo <span className="font-mono">.json</span> exportado anteriormente
            pelo sistema AMPLA SERVICE para restaurar os dados neste navegador.
          </p>

          <div className="space-y-2 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="restoreMode"
                checked={restoreMode === 'replace'}
                onChange={() => setRestoreMode('replace')}
              />
              <span>
                <strong>Substituição total:</strong> limpa o banco atual e restaura exatamente o
                backup.
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="restoreMode"
                checked={restoreMode === 'merge'}
                onChange={() => setRestoreMode('merge')}
              />
              <span>
                <strong>Mesclar registros:</strong> mantém registros existentes e importa/atualiza os
                do backup.
              </span>
            </label>
          </div>

          <label className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Selecionar Arquivo de Backup (.json)</span>
            <input
              type="file"
              accept="application/json,.json"
              disabled={busy}
              onChange={handleFileSelect}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
