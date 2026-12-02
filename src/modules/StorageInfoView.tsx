import React, { useEffect, useState } from 'react';
import { HardDrive } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { KpiCard, PageHeader } from '../components/ui/CommonUI';
import { DB_NAME, DB_VERSION, StoreName } from '../db/indexedDb';
import { getStorageEstimateInfo } from '../services/operationService';
import { formatBytes } from '../utils/formatters';

const STORE_LABELS: Record<StoreName, string> = {
  vehicles: 'Veículos',
  drivers: 'Motoristas',
  availability: 'Disponibilidade da Frota',
  dts: 'Documentos de Transporte (DT)',
  maintenances: 'Manutenções',
  checklists: 'Checklists Veiculares',
  blitz: 'Blitz (Saída e Retorno)',
  routeVisits: 'Visitas em Rota',
  occurrences: 'Tratativas e Ocorrências',
  aggregates: 'Agregados',
  operationalDocuments: 'Documentos Operacionais',
  trainings: 'Treinamentos',
  auditLogs: 'Histórico / Auditoria',
};

export const StorageInfoView: React.FC = () => {
  const { snapshot, setActiveModule } = useApp();
  const [estimate, setEstimate] = useState<{
    usageBytes: number | null;
    quotaBytes: number | null;
    storeCounts: Record<StoreName, number>;
  } | null>(null);

  useEffect(() => {
    getStorageEstimateInfo().then(setEstimate);
  }, [snapshot]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Informações do Armazenamento Local"
        subtitle="Diagnóstico do banco IndexedDB no navegador, estrutura modular e recomendações de persistência"
        actions={
          <button
            type="button"
            onClick={() => setActiveModule('backup')}
            className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
          >
            Exportar Backup JSON
          </button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard label="Banco IndexedDB" value={DB_NAME} detail={`Versão de esquema ${DB_VERSION}`} />
        <KpiCard
          label="Espaço utilizado estimado"
          value={estimate?.usageBytes !== null && estimate?.usageBytes !== undefined ? formatBytes(estimate.usageBytes) : 'Indisponível'}
          detail="Inclui registros, fotos e anexos locais"
        />
        <KpiCard
          label="Cota disponível do navegador"
          value={estimate?.quotaBytes !== null && estimate?.quotaBytes !== undefined ? formatBytes(estimate.quotaBytes) : 'Indisponível'}
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <HardDrive className="w-4 h-4 text-emerald-700" />
          Estrutura das Tabelas (Object Stores) — Pronta para Futura Migração em Nuvem
        </div>
        <p className="text-xs text-slate-600 leading-relaxed">
          Os dados permanecem salvos neste mesmo navegador e dispositivo mesmo após fechar a aba ou
          reiniciar o computador. Nesta primeira versão local não há sincronização automática entre
          dispositivos ou acesso remoto. Para migrar de computador ou proteger contra limpeza de
          perfil do navegador, utilize o módulo de Backup e Restauração.
        </p>

        {estimate && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2">
            {(Object.keys(STORE_LABELS) as StoreName[]).map((key) => (
              <div
                key={key}
                className="flex items-center justify-between border border-slate-200 rounded px-3 py-2 text-xs"
              >
                <div>
                  <div className="font-medium text-slate-900">{STORE_LABELS[key]}</div>
                  <div className="font-mono text-[11px] text-slate-400">{key}</div>
                </div>
                <span className="font-mono tabular-nums font-bold text-slate-900 text-sm">
                  {estimate.storeCounts[key]}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
