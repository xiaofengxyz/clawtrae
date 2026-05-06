export type ApiResult<T> = { data: T; requestId: string };

export async function requestJson<T>(path: string): Promise<ApiResult<T>> {
  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return { data: await res.json(), requestId: res.headers.get("x-request-id") || "local" };
}
