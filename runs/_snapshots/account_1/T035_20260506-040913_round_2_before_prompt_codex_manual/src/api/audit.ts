import { AuditEntity, AuditListResponse, AuditLog } from "../types/audit";
import { requestJsonWithOptions } from "./client";

export async function getAuditLogs(
  entityType?: AuditEntity,
  page: number = 1,
  pageSize: number = 20
): Promise<AuditListResponse> {
  const params = new URLSearchParams();
  if (entityType) params.append("entityType", entityType);
  params.append("page", page.toString());
  params.append("pageSize", pageSize.toString());
  
  const result = await requestJsonWithOptions<AuditListResponse>(
    `/api/audit?${params.toString()}`
  );
  return result.data;
}

export async function getAuditLogById(id: string): Promise<AuditLog> {
  const result = await requestJsonWithOptions<AuditLog>(`/api/audit/${id}`);
  return result.data;
}
