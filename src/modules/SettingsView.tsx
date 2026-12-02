import React, { useState } from 'react';
import { Trash2, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/CommonUI';
import { seedDemoDataset } from '../services/demoSeedService';
import { removeAllDemoData } from '../services/operationService';
import { compressImageIfNeeded } from '../utils/formatters';

export const SettingsView: React.FC = () => {
  const { settings, updateSettings, hasDemoRecords, refreshData, notify, confirmAction } =
    useApp();

  const [defaultOperationUnit, setDefaultOperationUnit] = useState(
    settings.defaultOperationUnit
  );
  const [defaultClient, setDefaultClient] = useState(settings.defaultClient);
  const [backupReminderDays, setBackupReminderDays] = useState(settings.backupReminderDays);
  const [companySubtitle, setCompanySubtitle] = useState(settings.companySubtitle);

  const handleSavePrefs = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      defaultOperationUnit: defaultOperationUnit.trim() || 'Heineken — Operação Dedicada',
      defaultClient: defaultClient.trim() || 'Heineken Brasil',
      backupReminderDays: Math.max(1, Number(backupReminderDays) || 3),
      companySubtitle: companySubtitle.trim() || 'Gestão Operacional e Logística',
    });
    notify('success', 'Preferências salvas no armazenamento local.');
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageIfNeeded(file, 480);
    updateSettings({ companyLogoDataUrl: dataUrl });
    notify('success', 'Logotipo oficial atualizado no sistema e nos relatórios PDF.');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Configurações do Sistema"
        subtitle="Preferências operacionais salvas localmente (LocalStorage) e identidade visual do Grupo Ampla"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleSavePrefs}
          className="bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-900">Parâmetros Operacionais</h2>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Unidade operacional padrão
            </label>
            <input
              type="text"
              value={defaultOperationUnit}
              onChange={(e) => setDefaultOperationUnit(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Cliente principal padrão (DTs)
            </label>
            <input
              type="text"
              value={defaultClient}
              onChange={(e) => setDefaultClient(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Alertar sobre backup a cada (dias)
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={backupReminderDays}
              onChange={(e) => setBackupReminderDays(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Subtítulo institucional
            </label>
            <input
              type="text"
              value={companySubtitle}
              onChange={(e) => setCompanySubtitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
          >
            Salvar Configurações
          </button>
        </form>

        <div className="space-y-5">
          {/* Official Logo Upload */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Logotipo Oficial — Grupo Ampla
            </h2>
            <p className="text-xs text-slate-600">
              Caso possua o arquivo oficial da logomarca do Grupo Ampla, anexe-o abaixo para
              exibição no menu lateral e no cabeçalho dos relatórios PDF. Nenhuma marca fictícia é
              utilizada.
            </p>

            <div className="flex items-center gap-4">
              {settings.companyLogoDataUrl ? (
                <img
                  src={settings.companyLogoDataUrl}
                  alt="Logo Ampla"
                  className="h-14 w-14 object-contain border border-slate-200 rounded p-1"
                />
              ) : (
                <div className="h-14 w-14 rounded bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-semibold text-slate-500">
                  AS
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Enviar Logotipo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                {settings.companyLogoDataUrl && (
                  <button
                    type="button"
                    onClick={() => updateSettings({ companyLogoDataUrl: null })}
                    className="px-3 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                  >
                    Remover
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Demo Dataset Control */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              Ambiente de Demonstração [DEMO]
            </h2>
            <p className="text-xs text-slate-600">
              Você pode carregar registros ilustrativos marcados com [DEMO] para treinamento da
              equipe e removê-los depois sem afetar seus cadastros reais.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={async () => {
                  await seedDemoDataset();
                  await refreshData();
                  notify('success', 'Registros [DEMO] carregados.');
                }}
                className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Carregar / Atualizar Dados DEMO
              </button>
              {hasDemoRecords && (
                <button
                  type="button"
                  onClick={() =>
                    confirmAction({
                      title: 'Remover registros DEMO',
                      description:
                        'Remover todos os registros marcados como [DEMO] mantendo seus dados reais?',
                      onConfirm: async () => {
                        const n = await removeAllDemoData();
                        await refreshData();
                        notify('success', `${n} registro(s) [DEMO] removidos.`);
                      },
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpar Dados DEMO
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
