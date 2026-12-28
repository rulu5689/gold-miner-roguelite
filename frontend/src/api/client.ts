import { serverAnswered } from "./keepAwake";

/** The server answered, but with an error. (No answer at all is a TypeError from fetch.) */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** An answer this late isn't coming any more, ms: the request fails, as if the connection had dropped. */
export const GIVE_UP_MS = 20_000;

export async function requestJson<T>(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  fetchFn: typeof fetch = fetch,
): Promise<T> {
  const patience = new AbortController();
  const timer = setTimeout(() => patience.abort(), GIVE_UP_MS);
  try {
    const res = await fetchFn(`${baseUrl}${path}`, {
      ...init,
      headers: init.body ? { "Content-Type": "application/json" } : undefined,
      signal: patience.signal,
    });
    serverAnswered();
    if (!res.ok) throw new ApiError(`${init.method ?? "GET"} ${path} failed: ${res.status}`, res.status);
    return (res.status === 204 ? undefined : await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}
