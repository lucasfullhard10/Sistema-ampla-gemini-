export type ModuleId =
  | 'dashboard'
  | 'vehicles'
  | 'drivers'
  | 'availability'
  | 'maintenance'
  | 'dts'
  | 'dt-import'
  | 'checklists'
  | 'blitz-exit'
  | 'blitz-return'
  | 'route-visits'
  | 'occurrences'
  | 'aggregates'
  | 'documents'
  | 'trainings'
  | 'reports'
  | 'audit'
  | 'backup'
  | 'settings'
  | 'storage-info';

export type VehicleType =
  | 'Truck'
  | 'Toco'
  | 'VUC'
  | 'Van'
  | 'Van Furgão'
  | 'Van Master'
  | 'Outros';

export type VehicleStatus =
  | 'DISPONÍVEL'
  | 'INDISPONÍVEL'
  | 'EM OPERAÇÃO'
  | 'EM MANUTENÇÃO'
  | 'BACKLOG';

export type DriverStatus =
  | 'ATIVO'
  | 'INATIVO'
  | 'EM PROCESSO'
  | 'BLOQUEIO OPERACIONAL';

export type AvailabilityStatus =
  | 'DISPONÍVEL'
  | 'INDISPONÍVEL'
  | 'BACKLOG'
  | 'EM MANUTENÇÃO';

export type DTStatus =
  | 'ABERTA'
  | 'EM ROTA'
  | 'FINALIZADA'
  | 'PENDENTE'
  | 'CANCELADA';

export type MaintenanceType =
  | 'Preventiva'
  | 'Corretiva'
  | 'Elétrica'
  | 'Mecânica'
  | 'Pneus'
  | 'Documentação'
  | 'Outros';

export type MaintenanceStatus =
  | 'ABERTA'
  | 'EM ANDAMENTO'
  | 'AGUARDANDO PEÇAS'
  | 'CONCLUÍDA';

export type InspectionAnswer = 'CONFORME' | 'NÃO CONFORME' | 'NÃO APLICÁVEL';

export type BlitzResult = 'APROVADO' | 'APROVADO COM RESSALVAS' | 'REPROVADO';

export type OccurrenceCategory =
  | 'Problema de entrega'
  | 'Devolução'
  | 'Atraso'
  | 'Avaria'
  | 'Falta de vasilhames'
  | 'Problema com documentação'
  | 'Problema com veículo'
  | 'Problema operacional'
  | 'Outros';

export type OccurrenceStatus =
  | 'ABERTA'
  | 'EM TRATATIVA'
  | 'AGUARDANDO RETORNO'
  | 'RESOLVIDA'
  | 'NÃO RESOLVIDA';

export type AggregateStatus =
  | 'LIBERADO'
  | 'ENVIANDO DOCUMENTOS'
  | 'EM PESQUISA'
  | 'AGUARDANDO FICHA DE EPIs';

export type AuditActionType =
  | 'CADASTRO'
  | 'EDICAO'
  | 'EXCLUSAO'
  | 'STATUS'
  | 'ENCERRAMENTO'
  | 'IMPORTACAO'
  | 'BACKUP'
  | 'RESTAURACAO';

export interface FileAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  uploadedAt: string;
}

export interface BaseRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
  isDemo?: boolean;
}

export interface Vehicle extends BaseRecord {
  plate: string;
  model: string;
  brand: string;
  type: VehicleType;
  year: number;
  loadCapacityKg: number;
  allowedWeightKg: number;
  palletCount: number;
  driverId?: string;
  status: VehicleStatus;
  registrationDate: string;
  notes?: string;
}

export interface Driver extends BaseRecord {
  fullName: string;
  cpf: string;
  phone: string;
  cnhNumber: string;
  cnhCategory: string;
  cnhExpiry: string;
  asoNumber: string;
  asoExpiry: string;
  integrationStatus: 'APROVADA' | 'PENDENTE' | 'VENCIDA' | 'NÃO APLICÁVEL';
  integrationExpiry?: string;
  vehicleId?: string;
  status: DriverStatus;
  notes?: string;
}

export interface FleetAvailability extends BaseRecord {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  vehicleId: string;
  plate: string;
  driverId?: string;
  driverName?: string;
  vehicleType: VehicleType;
  loadCapacityKg: number;
  palletCount: number;
  status: AvailabilityStatus;
  hasRoute: boolean;
  dtId?: string;
  dtNumber?: string;
  operationUnit: string;
  notes?: string;
}

