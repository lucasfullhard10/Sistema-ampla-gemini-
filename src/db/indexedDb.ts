import {
  AggregateRecord,
  AuditLogRecord,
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

export const DB_NAME = 'ampla_service_operational_db';
export const DB_VERSION = 1;

export type StoreName =
  | 'vehicles'
  | 'drivers'
  | 'availability'
  | 'dts'
  | 'maintenances'
  | 'checklists'
  | 'blitz'
  | 'routeVisits'
  | 'occurrences'
  | 'aggregates'
  | 'operationalDocuments'
  | 'trainings'
  | 'auditLogs';

export const ALL_STORES: StoreName[] = [
  'vehicles',
  'drivers',
  'availability',
  'dts',
  'maintenances',
  'checklists',
  'blitz',
  'routeVisits',
  'occurrences',
  'aggregates',
  'operationalDocuments',
  'trainings',
  'auditLogs',
];

export interface StoreTypeMap {
  vehicles: Vehicle;
  drivers: Driver;
  availability: FleetAvailability;
  dts: TransportDocument;
  maintenances: MaintenanceRecord;
  checklists: ChecklistRecord;
  blitz: BlitzRecord;
  routeVisits: RouteVisitRecord;
  occurrences: OccurrenceRecord;
  aggregates: AggregateRecord;
  operationalDocuments: OperationalDocument;
  trainings: TrainingRecord;
  auditLogs: AuditLogRecord;
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains('vehicles')) {
        const s = db.createObjectStore('vehicles', { keyPath: 'id' });
        s.createIndex('plate', 'plate', { unique: true });
        s.createIndex('status', 'status', { unique: false });
      }

      if (!db.objectStoreNames.contains('drivers')) {
        const s = db.createObjectStore('drivers', { keyPath: 'id' });
        s.createIndex('cpf', 'cpf', { unique: false });
        s.createIndex('status', 'status', { unique: false });
      }

      if (!db.objectStoreNames.contains('availability')) {
        const s = db.createObjectStore('availability', { keyPath: 'id' });
        s.createIndex('date', 'date', { unique: false });
        s.createIndex('vehicleId', 'vehicleId', { unique: false });
      }

      if (!db.objectStoreNames.contains('dts')) {
        const s = db.createObjectStore('dts', { keyPath: 'id' });
        s.createIndex('dtNumber', 'dtNumber', { unique: true });
        s.createIndex('operationDate', 'operationDate', { unique: false });
        s.createIndex('vehicleId', 'vehicleId', { unique: false });
      }

      if (!db.objectStoreNames.contains('maintenances')) {
        const s = db.createObjectStore('maintenances', { keyPath: 'id' });
        s.createIndex('vehicleId', 'vehicleId', { unique: false });
        s.createIndex('status', 'status', { unique: false });
      }

      if (!db.objectStoreNames.contains('checklists')) {
        const s = db.createObjectStore('checklists', { keyPath: 'id' });
        s.createIndex('vehicleId', 'vehicleId', { unique: false });
        s.createIndex('date', 'date', { unique: false });
      }

      if (!db.objectStoreNames.contains('blitz')) {
        const s = db.createObjectStore('blitz', { keyPath: 'id' });
        s.createIndex('blitzType', 'blitzType', { unique: false });
        s.createIndex('vehicleId', 'vehicleId', { unique: false });
      }

      if (!db.objectStoreNames.contains('routeVisits')) {
        const s = db.createObjectStore('routeVisits', { keyPath: 'id' });
        s.createIndex('vehicleId', 'vehicleId', { unique: false });
        s.createIndex('date', 'date', { unique: false });
      }

      if (!db.objectStoreNames.contains('occurrences')) {
        const s = db.createObjectStore('occurrences', { keyPath: 'id' });
        s.createIndex('occurrenceNumber', 'occurrenceNumber', { unique: false });
        s.createIndex('status', 'status', { unique: false });
      }

      if (!db.objectStoreNames.contains('aggregates')) {
        const s = db.createObjectStore('aggregates', { keyPath: 'id' });
        s.createIndex('status', 'status', { unique: false });
      }

      if (!db.objectStoreNames.contains('operationalDocuments')) {
        const s = db.createObjectStore('operationalDocuments', { keyPath: 'id' });
        s.createIndex('expiryDate', 'expiryDate', { unique: false });
      }

      if (!db.objectStoreNames.contains('trainings')) {
        const s = db.createObjectStore('trainings', { keyPath: 'id' });
        s.createIndex('date', 'date', { unique: false });
      }

      if (!db.objectStoreNames.contains('auditLogs')) {
        const s = db.createObjectStore('auditLogs', { keyPath: 'id' });
        s.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Falha ao abrir banco IndexedDB.'));
    };
  });

  return dbPromise;
}

export async function getAllRecords<K extends StoreName>(
  storeName: K
): Promise<StoreTypeMap[K][]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as StoreTypeMap[K][]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getRecordById<K extends StoreName>(
  storeName: K,
  id: string
): Promise<StoreTypeMap[K] | undefined> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const store = tx.objectStore(storeName);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as StoreTypeMap[K] | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function putRecord<K extends StoreName>(
  storeName: K,
  record: StoreTypeMap[K]
): Promise<StoreTypeMap[K]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.put(record);
    req.onsuccess = () => resolve(record);
    req.onerror = () => reject(req.error);
  });
}

export async function putManyRecords<K extends StoreName>(
  storeName: K,
  records: StoreTypeMap[K][]
): Promise<void> {
  if (records.length === 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const r of records) {
      store.put(r);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteRecord<K extends StoreName>(
  storeName: K,
  id: string
): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clearStore<K extends StoreName>(storeName: K): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function exportFullDatabase(): Promise<DatabaseBackupPayload['stores']> {
  const [
    vehicles,
    drivers,
    availability,
    dts,
    maintenances,
    checklists,
    blitz,
    routeVisits,
    occurrences,
    aggregates,
    operationalDocuments,
    trainings,
    auditLogs,
  ] = await Promise.all([
    getAllRecords('vehicles'),
    getAllRecords('drivers'),
    getAllRecords('availability'),
    getAllRecords('dts'),
    getAllRecords('maintenances'),
    getAllRecords('checklists'),
    getAllRecords('blitz'),
    getAllRecords('routeVisits'),
    getAllRecords('occurrences'),
    getAllRecords('aggregates'),
    getAllRecords('operationalDocuments'),
    getAllRecords('trainings'),
    getAllRecords('auditLogs'),
  ]);

  return {
    vehicles,
    drivers,
    availability,
    dts,
    maintenances,
    checklists,
    blitz,
    routeVisits,
    occurrences,
    aggregates,
    operationalDocuments,
    trainings,
    auditLogs,
  };
}

export async function restoreFullDatabase(
  stores: DatabaseBackupPayload['stores'],
  mode: 'replace' | 'merge' = 'replace'
): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALL_STORES, 'readwrite');
    for (const storeName of ALL_STORES) {
      const store = tx.objectStore(storeName);
      if (mode === 'replace') {
        store.clear();
      }
      const items = (stores[storeName] ?? []) as unknown[];
      for (const item of items) {
        store.put(item);
      }
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function clearDemoRecords(): Promise<number> {
  let removed = 0;
  for (const storeName of ALL_STORES) {
    if (storeName === 'auditLogs') continue;
    const records = await getAllRecords(storeName);
    for (const rec of records) {
      if ((rec as { isDemo?: boolean }).isDemo) {
        await deleteRecord(storeName, rec.id);
        removed += 1;
      }
    }
  }
  return removed;
}
