export type AuditEntity = "schedule" | "inventory" | "permission";

export interface AuditChange {
  field: string;
  oldValue: unknown;
  newValue: unknown;
}

export interface AuditLog {
  id: string;
  entityType: AuditEntity;
  entityId: string;
  action: "create" | "update" | "delete";
  operator: {
    id: string;
    name: string;
    role: string;
  };
  timestamp: string;
  changes: AuditChange[];
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}

export interface AuditListResponse {
  items: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
}
