import {
  clearDemoRecords,
  deleteRecord,
  exportFullDatabase,
  getAllRecords,
  putManyRecords,
  putRecord,
  restoreFullDatabase,
  StoreName,
} from '../db/indexedDb';
import {
  AggregateRecord,
  AuditActionType,
  AuditLogRecord,
  AvailabilityStatus,
  BlitzRecord,
  ChecklistRecord,
  DatabaseBackupPayload,
  Driver,
  FleetAvailability,
  MaintenanceRecord,
  OccurrenceRecord,
  OperationalDocument,
  RouteVisitRecord,
  TrainingRecord,
  TransportDocument,
  Vehicle,
} from '../types/models';
import { loadSettings, saveSettings } from './settingsService';
import {
  classifyExpiry,
  daysUntil,
  ExpiryBucket,
  generateId,
  normalizePlate,
  todayISO,
} from '../utils/formatters';

export interface SystemSnapshot {
  vehicles: Vehicle[];
  drivers: Driver[];
  availability: FleetAvailability[];
  dts: TransportDocument[];
  maintenances: MaintenanceRecord[];
  checklists: ChecklistRecord[];
  blitz: BlitzRecord[];
  routeVisits: RouteVisitRecord[];
  occurrences: OccurrenceRecord[];
  aggregates: AggregateRecord[];
  operationalDocuments: OperationalDocument[];
  trainings: TrainingRecord[];
  auditLogs: AuditLogRecord[];
}

export interface AvailabilityAlert {
  id: string;
  severity: 'CRÍTICO' | 'ALERTA';
  code:
    | 'DISPONIVEL_SEM_DT'
    | 'COM_DT_INDISPONIVEL'
    | 'EM_MANUTENCAO_DISPONIVEL'
    | 'COM_ROTA_SEM_MOTORISTA';
  title: string;
  description: string;
  date: string;
  plate: string;
  vehicleId: string;
  availabilityId?: string;
  dtId?: string;
  dtNumber?: string;
}

export interface DocumentExpiryItem {
  id: string;
  source: 'MOTORISTA' | 'OPERACIONAL';
  entityType: 'MOTORISTA' | 'VEICULO' | 'OPERACIONAL';
  entityId: string;
  entityLabel: string;
  documentName: string;
  documentNumber?: string;
  expiryDate: string;
  daysRemaining: number;
  bucket: ExpiryBucket;
}

export async function recordAudit(
  actionType: AuditActionType,
  module: string,
  entityLabel: string,
  description: string,
  entityId?: string
): Promise<void> {
  const entry: AuditLogRecord = {
    id: generateId('aud'),
    timestamp: new Date().toISOString(),
    actionType,
    module,
    entityId,
    entityLabel,
    description,
  };
  await putRecord('auditLogs', entry);
}

export async function loadSystemSnapshot(): Promise<SystemSnapshot> {
  const stores = await exportFullDatabase();
  stores.auditLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  return stores;
}

