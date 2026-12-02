import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PageHeader } from '../components/ui/CommonUI';
import {
  exportTableToCsv,
  exportTableToExcel,
  exportTableToPdf,
} from '../services/exportService';
import { formatCurrencyBRL, formatDateBR, formatPlateDisplay, todayISO } from '../utils/formatters';

type ReportId =
  | 'availability'
  | 'no-route'
  | 'dts-done'
  | 'dts-pending'
  | 'checklists'
  | 'blitz'
  | 'visits'
  | 'maintenances'
  | 'occurrences'
  | 'aggregates'
  | 'expired-docs'
  | 'trainings';

const REPORTS_META: { id: ReportId; label: string; description: string }[] = [
  {
    id: 'availability',
    label: '1. Disponibilidade da frota',
    description: 'Posição diária de disponibilidade por placa, motorista e status.',
  },
  {
    id: 'no-route',
    label: '2. Veículos sem rota',
    description: 'Veículos disponíveis sem DT vinculada na data/período.',
  },
  {
    id: 'dts-done',
    label: '3. DTs realizadas',
    description: 'Documentos de Transporte finalizados ou em operação.',
  },
  {
    id: 'dts-pending',
    label: '4. DTs pendentes',
    description: 'Documentos de Transporte abertos ou pendentes de baixa.',
  },
  {
    id: 'checklists',
    label: '5. Checklists',
    description: 'Inspeções veiculares realizadas e apontamento de não conformidades.',
  },
  {
    id: 'blitz',
    label: '6. Blitz',
    description: 'Inspeções de blitz de saída e retorno e resultados.',
  },
  {
    id: 'visits',
    label: '7. Visitas em rota',
    description: 'Acompanhamentos realizados em campo e tratativas.',
  },
  {
    id: 'maintenances',
    label: '8. Manutenções',
    description: 'Ordens de manutenção, oficinas, status e custos.',
  },
  {
    id: 'occurrences',
    label: '9. Ocorrências',
    description: 'Tratativas operacionais por categoria, prazo e solução.',
  },
  {
    id: 'aggregates',
    label: '10. Agregados',
    description: 'Veículos agregados em processo, pendências e liberação.',
  },
  {
    id: 'expired-docs',
    label: '11. Documentos vencidos / próximos',
    description: 'CNH, ASO, Integração e documentos veiculares vencidos ou a vencer (30d).',
  },
  {
    id: 'trainings',
    label: '12. Treinamentos',
    description: 'Treinamentos ministrados, responsáveis e total de participantes.',
  },
];

