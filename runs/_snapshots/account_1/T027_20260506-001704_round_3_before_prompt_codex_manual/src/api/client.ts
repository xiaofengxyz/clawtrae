export type ApiResult<T> = { data: T; requestId: string };

export async function requestJson<T>(path: string): Promise<ApiResult<T>> {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return { data: await res.json(), requestId: res.headers.get("x-request-id") || "local" };
}

export async function requestPost<T>(
  path: string,
  body: unknown
): Promise<ApiResult<T>> {
  const res = await fetch(path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`HTTP ${res.status}: ${errorText}`);
  }
  return { data: await res.json(), requestId: res.headers.get("x-request-id") || "local" };
}

export type InventoryException = {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  exceptionType: "stock_shortage" | "overstock" | "damage" | "expiration";
  status: "open" | "processing" | "closed";
  quantity: number;
  warehouse: string;
  reportedAt: string;
  reportedBy: string;
  assignee?: string;
  description?: string;
};

export type InventoryExceptionListParams = {
  page?: number;
  pageSize?: number;
  status?: string;
  exceptionType?: string;
  warehouse?: string;
  keyword?: string;
};

export type InventoryExceptionListResult = {
  list: InventoryException[];
  total: number;
  page: number;
  pageSize: number;
};

export type User = {
  id: string;
  name: string;
  department: string;
  role: string;
};

export type BatchCloseParams = {
  ids: string[];
  reason: string;
};

export type BatchAssignParams = {
  ids: string[];
  assigneeId: string;
  comment?: string;
};

export type ExportAuditParams = {
  ids?: string[];
  filters?: Record<string, string>;
  format: "excel" | "csv";
};

export const inventoryExceptionApi = {
  getList: async (
    params: InventoryExceptionListParams
  ): Promise<ApiResult<InventoryExceptionListResult>> => {
    const queryParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") {
        queryParams.append(key, String(value));
      }
    });
    return requestJson(`/api/inventory-exceptions?${queryParams.toString()}`);
  },

  batchClose: async (
    params: BatchCloseParams
  ): Promise<ApiResult<{ success: boolean; closedCount: number; failedIds: string[] }>> => {
    return requestPost("/api/inventory-exceptions/batch-close", params);
  },

  batchAssign: async (
    params: BatchAssignParams
  ): Promise<ApiResult<{ success: boolean; assignedCount: number; failedIds: string[] }>> => {
    return requestPost("/api/inventory-exceptions/batch-assign", params);
  },

  getUsers: async (): Promise<ApiResult<User[]>> => {
    return requestJson("/api/users");
  },

  exportAudit: async (
    params: ExportAuditParams
  ): Promise<ApiResult<{ downloadUrl: string; filename: string }>> => {
    return requestPost("/api/inventory-exceptions/export-audit", params);
  },

  checkPermissions: async (): Promise<
    ApiResult<{
      canBatchClose: boolean;
      canBatchAssign: boolean;
      canExportAudit: boolean;
    }>
  > => {
    return requestJson("/api/permissions/inventory-exceptions");
  },
};
