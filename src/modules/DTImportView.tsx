import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileUp, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader, StatusTag } from '../components/ui/CommonUI';
import { importMultipleDTs } from '../services/operationService';
import { ParsedDTItem, parseHeinekenShipsPdf, PdfExtractionResult } from '../services/pdfImportService';
import { DTStatus } from '../types/models';
import { formatPlateDisplay, normalizePlate, todayISO } from '../utils/formatters';

export const DTImportView: React.FC = () => {
  const { snapshot, refreshData, notify, setActiveModule } = useApp();

  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [extraction, setExtraction] = useState<PdfExtractionResult | null>(null);
  const [rows, setRows] = useState<ParsedDTItem[]>([]);
  const [showRawText, setShowRawText] = useState(false);

  const existingDtSet = useMemo(
    () => new Set(snapshot.dts.map((d) => d.dtNumber.trim().toLowerCase())),
    [snapshot.dts]
  );

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      notify('error', 'Selecione um arquivo no formato PDF.');
      return;
    }

    setParsing(true);
    try {
      const result = await parseHeinekenShipsPdf(
        file,
        snapshot.vehicles,
        snapshot.drivers,
        existingDtSet
      );
      setExtraction(result);
      setRows(result.items);
      if (result.isScannedLikely) {
        notify(
          'info',
          'PDF sem texto selecionável detectado. Utilize a conferência manual abaixo.'
        );
      } else {
        notify(
          'success',
          `${result.items.length} registro(s) extraído(s) para conferência.`
        );
      }
    } catch (err) {
      notify(
        'error',
        err instanceof Error ? err.message : 'Falha ao ler arquivo PDF no navegador.'
      );
    } finally {
      setParsing(false);
      e.target.value = '';
    }
  };

  const updateRow = (tempId: string, patch: Partial<ParsedDTItem>) => {
    setRows((prev) =>
      prev.map((r) => {
        if (r.tempId !== tempId) return r;
        const next = { ...r, ...patch };
        if (patch.dtNumber !== undefined) {
          next.isDuplicate = existingDtSet.has(patch.dtNumber.trim().toLowerCase());
        }
        return next;
      })
    );
  };

  const addManualRow = () => {
    setRows((prev) => [
      ...prev,
      {
        tempId: `imp_man_${Date.now()}`,
        dtNumber: '',
        issueDate: todayISO(),
        operationDate: todayISO(),
        plate: '',
        driverName: '',
        origin: 'CD Heineken',
        destination: '',
        client: 'Heineken Brasil',
        operationUnit: 'Heineken Ships',
        deliveryCount: 1,
        status: 'ABERTA',
        departureTime: '06:00',
        returnTime: '',
        notes: 'Adicionado manualmente na conferência de importação',
        confidenceNote: 'Linha manual',
        isDuplicate: false,
      },
    ]);
  };

  const handleConfirmImport = async () => {
    const validRows = rows.filter((r) => r.dtNumber.trim() && r.plate.trim());
    if (validRows.length === 0) {
      notify('error', 'Preencha ao menos Número da DT e Placa antes de confirmar a importação.');
      return;
    }

    setImporting(true);
    try {
      const { imported, skippedDuplicates } = await importMultipleDTs(
        validRows.map((r) => ({
          dtNumber: r.dtNumber.trim(),
          issueDate: r.issueDate,
          operationDate: r.operationDate,
          vehicleId: r.vehicleId,
          plate: normalizePlate(r.plate),
          driverId: r.driverId,
          driverName: r.driverName.trim(),
          origin: r.origin.trim(),
          destination: r.destination.trim(),
          client: r.client.trim(),
          operationUnit: r.operationUnit.trim(),
          deliveryCount: Number(r.deliveryCount) || 0,
          status: r.status,
          departureTime: r.departureTime || undefined,
          returnTime: r.returnTime || undefined,
          notes: r.notes || undefined,
        }))
      );
      await refreshData();
      if (skippedDuplicates.length > 0) {
        notify(
          'info',
          `${imported} DT(s) importada(s). Ignoradas por duplicidade: ${skippedDuplicates.join(', ')}.`
        );
      } else {
        notify('success', `${imported} DT(s) importada(s) e salva(s) no banco local.`);
      }
      setExtraction(null);
      setRows([]);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Erro ao confirmar importação.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Importação de DTs em PDF (Heineken Ships)"
        subtitle="Leitura local via PDF.js com conferência manual obrigatória e proteção contra duplicidade"
        actions={
          <button
            type="button"
            onClick={() => setActiveModule('dts')}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            Ver DTs Cadastradas
          </button>
        }
      />

      {/* Upload Box */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="max-w-xl">
          <h2 className="text-sm font-semibold text-slate-900">
            1. Selecionar arquivo PDF de DT (Heineken Ships)
          </h2>
          <p className="text-xs text-slate-600 mt-1">
            O processamento ocorre inteiramente no navegador, sem envio a servidores externos. Após
            a leitura, revise e corrija os dados antes de gravar no banco local.
          </p>

          <label className="mt-4 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer transition-colors">
            <FileUp className="w-4 h-4" />
            <span>{parsing ? 'Lendo arquivo PDF...' : 'Selecionar Arquivo PDF'}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              disabled={parsing}
              onChange={handleFileChange}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Extraction Review Panel */}
      {extraction && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                2. Tela de Conferência · {extraction.fileName} ({extraction.pageCount} pág.)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Confira os dados extraídos, vincule veículos/motoristas e clique em Confirmar
                Importação.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {extraction.rawText && (
                <button
                  type="button"
                  onClick={() => setShowRawText(!showRawText)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  {showRawText ? 'Ocultar texto bruto' : 'Ver texto extraído'}
                </button>
              )}
              <button
                type="button"
                onClick={addManualRow}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Plus className="w-3.5 h-3.5" />
                Adicionar DT
              </button>
            </div>
          </div>

          {extraction.isScannedLikely && (
            <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-950">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>PDF sem texto selecionável (documento escaneado):</strong> não foi possível
                extrair texto automaticamente. Preencha os campos manualmente abaixo para concluir a
                importação.
              </span>
            </div>
          )}

          {showRawText && (
            <pre className="p-3 bg-slate-950 text-slate-200 rounded-lg text-[11px] font-mono max-h-44 overflow-auto whitespace-pre-wrap">
              {extraction.rawText || '(Sem texto extraível)'}
            </pre>
          )}

          <div className="space-y-4">
            {rows.map((row, idx) => (
              <div
                key={row.tempId}
                className={`border rounded-lg p-4 space-y-3 ${
                  row.isDuplicate ? 'border-red-300 bg-red-50/40' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-900">Registro #{idx + 1}</span>
                    <span className="text-slate-500">· {row.confidenceNote}</span>
                    {row.isDuplicate && <StatusTag status="DUPLICIDADE DETECTADA" />}
                  </div>
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((r) => r.tempId !== row.tempId))}
                    className="p-1 text-slate-500 hover:text-red-700"
                    title="Remover linha"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Número da DT *
                    </label>
                    <input
                      type="text"
                      value={row.dtNumber}
                      onChange={(e) => updateRow(row.tempId, { dtNumber: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Data Operação
                    </label>
                    <input
                      type="date"
                      value={row.operationDate}
                      onChange={(e) => updateRow(row.tempId, { operationDate: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Veículo (Placa) *
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={row.vehicleId ?? ''}
                        onChange={(e) => {
                          const v = snapshot.vehicles.find((x) => x.id === e.target.value);
                          const drv = v?.driverId
                            ? snapshot.drivers.find((d) => d.id === v.driverId)
                            : undefined;
                          updateRow(row.tempId, {
                            vehicleId: v?.id,
                            plate: v?.plate ?? row.plate,
                            driverId: drv?.id ?? row.driverId,
                            driverName: drv?.fullName ?? row.driverName,
                          });
                        }}
                        className="w-1/2 px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value="">Frota...</option>
                        {snapshot.vehicles.map((v) => (
                          <option key={v.id} value={v.id}>
                            {formatPlateDisplay(v.plate)}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={row.plate}
                        onChange={(e) =>
                          updateRow(row.tempId, { plate: e.target.value.toUpperCase() })
                        }
                        placeholder="ABC1D23"
                        className="w-1/2 px-2.5 py-1.5 text-xs font-mono uppercase border border-slate-300 rounded-md bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Motorista
                    </label>
                    <select
                      value={row.driverId ?? ''}
                      onChange={(e) => {
                        const d = snapshot.drivers.find((x) => x.id === e.target.value);
                        updateRow(row.tempId, {
                          driverId: d?.id,
                          driverName: d?.fullName ?? row.driverName,
                        });
                      }}
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">{row.driverName || 'Selecionar motorista...'}</option>
                      {snapshot.drivers.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Origem
                    </label>
                    <input
                      type="text"
                      value={row.origin}
                      onChange={(e) => updateRow(row.tempId, { origin: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Destino
                    </label>
                    <input
                      type="text"
                      value={row.destination}
                      onChange={(e) => updateRow(row.tempId, { destination: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Entregas
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={row.deliveryCount}
                      onChange={(e) =>
                        updateRow(row.tempId, { deliveryCount: Number(e.target.value) })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Status inicial
                    </label>
                    <select
                      value={row.status}
                      onChange={(e) =>
                        updateRow(row.tempId, { status: e.target.value as DTStatus })
                      }
                      className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="ABERTA">ABERTA</option>
                      <option value="EM ROTA">EM ROTA</option>
                      <option value="PENDENTE">PENDENTE</option>
                      <option value="FINALIZADA">FINALIZADA</option>
                    </select>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setExtraction(null);
                setRows([]);
              }}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Descartar
            </button>
            <button
              type="button"
              disabled={importing || rows.length === 0}
              onClick={handleConfirmImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {importing ? 'Gravando...' : 'Confirmar Importação no Banco Local'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
