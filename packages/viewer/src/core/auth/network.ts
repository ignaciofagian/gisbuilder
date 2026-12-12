/**
 * Single entry point for network access to map services. An interceptor (the
 * auth manager) can route requests through a proxy, attach credentials and
 * recover from "token required" errors by signing the user in, much like
 * `esriConfig.request.interceptors` in the ArcGIS Maps SDK.
 *
 * Code that requests map services must use `httpFetch` instead of `fetch`, and
 * the map must use `transformMapRequest` so tiles get the same treatment.
 */
export interface PreparedRequest {
  url: string;
  headers?: Record<string, string>;
}

export interface NetworkInterceptor {
  /** Rewrites a request before it is sent (proxy, token). */
  prepare(url: string): Promise<PreparedRequest>;
  /** Synchronous variant for MapLibre tile and image requests. */
  transform(url: string): PreparedRequest;
  /** Called when `url` answered "authentication required". Resolves true when the request can be retried. */
  recover(url: string): Promise<boolean>;
}

let interceptor: NetworkInterceptor | null = null;

export function setNetworkInterceptor(next: NetworkInterceptor | null): void {
  interceptor = next;
}

/** ArcGIS codes for missing (499) and invalid or expired (498) tokens. */
const AUTH_ERROR_CODES = new Set([401, 498, 499]);

/** True when a response means "sign in and try again". ArcGIS often reports it with HTTP 200 and a JSON body. */
export async function isAuthFailure(response: Response): Promise<boolean> {
  if (AUTH_ERROR_CODES.has(response.status)) return true;
  const type = response.headers.get('content-type') ?? '';
  if (!response.ok || !/json|text\/plain/i.test(type)) return false;
  try {
    const body: unknown = await response.clone().json();
    const code = (body as { error?: { code?: unknown } } | null)?.error?.code;
    return typeof code === 'number' && AUTH_ERROR_CODES.has(code);
  } catch {
    return false;
  }
}

function withHeaders(init: RequestInit, headers: Record<string, string> | undefined): RequestInit {
  if (!headers) return init;
  const merged = new Headers(init.headers);
  for (const [name, value] of Object.entries(headers)) merged.set(name, value);
  return { ...init, headers: merged };
}

/** `fetch` for map service requests: applies the interceptor and retries once after signing in. */
export async function httpFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const current = interceptor;
  if (!current) return fetch(url, init);

  const send = async (): Promise<Response> => {
    const prepared = await current.prepare(url);
    return fetch(prepared.url, withHeaders(init, prepared.headers));
  };
  const response = await send();
  if (init.signal?.aborted || !(await isAuthFailure(response))) return response;
  return (await current.recover(url)) ? send() : response;
}

/** MapLibre `transformRequest` hook. */
export function transformMapRequest(url: string): PreparedRequest {
  return interceptor ? interceptor.transform(url) : { url };
}
