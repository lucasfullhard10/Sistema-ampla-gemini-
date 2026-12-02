import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  BlitzRecord,
  ChecklistRecord,
  RouteVisitRecord,
} from '../types/models';
import { formatDateBR, formatDateTimeBR, formatPlateDisplay } from '../utils/formatters';
import { loadSettings } from './settingsService';

function applyAmplaHeader(doc: jsPDF, title: string, subtitle: string): number {
  const settings = loadSettings();
  doc.setFillColor(17, 24, 39); // #111827
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 28, 'F');

  doc.setFillColor(22, 163, 74); // #16A34A green accent strip
  doc.rect(0, 28, doc.internal.pageSize.getWidth(), 2, 'F');

  if (settings.companyLogoDataUrl) {
    try {
      doc.addImage(settings.companyLogoDataUrl, 'PNG', 12, 5, 18, 18);
    } catch {
      // ignore invalid custom logo image format
    }
  }

  const textX = settings.companyLogoDataUrl ? 34 : 14;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('AMPLA SERVICE — GESTÃO OPERACIONAL', textX, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(203, 213, 225);
  doc.text(title, textX, 19);

  doc.setFontSize(8);
  doc.text(
    `Gerado em ${formatDateTimeBR(new Date().toISOString())}`,
    doc.internal.pageSize.getWidth() - 14,
    12,
    { align: 'right' }
  );
  if (subtitle) {
    doc.text(subtitle, doc.internal.pageSize.getWidth() - 14, 19, { align: 'right' });
  }

  doc.setTextColor(15, 23, 42);
  return 38;
}

