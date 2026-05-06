export type ApiResult<T> = { data: T; requestId: string };

export async function requestJson<T>(path: string): Promise<ApiResult<T>> {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return { data: await res.json(), requestId: res.headers.get("x-request-id") || "local" };
}

export async function requestJsonWithOptions<T>(
  path: string,
  options?: RequestInit
): Promise<ApiResult<T>> {
  const res = await fetch(path, options);
  if (!res.ok) {
    if (res.status === 403) {
      throw new Error("Permission denied");
    }
    throw new Error(`HTTP ${res.status}`);
  }
  return { data: await res.json(), requestId: res.headers.get("x-request-id") || "local" };
}
