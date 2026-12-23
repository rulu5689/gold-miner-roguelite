/** The server answered, but with an error. (No answer at all is a TypeError from fetch.) */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function requestJson<T>(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  fetchFn: typeof fetch = fetch,
): Promise<T> {
  const res = await fetchFn(`${baseUrl}${path}`, {
    ...init,
    headers: init.body ? { "Content-Type": "application/json" } : undefined,
  });
  if (!res.ok) throw new ApiError(`${init.method ?? "GET"} ${path} failed: ${res.status}`, res.status);
  return (res.status === 204 ? undefined : await res.json()) as T;
}