export const ReportsView: React.FC = () => {
  const { snapshot, expiryItems, notify } = useApp();

  const [selectedReport, setSelectedReport] = useState<ReportId>('availability');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(todayISO());
  const [unitFilter, setUnitFilter] = useState('');

  const inPeriod = (dateStr?: string) => {
    if (!dateStr) return true;
    const d = dateStr.slice(0, 10);
    if (startDate && d < startDate) return false;
    if (endDate && d > endDate) return false;
    return true;
  };

  const reportData = useMemo((): {
    title: string;
    headers: string[];
    rows: (string | number)[][];
  } => {
    const unitQ = unitFilter.trim().toLowerCase();
    switch (selectedReport) {
      case 'availability': {
        const list = snapshot.availability.filter(
          (a) =>
            inPeriod(a.date) &&
            (!unitQ || a.operationUnit.toLowerCase().includes(unitQ))
        );
        return {
          title: 'Relatório de Disponibilidade da Frota',
          headers: ['Data', 'Hora', 'Placa', 'Tipo', 'Motorista', 'DT', 'Status', 'Unidade'],
          rows: list.map((a) => [
            formatDateBR(a.date),
            a.time,
            formatPlateDisplay(a.plate),
            a.vehicleType,
            a.driverName || 'Sem motorista',
            a.dtNumber || 'Sem DT',
            a.status,
            a.operationUnit,
          ]),
        };
      }
      case 'no-route': {
        const list = snapshot.availability.filter(
          (a) =>
            inPeriod(a.date) &&
            a.status === 'DISPONÍVEL' &&
            !a.dtNumber &&
            !a.hasRoute &&
            (!unitQ || a.operationUnit.toLowerCase().includes(unitQ))
        );
        return {
          title: 'Relatório de Veículos Sem Rota / Sem DT',
          headers: ['Data', 'Placa', 'Tipo', 'Capacidade (kg)', 'Paletes', 'Motorista', 'Unidade'],
          rows: list.map((a) => [
            formatDateBR(a.date),
            formatPlateDisplay(a.plate),
            a.vehicleType,
            a.loadCapacityKg,
            a.palletCount,
            a.driverName || 'Sem motorista',
            a.operationUnit,
          ]),
        };
      }
      case 'dts-done': {
        const list = snapshot.dts.filter(
          (d) =>
            inPeriod(d.operationDate) &&
            (d.status === 'FINALIZADA' || d.status === 'EM ROTA') &&
            (!unitQ || d.operationUnit.toLowerCase().includes(unitQ))
        );
        return {
          title: 'Relatório de DTs Realizadas',
          headers: ['Nº DT', 'Data Op.', 'Placa', 'Motorista', 'Origem', 'Destino', 'Entregas', 'Status'],
          rows: list.map((d) => [
            d.dtNumber,
            formatDateBR(d.operationDate),
            formatPlateDisplay(d.plate),
            d.driverName || '—',
            d.origin,
            d.destination || '—',
            d.deliveryCount ?? 0,
            d.status,
          ]),
        };
      }
      case 'dts-pending': {
        const list = snapshot.dts.filter(
          (d) =>
            inPeriod(d.operationDate) &&
            (d.status === 'ABERTA' || d.status === 'PENDENTE') &&
            (!unitQ || d.operationUnit.toLowerCase().includes(unitQ))
        );
        return {
          title: 'Relatório de DTs Pendentes / Abertas',
          headers: ['Nº DT', 'Data Op.', 'Placa', 'Motorista', 'Destino', 'Unidade', 'Status'],
          rows: list.map((d) => [
            d.dtNumber,
            formatDateBR(d.operationDate),
            formatPlateDisplay(d.plate),
            d.driverName || '—',
            d.destination || '—',
            d.operationUnit,
            d.status,
          ]),
        };
      }
      case 'checklists': {
        const list = snapshot.checklists.filter((c) => inPeriod(c.date));
        return {
          title: 'Relatório de Checklists Veiculares',
          headers: ['Data', 'Hora', 'Placa', 'Motorista', 'KM', 'Responsável', 'Não Conformidades'],
          rows: list.map((c) => [
            formatDateBR(c.date),
            c.time,
            formatPlateDisplay(c.plate),
            c.driverName,
            c.mileage,
            c.inspectorName,
            Object.values(c.items).filter((v) => v === 'NÃO CONFORME').length,
          ]),
        };
      }
      case 'blitz': {
        const list = snapshot.blitz.filter((b) => inPeriod(b.date));
        return {
          title: 'Relatório de Blitz Operacional',
          headers: ['Tipo', 'Data', 'Hora', 'Placa', 'Motorista', 'Responsável', 'Resultado'],
          rows: list.map((b) => [
            b.blitzType === 'SAIDA' ? 'Saída' : 'Retorno',
            formatDateBR(b.date),
            b.time,
            formatPlateDisplay(b.plate),
            b.driverName,
            b.responsible,
            b.result,
          ]),
        };
      }
      case 'visits': {
        const list = snapshot.routeVisits.filter((r) => inPeriod(r.date));
        return {
          title: 'Relatório de Visitas em Rota',
          headers: ['Data', 'Placa', 'Motorista', 'Local', 'Responsável', 'Situação Encontrada'],
          rows: list.map((r) => [
            formatDateBR(r.date),
            formatPlateDisplay(r.plate),
            r.driverName,
            r.location,
            r.visitorName,
            r.situationFound,
          ]),
        };
      }
      case 'maintenances': {
        const list = snapshot.maintenances.filter((m) => inPeriod(m.openedDate));
        return {
          title: 'Relatório de Manutenções da Frota',
          headers: ['Abertura', 'Placa', 'Tipo', 'Descrição', 'Oficina', 'Valor', 'Status'],
          rows: list.map((m) => [
            formatDateBR(m.openedDate),
            formatPlateDisplay(m.plate),
            m.type,
            m.problemDescription,
            m.workshopOrResponsible,
            formatCurrencyBRL(m.cost),
            m.status,
          ]),
        };
      }
      case 'occurrences': {
        const list = snapshot.occurrences.filter((o) => inPeriod(o.date));
        return {
          title: 'Relatório de Ocorrências e Tratativas',
          headers: ['Nº', 'Data', 'Categoria', 'Placa', 'DT', 'Motorista', 'Responsável', 'Status'],
          rows: list.map((o) => [
            o.occurrenceNumber,
            formatDateBR(o.date),
            o.category,
            o.plate ? formatPlateDisplay(o.plate) : '—',
            o.dtNumber || '—',
            o.driverName,
            o.responsible,
            o.status,
          ]),
        };
      }
      case 'aggregates': {
        const list = snapshot.aggregates.filter((a) => inPeriod(a.inclusionDate));
        return {
          title: 'Relatório de Agregados e Documentação',
          headers: ['Inclusão', 'Placa', 'Modelo', 'Proprietário', 'Motorista', 'Pendências', 'Status'],
          rows: list.map((a) => [
            formatDateBR(a.inclusionDate),
            formatPlateDisplay(a.plate),
            `${a.model} (${a.vehicleType})`,
            a.ownerName,
            a.driverName,
            a.pendingItems || 'Nenhuma',
            a.status,
          ]),
        };
      }
      case 'expired-docs': {
        const list = expiryItems.filter((d) => d.bucket !== 'EM_DIA');
        return {
          title: 'Relatório de Documentos Vencidos e a Vencer (30 dias)',
          headers: ['Tipo', 'Vínculo', 'Documento', 'Número', 'Validade', 'Dias Restantes'],
          rows: list.map((d) => [
            d.entityType,
            d.entityLabel,
            d.documentName,
            d.documentNumber || '—',
            formatDateBR(d.expiryDate),
            d.daysRemaining < 0 ? `Vencido há ${Math.abs(d.daysRemaining)}d` : `${d.daysRemaining}d`,
          ]),
        };
      }
      case 'trainings': {
        const list = snapshot.trainings.filter((t) => inPeriod(t.date));
        return {
          title: 'Relatório de Treinamentos Operacionais',
          headers: ['Data', 'Treinamento', 'Tema', 'Responsável', 'Qtd. Participantes', 'Nomes'],
          rows: list.map((t) => [
            formatDateBR(t.date),
            t.name,
            t.theme,
            t.responsible,
            t.participantNames.length,
            t.participantNames.join(', ') || '—',
          ]),
        };
      }
    }
  }, [selectedReport, snapshot, expiryItems, startDate, endDate, unitFilter]);

  const periodLabel = `Período: ${formatDateBR(startDate)} a ${formatDateBR(endDate)}${
    unitFilter ? ` · Unidade: ${unitFilter}` : ''
  }`;

  const handleExportPdf = () => {
    exportTableToPdf(
      reportData.title,
      periodLabel,
      reportData.headers,
      reportData.rows,
      `ampla-${selectedReport}-${todayISO()}.pdf`
    );
    notify('success', 'Relatório exportado em PDF.');
  };

  const handleExportExcel = () => {
    exportTableToExcel(
      reportData.title,
      reportData.headers,
      reportData.rows,
      `ampla-${selectedReport}-${todayISO()}.xlsx`
    );
    notify('success', 'Relatório exportado em Excel (.xlsx).');
  };

  const handleExportCsv = () => {
    exportTableToCsv(
      reportData.headers,
      reportData.rows,
      `ampla-${selectedReport}-${todayISO()}.csv`
    );
    notify('success', 'Relatório exportado em CSV.');
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Central de Relatórios Gerenciais"
        subtitle="Geração de relatórios com filtros por período e unidade operacional, prontos para PDF, Excel e CSV"
        actions={
          <>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5" />
              Exportar PDF
            </button>
          </>
        }
      />

      {/* Report Selector Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {REPORTS_META.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setSelectedReport(r.id)}
            className={`text-left p-3 rounded-lg border transition-colors ${
              selectedReport === r.id
                ? 'bg-emerald-50 border-emerald-700 text-slate-900'
                : 'bg-white border-slate-200 hover:border-slate-300 text-slate-800'
            }`}
          >
            <div className="text-xs font-semibold">{r.label}</div>
            <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{r.description}</div>
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-3 flex flex-wrap items-center gap-3 text-xs">
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-600">De:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-md"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="font-medium text-slate-600">Até:</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-2.5 py-1.5 border border-slate-300 rounded-md"
          />
        </div>
        <input
          type="text"
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          placeholder="Filtrar unidade operacional (ex: Heineken)..."
          className="flex-1 min-w-[220px] px-3 py-1.5 border border-slate-300 rounded-md"
        />
        <span className="font-mono tabular-nums text-slate-500">
          {reportData.rows.length} linha(s) encontrada(s)
        </span>
      </div>

      {/* Live Preview Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">{reportData.title}</h2>
            <p className="text-xs text-slate-500">{periodLabel}</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          {reportData.rows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhum registro encontrado para este relatório e período.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-600 font-semibold">
                  {reportData.headers.map((h) => (
                    <th key={h} className="py-2.5 px-3 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="py-2 px-3 text-slate-800">
                        {String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