export interface TransportDocument extends BaseRecord {
  dtNumber: string;
  issueDate: string;
  operationDate: string;
  vehicleId?: string;
  plate: string;
  driverId?: string;
  driverName: string;
  origin: string;
  destination: string;
  client: string;
  operationUnit: string;
  deliveryCount?: number;
  status: DTStatus;
  departureTime?: string;
  returnTime?: string;
  notes?: string;
  importedFromPdf?: boolean;
}

export interface MaintenanceRecord extends BaseRecord {
  vehicleId: string;
  plate: string;
  driverId?: string;
  driverName?: string;
  type: MaintenanceType;
  problemDescription: string;
  openedDate: string;
  entryDate: string;
  expectedCompletionDate?: string;
  completionDate?: string;
  cost: number;
  workshopOrResponsible: string;
  status: MaintenanceStatus;
  notes?: string;
  attachments: FileAttachment[];
  updateVehicleAvailability: boolean;
}

export interface ChecklistRecord extends BaseRecord {
  date: string;
  time: string;
  vehicleId: string;
  plate: string;
  driverId?: string;
  driverName: string;
  mileage: number;
  inspectorName: string;
  inspectorCpf: string;
  inspectorSignature?: string;
  photos: {
    front?: string;
    rear?: string;
    rightSide?: string;
    leftSide?: string;
  };
  items: Record<string, InspectionAnswer>;
  notes?: string;
}

export interface BlitzRecord extends BaseRecord {
  blitzType: 'SAIDA' | 'RETORNO';
  date: string;
  time: string;
  vehicleId: string;
  plate: string;
  driverId?: string;
  driverName: string;
  responsible: string;
  items: Record<string, InspectionAnswer>;
  result: BlitzResult;
  notes?: string;
  photos: FileAttachment[];
}

export interface RouteVisitRecord extends BaseRecord {
  date: string;
  time: string;
  vehicleId: string;
  plate: string;
  driverId?: string;
  driverName: string;
  visitorName: string;
  location: string;
  vehicleConditions: string;
  driverConditions: string;
  procedureCompliance: string;
  safetyAssessment: string;
  improvementPoints: string;
  situationFound: string;
  necessaryActions: string;
  notes?: string;
  photos: FileAttachment[];
}

export interface OccurrenceRecord extends BaseRecord {
  occurrenceNumber: string;
  date: string;
  category: OccurrenceCategory;
  vehicleId?: string;
  plate: string;
  driverId?: string;
  driverName: string;
  dtId?: string;
  dtNumber?: string;
  description: string;
  responsible: string;
  deadline?: string;
  status: OccurrenceStatus;
  solutionApplied?: string;
  resolvedAt?: string;
  attachments: FileAttachment[];
}

export interface AggregateRecord extends BaseRecord {
  ownerName: string;
  driverName: string;
  cpf: string;
  phone: string;
  plate: string;
  model: string;
  vehicleType: VehicleType;
  inclusionDate: string;
  receivedDocuments: string[];
  pendingItems: string;
  status: AggregateStatus;
  notes?: string;
}

export interface OperationalDocument extends BaseRecord {
  entityType: 'VEICULO' | 'MOTORISTA' | 'OPERACIONAL';
  entityId?: string;
  entityLabel: string;
  documentName: string;
  documentNumber?: string;
  issueDate?: string;
  expiryDate: string;
  notes?: string;
  attachment?: FileAttachment;
}

export interface TrainingRecord extends BaseRecord {
  name: string;
  theme: string;
  date: string;
  time: string;
  responsible: string;
  participantDriverIds: string[];
  participantNames: string[];
  description: string;
  notes?: string;
  attachments: FileAttachment[];
}

export interface AuditLogRecord {
  id: string;
  timestamp: string;
  actionType: AuditActionType;
  module: string;
  entityId?: string;
  entityLabel: string;
  description: string;
}

export interface AppSettings {
  sidebarCollapsed: boolean;
  defaultOperationUnit: string;
  defaultClient: string;
  lastBackupAt: string | null;
  backupReminderDays: number;
  companyLogoDataUrl: string | null;
  companySubtitle: string;
  demoNoticeDismissed: boolean;
}

export interface DatabaseBackupPayload {
  schemaVersion: number;
  appName: string;
  exportedAt: string;
  stores: {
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
  };
  settings?: Partial<AppSettings>;
}