// --- Vehicles with Driver Link Sync ---
export async function saveVehicle(
  input: Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<Vehicle> {
  const now = new Date().toISOString();
  const normalizedPlate = normalizePlate(input.plate);
  const allVehicles = await getAllRecords('vehicles');
  const duplicate = allVehicles.find(
    (v) => normalizePlate(v.plate) === normalizedPlate && v.id !== input.id
  );
  if (duplicate) {
    throw new Error(`Já existe um veículo cadastrado com a placa ${normalizedPlate}.`);
  }

  const existing = input.id ? allVehicles.find((v) => v.id === input.id) : undefined;
  const vehicle: Vehicle = {
    ...input,
    id: existing?.id ?? generateId('veh'),
    plate: normalizedPlate,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await putRecord('vehicles', vehicle);

  // Sync driver linkage bi-directionally
  const drivers = await getAllRecords('drivers');
  for (const d of drivers) {
    if (d.vehicleId === vehicle.id && d.id !== vehicle.driverId) {
      await putRecord('drivers', { ...d, vehicleId: undefined, updatedAt: now });
    }
    if (vehicle.driverId && d.id === vehicle.driverId && d.vehicleId !== vehicle.id) {
      await putRecord('drivers', { ...d, vehicleId: vehicle.id, updatedAt: now });
    }
  }

  await recordAudit(
    existing ? 'EDICAO' : 'CADASTRO',
    'Veículos',
    vehicle.plate,
    existing
      ? `Veículo ${vehicle.plate} (${vehicle.brand} ${vehicle.model}) atualizado. Status: ${vehicle.status}.`
      : `Veículo ${vehicle.plate} (${vehicle.brand} ${vehicle.model}) cadastrado.`,
    vehicle.id
  );

  return vehicle;
}

export async function removeVehicle(vehicle: Vehicle): Promise<void> {
  await deleteRecord('vehicles', vehicle.id);
  const drivers = await getAllRecords('drivers');
  const now = new Date().toISOString();
  for (const d of drivers) {
    if (d.vehicleId === vehicle.id) {
      await putRecord('drivers', { ...d, vehicleId: undefined, updatedAt: now });
    }
  }
  await recordAudit(
    'EXCLUSAO',
    'Veículos',
    vehicle.plate,
    `Veículo ${vehicle.plate} removido do cadastro.`,
    vehicle.id
  );
}

// --- Drivers with Vehicle Link Sync ---
export async function saveDriver(
  input: Omit<Driver, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<Driver> {
  const now = new Date().toISOString();
  const allDrivers = await getAllRecords('drivers');
  const cleanCpf = input.cpf.replace(/\D/g, '');
  if (cleanCpf) {
    const dup = allDrivers.find(
      (d) => d.cpf.replace(/\D/g, '') === cleanCpf && d.id !== input.id
    );
    if (dup) {
      throw new Error(`Já existe um motorista cadastrado com este CPF (${dup.fullName}).`);
    }
  }

  const existing = input.id ? allDrivers.find((d) => d.id === input.id) : undefined;
  const driver: Driver = {
    ...input,
    id: existing?.id ?? generateId('drv'),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await putRecord('drivers', driver);

  // Sync vehicle linkage
  const vehicles = await getAllRecords('vehicles');
  for (const v of vehicles) {
    if (v.driverId === driver.id && v.id !== driver.vehicleId) {
      await putRecord('vehicles', { ...v, driverId: undefined, updatedAt: now });
    }
    if (driver.vehicleId && v.id === driver.vehicleId && v.driverId !== driver.id) {
      await putRecord('vehicles', { ...v, driverId: driver.id, updatedAt: now });
    }
  }

  await recordAudit(
    existing ? 'EDICAO' : 'CADASTRO',
    'Motoristas',
    driver.fullName,
    existing
      ? `Cadastro do motorista ${driver.fullName} atualizado. Status: ${driver.status}.`
      : `Motorista ${driver.fullName} cadastrado.`,
    driver.id
  );

  return driver;
}

export async function removeDriver(driver: Driver): Promise<void> {
  await deleteRecord('drivers', driver.id);
  const vehicles = await getAllRecords('vehicles');
  const now = new Date().toISOString();
  for (const v of vehicles) {
    if (v.driverId === driver.id) {
      await putRecord('vehicles', { ...v, driverId: undefined, updatedAt: now });
    }
  }
  await recordAudit(
    'EXCLUSAO',
    'Motoristas',
    driver.fullName,
    `Motorista ${driver.fullName} removido do cadastro.`,
    driver.id
  );
}

// --- Fleet Availability ---
export async function saveAvailability(
  input: Omit<FleetAvailability, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<FleetAvailability> {
  const now = new Date().toISOString();
  const existingAll = await getAllRecords('availability');
  const existing = input.id ? existingAll.find((a) => a.id === input.id) : undefined;

  // Check if there is an active DT on that date for this vehicle if dtId not explicitly cleared
  const dts = await getAllRecords('dts');
  const matchingDt =
    input.dtId
      ? dts.find((d) => d.id === input.dtId)
      : dts.find(
          (d) =>
            d.operationDate === input.date &&
            (d.vehicleId === input.vehicleId ||
              normalizePlate(d.plate) === normalizePlate(input.plate)) &&
            d.status !== 'CANCELADA'
        );

  const record: FleetAvailability = {
    ...input,
    id: existing?.id ?? generateId('avl'),
    plate: normalizePlate(input.plate),
    dtId: matchingDt?.id ?? input.dtId,
    dtNumber: matchingDt?.dtNumber ?? input.dtNumber,
    hasRoute: Boolean(matchingDt || input.hasRoute),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await putRecord('availability', record);
  await recordAudit(
    existing ? 'STATUS' : 'CADASTRO',
    'Disponibilidade',
    `${record.plate} (${record.date})`,
    `Disponibilidade de ${record.plate} em ${record.date} definida como ${record.status}${
      record.dtNumber ? ` com DT ${record.dtNumber}` : ' sem DT vinculada'
    }.`,
    record.id
  );

  return record;
}

export async function removeAvailability(rec: FleetAvailability): Promise<void> {
  await deleteRecord('availability', rec.id);
  await recordAudit(
    'EXCLUSAO',
    'Disponibilidade',
    `${rec.plate} (${rec.date})`,
    `Registro de disponibilidade de ${rec.plate} em ${rec.date} excluído.`,
    rec.id
  );
}

// --- Transport Documents (DT) with Availability & Vehicle Sync ---
export async function saveDT(
  input: Omit<TransportDocument, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<TransportDocument> {
  const now = new Date().toISOString();
  const allDts = await getAllRecords('dts');
  const cleanDtNum = input.dtNumber.trim();
  const duplicate = allDts.find(
    (d) => d.dtNumber.trim().toLowerCase() === cleanDtNum.toLowerCase() && d.id !== input.id
  );
  if (duplicate) {
    throw new Error(`Já existe uma DT cadastrada com o número ${cleanDtNum}.`);
  }

  const existing = input.id ? allDts.find((d) => d.id === input.id) : undefined;
  const dt: TransportDocument = {
    ...input,
    id: existing?.id ?? generateId('dt'),
    dtNumber: cleanDtNum,
    plate: normalizePlate(input.plate),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await putRecord('dts', dt);

  // Sync availability for same date + vehicle
  if (dt.status !== 'CANCELADA' && (dt.vehicleId || dt.plate)) {
    const avails = await getAllRecords('availability');
    const targetAvail = avails.find(
      (a) =>
        a.date === dt.operationDate &&
        (a.vehicleId === dt.vehicleId ||
          normalizePlate(a.plate) === normalizePlate(dt.plate))
    );
    if (targetAvail) {
      await putRecord('availability', {
        ...targetAvail,
        hasRoute: true,
        dtId: dt.id,
        dtNumber: dt.dtNumber,
        driverId: dt.driverId ?? targetAvail.driverId,
        driverName: dt.driverName || targetAvail.driverName,
        updatedAt: now,
      });
    }

    // Update vehicle operational status if DT is EM ROTA or FINALIZADA
    if (dt.vehicleId) {
      const vehicles = await getAllRecords('vehicles');
      const v = vehicles.find((item) => item.id === dt.vehicleId);
      if (v) {
        if (dt.status === 'EM ROTA' && v.status !== 'EM OPERAÇÃO') {
          await putRecord('vehicles', { ...v, status: 'EM OPERAÇÃO', updatedAt: now });
        } else if (dt.status === 'FINALIZADA' && v.status === 'EM OPERAÇÃO') {
          await putRecord('vehicles', { ...v, status: 'DISPONÍVEL', updatedAt: now });
        }
      }
    }
  }

  const action: AuditActionType =
    dt.status === 'FINALIZADA' && existing?.status !== 'FINALIZADA'
      ? 'ENCERRAMENTO'
      : existing
      ? 'EDICAO'
      : 'CADASTRO';

  await recordAudit(
    action,
    'Gestão de DTs',
    `DT ${dt.dtNumber}`,
    action === 'ENCERRAMENTO'
      ? `DT ${dt.dtNumber} (${dt.plate}) encerrada.`
      : existing
      ? `DT ${dt.dtNumber} (${dt.plate}) atualizada. Status: ${dt.status}.`
      : `DT ${dt.dtNumber} criada para placa ${dt.plate} em ${dt.operationDate}.`,
    dt.id
  );

  return dt;
}

export async function importMultipleDTs(
  items: Omit<TransportDocument, 'id' | 'createdAt' | 'updatedAt'>[]
): Promise<{ imported: number; skippedDuplicates: string[] }> {
  const existingDts = await getAllRecords('dts');
  const existingNumbers = new Set(existingDts.map((d) => d.dtNumber.trim().toLowerCase()));
  const skippedDuplicates: string[] = [];
  let imported = 0;

  for (const item of items) {
    const key = item.dtNumber.trim().toLowerCase();
    if (!key || existingNumbers.has(key)) {
      skippedDuplicates.push(item.dtNumber);
      continue;
    }
    existingNumbers.add(key);
    await saveDT({ ...item, importedFromPdf: true });
    imported += 1;
  }

  await recordAudit(
    'IMPORTACAO',
    'Importação de DTs',
    `${imported} DT(s)`,
    `Importação de PDF concluída: ${imported} DT(s) importada(s), ${skippedDuplicates.length} ignorada(s) por duplicidade.`
  );

  return { imported, skippedDuplicates };
}

export async function removeDT(dt: TransportDocument): Promise<void> {
  await deleteRecord('dts', dt.id);
  const avails = await getAllRecords('availability');
  const now = new Date().toISOString();
  for (const a of avails) {
    if (a.dtId === dt.id) {
      await putRecord('availability', {
        ...a,
        dtId: undefined,
        dtNumber: undefined,
        hasRoute: false,
        updatedAt: now,
      });
    }
  }
  await recordAudit('EXCLUSAO', 'Gestão de DTs', `DT ${dt.dtNumber}`, `DT ${dt.dtNumber} excluída.`, dt.id);
}

// --- Maintenances with Vehicle & Availability Sync ---
export async function saveMaintenance(
  input: Omit<MaintenanceRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<MaintenanceRecord> {
  const now = new Date().toISOString();
  const all = await getAllRecords('maintenances');
  const existing = input.id ? all.find((m) => m.id === input.id) : undefined;
  const record: MaintenanceRecord = {
    ...input,
    id: existing?.id ?? generateId('mnt'),
    plate: normalizePlate(input.plate),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  await putRecord('maintenances', record);

  if (record.updateVehicleAvailability && record.vehicleId) {
    const vehicles = await getAllRecords('vehicles');
    const v = vehicles.find((item) => item.id === record.vehicleId);
    if (v) {
      if (record.status !== 'CONCLUÍDA' && v.status !== 'EM MANUTENÇÃO') {
        await putRecord('vehicles', { ...v, status: 'EM MANUTENÇÃO', updatedAt: now });
      } else if (record.status === 'CONCLUÍDA' && v.status === 'EM MANUTENÇÃO') {
        const otherOpen = all.some(
          (m) => m.id !== record.id && m.vehicleId === record.vehicleId && m.status !== 'CONCLUÍDA'
        );
        if (!otherOpen) {
          await putRecord('vehicles', { ...v, status: 'DISPONÍVEL', updatedAt: now });
        }
      }
    }

    // Also update today's availability if exists
    const today = todayISO();
    const avails = await getAllRecords('availability');
    const todayAvail = avails.find((a) => a.date === today && a.vehicleId === record.vehicleId);
    if (todayAvail) {
      const nextStatus: AvailabilityStatus =
        record.status === 'CONCLUÍDA' ? 'DISPONÍVEL' : 'EM MANUTENÇÃO';
      await putRecord('availability', { ...todayAvail, status: nextStatus, updatedAt: now });
    }
  }

  await recordAudit(
    record.status === 'CONCLUÍDA' && existing?.status !== 'CONCLUÍDA'
      ? 'ENCERRAMENTO'
      : existing
      ? 'EDICAO'
      : 'CADASTRO',
    'Manutenção',
    `${record.plate} · ${record.type}`,
    `Manutenção (${record.type}) do veículo ${record.plate}: ${record.status}.`,
    record.id
  );

  return record;
}

export async function removeMaintenance(rec: MaintenanceRecord): Promise<void> {
  await deleteRecord('maintenances', rec.id);
  await recordAudit(
    'EXCLUSAO',
    'Manutenção',
    `${rec.plate} · ${rec.type}`,
    `Registro de manutenção de ${rec.plate} excluído.`,
    rec.id
  );
}

// --- Checklists ---
export async function saveChecklist(
  input: Omit<ChecklistRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<ChecklistRecord> {
  const now = new Date().toISOString();
  const all = await getAllRecords('checklists');
  const existing = input.id ? all.find((c) => c.id === input.id) : undefined;
  const record: ChecklistRecord = {
    ...input,
    id: existing?.id ?? generateId('chk'),
    plate: normalizePlate(input.plate),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await putRecord('checklists', record);
  await recordAudit(
    existing ? 'EDICAO' : 'CADASTRO',
    'Checklist',
    `${record.plate} (${record.date})`,
    `Checklist veicular de ${record.plate} (Motorista: ${record.driverName}) salvo.`,
    record.id
  );
  return record;
}

export async function removeChecklist(rec: ChecklistRecord): Promise<void> {
  await deleteRecord('checklists', rec.id);
  await recordAudit('EXCLUSAO', 'Checklist', `${rec.plate} (${rec.date})`, `Checklist de ${rec.plate} excluído.`, rec.id);
}

// --- Blitz ---
export async function saveBlitz(
  input: Omit<BlitzRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<BlitzRecord> {
  const now = new Date().toISOString();
  const all = await getAllRecords('blitz');
  const existing = input.id ? all.find((b) => b.id === input.id) : undefined;
  const record: BlitzRecord = {
    ...input,
    id: existing?.id ?? generateId('blz'),
    plate: normalizePlate(input.plate),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await putRecord('blitz', record);
  await recordAudit(
    existing ? 'EDICAO' : 'CADASTRO',
    record.blitzType === 'SAIDA' ? 'Blitz de Saída' : 'Blitz de Retorno',
    `${record.plate} · ${record.result}`,
    `Blitz de ${record.blitzType === 'SAIDA' ? 'saída' : 'retorno'} registrada para ${record.plate}: ${record.result}.`,
    record.id
  );
  return record;
}

export async function removeBlitz(rec: BlitzRecord): Promise<void> {
  await deleteRecord('blitz', rec.id);
  await recordAudit('EXCLUSAO', 'Blitz', `${rec.plate}`, `Registro de blitz de ${rec.plate} excluído.`, rec.id);
}

// --- Route Visits ---
export async function saveRouteVisit(
  input: Omit<RouteVisitRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<RouteVisitRecord> {
  const now = new Date().toISOString();
  const all = await getAllRecords('routeVisits');
  const existing = input.id ? all.find((r) => r.id === input.id) : undefined;
  const record: RouteVisitRecord = {
    ...input,
    id: existing?.id ?? generateId('vis'),
    plate: normalizePlate(input.plate),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await putRecord('routeVisits', record);
  await recordAudit(
    existing ? 'EDICAO' : 'CADASTRO',
    'Visita em Rota',
    `${record.plate} · ${record.location}`,
    `Visita em rota registrada para ${record.plate} (${record.location}).`,
    record.id
  );
  return record;
}

export async function removeRouteVisit(rec: RouteVisitRecord): Promise<void> {
  await deleteRecord('routeVisits', rec.id);
  await recordAudit('EXCLUSAO', 'Visita em Rota', `${rec.plate}`, `Visita em rota de ${rec.plate} excluída.`, rec.id);
}

// --- Occurrences ---
export async function saveOccurrence(
  input: Omit<OccurrenceRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<OccurrenceRecord> {
  const now = new Date().toISOString();
  const all = await getAllRecords('occurrences');
  const existing = input.id ? all.find((o) => o.id === input.id) : undefined;
  const resolvedAt =
    input.status === 'RESOLVIDA' ? input.resolvedAt ?? now : undefined;
  const record: OccurrenceRecord = {
    ...input,
    id: existing?.id ?? generateId('ocr'),
    plate: normalizePlate(input.plate),
    resolvedAt,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await putRecord('occurrences', record);
  await recordAudit(
    record.status === 'RESOLVIDA' && existing?.status !== 'RESOLVIDA'
      ? 'ENCERRAMENTO'
      : existing
      ? 'EDICAO'
      : 'CADASTRO',
    'Ocorrências',
    `${record.occurrenceNumber} · ${record.plate}`,
    `Ocorrência ${record.occurrenceNumber} (${record.category}) - Status: ${record.status}.`,
    record.id
  );
  return record;
}

export async function removeOccurrence(rec: OccurrenceRecord): Promise<void> {
  await deleteRecord('occurrences', rec.id);
  await recordAudit('EXCLUSAO', 'Ocorrências', rec.occurrenceNumber, `Ocorrência ${rec.occurrenceNumber} excluída.`, rec.id);
}

// --- Aggregates ---
export async function saveAggregate(
  input: Omit<AggregateRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<AggregateRecord> {
  const now = new Date().toISOString();
  const all = await getAllRecords('aggregates');
  const existing = input.id ? all.find((a) => a.id === input.id) : undefined;
  const record: AggregateRecord = {
    ...input,
    id: existing?.id ?? generateId('agg'),
    plate: normalizePlate(input.plate),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await putRecord('aggregates', record);
  await recordAudit(
    existing ? 'EDICAO' : 'CADASTRO',
    'Agregados',
    `${record.plate} · ${record.ownerName}`,
    `Agregado ${record.plate} (${record.ownerName}) atualizado para ${record.status}.`,
    record.id
  );
  return record;
}

export async function removeAggregate(rec: AggregateRecord): Promise<void> {
  await deleteRecord('aggregates', rec.id);
  await recordAudit('EXCLUSAO', 'Agregados', rec.plate, `Agregado ${rec.plate} excluído.`, rec.id);
}

// --- Operational Documents ---
export async function saveOperationalDocument(
  input: Omit<OperationalDocument, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<OperationalDocument> {
  const now = new Date().toISOString();
  const all = await getAllRecords('operationalDocuments');
  const existing = input.id ? all.find((d) => d.id === input.id) : undefined;
  const record: OperationalDocument = {
    ...input,
    id: existing?.id ?? generateId('doc'),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await putRecord('operationalDocuments', record);
  await recordAudit(
    existing ? 'EDICAO' : 'CADASTRO',
    'Documentos',
    `${record.documentName} · ${record.entityLabel}`,
    `Documento "${record.documentName}" (${record.entityLabel}) salvo com vencimento em ${record.expiryDate}.`,
    record.id
  );
  return record;
}

export async function removeOperationalDocument(rec: OperationalDocument): Promise<void> {
  await deleteRecord('operationalDocuments', rec.id);
  await recordAudit('EXCLUSAO', 'Documentos', rec.documentName, `Documento "${rec.documentName}" excluído.`, rec.id);
}

// --- Trainings ---
export async function saveTraining(
  input: Omit<TrainingRecord, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<TrainingRecord> {
  const now = new Date().toISOString();
  const all = await getAllRecords('trainings');
  const existing = input.id ? all.find((t) => t.id === input.id) : undefined;
  const record: TrainingRecord = {
    ...input,
    id: existing?.id ?? generateId('trn'),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  await putRecord('trainings', record);
  await recordAudit(
    existing ? 'EDICAO' : 'CADASTRO',
    'Treinamentos',
    record.name,
    `Treinamento "${record.name}" (${record.theme}) registrado com ${record.participantNames.length} participante(s).`,
    record.id
  );
  return record;
}

export async function removeTraining(rec: TrainingRecord): Promise<void> {
  await deleteRecord('trainings', rec.id);
  await recordAudit('EXCLUSAO', 'Treinamentos', rec.name, `Treinamento "${rec.name}" excluído.`, rec.id);
}

// --- Operational Intelligence & Consistency Checks ---
export function computeAvailabilityAlerts(
  snapshot: SystemSnapshot,
  dateFilter?: string
): AvailabilityAlert[] {
  const alerts: AvailabilityAlert[] = [];
  const openMaintenanceVehicleIds = new Set(
    snapshot.maintenances
      .filter((m) => m.status !== 'CONCLUÍDA')
      .map((m) => m.vehicleId)
  );

  const availList = dateFilter
    ? snapshot.availability.filter((a) => a.date === dateFilter)
    : snapshot.availability;

  for (const a of availList) {
    const vehicle = snapshot.vehicles.find(
      (v) => v.id === a.vehicleId || normalizePlate(v.plate) === normalizePlate(a.plate)
    );
    const activeDts = snapshot.dts.filter(
      (d) =>
        d.operationDate === a.date &&
        d.status !== 'CANCELADA' &&
        (d.vehicleId === a.vehicleId || normalizePlate(d.plate) === normalizePlate(a.plate))
    );
    const primaryDt = activeDts[0];
    const hasDt = activeDts.length > 0 || Boolean(a.dtId);

    if (a.status === 'DISPONÍVEL' && !hasDt) {
      alerts.push({
        id: `alt_nodt_${a.id}`,
        severity: 'ALERTA',
        code: 'DISPONIVEL_SEM_DT',
        title: 'DISPONÍVEL SEM ROTA / SEM DT',
        description: `Veículo ${a.plate} marcado como DISPONÍVEL em ${a.date}, porém não possui DT vinculada para esta data.`,
        date: a.date,
        plate: a.plate,
        vehicleId: a.vehicleId,
        availabilityId: a.id,
      });
    }

    if (a.status === 'INDISPONÍVEL' && hasDt) {
      alerts.push({
        id: `alt_indisp_${a.id}`,
        severity: 'CRÍTICO',
        code: 'COM_DT_INDISPONIVEL',
        title: 'VEÍCULO COM DT, MAS INDISPONÍVEL',
        description: `Veículo ${a.plate} possui DT ${primaryDt?.dtNumber ?? a.dtNumber ?? ''} em ${a.date}, mas consta como INDISPONÍVEL.`,
        date: a.date,
        plate: a.plate,
        vehicleId: a.vehicleId,
        availabilityId: a.id,
        dtId: primaryDt?.id,
        dtNumber: primaryDt?.dtNumber,
      });
    }

    if (
      a.status === 'DISPONÍVEL' &&
      (vehicle?.status === 'EM MANUTENÇÃO' || openMaintenanceVehicleIds.has(a.vehicleId))
    ) {
      alerts.push({
        id: `alt_mnt_${a.id}`,
        severity: 'CRÍTICO',
        code: 'EM_MANUTENCAO_DISPONIVEL',
        title: 'EM MANUTENÇÃO MARCADO COMO DISPONÍVEL',
        description: `Veículo ${a.plate} possui manutenção aberta/status EM MANUTENÇÃO, mas aparece como DISPONÍVEL em ${a.date}.`,
        date: a.date,
        plate: a.plate,
        vehicleId: a.vehicleId,
        availabilityId: a.id,
      });
    }

    if ((a.hasRoute || hasDt) && !a.driverId && !a.driverName && !primaryDt?.driverName) {
      alerts.push({
        id: `alt_nodrv_${a.id}`,
        severity: 'ALERTA',
        code: 'COM_ROTA_SEM_MOTORISTA',
        title: 'VEÍCULO COM ROTA SEM MOTORISTA',
        description: `Veículo ${a.plate} possui rota/DT em ${a.date} sem motorista vinculado.`,
        date: a.date,
        plate: a.plate,
        vehicleId: a.vehicleId,
        availabilityId: a.id,
        dtId: primaryDt?.id,
        dtNumber: primaryDt?.dtNumber,
      });
    }
  }

  // Also check DTs without availability or with unavailable vehicle
  const dtsToCheck = dateFilter
    ? snapshot.dts.filter((d) => d.operationDate === dateFilter && d.status !== 'CANCELADA')
    : snapshot.dts.filter((d) => d.status !== 'CANCELADA');

  for (const dt of dtsToCheck) {
    if (!dt.driverName && !dt.driverId) {
      const already = alerts.some((x) => x.dtId === dt.id && x.code === 'COM_ROTA_SEM_MOTORISTA');
      if (!already) {
        alerts.push({
          id: `alt_dt_nodrv_${dt.id}`,
          severity: 'ALERTA',
          code: 'COM_ROTA_SEM_MOTORISTA',
          title: 'DT SEM MOTORISTA VINCULADO',
          description: `DT ${dt.dtNumber} (${dt.plate}) em ${dt.operationDate} não possui motorista atribuído.`,
          date: dt.operationDate,
          plate: dt.plate,
          vehicleId: dt.vehicleId ?? '',
          dtId: dt.id,
          dtNumber: dt.dtNumber,
        });
      }
    }
  }

  return alerts;
}

export function computeDocumentExpiries(snapshot: SystemSnapshot): DocumentExpiryItem[] {
  const items: DocumentExpiryItem[] = [];

  for (const drv of snapshot.drivers) {
    if (drv.cnhExpiry) {
      const diff = daysUntil(drv.cnhExpiry) ?? 999;
      items.push({
        id: `drv_cnh_${drv.id}`,
        source: 'MOTORISTA',
        entityType: 'MOTORISTA',
        entityId: drv.id,
        entityLabel: drv.fullName,
        documentName: `CNH (Cat. ${drv.cnhCategory || '-'})`,
        documentNumber: drv.cnhNumber,
        expiryDate: drv.cnhExpiry,
        daysRemaining: diff,
        bucket: classifyExpiry(drv.cnhExpiry),
      });
    }
    if (drv.asoExpiry) {
      const diff = daysUntil(drv.asoExpiry) ?? 999;
      items.push({
        id: `drv_aso_${drv.id}`,
        source: 'MOTORISTA',
        entityType: 'MOTORISTA',
        entityId: drv.id,
        entityLabel: drv.fullName,
        documentName: 'ASO — Atestado de Saúde Ocupacional',
        documentNumber: drv.asoNumber,
        expiryDate: drv.asoExpiry,
        daysRemaining: diff,
        bucket: classifyExpiry(drv.asoExpiry),
      });
    }
    if (drv.integrationExpiry && drv.integrationStatus !== 'NÃO APLICÁVEL') {
      const diff = daysUntil(drv.integrationExpiry) ?? 999;
      items.push({
        id: `drv_int_${drv.id}`,
        source: 'MOTORISTA',
        entityType: 'MOTORISTA',
        entityId: drv.id,
        entityLabel: drv.fullName,
        documentName: 'Integração Operacional (Heineken)',
        expiryDate: drv.integrationExpiry,
        daysRemaining: diff,
        bucket: classifyExpiry(drv.integrationExpiry),
      });
    }
  }

  for (const doc of snapshot.operationalDocuments) {
    if (!doc.expiryDate) continue;
    const diff = daysUntil(doc.expiryDate) ?? 999;
    items.push({
      id: `opdoc_${doc.id}`,
      source: 'OPERACIONAL',
      entityType: doc.entityType,
      entityId: doc.entityId ?? doc.id,
      entityLabel: doc.entityLabel,
      documentName: doc.documentName,
      documentNumber: doc.documentNumber,
      expiryDate: doc.expiryDate,
      daysRemaining: diff,
      bucket: classifyExpiry(doc.expiryDate),
    });
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

// --- Full Backup & Restore ---
export async function createFullBackupJson(): Promise<{
  filename: string;
  json: string;
  payload: DatabaseBackupPayload;
}> {
  const stores = await exportFullDatabase();
  const settings = loadSettings();
  const exportedAt = new Date().toISOString();

  const payload: DatabaseBackupPayload = {
    schemaVersion: 1,
    appName: 'AMPLA SERVICE — GESTÃO OPERACIONAL',
    exportedAt,
    stores,
    settings,
  };

  saveSettings({ lastBackupAt: exportedAt });
  await recordAudit(
    'BACKUP',
    'Backup',
    'Backup Completo JSON',
    `Backup manual exportado com ${stores.vehicles.length} veículos, ${stores.drivers.length} motoristas e ${stores.dts.length} DTs.`
  );

  const dateSlug = exportedAt.slice(0, 10);
  const filename = `ampla-service-backup-${dateSlug}.json`;
  return {
    filename,
    json: JSON.stringify(payload, null, 2),
    payload,
  };
}

export async function restoreFromBackupJson(
  rawJson: string,
  mode: 'replace' | 'merge' = 'replace'
): Promise<{ counts: Record<string, number> }> {
  const parsed = JSON.parse(rawJson) as DatabaseBackupPayload;
  if (!parsed || !parsed.stores || typeof parsed.stores !== 'object') {
    throw new Error('Arquivo de backup inválido: estrutura de dados não reconhecida.');
  }

  await restoreFullDatabase(parsed.stores, mode);

  if (parsed.settings && mode === 'replace') {
    saveSettings({
      ...parsed.settings,
      lastBackupAt: parsed.exportedAt ?? new Date().toISOString(),
    });
  }

  await recordAudit(
    'RESTAURACAO',
    'Backup',
    'Restauração JSON',
    `Backup restaurado no modo ${mode === 'replace' ? 'substituição total' : 'mesclagem'} (exportado em ${
      parsed.exportedAt ?? 'data não informada'
    }).`
  );

  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(parsed.stores)) {
    counts[k] = Array.isArray(v) ? v.length : 0;
  }
  return { counts };
}

export async function removeAllDemoData(): Promise<number> {
  const removed = await clearDemoRecords();
  saveSettings({ demoNoticeDismissed: false });
  await recordAudit(
    'EXCLUSAO',
    'Sistema',
    'Dados de Demonstração',
    `${removed} registros marcados como demonstração foram removidos.`
  );
  return removed;
}

export async function syncAvailabilityBatchFromVehicles(
  date: string,
  operationUnit: string
): Promise<number> {
  const [vehicles, drivers, avails, dts] = await Promise.all([
    getAllRecords('vehicles'),
    getAllRecords('drivers'),
    getAllRecords('availability'),
    getAllRecords('dts'),
  ]);
  const existingVehicleIds = new Set(
    avails.filter((a) => a.date === date).map((a) => a.vehicleId)
  );
  const now = new Date().toISOString();
  const toCreate: FleetAvailability[] = [];

  for (const v of vehicles) {
    if (existingVehicleIds.has(v.id)) continue;
    const driver = drivers.find((d) => d.id === v.driverId);
    const dt = dts.find(
      (d) =>
        d.operationDate === date &&
        d.status !== 'CANCELADA' &&
        (d.vehicleId === v.id || normalizePlate(d.plate) === normalizePlate(v.plate))
    );

    const status: AvailabilityStatus =
      v.status === 'EM MANUTENÇÃO'
        ? 'EM MANUTENÇÃO'
        : v.status === 'INDISPONÍVEL'
        ? 'INDISPONÍVEL'
        : v.status === 'BACKLOG'
        ? 'BACKLOG'
        : 'DISPONÍVEL';

    toCreate.push({
      id: generateId('avl'),
      date,
      time: '06:00',
      vehicleId: v.id,
      plate: v.plate,
      driverId: dt?.driverId ?? driver?.id,
      driverName: dt?.driverName ?? driver?.fullName,
      vehicleType: v.type,
      loadCapacityKg: v.loadCapacityKg,
      palletCount: v.palletCount,
      status,
      hasRoute: Boolean(dt),
      dtId: dt?.id,
      dtNumber: dt?.dtNumber,
      operationUnit,
      notes: 'Gerado a partir do cadastro da frota',
      createdAt: now,
      updatedAt: now,
    });
  }

  if (toCreate.length > 0) {
    await putManyRecords('availability', toCreate);
    await recordAudit(
      'CADASTRO',
      'Disponibilidade',
      `${toCreate.length} veículo(s) em ${date}`,
      `Espelho diário de disponibilidade gerado para ${toCreate.length} veículo(s) na data ${date}.`
    );
  }
  return toCreate.length;
}

export async function getStorageEstimateInfo(): Promise<{
  usageBytes: number | null;
  quotaBytes: number | null;
  storeCounts: Record<StoreName, number>;
}> {
  const stores = await exportFullDatabase();
  const storeCounts = {
    vehicles: stores.vehicles.length,
    drivers: stores.drivers.length,
    availability: stores.availability.length,
    dts: stores.dts.length,
    maintenances: stores.maintenances.length,
    checklists: stores.checklists.length,
    blitz: stores.blitz.length,
    routeVisits: stores.routeVisits.length,
    occurrences: stores.occurrences.length,
    aggregates: stores.aggregates.length,
    operationalDocuments: stores.operationalDocuments.length,
    trainings: stores.trainings.length,
    auditLogs: stores.auditLogs.length,
  };

  let usageBytes: number | null = null;
  let quotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage ?? null;
      quotaBytes = est.quota ?? null;
    } catch {
      // ignore if unsupported
    }
  }
  return { usageBytes, quotaBytes, storeCounts };
}