export function exportTableToPdf(
  title: string,
  periodLabel: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string
): void {
  const landscape = headers.length > 6;
  const doc = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const startY = applyAmplaHeader(doc, title, periodLabel);

  autoTable(doc, {
    startY,
    head: [headers],
    body: rows,
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [21, 128, 61],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    margin: { left: 14, right: 14 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `AMPLA SERVICE · ${title} · Página ${i} de ${pageCount}`,
      14,
      doc.internal.pageSize.getHeight() - 8
    );
  }

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}

export function exportTableToExcel(
  sheetName: string,
  headers: string[],
  rows: (string | number)[][],
  filename: string
): void {
  const data = [headers, ...rows];
  const worksheet = XLSX.utils.aoa_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportTableToCsv(
  headers: string[],
  rows: (string | number)[][],
  filename: string
): void {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(';') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(';'), ...rows.map((r) => r.map(escape).join(';'))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportChecklistPdf(checklist: ChecklistRecord): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = applyAmplaHeader(
    doc,
    'RELATÓRIO DE CHECKLIST VEICULAR',
    `Placa ${formatPlateDisplay(checklist.plate)} · ${formatDateBR(checklist.date)}`
  );

  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Dados da Inspeção', 14, y);
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Placa: ${formatPlateDisplay(checklist.plate)}`, 14, y);
  doc.text(`Data/Hora: ${formatDateBR(checklist.date)} às ${checklist.time}`, 80, y);
  doc.text(`KM: ${checklist.mileage.toLocaleString('pt-BR')} km`, 150, y);
  y += 5;
  doc.text(`Motorista: ${checklist.driverName || '—'}`, 14, y);
  doc.text(`Responsável: ${checklist.inspectorName} (CPF: ${checklist.inspectorCpf})`, 80, y);
  y += 7;

  const itemRows = Object.entries(checklist.items).map(([k, v]) => [k, v]);
  autoTable(doc, {
    startY: y,
    head: [['Item Inspecionado', 'Situação']],
    body: itemRows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [21, 128, 61], textColor: [255, 255, 255] },
    margin: { left: 14, right: 14 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 6;

  if (checklist.notes) {
    doc.setFont('helvetica', 'bold');
    doc.text('Observações:', 14, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(checklist.notes, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 4;
  }

  const photoEntries: Array<[string, string | undefined]> = [
    ['Frente', checklist.photos.front],
    ['Traseira', checklist.photos.rear],
    ['Lateral Direita', checklist.photos.rightSide],
    ['Lateral Esquerda', checklist.photos.leftSide],
  ];
  const validPhotos = photoEntries.filter((p) => Boolean(p[1]));
  if (validPhotos.length > 0) {
    if (y > 210) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.text('Registro Fotográfico Obrigatório', 14, y);
    y += 5;
    validPhotos.forEach(([label, dataUrl], index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const px = 14 + col * 92;
      const py = y + row * 56;
      if (py + 50 > 280) {
        doc.addPage();
        y = 20;
      }
      doc.setFontSize(8);
      doc.text(label, px, py);
      try {
        if (dataUrl) doc.addImage(dataUrl, 'JPEG', px, py + 2, 84, 46);
      } catch {
        doc.text('[Imagem anexada]', px, py + 15);
      }
    });
    y += Math.ceil(validPhotos.length / 2) * 56 + 4;
  }

  if (checklist.inspectorSignature) {
    if (y > 245) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Assinatura do Responsável:', 14, y);
    try {
      doc.addImage(checklist.inspectorSignature, 'PNG', 14, y + 2, 70, 22);
    } catch {
      // ignore
    }
  }

  doc.save(`checklist-${checklist.plate}-${checklist.date}.pdf`);
}

export function exportBlitzPdf(blitz: BlitzRecord): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const tipoLabel = blitz.blitzType === 'SAIDA' ? 'BLITZ DE SAÍDA' : 'BLITZ DE RETORNO';
  let y = applyAmplaHeader(
    doc,
    `RELATÓRIO DE ${tipoLabel}`,
    `Placa ${formatPlateDisplay(blitz.plate)} · ${formatDateBR(blitz.date)}`
  );

  doc.setFontSize(9.5);
  doc.text(`Placa: ${formatPlateDisplay(blitz.plate)}`, 14, y);
  doc.text(`Data/Hora: ${formatDateBR(blitz.date)} às ${blitz.time}`, 80, y);
  doc.text(`Resultado: ${blitz.result}`, 140, y);
  y += 5;
  doc.text(`Motorista: ${blitz.driverName || '—'}`, 14, y);
  doc.text(`Responsável: ${blitz.responsible}`, 80, y);
  y += 7;

  const itemRows = Object.entries(blitz.items).map(([k, v]) => [k, v]);
  autoTable(doc, {
    startY: y,
    head: [['Critério Verificado', 'Avaliação']],
    body: itemRows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [17, 24, 39], textColor: [255, 255, 255] },
    margin: { left: 14, right: 14 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 6;
  if (blitz.notes) {
    doc.setFont('helvetica', 'bold');
    doc.text('Observações:', 14, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.text(doc.splitTextToSize(blitz.notes, 180), 14, y);
    y += 12;
  }

  if (blitz.photos.length > 0) {
    if (y > 215) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.text('Fotografias da Blitz', 14, y);
    y += 5;
    blitz.photos.slice(0, 4).forEach((p, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = 14 + col * 92;
      const py = y + row * 54;
      try {
        doc.addImage(p.dataUrl, 'JPEG', px, py, 84, 46);
      } catch {
        // ignore
      }
    });
  }

  doc.save(`blitz-${blitz.blitzType.toLowerCase()}-${blitz.plate}-${blitz.date}.pdf`);
}

export function exportRouteVisitPdf(visit: RouteVisitRecord): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  let y = applyAmplaHeader(
    doc,
    'COMPROVANTE DE VISITA EM ROTA',
    `Placa ${formatPlateDisplay(visit.plate)} · ${formatDateBR(visit.date)}`
  );

  const rows = [
    ['Data / Hora', `${formatDateBR(visit.date)} às ${visit.time}`],
    ['Placa / Motorista', `${formatPlateDisplay(visit.plate)} · ${visit.driverName}`],
    ['Local da Visita', visit.location],
    ['Responsável pela Visita', visit.visitorName],
    ['Condições do Veículo', visit.vehicleConditions],
    ['Condições do Motorista', visit.driverConditions],
    ['Cumprimento de Procedimentos', visit.procedureCompliance],
    ['Segurança Operacional', visit.safetyAssessment],
    ['Situação Encontrada', visit.situationFound],
    ['Pontos de Melhoria', visit.improvementPoints || '—'],
    ['Ações / Tratativas Necessárias', visit.necessaryActions || '—'],
    ['Observações', visit.notes || '—'],
  ];

  autoTable(doc, {
    startY: y,
    head: [['Campo', 'Registro da Visita']],
    body: rows,
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [21, 128, 61], textColor: [255, 255, 255] },
    columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold' } },
    margin: { left: 14, right: 14 },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 6;
  if (visit.photos.length > 0) {
    if (y > 215) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Evidências Fotográficas em Rota', 14, y);
    y += 5;
    visit.photos.slice(0, 4).forEach((p, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = 14 + col * 92;
      const py = y + row * 54;
      try {
        doc.addImage(p.dataUrl, 'JPEG', px, py, 84, 46);
      } catch {
        // ignore
      }
    });
  }

  doc.save(`visita-rota-${visit.plate}-${visit.date}.pdf`);
}
