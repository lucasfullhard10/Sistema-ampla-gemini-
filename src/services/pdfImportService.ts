import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Driver, DTStatus, Vehicle } from '../types/models';
import { normalizePlate, todayISO } from '../utils/formatters';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export interface ParsedDTItem {
  tempId: string;
  dtNumber: string;
  issueDate: string;
  operationDate: string;
  plate: string;
  vehicleId?: string;
  driverName: string;
  driverId?: string;
  origin: string;
  destination: string;
  client: string;
  operationUnit: string;
  deliveryCount: number;
  status: DTStatus;
  departureTime: string;
  returnTime: string;
  notes: string;
  confidenceNote: string;
  isDuplicate: boolean;
}

export interface PdfExtractionResult {
  fileName: string;
  pageCount: number;
  rawText: string;
  isScannedLikely: boolean;
  items: ParsedDTItem[];
}

function parseBrDateToIso(brDate: string): string {
  const m = brDate.match(/(\d{2})[\/\-](\d{2})[\/\-](\d{4})/);
  if (!m) return todayISO();
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export async function parseHeinekenShipsPdf(
  file: File,
  vehicles: Vehicle[],
  drivers: Driver[],
  existingDtNumbers: Set<string>
): Promise<PdfExtractionResult> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const textContent = await page.getTextContent();
    const strings = textContent.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    pageTexts.push(strings.join(' '));
  }

  const rawText = pageTexts.join('\n').replace(/\s+/g, ' ').trim();
  const isScannedLikely = rawText.length < 35;

  if (isScannedLikely) {
    return {
      fileName: file.name,
      pageCount: pdf.numPages,
      rawText,
      isScannedLikely: true,
      items: [
        {
          tempId: `imp_${Date.now()}_0`,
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
          notes: `Importado de PDF escaneado (${file.name}) — preenchimento manual.`,
          confidenceNote: 'PDF sem texto selecionável. Preencha os campos manualmente.',
          isDuplicate: false,
        },
      ],
    };
  }

  // Extract DT numbers across pages or document
  const items: ParsedDTItem[] = [];
  const seenInFile = new Set<string>();

  for (let idx = 0; idx < pageTexts.length; idx++) {
    const text = pageTexts[idx].replace(/\s+/g, ' ');
    // Look for DT patterns: "DT 1234567", "DT: 00123456", "Documento de Transporte: 1234567", "Shipment 1234567"
    const dtMatches = Array.from(
      text.matchAll(
        /(?:DT|Documento\s+de\s+Transporte|Shipment|Transporte|Remessa)\s*(?:N[º°o.]?|#|:|-)?\s*(\d{5,12})/gi
      )
    );

    const candidateDtNums: string[] = dtMatches
      .map((m) => m[1])
      .filter((v): v is string => Boolean(v));
    if (candidateDtNums.length === 0) {
      // Fallback: look for 7-10 digit tracking numbers near filename or page
      const fallback = text.match(/\b(\d{7,10})\b/g);
      if (fallback && fallback[0]) candidateDtNums.push(fallback[0]);
    }

    // Plate detection: ABC-1234, ABC1234, ABC1D23
    const plateMatches = Array.from(
      text.matchAll(/\b([A-Z]{3}[- ]?\d[A-Z0-9]\d{2})\b/gi)
    ).map((m) => normalizePlate(m[1]));

    // Date detection
    const dateMatches = Array.from(
      text.matchAll(/\b(\d{2}[\/\-]\d{2}[\/\-]\d{4})\b/g)
    ).map((m) => parseBrDateToIso(m[1]));

    // Driver detection: "Motorista: NOME SOBRENOME"
    const driverMatch = text.match(
      /(?:Motorista|Condutor)\s*(?::|-)?\s*([A-ZÀ-Ú][A-ZÀ-Úa-zà-ú\s]{4,45}?)(?=\s+(?:CPF|CNH|Placa|Veículo|Destino|Origem|DT|Data|$))/i
    );

    // Destination / Origin
    const originMatch = text.match(
      /(?:Origem|Unidade|CD|Planta)\s*(?::|-)?\s*([A-ZÀ-Úa-zà-ú0-9\s\-\/]{3,40}?)(?=\s+(?:Destino|Cliente|Motorista|Placa|Data|$))/i
    );
    const destMatch = text.match(
      /(?:Destino|Cidade|Rota|Região)\s*(?::|-)?\s*([A-ZÀ-Úa-zà-ú0-9\s\-\/]{3,45}?)(?=\s+(?:Cliente|Entregas|Motorista|Placa|Data|Obs|$))/i
    );
    const deliveryMatch = text.match(/(?:Entregas|Notas|NF-e|Paradas)\s*(?::|-)?\s*(\d{1,3})/i);

    const uniquePageDts =
      candidateDtNums.length > 0 ? Array.from(new Set(candidateDtNums)) : [''];

    uniquePageDts.forEach((dtNum, subIdx) => {
      if (dtNum && seenInFile.has(dtNum)) return;
      if (dtNum) seenInFile.add(dtNum);

      const plate = plateMatches[subIdx] ?? plateMatches[0] ?? '';
      const matchedVehicle = vehicles.find((v) => normalizePlate(v.plate) === plate);

      let driverName = driverMatch ? driverMatch[1].trim() : '';
      let matchedDriver = drivers.find((d) =>
        driverName ? d.fullName.toLowerCase().includes(driverName.toLowerCase()) : false
      );
      if (!matchedDriver && matchedVehicle?.driverId) {
        matchedDriver = drivers.find((d) => d.id === matchedVehicle.driverId);
        if (matchedDriver && !driverName) driverName = matchedDriver.fullName;
      }

      const issueDate = dateMatches[0] ?? todayISO();
      const operationDate = dateMatches[1] ?? dateMatches[0] ?? todayISO();

      items.push({
        tempId: `imp_${Date.now()}_${idx}_${subIdx}`,
        dtNumber: dtNum,
        issueDate,
        operationDate,
        plate,
        vehicleId: matchedVehicle?.id,
        driverName: matchedDriver?.fullName ?? driverName,
        driverId: matchedDriver?.id,
        origin: originMatch ? originMatch[1].trim() : 'Heineken Ships / CD',
        destination: destMatch ? destMatch[1].trim() : '',
        client: 'Heineken Brasil',
        operationUnit: 'Heineken Ships',
        deliveryCount: deliveryMatch ? Number(deliveryMatch[1]) : 1,
        status: 'ABERTA',
        departureTime: '06:00',
        returnTime: '',
        notes: `Extraído do PDF ${file.name} (Pág. ${idx + 1})`,
        confidenceNote: dtNum
          ? `Pág. ${idx + 1}: dados extraídos automaticamente — confira antes de confirmar.`
          : `Pág. ${idx + 1}: número da DT não identificado — preencha manualmente.`,
        isDuplicate: Boolean(dtNum && existingDtNumbers.has(dtNum.toLowerCase())),
      });
    });
  }

  return {
    fileName: file.name,
    pageCount: pdf.numPages,
    rawText,
    isScannedLikely: false,
    items,
  };
}
